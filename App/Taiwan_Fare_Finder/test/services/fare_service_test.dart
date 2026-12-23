import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/fare_service.dart';
import 'package:taiwan_fare_finder/services/local_storage_service.dart';
import 'package:taiwan_fare_finder/services/tdx_auth_service.dart';

RouteQuery _q(String origin, String destination, List<TransportMode> modes,
    {String userId = 'u1'}) {
  final now = DateTime.now();
  return RouteQuery(
      id: 'q',
      userId: userId,
      origin: origin,
      destination: destination,
      modes: modes,
      createdAt: now,
      updatedAt: now);
}

FareService _service({http.Client? client}) => FareService(
      storage: const LocalStorageService(),
      authService: TdxAuthService(),
      proxyBaseUrl: 'https://proxy.example/api/basic/v2',
      httpClient: client,
    );

final _traOk = MockClient((req) async {
  if (req.url.path.endsWith('/Rail/TRA/ODFare')) {
    return http.Response.bytes(
        File('test/fixtures/tra_odfare_table.json').readAsBytesSync(), 200);
  }
  return http.Response('nope', 404);
});

/// One row the fixture doesn't have: Taipei to Banqiao.
final _traBanqiao = MockClient((req) async => http.Response.bytes(
    utf8.encode('[{"OriginStationID":"1000","DestinationStationID":"1020",'
        '"Fares":[{"TicketType":"成自","Price":23},'
        '{"TicketType":"成復","Price":15}]}]'),
    200));

final _offline =
    MockClient((_) async => throw const SocketException('no network'));

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('mock data is deterministic for the same route and mode', () async {
    final s = _service();
    final a = await s.search(
        query: _q('Taipei', 'Kaohsiung', [TransportMode.bus]),
        offline: false,
        dataMode: DataMode.mock);
    final b = await s.search(
        query: _q('Taipei', 'Kaohsiung', [TransportMode.bus]),
        offline: false,
        dataMode: DataMode.mock);

    expect(a.results.single.fares.adult, b.results.single.fares.adult);
    expect(a.results.single.durationMinutes, b.results.single.durationMinutes);
    expect(a.results.single.source, FareSource.mock);
    expect(a.unservedModes, isEmpty);
  });

  test('API mode: unserved mode is skipped, other modes still returned',
      () async {
    // Keelung has no HSR; TRA is live (fixture), Bus is mock.
    final s = _service(client: _traOk);
    final res = await s.search(
        query: _q('Keelung', 'Kaohsiung',
            [TransportMode.hsr, TransportMode.tra, TransportMode.bus]),
        offline: false,
        dataMode: DataMode.api);

    expect(res.unservedModes, [TransportMode.hsr]);
    expect(
        res.results.map((r) => r.mode), [TransportMode.tra, TransportMode.bus]);
    expect(res.results.firstWhere((r) => r.mode == TransportMode.tra).source,
        FareSource.live);
    expect(res.results.firstWhere((r) => r.mode == TransportMode.bus).source,
        FareSource.mock);
  });

  test('API failure falls back to cache with a warning', () async {
    final q = _q('Taipei', 'Kaohsiung', [TransportMode.tra]);
    await _service(client: _traOk)
        .search(query: q, offline: false, dataMode: DataMode.api);

    final res = await _service(client: _offline)
        .search(query: q, offline: false, dataMode: DataMode.api);
    expect(res.usedCache, isTrue);
    expect(res.warningCode, FareService.warningShowingCached);
    expect(res.results.single.source, FareSource.cache);
    expect(res.results.single.fares.adult, 994);
    expect(res.results.single.fares.student, isNull,
        reason: 'a missing price must not come back as 0');
    expect(res.results.single.notes, [
      const FareNote(FareNote.localPriceKey, 640),
      FareNote.discountsVary,
    ]);
  });

  test('API failure without cache throws (controller shows search_failed)',
      () async {
    await expectLater(
      _service(client: _offline).search(
          query: _q('Taipei', 'Tainan', [TransportMode.tra]),
          offline: false,
          dataMode: DataMode.api),
      throwsA(anything),
    );
  });

  test('offline mode reads cache only', () async {
    final s = _service();
    final q = _q('Taipei', 'Taichung', [TransportMode.mrt]);

    final empty =
        await s.search(query: q, offline: true, dataMode: DataMode.mock);
    expect(empty.results, isEmpty);

    await s.search(query: q, offline: false, dataMode: DataMode.mock);
    final cached =
        await s.search(query: q, offline: true, dataMode: DataMode.mock);
    expect(cached.results.single.source, FareSource.cache);
  });

  test('offline: metro fares work without a saved search, in API mode only',
      () async {
    final s = _service(client: _offline);
    final q = _q('trtc:r02', 'trtc:bl18', [TransportMode.mrt]);

    final res = await s.search(query: q, offline: true, dataMode: DataMode.api);
    expect(res.results.single.source, FareSource.official);
    expect(res.results.single.isMock, isFalse);

    // Mock mode has no official metro fares, so there offline is cache-only.
    final mock =
        await s.search(query: q, offline: true, dataMode: DataMode.mock);
    expect(mock.results, isEmpty);
  });

  test('offline: a mixed search still shows the metro fare, and says what is '
      'not saved', () async {
    final s = _service(client: _offline);
    final q = _q('Taipei', 'trtc:bl18',
        [TransportMode.hsr, TransportMode.tra, TransportMode.mrt]);
    final res = await s.search(query: q, offline: true, dataMode: DataMode.api);

    expect(res.results.map((r) => r.mode), [TransportMode.mrt]);
    expect(res.results.single.source, FareSource.official);
    // Taipei City Hall has no HSR or TRA station: that isn't "not saved".
    expect(res.unservedModes, [TransportMode.hsr, TransportMode.tra]);
    expect(res.failedModes, isEmpty);

    final banqiao = await s.search(
        query: _q('Taipei', 'Banqiao',
            [TransportMode.hsr, TransportMode.tra, TransportMode.mrt]),
        offline: true,
        dataMode: DataMode.api);
    expect(banqiao.results.map((r) => r.mode), [TransportMode.mrt]);
    expect(banqiao.failedModes, [TransportMode.hsr, TransportMode.tra]);
    expect(banqiao.unservedModes, isEmpty);
    // Reading offline saves nothing, so a later search isn't cut short.
    expect((await s.getCacheStats(userId: 'u1')).cachedQueries, 0);
  });

  test('offline: saved fares and the metro fare come in the order asked for',
      () async {
    final q = _q('Taipei', 'Banqiao', [TransportMode.mrt, TransportMode.tra]);
    await _service(client: _traBanqiao)
        .search(query: q, offline: false, dataMode: DataMode.api);
    final res = await _service(client: _offline)
        .search(query: q, offline: true, dataMode: DataMode.api);
    expect(res.results.map((r) => (r.mode, r.source)), [
      (TransportMode.mrt, FareSource.official),
      (TransportMode.tra, FareSource.cache),
    ]);
    expect(res.failedModes, isEmpty);
  });

  test('API mode: one mode that fails does not take the others with it',
      () async {
    // TRA answers, HSR gets an error.
    final s = _service(client: _traOk);
    final q = _q('Taipei', 'Kaohsiung',
        [TransportMode.hsr, TransportMode.tra, TransportMode.bus]);
    final res =
        await s.search(query: q, offline: false, dataMode: DataMode.api);
    expect(res.results.map((r) => r.mode), [TransportMode.tra, TransportMode.bus]);
    expect(res.results.first.source, FareSource.live);
    expect(res.failedModes, [TransportMode.hsr]);
    expect(res.unservedModes, isEmpty);
    expect(res.usedCache, isFalse);
  });

  test('API mode: a mode that fails uses its own saved fare, still kept',
      () async {
    final q = _q('Taipei', 'Kaohsiung', [TransportMode.tra, TransportMode.bus]);
    final first = await _service(client: _traOk)
        .search(query: q, offline: false, dataMode: DataMode.api);

    // Twice: the first failure must not drop the saved fare.
    for (var i = 0; i < 2; i++) {
      final res = await _service(client: _offline)
          .search(query: q, offline: false, dataMode: DataMode.api);
      expect(res.results.map((r) => (r.mode, r.source)), [
        (TransportMode.tra, FareSource.cache),
        (TransportMode.bus, FareSource.mock),
      ]);
      expect(res.results.first.fares.adult, 994);
      expect(res.results.first.fetchedAt, first.results.first.fetchedAt);
      expect(res.failedModes, isEmpty);
      expect(res.warningCode, FareService.warningShowingCached);
    }
  });

  test('API mode: a made-up HSR or TRA fare never stands in for a failed one',
      () async {
    final s = _service(client: _offline);
    final q = _q('Taipei', 'Kaohsiung', [TransportMode.tra, TransportMode.bus]);
    await s.search(query: q, offline: false, dataMode: DataMode.mock);
    final res =
        await s.search(query: q, offline: false, dataMode: DataMode.api);
    expect(res.results.map((r) => r.mode), [TransportMode.bus]);
    expect(res.failedModes, [TransportMode.tra]);
  });

  test('API mode: the modes are fetched at the same time', () async {
    final started = <String>[];
    final gate = Completer<void>();
    final s = _service(client: MockClient((req) async {
      started.add(req.url.path.split('/v2/').last);
      await gate.future;
      return http.Response('nope', 502);
    }));
    final search = s.search(
        query: _q('Taipei', 'Kaohsiung', [TransportMode.hsr, TransportMode.tra]),
        offline: false,
        dataMode: DataMode.api);
    final failed = expectLater(search, throwsA(anything));
    for (var i = 0; i < 100 && started.length < 3; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
    }
    expect(started, unorderedEquals(
        ['Rail/THSR/ODFare', 'Rail/THSR/GeneralTimetable', 'Rail/TRA/ODFare']));
    gate.complete();
    await failed;
  });

  test('bus: a long trip is priced and timed like a coach', () async {
    final s = _service();
    Future<FareResult> bus(String a, String b) async => (await s.search(
            query: _q(a, b, [TransportMode.bus]),
            offline: false,
            dataMode: DataMode.mock))
        .results
        .single;

    // Coaches list about NT$300 to Taichung and NT$625 to Kaohsiung.
    final taichung = await bus('Taipei', 'Taichung');
    expect(taichung.fares.adult, inInclusiveRange(250, 350));
    expect(taichung.durationMinutes, inInclusiveRange(120, 200));
    final kaohsiung = await bus('Taipei', 'Kaohsiung');
    expect(kaohsiung.fares.adult, inInclusiveRange(550, 700));
    expect(kaohsiung.durationMinutes, inInclusiveRange(270, 360));
    // A city bus stays a city bus.
    expect((await bus('trtc:r02', 'trtc:bl18')).fares.adult, lessThan(20));
  });

  test('YouBike: NT\$10 per started half hour, no concession prices', () async {
    final s = _service();
    final r = (await s.search(
            query: _q('Taipei', 'Banqiao', [TransportMode.youBike]),
            offline: false,
            dataMode: DataMode.mock))
        .results
        .single;
    // 8 to 12 km at 14 km/h is 34 to 51 minutes: two half hours.
    expect(r.distanceKm, inInclusiveRange(8, 13));
    expect(r.fares.adult, 20);
    expect(r.fares.student, isNull);
    expect(r.fares.child, isNull);
    expect(r.fares.senior, isNull);
  });

  test('API mode: nobody rides a YouBike from Taipei to Kaohsiung', () async {
    final res = await _service(client: _traOk).search(
        query: _q('Taipei', 'Kaohsiung',
            [TransportMode.tra, TransportMode.youBike]),
        offline: false,
        dataMode: DataMode.api);
    expect(res.results.map((r) => r.mode), [TransportMode.tra]);
    expect(res.unservedModes, [TransportMode.youBike]);
  });

  test('API mode: a trip on two companies\' metros is not called unserved',
      () async {
    final res = await _service(client: _traOk).search(
        query: _q('trtc:r02', 'ntmc:y12', [TransportMode.mrt]),
        offline: false,
        dataMode: DataMode.api);
    expect(res.results, isEmpty);
    expect(res.splitFareModes, [TransportMode.mrt]);
    expect(res.unservedModes, isEmpty);
  });

  test('a fare saved by the old version still opens, student guess included',
      () {
    final old = FareResult.fromJson({
      'id': 'api_hsr_1000_1070',
      'userId': 'u1',
      'queryKey': 'k',
      'mode': 'hsr',
      'distanceKm': 340,
      'durationMin': 94,
      'transferSummary': 'transfer_direct',
      'fares': {
        'adult': 1490,
        'student': 1267,
        'child': 745,
        'senior': 745,
        'studentEstimated': true
      },
      'source': 'cache',
      'created_at': '2026-12-01T10:00:00.000',
      'updated_at': '2026-12-01T10:00:00.000',
    })!;
    expect(old.fares.student, 1267);
    expect(old.fares.studentEstimated, isTrue);
    expect(old.notes, isEmpty);
  });

  test('cache keeps at most 100 queries (LRU)', () async {
    final s = _service();
    final cities = [
      'Keelung',
      'Taipei',
      'New Taipei',
      'Banqiao',
      'Taoyuan',
      'Hsinchu',
      'Miaoli',
      'Taichung',
      'Changhua',
      'Yunlin',
      'Chiayi',
      'Tainan',
      'Kaohsiung'
    ];
    var n = 0;
    for (final a in cities) {
      for (final b in cities) {
        if (a == b) continue;
        await s.search(
            query: _q(a, b, [TransportMode.bus]),
            offline: false,
            dataMode: DataMode.mock);
        n++;
      }
    }
    expect(n, greaterThan(100));
    final stats = await s.getCacheStats(userId: 'u1');
    expect(stats.cachedQueries, 100);
  });

  test('clearCache only removes the given user', () async {
    final s = _service();
    await s.search(
        query: _q('Taipei', 'Tainan', [TransportMode.bus], userId: 'u1'),
        offline: false,
        dataMode: DataMode.mock);
    await s.search(
        query: _q('Taipei', 'Tainan', [TransportMode.bus], userId: 'u2'),
        offline: false,
        dataMode: DataMode.mock);

    await s.clearCache(userId: 'u1');
    expect((await s.getCacheStats(userId: 'u1')).cachedQueries, 0);
    expect((await s.getCacheStats(userId: 'u2')).cachedQueries, 1);
  });

  test('searching as one user keeps the other user\'s saved fares', () async {
    final s = _service();
    for (final u in ['u1', 'u2']) {
      await s.search(
          query: _q('Taipei', 'Tainan', [TransportMode.bus], userId: u),
          offline: false,
          dataMode: DataMode.mock);
    }
    expect((await s.getCacheStats(userId: 'u1')).cachedQueries, 1);
    expect((await s.getCacheStats(userId: 'u2')).cachedQueries, 1);
  });

  test('saved made-up fares stay marked as mock, live ones are not', () async {
    final s = _service(client: _traOk);
    final q = _q('Taipei', 'Kaohsiung', [TransportMode.tra, TransportMode.bus]);
    await s.search(query: q, offline: false, dataMode: DataMode.api);
    final saved =
        await s.search(query: q, offline: true, dataMode: DataMode.api);

    FareResult of(TransportMode m) =>
        saved.results.firstWhere((r) => r.mode == m);
    expect(of(TransportMode.bus).source, FareSource.cache);
    expect(of(TransportMode.bus).isMock, isTrue);
    expect(of(TransportMode.tra).isMock, isFalse);
  });

  test('a new search replaces every saved fare for that query', () async {
    // Mock mode makes up an HSR fare for Keelung, which has no HSR. Once API
    // mode has said "not served", offline mode must not bring it back.
    final s = _service(client: _traOk);
    final q =
        _q('Keelung', 'Kaohsiung', [TransportMode.hsr, TransportMode.tra]);
    await s.search(query: q, offline: false, dataMode: DataMode.mock);
    await s.search(query: q, offline: false, dataMode: DataMode.api);
    final saved =
        await s.search(query: q, offline: true, dataMode: DataMode.api);
    expect(saved.results.map((r) => r.mode), [TransportMode.tra]);
  });

  test('looking at a saved fare does not change when it was fetched', () async {
    final s = _service();
    final q = _q('Taipei', 'Tainan', [TransportMode.bus]);
    final first =
        await s.search(query: q, offline: false, dataMode: DataMode.mock);
    for (var i = 0; i < 3; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
      final saved =
          await s.search(query: q, offline: true, dataMode: DataMode.mock);
      expect(saved.results.single.fetchedAt, first.results.single.fetchedAt);
    }
  });
}
