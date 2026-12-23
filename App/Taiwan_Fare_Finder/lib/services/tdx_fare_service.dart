import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/services/route_exceptions.dart';
import 'package:taiwan_fare_finder/services/station_tables.dart';
import 'package:taiwan_fare_finder/services/tdx_auth_service.dart';
import 'package:taiwan_fare_finder/utils/travel_duration.dart';

class TdxFareService {
  TdxFareService({
    required this.authService,
    this.proxyBaseUrl = '',
    this.requestTimeout = const Duration(seconds: 15),
    this.timetableGrace = const Duration(seconds: 4),
    StationTables? stations,
    http.Client? client,
  })  : _stations = stations ?? StationTables(),
        _injectedClient = client;

  final TdxAuthService authService;
  final StationTables _stations;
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

  /// How long the HSR fare waits for the timetable once it's there itself. The
  /// timetable only gives the travel time, which can be estimated.
  final Duration timetableGrace;

  static const _directBase = 'https://tdx.transportdata.tw/api/basic/v2';

  bool get _useProxy => proxyBaseUrl.isNotEmpty;

  String get _base => _useProxy ? proxyBaseUrl : _directBase;

  /// Valid TDX station IDs are short alphanumeric strings (e.g. `1000`, `0900`).
  /// Catches a bad entry in the generated station list.
  static final RegExp _stationIdPattern = RegExp(r'^[0-9A-Za-z]{2,10}$');

  // TDX allows about 5 calls a minute per key (measured 2026-12-17), and every
  // user shares the proxy's key. So the app never asks for one route: it
  // downloads a whole table, keeps it for 12 hours and looks routes up in it.
  // Every user then sends the same few URLs, which the proxy caches. TRA has
  // too many stations for one table, so it has one per starting station.
  static const _hsrFares = 'Rail/THSR/ODFare';
  static const _hsrTimetable = 'Rail/THSR/GeneralTimetable';
  static const _traFares = 'Rail/TRA/ODFare';
  static const _tableTtl = Duration(hours: 12);

  /// A TRA table is about 250 KB, so only the latest few stay in memory.
  static const _maxTables = 10;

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
  }) {
    if (kIsWeb && !_useProxy) {
      throw StateError(
          'TdxFareService: refusing a direct TDX call from a web build — '
          'configure TFF_PROXY_BASE_URL so the client secret is not shipped.');
    }
    return switch (mode) {
      TransportMode.hsr => _fetchHsr(query),
      TransportMode.tra => _fetchTra(query),
      _ => throw ArgumentError('TdxFareService.fetch does not support $mode'),
    };
  }

  /// Auth header for a TDX request. Empty when proxying (the proxy adds it).
  Future<Map<String, String>> _authHeaders() async {
    if (_useProxy) return const {};
    final token = await authService.getToken();
    return {'Authorization': 'Bearer $token'};
  }

  /// Whether [mode] (HSR or TRA) can make this trip. Needs no connection.
  bool serves(RouteQuery query, TransportMode mode) {
    try {
      _stationPair(mode == TransportMode.hsr ? 'THSR' : 'TRA', query, mode: mode);
      return true;
    } on RouteNotServedException {
      return false;
    }
  }

  String _requireStationId(String system, String place,
      {required TransportMode mode}) {
    final id = LocationService.findByAnyName(place)?.stationId(system);
    if (id == null) throw RouteNotServedException(mode, place);
    if (!_stationIdPattern.hasMatch(id)) {
      throw ArgumentError(
          'TdxFareService: invalid ${mode.storageKey} station id for "$place"');
    }
    return id;
  }

  /// Station IDs in [system] for both ends of [query].
  (String, String) _stationPair(String system, RouteQuery query,
      {required TransportMode mode}) {
    final originId = _requireStationId(system, query.origin, mode: mode);
    final destId = _requireStationId(system, query.destination, mode: mode);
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
    final key = '$path|${filter ?? ''}';
    final known = _tables.remove(key);
    if (known != null &&
        DateTime.now().difference(known.fetchedAt) < _tableTtl) {
      // Back in at the end, so the first key is the least recently used.
      _tables[key] = known;
      return Future.value(known);
    }
    return _downloads[key] ??= _download(path, filter: filter).then((table) {
      _tables[key] = table;
      if (_tables.length > _maxTables) _tables.remove(_tables.keys.first);
      return table;
    }).whenComplete(() {
      _downloads.remove(key);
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
    // The proxy keeps tables for days and says in Age how old its copy is.
    final age = int.tryParse(resp.headers['age'] ?? '') ?? 0;
    final now = DateTime.now();
    return _TdxTable(rows, now, now.subtract(Duration(seconds: max(0, age))));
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

  Future<FareResult> _fetchHsr(RouteQuery query) async {
    final (originId, destId) =
        _stationPair('THSR', query, mode: TransportMode.hsr);
    final distanceKm =
        max(1, (hsrLineKm[originId]! - hsrLineKm[destId]!).abs());

    // Both tables at once, so a first search waits for the slower one, not for
    // one after the other. Errors end here: the time has an estimate.
    final timetable =
        _fetchHsrDuration(originId: originId, destId: destId).then<int?>(
            (minutes) => minutes, onError: (Object e) {
      debugPrint('TdxFareService: HSR duration fetch failed: $e');
      return null;
    });

    final table = await _table(_hsrFares);
    final fares = _hsrFare(
        _faresFor(table, _hsrFares, originId: originId, destId: destId));

    final duration =
        await timetable.timeout(timetableGrace, onTimeout: () => null) ??
            estimateTravelMinutes(
                mode: TransportMode.hsr, distanceKm: distanceKm);

    return FareResult(
      id: 'api_hsr_${originId}_$destId',
      userId: query.userId,
      queryKey: query.cacheKey,
      mode: TransportMode.hsr,
      distanceKm: distanceKm,
      durationMinutes: duration,
      transferSummary: 'transfer_direct',
      fares: fares,
      notes: const [FareNote.discountsVary],
      source: FareSource.live,
      createdAt: table.asOf,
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

    final adult = _priceOrNull(adultEntry['Price']);
    if (adult == null) throw Exception('THSR ODFare: bad adult price');

    // FareClass=9 is the concession fare (children, seniors 65+, disabled),
    // half price. There is no fixed student ticket: the discount depends on
    // the train, so the result carries a note instead of a price.
    final concession = fares
        .where((f) =>
            f['TicketType'] == 1 && f['FareClass'] == 9 && f['CabinClass'] == 1)
        .map((f) => _priceOrNull(f['Price']))
        .firstOrNull;

    return FareBreakdown(adult: adult, child: concession, senior: concession);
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

  Future<FareResult> _fetchTra(RouteQuery query) async {
    final (originId, destId) =
        _stationPair('TRA', query, mode: TransportMode.tra);

    final trips = await _stations.tra();
    final table =
        await _table(_traFares, filter: "OriginStationID eq '$originId'");
    final prices =
        _faresFor(table, _traFares, originId: originId, destId: destId);

    final distanceKm = trips.km.at(originId, destId) ??
        LocationService.roadKm(query.origin, query.destination);
    final expressMinutes = trips.expressMinutes.at(originId, destId);
    final localMinutes = trips.localMinutes.at(originId, destId);
    final direct = expressMinutes != null || localMinutes != null;
    final bothExpressStops = trips.expressStops.contains(originId) &&
        trips.expressStops.contains(destId);

    // The express price, unless the trip can't be made on one: then the local
    // price is the one people pay.
    final express = expressMinutes != null || (!direct && bothExpressStops);

    return FareResult(
      id: 'api_tra_${originId}_$destId',
      userId: query.userId,
      queryKey: query.cacheKey,
      mode: TransportMode.tra,
      distanceKm: distanceKm,
      durationMinutes: expressMinutes ??
          localMinutes ??
          estimateTraMinutesWithChange(
              distanceKm: distanceKm, express: bothExpressStops),
      transferSummary: direct ? 'transfer_direct' : 'transfer_needed',
      fares: _traFare(prices, express: express),
      notes: [
        if (express)
          FareNote(FareNote.localPriceKey,
              _traFare(prices, express: false).adult)
        else if (direct)
          FareNote.localOnly
        else
          FareNote.localWithChange,
        FareNote.discountsVary,
      ],
      source: FareSource.live,
      createdAt: table.asOf,
      updatedAt: DateTime.now(),
    );
  }

  /// TRA's TicketType is Chinese text: passenger (成 adult, 孩 child, 愛孩
  /// seniors 65+ and disabled) + train class (自 express, 復 local).
  FareBreakdown _traFare(List<Map<String, dynamic>> fares,
      {required bool express}) {
    final train = express ? '自' : '復';
    int? price(String passenger) => fares
        .where((f) => f['TicketType'] == '$passenger$train')
        .map((f) => _priceOrNull(f['Price']))
        .firstOrNull;

    final adult = price('成');
    if (adult == null) {
      throw Exception('TRA ODFare: adult fare (成$train) not found');
    }
    return FareBreakdown(adult: adult, child: price('孩'), senior: price('愛孩'));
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

  /// TDX writes 0 for a ticket that isn't sold.
  int? _priceOrNull(Object? value) {
    final n = value is int ? value : int.tryParse('$value');
    return n == null || n <= 0 ? null : n;
  }
}

/// One downloaded TDX table, when it was downloaded and when it left TDX.
class _TdxTable {
  const _TdxTable(this.rows, this.fetchedAt, this.asOf);

  final List<dynamic> rows;
  final DateTime fetchedAt;
  final DateTime asOf;
}
