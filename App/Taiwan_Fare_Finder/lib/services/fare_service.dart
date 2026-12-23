import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/local_storage_service.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/services/metro_fare_service.dart';
import 'package:taiwan_fare_finder/services/route_exceptions.dart';
import 'package:taiwan_fare_finder/services/station_tables.dart';
import 'package:taiwan_fare_finder/services/tdx_auth_service.dart';
import 'package:taiwan_fare_finder/services/tdx_fare_service.dart';
import 'package:taiwan_fare_finder/utils/travel_duration.dart';

class FareSearchResponse {
  const FareSearchResponse({required this.results, required this.usedCache, this.warningCode, this.unservedModes = const [], this.splitFareModes = const [], this.failedModes = const []});

  final List<FareResult> results;
  final bool usedCache;

  /// Modes skipped because origin or destination has no station for them
  /// (API mode only, e.g. HSR from Keelung). Not an error — the UI says
  /// "not served" for these while still showing the other modes.
  final List<TransportMode> unservedModes;

  /// Modes that make the trip, but only with tickets from two companies, so
  /// there is no single price (API mode only, e.g. Taipei Metro + Circular line).
  final List<TransportMode> splitFareModes;

  /// Modes with no fare to show right now: the download failed, or offline mode
  /// is on, and there is no saved fare either (API mode only).
  final List<TransportMode> failedModes;

  /// Optional warning code to be surfaced non-blockingly by the UI.
  final String? warningCode;
}

class FareCacheStats {
  const FareCacheStats({required this.cachedQueries, required this.cachedResults});

  final int cachedQueries;
  final int cachedResults;
}

/// What one mode of a search came to: exactly one of the four is set.
class _ModeOutcome {
  const _ModeOutcome(this.mode, {this.result, this.unserved = false, this.split = false, this.error});

  final TransportMode mode;
  final FareResult? result;
  final bool unserved;
  final bool split;
  final Object? error;
}

class FareService {
  FareService({
    required LocalStorageService storage,
    required TdxAuthService authService,
    String proxyBaseUrl = '',
    http.Client? httpClient,
  }) : this._(storage, authService, proxyBaseUrl, httpClient, StationTables());

  FareService._(this.storage, TdxAuthService authService, String proxyBaseUrl, http.Client? httpClient, StationTables stations)
      : _tdx = TdxFareService(
          authService: authService,
          proxyBaseUrl: proxyBaseUrl,
          stations: stations,
          client: httpClient,
        ),
        _metro = MetroFareService(stations);

  final LocalStorageService storage;
  final TdxFareService _tdx;
  final MetroFareService _metro;

  static const _cacheKey = 'tff_fare_cache';
  static const int _maxCachedQueries = 100;

  /// A download failed and at least one saved fare was shown in its place.
  static const String warningShowingCached = 'showing_cached_results';

  // NOTE: We intentionally do not seed mock cache anymore.
  // Offline mode should be truthful: if the user hasn't searched online yet,
  // there should be no offline data.

  Future<List<FareResult>> getCachedForQueryKey(String queryKey, {required String userId}) async {
    final all = await _readAll(userId: userId);
    final matched = all.where((e) => e.queryKey == queryKey).toList();
    // LRU touch: cache reads should keep the query "recent".
    if (matched.isNotEmpty) {
      await _touchQueryKey(userId: userId, queryKey: queryKey);
    }
    return matched;
  }

  Future<FareSearchResponse> search({required RouteQuery query, required bool offline, required DataMode dataMode}) async {
    if (offline) {
      return dataMode == DataMode.api ? _searchApiOffline(query) : _searchSaved(query);
    }
    if (dataMode == DataMode.api) return _searchApi(query);

    final results = _searchMock(query: query);
    await replaceCache(userId: query.userId, queryKey: query.cacheKey, results: results);
    return FareSearchResponse(results: results, usedCache: false);
  }

  Future<List<FareResult>> _savedFor(RouteQuery query) async => [
        for (final r in await getCachedForQueryKey(query.cacheKey, userId: query.userId)) r.copyWith(source: FareSource.cache),
      ];

  Future<FareSearchResponse> _searchSaved(RouteQuery query) async => FareSearchResponse(results: await _savedFor(query), usedCache: true);

  /// Offline in API mode: saved fares, plus the metro fares that ship with the
  /// app. Nothing is written, so what an online search saved stays as it was.
  Future<FareSearchResponse> _searchApiOffline(RouteQuery query) async {
    final saved = await _savedFor(query);
    final outcomes = <_ModeOutcome>[];
    var neededSaved = false;
    for (final mode in query.modes) {
      if (mode == TransportMode.mrt || !_serves(query, mode)) {
        outcomes.add(await _fetchMode(query, mode));
        continue;
      }
      neededSaved = true;
      final row = saved.where((r) => r.mode == mode).firstOrNull;
      outcomes.add(_ModeOutcome(mode, result: row, error: row == null ? 'not saved' : null));
    }
    return _respond(outcomes, usedCache: neededSaved);
  }

  List<FareResult> _searchMock({required RouteQuery query}) {
    final distanceKm = _estimateDistanceKm(query.origin, query.destination);
    final now = DateTime.now();
    final out = <FareResult>[];
    for (final mode in query.modes) {
      out.add(_mock(userId: query.userId, queryKey: query.cacheKey, mode: mode, distanceKm: distanceKm, now: now));
    }
    return out;
  }

  /// Live HSR/TRA via TDX, metro from the bundled table, the rest mocked, all
  /// at the same time. A mode that fails shows its saved fare; without one it
  /// ends up in [FareSearchResponse.failedModes]. Throws only when a mode
  /// failed and there is nothing at all to show.
  Future<FareSearchResponse> _searchApi(RouteQuery query) async {
    var outcomes = await Future.wait(query.modes.map((mode) => _fetchMode(query, mode)));

    var usedCache = false;
    if (outcomes.any((o) => o.error != null)) {
      // Made-up fares from an earlier Mock search never stand in for real ones.
      final saved = (await _savedFor(query)).where((r) => !r.isMock).toList();
      outcomes = [
        for (final o in outcomes)
          if (o.error != null && saved.any((r) => r.mode == o.mode)) _ModeOutcome(o.mode, result: saved.firstWhere((r) => r.mode == o.mode)) else o,
      ];
      usedCache = outcomes.any((o) => o.result?.source == FareSource.cache);
    }

    final response = _respond(outcomes, usedCache: usedCache, warningCode: usedCache ? warningShowingCached : null);
    if (response.results.isEmpty && response.failedModes.isNotEmpty) {
      throw Exception('no fares for ${query.cacheKey}: ${outcomes.firstWhere((o) => o.error != null).error}');
    }
    await replaceCache(userId: query.userId, queryKey: query.cacheKey, results: response.results);
    return response;
  }

  FareSearchResponse _respond(List<_ModeOutcome> outcomes, {required bool usedCache, String? warningCode}) => FareSearchResponse(
        results: [for (final o in outcomes) if (o.result case final r?) r],
        usedCache: usedCache,
        warningCode: warningCode,
        unservedModes: [for (final o in outcomes) if (o.unserved) o.mode],
        splitFareModes: [for (final o in outcomes) if (o.split) o.mode],
        failedModes: [for (final o in outcomes) if (o.error != null) o.mode],
      );

  /// Whether [mode] can make this trip, as far as the app knows by itself.
  bool _serves(RouteQuery query, TransportMode mode) => switch (mode) {
        TransportMode.hsr || TransportMode.tra => _tdx.serves(query, mode),
        // Nobody rides one for hours, so don't make up a price for it.
        TransportMode.youBike => _estimateDistanceKm(query.origin, query.destination) <= _maxYouBikeKm,
        TransportMode.mrt || TransportMode.bus => true,
      };

  static const _maxYouBikeKm = 30;

  /// One mode of an API search. Never throws: what went wrong is in the outcome.
  Future<_ModeOutcome> _fetchMode(RouteQuery query, TransportMode mode) async {
    try {
      if (!_serves(query, mode)) return _ModeOutcome(mode, unserved: true);
      return _ModeOutcome(
        mode,
        result: switch (mode) {
          TransportMode.hsr || TransportMode.tra => await _tdx.fetch(query: query, mode: mode),
          TransportMode.mrt => await _metro.fetch(query),
          TransportMode.bus || TransportMode.youBike => _mock(
              userId: query.userId,
              queryKey: query.cacheKey,
              mode: mode,
              distanceKm: _estimateDistanceKm(query.origin, query.destination),
              now: DateTime.now(),
            ),
        },
      );
    } on RouteNotServedException {
      return _ModeOutcome(mode, unserved: true);
    } on SplitFareException {
      return _ModeOutcome(mode, split: true);
    } catch (e) {
      debugPrint('FareService: ${mode.storageKey} failed: $e');
      return _ModeOutcome(mode, error: e);
    }
  }

  Future<FareCacheStats> getCacheStats({required String userId}) async {
    try {
      final all = await _readAll(userId: userId);
      final queryKeys = <String>{};
      for (final r in all) {
        if (r.queryKey.isNotEmpty) queryKeys.add(r.queryKey);
      }
      return FareCacheStats(cachedQueries: queryKeys.length, cachedResults: all.length);
    } catch (e) {
      debugPrint('FareService: getCacheStats failed: $e');
      return const FareCacheStats(cachedQueries: 0, cachedResults: 0);
    }
  }

  /// Saves [results] as everything known about [queryKey]. Rows an earlier
  /// search left behind go too, e.g. a mock HSR fare for a route that API mode
  /// now reports as not served.
  Future<void> replaceCache({required String userId, required String queryKey, required List<FareResult> results}) async {
    try {
      final all = await _readAll(userId: userId);
      final now = DateTime.now();
      final next = [
        ...all.where((r) => r.queryKey != queryKey),
        ...results.map((r) => r.copyWith(source: FareSource.cache, updatedAt: now)),
      ];
      await _writeForUser(userId, _evictLruQueries(next));
    } catch (e) {
      debugPrint('FareService: replaceCache failed: $e');
    }
  }

  /// Evict least-recently-used query keys to keep storage bounded.
  ///
  /// LRU signal: max(updatedAt) across results within the same queryKey.
  List<FareResult> _evictLruQueries(List<FareResult> all) {
    final lastTouched = <String, DateTime>{};
    for (final r in all) {
      final t = lastTouched[r.queryKey];
      if (t == null || r.updatedAt.isAfter(t)) lastTouched[r.queryKey] = r.updatedAt;
    }
    if (lastTouched.length <= _maxCachedQueries) return all;

    final keepKeys = lastTouched.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final allowed = keepKeys.take(_maxCachedQueries).map((e) => e.key).toSet();
    final trimmed = all.where((r) => allowed.contains(r.queryKey)).toList();
    debugPrint('FareService: evicted cache queries. Kept ${allowed.length}/${lastTouched.length} queries.');
    return trimmed;
  }

  Future<void> _touchQueryKey({required String userId, required String queryKey}) async {
    try {
      final all = await _readAll(userId: userId);
      final now = DateTime.now();
      var changed = false;
      final next = <FareResult>[];
      for (final r in all) {
        if (r.queryKey == queryKey) {
          changed = true;
          next.add(r.copyWith(updatedAt: now));
        } else {
          next.add(r);
        }
      }
      if (!changed) return;
      await _writeForUser(userId, _evictLruQueries(next));
    } catch (e) {
      debugPrint('FareService: touchQueryKey failed: $e');
    }
  }

  Future<void> clearCache({required String userId}) async {
    await _writeForUser(userId, const []);
  }

  Future<List<FareResult>> _readAll({required String userId}) async {
    final list = await storage.readList(_cacheKey);
    final out = <FareResult>[];
    for (final item in list) {
      final r = FareResult.fromJson(item);
      if (r != null && r.userId == userId) out.add(r);
    }
    return out;
  }

  /// Replaces only [userId]'s rows; other users' rows stay as they are.
  Future<void> _writeForUser(String userId, List<FareResult> mine) async {
    final all = await storage.readList(_cacheKey);
    final others = all.where((item) => item['userId'] != userId);
    await storage.writeList(_cacheKey, [...others, ...mine.map((e) => e.toJson())]);
  }

  int _estimateDistanceKm(String origin, String destination) =>
      max(3, LocationService.roadKm(origin, destination));

  FareResult _mock({required String userId, required String queryKey, required TransportMode mode, required int distanceKm, required DateTime now}) {
    // Deterministic mock rules:
    // - Use a stable seed derived from (queryKey, mode)
    // - Same route + mode => same duration / transfers / price tweaks every time
    final seed = _fnv1a32(utf8.encode('tff|$queryKey|${mode.storageKey}'));
    final rng = Random(seed);

    final baseAdult = _adultFareByBand(mode: mode, distanceKm: distanceKm);
    // YouBike has one price for everyone, in exact NT$10 steps.
    final onePrice = mode == TransportMode.youBike;
    final jittered = _applyStablePctJitter(baseAdult, rng, minPct: -0.03, maxPct: 0.03);
    final adult = onePrice ? baseAdult : jittered;
    final student = onePrice ? null : max(10, (adult * 0.85).round());
    final child = onePrice ? null : max(10, (adult * 0.5).round());
    final senior = onePrice ? null : max(10, (adult * 0.8).round());

    final baseMinutes = _durationByMode(mode: mode, distanceKm: distanceKm);
    final minutes = max(6, _applyStablePctJitter(baseMinutes, rng, minPct: -0.06, maxPct: 0.08));

    // Store transfer summaries as stable keys so the UI can localize them.
    final transfers = _transferKeyForMock(mode: mode, distanceKm: distanceKm, rng: rng);

    return FareResult(
      id: _stableIdForMock(userId: userId, queryKey: queryKey, mode: mode),
      userId: userId,
      queryKey: queryKey,
      mode: mode,
      distanceKm: distanceKm,
      durationMinutes: minutes,
      transferSummary: transfers,
      fares: FareBreakdown(adult: adult, student: student, child: child, senior: senior),
      source: FareSource.mock,
      createdAt: now,
      updatedAt: now,
    );
  }

  int _applyStablePctJitter(int base, Random rng, {required double minPct, required double maxPct}) {
    final pct = minPct + (maxPct - minPct) * rng.nextDouble();
    return max(1, (base * (1 + pct)).round());
  }

  String _transferKeyForMock({required TransportMode mode, required int distanceKm, required Random rng}) {
    final threshold = switch (mode) {
      TransportMode.hsr => 250,
      TransportMode.tra => 220,
      TransportMode.mrt => 18,
      TransportMode.bus => 12,
      TransportMode.youBike => 6,
    };

    // If we're near the threshold (within ~10%), allow a seeded variation so
    // routes at the boundary look less "binary" but stay stable per queryKey.
    final nearBoundary = (distanceKm - threshold).abs() <= max(2, (threshold * 0.10).round());

    if (mode == TransportMode.youBike) {
      if (distanceKm > threshold && !nearBoundary) return 'transfer_dock_swap';
      if (distanceKm <= threshold && !nearBoundary) return 'transfer_direct';
      return rng.nextBool() ? 'transfer_dock_swap' : 'transfer_direct';
    }

    if (distanceKm > threshold && !nearBoundary) return 'transfer_one';
    if (distanceKm <= threshold && !nearBoundary) return 'transfer_direct';

    final roll = rng.nextDouble();
    return switch (mode) {
      TransportMode.mrt => roll < 0.33 ? 'transfer_direct' : (roll < 0.80 ? 'transfer_one' : 'transfer_one_to_two'),
      _ => roll < 0.55 ? 'transfer_direct' : 'transfer_one',
    };
  }

  int _durationByMode({required TransportMode mode, required int distanceKm}) =>
      estimateTravelMinutes(mode: mode, distanceKm: distanceKm);

  int _adultFareByBand({required TransportMode mode, required int distanceKm}) {
    if (mode == TransportMode.youBike) return _youBikeFare(distanceKm);
    // Past city range it's a coach: about NT$1.75 a km (Taipei to Taichung
    // about NT$300, to Kaohsiung about NT$625 in 2025).
    if (mode == TransportMode.bus && distanceKm > cityBusMaxKm) return (distanceKm * 1.75).round();

    final band = _distanceBand(distanceKm);
    // Publish-ready “believable” band tables.
    // Bands: 0-10, 11-30, 31-80, 81-200, 201+
    return switch (mode) {
      TransportMode.bus => [15, 22, 35, 55, 75][band],
      TransportMode.mrt => [20, 32, 48, 65, 88][band],
      TransportMode.tra => [60, 92, 138, 198, 285][band],
      TransportMode.hsr => [120, 260, 420, 720, 1080][band],
      TransportMode.youBike => throw ArgumentError('priced by _youBikeFare'),
    };
  }

  /// YouBike charges per started half hour: NT$10 for the first 4 hours, then
  /// NT$20 up to 8 hours, then NT$40.
  int _youBikeFare(int distanceKm) {
    final halfHours = (rideMinutes(mode: TransportMode.youBike, distanceKm: distanceKm) / 30).ceil();
    var fare = 0;
    for (var i = 0; i < halfHours; i++) {
      fare += i < 8 ? 10 : (i < 16 ? 20 : 40);
    }
    return fare;
  }

  int _distanceBand(int distanceKm) {
    if (distanceKm <= 10) return 0;
    if (distanceKm <= 30) return 1;
    if (distanceKm <= 80) return 2;
    if (distanceKm <= 200) return 3;
    return 4;
  }

  String _stableIdForMock({required String userId, required String queryKey, required TransportMode mode}) {
    final bytes = utf8.encode('tff|$userId|$queryKey|${mode.storageKey}');
    final h = _fnv1a32(bytes);
    return 'mock_${h.toRadixString(16).padLeft(8, '0')}';
  }

  int _fnv1a32(List<int> bytes) {
    const int offsetBasis = 0x811C9DC5;
    const int prime = 0x01000193;
    var hash = offsetBasis;
    for (final b in bytes) {
      hash ^= b;
      hash = (hash * prime) & 0xFFFFFFFF;
    }
    return hash;
  }
}
