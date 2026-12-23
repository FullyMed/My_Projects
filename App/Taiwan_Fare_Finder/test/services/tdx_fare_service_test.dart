import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/route_exceptions.dart';
import 'package:taiwan_fare_finder/services/tdx_auth_service.dart';
import 'package:taiwan_fare_finder/services/tdx_fare_service.dart';

// Fixtures are rows from real TDX responses captured through the proxy: the
// fare tables on 2026-12-17 (a few station pairs, the tested one never first)
// and, on 2026-10-01, three THSR timetable rows:
// the fastest and slowest southbound Taipei→Zuoying trains plus one
// northbound train that must be ignored).
List<int> _fixture(String name) =>
    File('test/fixtures/$name').readAsBytesSync();

const _proxy = 'https://proxy.example/api/basic/v2';

RouteQuery _query(String origin, String destination, TransportMode mode) {
  final now = DateTime(2026, 10, 1);
  return RouteQuery(
      id: 'q',
      userId: 'u',
      origin: origin,
      destination: destination,
      modes: [mode],
      createdAt: now,
      updatedAt: now);
}

/// Serves fixtures by path and records every request. Like TDX, it applies the
/// origin filter. No charset header on purpose: the service must decode JSON as
/// UTF-8 regardless.
MockClient _tdxMock(List<http.Request> seen) => MockClient((req) async {
      seen.add(req);
      final path = req.url.path;
      final fixture = switch (path) {
        _ when path.endsWith('/Rail/THSR/ODFare') =>
          'thsr_odfare_table.json',
        _ when path.endsWith('/Rail/THSR/GeneralTimetable') =>
          'thsr_timetable_sample.json',
        _ when path.endsWith('/Rail/TRA/ODFare') => 'tra_odfare_table.json',
        _ => null,
      };
      if (fixture == null) return http.Response('not found', 404);
      final origin = RegExp(r"^OriginStationID eq '(\d{4})'$")
          .firstMatch(req.url.queryParameters['\$filter'] ?? '')
          ?.group(1);
      if (origin == null) return http.Response.bytes(_fixture(fixture), 200);
      final rows = (jsonDecode(utf8.decode(_fixture(fixture))) as List)
          .where((r) => (r as Map)['OriginStationID'] == origin)
          .toList();
      return http.Response.bytes(utf8.encode(jsonEncode(rows)), 200);
    });

void main() {
  // The TRA distances and travel times are assets.
  TestWidgetsFlutterBinding.ensureInitialized();

  group('TdxFareService (proxy mode)', () {
    late List<http.Request> seen;
    late TdxFareService service;

    setUp(() {
      seen = [];
      service = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: _tdxMock(seen));
    });

    test(
        'HSR: real adult fare, real concession for child + senior, no student guess',
        () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr);

      expect(r.source, FareSource.live);
      expect(r.fares.adult, 1490);
      expect(r.fares.child, 745);
      expect(r.fares.senior, 745);
      expect(r.fares.student, isNull);
      expect(r.notes, [FareNote.discountsVary]);
      expect(r.distanceKm, inInclusiveRange(310, 345)); // 339 km of track
    });

    test('HSR: duration is the fastest southbound train, northbound ignored',
        () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr);
      expect(r.durationMinutes, 94);
    });

    test('TRA: adult/child from 成自/孩自, senior from 愛孩自', () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra);

      expect(r.source, FareSource.live);
      expect(r.fares.adult, 994);
      expect(r.fares.child, 497);
      expect(r.fares.senior, 497);
      expect(r.fares.student, isNull);
      expect(r.notes, [
        const FareNote(FareNote.localPriceKey, 640),
        FareNote.discountsVary,
      ]);
      expect(r.transferSummary, 'transfer_direct');
      expect(r.distanceKm, 371);
    });

    Future<FareResult> tra(String from, String to) => service.fetch(
        query: _query(from, to, TransportMode.tra), mode: TransportMode.tra);

    test('TRA: a new place, with the time of the fastest real train', () async {
      final r = await tra('Taipei', 'tra:7000'); // Hualien
      expect(r.fares.adult, 583);
      expect(r.distanceKm, 194);
      expect(r.durationMinutes, 128);
    });

    test('TRA: no train runs the whole way to a small station', () async {
      final r = await tra('Taipei', 'tra:2120'); // Dashan, local trains only
      expect(r.fares.adult, 220); // 成復, not the 341 of an express
      expect(r.fares.child, 110);
      expect(r.fares.senior, 110);
      expect(r.notes, [FareNote.localWithChange, FareNote.discountsVary]);
      expect(r.transferSummary, 'transfer_needed');
    });

    test('TRA: the local price when only local trains run straight through',
        () async {
      // Express trains stop at both, but none runs from one to the other.
      final table = jsonEncode([
        {
          'OriginStationID': '0900',
          'DestinationStationID': '1010',
          'Fares': [
            {'TicketType': '成自', 'Price': 64},
            {'TicketType': '成復', 'Price': 41},
            {'TicketType': '孩復', 'Price': 0},
          ],
        }
      ]);
      final keelung = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient(
              (_) async => http.Response.bytes(utf8.encode(table), 200)));
      final r = await keelung.fetch(
          query: _query('Keelung', 'tra:1010', TransportMode.tra),
          mode: TransportMode.tra);
      expect(r.fares.adult, 41);
      expect(r.fares.child, isNull, reason: 'TDX writes 0 for "not sold"');
      expect(r.notes.first, FareNote.localOnly);
      expect(r.transferSummary, 'transfer_direct');
      expect(r.durationMinutes, 48);
    });

    test('TRA: each starting station is its own request, then remembered',
        () async {
      await tra('Taipei', 'tra:7000');
      await tra('tra:7000', 'tra:6000');
      await tra('Taipei', 'Kaohsiung');
      expect(seen.map((r) => r.url.queryParameters['\$filter']),
          ["OriginStationID eq '1000'", "OriginStationID eq '7000'"]);
    });

    test('proxy mode sends no Authorization header and uses the proxy base',
        () async {
      await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra);

      expect(seen, isNotEmpty);
      for (final req in seen) {
        expect(req.url.toString(), startsWith(_proxy));
        expect(req.headers.containsKey('Authorization'), isFalse);
      }
    });

    test('New Taipei resolves to Banqiao for HSR and TRA', () async {
      final hsr = await service.fetch(
          query: _query('New Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr);
      final tra = await service.fetch(
          query: _query('New Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra);
      expect(hsr.id, 'api_hsr_1010_1070');
      expect(tra.id, 'api_tra_1020_4400');
    });

    // TDX allows about 5 calls a minute per key, shared by every user, so the
    // app downloads each table once and answers every route from it.
    test('any number of routes needs one request per table', () async {
      for (final origin in ['Taipei', 'New Taipei', 'Taipei']) {
        for (final mode in [TransportMode.hsr, TransportMode.tra]) {
          await service.fetch(
              query: _query(origin, 'Kaohsiung', mode),
              mode: mode);
        }
      }
      expect(seen.map((r) => r.url.path.split('/v2/').last).toList()..sort(), [
        'Rail/THSR/GeneralTimetable',
        'Rail/THSR/ODFare',
        // One per starting station.
        'Rail/TRA/ODFare',
        'Rail/TRA/ODFare',
      ]);
    });

    test("a fare is as old as the proxy's copy of it", () async {
      final tdx = _tdxMock(seen);
      final service = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient((req) async {
            final resp = await tdx.get(req.url);
            return http.Response.bytes(resp.bodyBytes, 200,
                headers: {'age': '${const Duration(days: 5).inSeconds}'});
          }));
      final query = _query('Taipei', 'Kaohsiung', TransportMode.hsr);
      final r = await service.fetch(query: query, mode: TransportMode.hsr);
      expect(DateTime.now().difference(r.createdAt).inDays, 5);

      // It was downloaded just now, so it isn't downloaded again.
      final calls = seen.length;
      await service.fetch(query: query, mode: TransportMode.hsr);
      expect(seen.length, calls);
    });

    test('two searches at once share one download', () async {
      await Future.wait([
        for (var i = 0; i < 2; i++)
          service.fetch(
              query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
              mode: TransportMode.tra)
      ]);
      expect(seen, hasLength(1));
    });

    test('a failed download is not remembered', () async {
      var calls = 0;
      final flaky = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient((_) async => ++calls == 1
              ? http.Response('{"error":"tdx_error"}', 502)
              : http.Response.bytes(_fixture('tra_odfare_table.json'), 200)));
      Future<FareResult> run() => flaky.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra);
      await expectLater(run(), throwsA(isA<Exception>()));
      expect((await run()).fares.adult, 994);
    });

    test('New Taipei and Banqiao share a station: not served, no request',
        () async {
      for (final mode in [TransportMode.hsr, TransportMode.tra]) {
        await expectLater(
          service.fetch(
              query: _query('New Taipei', 'Banqiao', mode),
              mode: mode),
          throwsA(isA<RouteNotServedException>()),
        );
      }
      expect(seen, isEmpty);
    });

    test('a connection that never answers times out', () async {
      final stuck = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          requestTimeout: const Duration(milliseconds: 20),
          client: MockClient((_) => Completer<http.Response>().future));
      await expectLater(
        stuck
            .fetch(
                query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
                mode: TransportMode.tra)
            .timeout(const Duration(seconds: 2),
                onTimeout: () => fail('still waiting')),
        throwsA(isA<TimeoutException>()),
      );
    });

    test('HSR: a slow timetable costs a short wait, not the fare', () async {
      final tdx = _tdxMock(seen);
      final slow = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          timetableGrace: const Duration(milliseconds: 20),
          client: MockClient((req) async {
            if (req.url.path.endsWith('GeneralTimetable')) {
              return Completer<http.Response>().future;
            }
            final resp = await tdx.get(req.url);
            return http.Response.bytes(resp.bodyBytes, 200);
          }));
      final r = await slow
          .fetch(
              query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
              mode: TransportMode.hsr)
          .timeout(const Duration(seconds: 2),
              onTimeout: () => fail('still waiting for the timetable'));
      expect(r.fares.adult, 1490);
      expect(r.durationMinutes, inInclusiveRange(90, 120)); // estimate
    });

    test('HSR: when both tables fail, only one error comes out', () async {
      final failing = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient((_) async => http.Response('{}', 502)));
      await expectLater(
          failing.fetch(
              query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
              mode: TransportMode.hsr),
          throwsA(isA<Exception>()));
      // An unhandled timetable error would fail the test here.
      await Future<void>.delayed(const Duration(milliseconds: 20));
    });

    test('Keelung has no HSR: RouteNotServedException, no request sent',
        () async {
      await expectLater(
        service.fetch(
            query: _query('Keelung', 'Taipei', TransportMode.hsr),
            mode: TransportMode.hsr),
        throwsA(isA<RouteNotServedException>()
            .having((e) => e.mode, 'mode', TransportMode.hsr)),
      );
      expect(seen, isEmpty);
    });

    test('non-HSR/TRA modes are rejected', () {
      expect(
          () => service.fetch(
              query: _query('Taipei', 'Taichung', TransportMode.bus),
              mode: TransportMode.bus),
          throwsArgumentError);
    });

    test('HTTP error surfaces as an exception (caller falls back to cache)',
        () async {
      final failing = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient(
              (_) async => http.Response('{"error":"tdx_error"}', 502)));
      await expectLater(
        failing.fetch(
            query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
            mode: TransportMode.tra),
        throwsA(isA<Exception>()),
      );
    });

    test('malformed JSON surfaces as an exception', () async {
      final bad = TdxFareService(
          authService: TdxAuthService(),
          proxyBaseUrl: _proxy,
          client: MockClient((_) async => http.Response('<html>', 200)));
      await expectLater(
        bad.fetch(
            query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
            mode: TransportMode.tra),
        throwsA(isA<Exception>()),
      );
    });
  });

  test('direct mode without credentials fails instead of calling TDX',
      () async {
    final seen = <http.Request>[];
    final direct =
        TdxFareService(authService: TdxAuthService(), client: _tdxMock(seen));
    await expectLater(
      direct.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra),
      throwsA(isA<StateError>()),
    );
    expect(seen, isEmpty);
  });
}
