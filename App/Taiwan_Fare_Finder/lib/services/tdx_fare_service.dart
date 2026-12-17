import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:taiwan_fare_finder/config/tdx_station_map.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/tdx_auth_service.dart';
import 'package:taiwan_fare_finder/utils/travel_duration.dart';

/// Thrown when the requested mode can't make the trip: a city has no station
/// for it (e.g. Keelung has no HSR), or both places share one station (New
/// Taipei and Banqiao). Not a failure: [FareService] reports the mode as "not served"
/// instead of failing the whole search.
class RouteNotServedException implements Exception {
  const RouteNotServedException(this.mode, this.city);

  final TransportMode mode;
  final String city;

  @override
  String toString() => 'RouteNotServedException: ${mode.storageKey} does not serve "$city"';
}

class TdxFareService {
  TdxFareService({
    required this.authService,
    this.proxyBaseUrl = '',
    this.requestTimeout = const Duration(seconds: 15),
    http.Client? client,
  }) : _injectedClient = client;

  final TdxAuthService authService;
  final http.Client? _injectedClient;
  http.Client? _defaultClient;

  /// Created on first use, so mock-only sessions never open a connection pool.
  http.Client get _client => _injectedClient ?? (_defaultClient ??= http.Client());

  /// When non-empty, all TDX traffic is routed through this base URL (a proxy
  /// that injects the bearer token server-side). Should point at the proxy's
  /// equivalent of `https://tdx.transportdata.tw/api/basic/v2`.
  final String proxyBaseUrl;

  /// `http` has no timeout of its own, so without this a stalled connection
  /// would leave the search loading forever.
  final Duration requestTimeout;

  static const _directBase = 'https://tdx.transportdata.tw/api/basic/v2';

  bool get _useProxy => proxyBaseUrl.isNotEmpty;

  String get _base => _useProxy ? proxyBaseUrl : _directBase;

  /// Valid TDX station IDs are short alphanumeric strings (e.g. `1000`, `0900`).
  /// Catches a bad entry if the station maps ever become dynamic / API-backed.
  static final RegExp _stationIdPattern = RegExp(r'^[0-9A-Za-z]{2,10}$');

  // TDX allows about 5 calls a minute per key (measured 2026-12-17), and every
  // user shares the proxy's key. So the app never asks for one route: it
  // downloads each table whole, keeps it for 12 hours and looks routes up in
  // it. Every user then sends the same 3 URLs, which the proxy caches.
  static const _hsrFares = 'Rail/THSR/ODFare';
  static const _hsrTimetable = 'Rail/THSR/GeneralTimetable';
  static const _traFares = 'Rail/TRA/ODFare';
  static const _tableTtl = Duration(hours: 12);

  final Map<String, _TdxTable> _tables = {};
  final Map<String, Future<_TdxTable>> _downloads = {};

  /// Fetches a real [FareResult] for [mode] from TDX (directly or via proxy).
  ///
  /// Only [TransportMode.hsr] and [TransportMode.tra] are supported.
  /// Throws [RouteNotServedException] when origin or destination has no station
  /// for [mode] or both use the same one, [ArgumentError] for unsupported modes or malformed station
  /// IDs, and [StateError] when a direct call would leak the baked-in secret
  /// (web build with no proxy configured).
  Future<FareResult> fetch({
    required RouteQuery query,
    required TransportMode mode,
    required int distanceKm,
  }) {
    if (kIsWeb && !_useProxy) {
      throw StateError(
          'TdxFareService: refusing a direct TDX call from a web build — '
          'configure TFF_PROXY_BASE_URL so the client secret is not shipped.');
    }
    return switch (mode) {
      TransportMode.hsr => _fetchHsr(query: query, distanceKm: distanceKm),
      TransportMode.tra => _fetchTra(query: query, distanceKm: distanceKm),
      _ => throw ArgumentError('TdxFareService.fetch does not support $mode'),
    };
  }

  /// Auth header for a TDX request. Empty when proxying (the proxy adds it).
  Future<Map<String, String>> _authHeaders() async {
    if (_useProxy) return const {};
    final token = await authService.getToken();
    return {'Authorization': 'Bearer $token'};
  }

  String _requireStationId(Map<String, String> map, String city,
      {required TransportMode mode}) {
    final id = map[city];
    if (id == null) throw RouteNotServedException(mode, city);
    if (!_stationIdPattern.hasMatch(id)) {
      throw ArgumentError(
          'TdxFareService: invalid ${mode.storageKey} station id for "$city"');
    }
    return id;
  }

  /// Station IDs for [query], from the city → station [map] of [mode].
  (String, String) _stationPair(Map<String, String> map, RouteQuery query,
      {required TransportMode mode}) {
    final originId = _requireStationId(map, query.origin, mode: mode);
    final destId = _requireStationId(map, query.destination, mode: mode);
    if (originId == destId) {
      throw RouteNotServedException(mode, query.destination);
    }
    return (originId, destId);
  }

  // ---------------------------------------------------------------------------
  // Tables
  // ---------------------------------------------------------------------------

  /// The TDX table at [path], from memory while it's fresh. Searches that need
  /// it at the same time share one download; a failed one is tried again on
  /// the next search.
  Future<_TdxTable> _table(String path, {String? filter}) {
    final known = _tables[path];
    if (known != null &&
        DateTime.now().difference(known.fetchedAt) < _tableTtl) {
      return Future.value(known);
    }
    return _downloads[path] ??= _download(path, filter: filter).whenComplete(() {
      _downloads.remove(path);
    });
  }

  Future<_TdxTable> _download(String path, {String? filter}) async {
    final uri = Uri.parse('$_base/$path').replace(queryParameters: {
      '\$format': 'JSON',
      if (filter != null) '\$filter': filter,
    });
    final headers = await _authHeaders().timeout(requestTimeout);
    final resp =
        await _client.get(uri, headers: headers).timeout(requestTimeout);
    if (resp.statusCode != 200) {
      throw Exception('$path HTTP ${resp.statusCode}');
    }
    final rows = _asJsonList(utf8.decode(resp.bodyBytes), context: path);
    if (rows.isEmpty) throw Exception('$path: empty table');
    return _tables[path] = _TdxTable(rows, DateTime.now());
  }

  /// The `Fares` list of the [originId] → [destId] row.
  List<Map<String, dynamic>> _faresFor(_TdxTable table, String path,
      {required String originId, required String destId}) {
    for (final row in table.rows) {
      if (row is! Map<String, dynamic>) continue;
      if (row['OriginStationID'] != originId ||
          row['DestinationStationID'] != destId) {
        continue;
      }
      final fares = row['Fares'];
      if (fares is! List) {
        throw Exception('$path: missing Fares for $originId→$destId');
      }
      return fares.whereType<Map<String, dynamic>>().toList();
    }
    throw Exception('$path: no row for $originId→$destId');
  }

  // ---------------------------------------------------------------------------
  // HSR
  // ---------------------------------------------------------------------------

  Future<FareResult> _fetchHsr({
    required RouteQuery query,
    required int distanceKm,
  }) async {
    final (originId, destId) =
        _stationPair(hsrStationId, query, mode: TransportMode.hsr);

    final table = await _table(_hsrFares);
    final fares = _hsrFare(
        _faresFor(table, _hsrFares, originId: originId, destId: destId));

    int duration;
    try {
      duration = await _fetchHsrDuration(originId: originId, destId: destId);
    } catch (e) {
      debugPrint(
          'TdxFareService: HSR duration fetch failed, using estimate: $e');
      duration =
          _durationFallback(mode: TransportMode.hsr, distanceKm: distanceKm);
    }

    return FareResult(
      id: 'api_hsr_${originId}_$destId',
      userId: query.userId,
      queryKey: query.cacheKey,
      mode: TransportMode.hsr,
      distanceKm: distanceKm,
      durationMinutes: duration,
      transferSummary: 'transfer_direct',
      fares: fares,
      source: FareSource.live,
      createdAt: table.fetchedAt,
      updatedAt: DateTime.now(),
    );
  }

  FareBreakdown _hsrFare(List<Map<String, dynamic>> fares) {
    // Standard adult seat: TicketType=1 (full price), FareClass=1 (standard),
    // CabinClass=1 (standard car).
    final adultEntry = fares.firstWhere(
      (f) =>
          f['TicketType'] == 1 && f['FareClass'] == 1 && f['CabinClass'] == 1,
      orElse: () =>
          throw Exception('THSR ODFare: adult standard fare entry not found'),
    );

    final adult =
        _asPositiveInt(adultEntry['Price'], context: 'THSR adult Price');

    // FareClass=9 is the concession fare (children, seniors 65+, disabled) —
    // half price. Fall back to 50% if TDX ever omits it.
    final concessionEntry = fares.where((f) =>
        f['TicketType'] == 1 && f['FareClass'] == 9 && f['CabinClass'] == 1);
    final concessionPrice = concessionEntry.isEmpty
        ? null
        : int.tryParse('${concessionEntry.first['Price']}');
    final concession = (concessionPrice != null && concessionPrice > 0)
        ? concessionPrice
        : _pct(adult, 0.50);

    // THSR has no fixed student ticket (student discounts vary by train), so
    // the student tier is an estimate and flagged as such.
    return FareBreakdown(
      adult: adult,
      student: _pct(adult, 0.85),
      child: concession,
      senior: concession,
      studentEstimated: true,
    );
  }

  Future<int> _fetchHsrDuration({
    required String originId,
    required String destId,
  }) async {
    final timetable = await _table(_hsrTimetable);

    int? minMinutes;

    for (final entry in timetable.rows) {
      if (entry is! Map<String, dynamic>) continue;
      final tt = entry['GeneralTimetable'];
      if (tt is! Map<String, dynamic>) continue;
      final stops = tt['StopTimes'];
      if (stops is! List) continue;

      // Walk the stop list once, in order — origin must come before destination.
      Map<String, dynamic>? originStop;
      Map<String, dynamic>? destStop;
      for (final s in stops) {
        if (s is! Map<String, dynamic>) continue;
        if (s['StationID'] == originId && originStop == null) {
          originStop = s;
        } else if (s['StationID'] == destId && originStop != null) {
          destStop = s;
          break;
        }
      }
      if (originStop == null || destStop == null) continue;

      final dep = _parseHhmm(originStop['DepartureTime'] as String?);
      final arr = _parseHhmm(destStop['ArrivalTime'] as String?);
      if (dep == null || arr == null) continue;

      var minutes = arr.inMinutes - dep.inMinutes;
      if (minutes <= 0) minutes += 24 * 60; // crosses midnight

      if (minMinutes == null || minutes < minMinutes) minMinutes = minutes;
    }

    if (minMinutes == null) {
      throw Exception(
          'THSR timetable: no direct trains found for $originId→$destId');
    }
    return minMinutes;
  }

  Duration? _parseHhmm(String? s) {
    if (s == null) return null;
    final parts = s.split(':');
    if (parts.length != 2) return null;
    final h = int.tryParse(parts[0]);
    final m = int.tryParse(parts[1]);
    if (h == null || m == null) return null;
    return Duration(hours: h, minutes: m);
  }

  // ---------------------------------------------------------------------------
  // TRA
  // ---------------------------------------------------------------------------

  Future<FareResult> _fetchTra({
    required RouteQuery query,
    required int distanceKm,
  }) async {
    final (originId, destId) =
        _stationPair(traStationId, query, mode: TransportMode.tra);

    final table = await _table(_traFares, filter: _traFilter);
    final fares = _traFare(
        _faresFor(table, _traFares, originId: originId, destId: destId));

    // TRA timetables are too fragmented across train types to compute a reliable
    // minimum duration; use the same speed-based estimate as the mock path.
    final duration =
        _durationFallback(mode: TransportMode.tra, distanceKm: distanceKm);

    return FareResult(
      id: 'api_tra_${originId}_$destId',
      userId: query.userId,
      queryKey: query.cacheKey,
      mode: TransportMode.tra,
      distanceKm: distanceKm,
      durationMinutes: duration,
      transferSummary: 'transfer_direct',
      fares: fares,
      source: FareSource.live,
      createdAt: table.fetchedAt,
      updatedAt: DateTime.now(),
    );
  }

  /// TRA has about 240 stations, so unlike HSR the table is limited to the ones
  /// the app offers. Always the same text, so the proxy can cache it.
  static final String _traFilter = () {
    String anyOf(String field) => traStationId.values
        .toSet()
        .map((id) => "$field eq '$id'")
        .join(' or ');
    return '(${anyOf('OriginStationID')}) and (${anyOf('DestinationStationID')})';
  }();

  FareBreakdown _traFare(List<Map<String, dynamic>> fares) {
    // TRA TicketType is a Chinese string. The API returns fares by train class
    // (Ziqiang 自強, Juguang 莒光, Fuhsing 復興, Puyama 普快) × passenger type
    // (成=adult, 孩=child, 愛孩=concession: seniors 65+ / disabled / children).
    // No student ticket type exists — that tier is estimated below.
    int? adult;
    int? child;
    int? concession;

    for (final f in fares) {
      final type = f['TicketType'];
      final price = f['Price'];
      if (type is! String || price is! int) continue;
      // '成自' = adult Ziqiang (fastest class, full-price baseline).
      if (type == '成自') adult = price;
      // '孩自' = child Ziqiang.
      if (type == '孩自') child = price;
      // '愛孩自' = concession Ziqiang (what seniors pay).
      if (type == '愛孩自') concession = price;
    }

    if (adult == null || adult <= 0) {
      throw Exception(
          'TRA ODFare: adult Ziqiang fare (成自) not found');
    }
    final adultFare = adult;
    final childFare =
        (child != null && child > 0) ? child : _pct(adultFare, 0.50);
    final seniorFare =
        (concession != null && concession > 0) ? concession : childFare;

    return FareBreakdown(
      adult: adultFare,
      student: _pct(adultFare, 0.85),
      child: childFare,
      senior: seniorFare,
      studentEstimated: true,
    );
  }

  // ---------------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------------

  List<dynamic> _asJsonList(String body, {required String context}) {
    final Object? decoded;
    try {
      decoded = jsonDecode(body);
    } catch (_) {
      throw Exception('$context: response was not valid JSON');
    }
    if (decoded is! List) {
      throw Exception('$context: expected a JSON array');
    }
    return decoded;
  }

  int _asPositiveInt(Object? value, {required String context}) {
    final n = value is int ? value : int.tryParse('$value');
    if (n == null || n <= 0) {
      throw Exception('$context: expected a positive integer, got "$value"');
    }
    return n;
  }

  int _pct(int base, double factor) {
    final v = (base * factor).round();
    return v < 10 ? 10 : v;
  }

  int _durationFallback(
          {required TransportMode mode, required int distanceKm}) =>
      estimateTravelMinutes(mode: mode, distanceKm: distanceKm);
}

/// One downloaded TDX table and when it was downloaded.
class _TdxTable {
  const _TdxTable(this.rows, this.fetchedAt);

  final List<dynamic> rows;
  final DateTime fetchedAt;
}
