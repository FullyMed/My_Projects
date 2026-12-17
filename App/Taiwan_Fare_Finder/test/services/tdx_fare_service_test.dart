import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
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

/// Serves fixtures by path and records every request. No charset header on
/// purpose: the service must decode JSON as UTF-8 regardless.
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
      return http.Response.bytes(_fixture(fixture), 200);
    });

void main() {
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
        'HSR: real adult fare, real concession for child + senior, estimated student',
        () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr,
          distanceKm: 340);

      expect(r.source, FareSource.live);
      expect(r.fares.adult, 1490);
      expect(r.fares.child, 745);
      expect(r.fares.senior, 745);
      expect(r.fares.student, 1267); // 85% estimate
      expect(r.fares.studentEstimated, isTrue);
    });

    test('HSR: duration is the fastest southbound train, northbound ignored',
        () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr,
          distanceKm: 340);
      expect(r.durationMinutes, 94);
    });

    test('TRA: adult/child from 成自/孩自, senior from 愛孩自', () async {
      final r = await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra,
          distanceKm: 340);

      expect(r.source, FareSource.live);
      expect(r.fares.adult, 994);
      expect(r.fares.child, 497);
      expect(r.fares.senior, 497);
      expect(r.fares.studentEstimated, isTrue);
    });

    test('proxy mode sends no Authorization header and uses the proxy base',
        () async {
      await service.fetch(
          query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra,
          distanceKm: 340);

      expect(seen, isNotEmpty);
      for (final req in seen) {
        expect(req.url.toString(), startsWith(_proxy));
        expect(req.headers.containsKey('Authorization'), isFalse);
      }
    });

    test('New Taipei resolves to Banqiao for HSR and TRA', () async {
      final hsr = await service.fetch(
          query: _query('New Taipei', 'Kaohsiung', TransportMode.hsr),
          mode: TransportMode.hsr,
          distanceKm: 335);
      final tra = await service.fetch(
          query: _query('New Taipei', 'Kaohsiung', TransportMode.tra),
          mode: TransportMode.tra,
          distanceKm: 335);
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
              mode: mode,
              distanceKm: 340);
        }
      }
      expect(seen.map((r) => r.url.path.split('/v2/').last).toList()..sort(), [
        'Rail/THSR/GeneralTimetable',
        'Rail/THSR/ODFare',
        'Rail/TRA/ODFare',
      ]);
    });

    test('two searches at once share one download', () async {
      await Future.wait([
        for (var i = 0; i < 2; i++)
          service.fetch(
              query: _query('Taipei', 'Kaohsiung', TransportMode.tra),
              mode: TransportMode.tra,
              distanceKm: 340)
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
          mode: TransportMode.tra,
          distanceKm: 340);
      await expectLater(run(), throwsA(isA<Exception>()));
      expect((await run()).fares.adult, 994);
    });

    test('New Taipei and Banqiao share a station: not served, no request',
        () async {
      for (final mode in [TransportMode.hsr, TransportMode.tra]) {
        await expectLater(
          service.fetch(
              query: _query('New Taipei', 'Banqiao', mode),
              mode: mode,
              distanceKm: 3),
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
                mode: TransportMode.tra,
                distanceKm: 340)
            .timeout(const Duration(seconds: 2),
                onTimeout: () => fail('still waiting')),
        throwsA(isA<TimeoutException>()),
      );
    });

    test('Keelung has no HSR: RouteNotServedException, no request sent',
        () async {
      await expectLater(
        service.fetch(
            query: _query('Keelung', 'Taipei', TransportMode.hsr),
            mode: TransportMode.hsr,
            distanceKm: 20),
        throwsA(isA<RouteNotServedException>()
            .having((e) => e.mode, 'mode', TransportMode.hsr)),
      );
      expect(seen, isEmpty);
    });

    test('non-HSR/TRA modes are rejected', () {
      expect(
          () => service.fetch(
              query: _query('Taipei', 'Taichung', TransportMode.bus),
              mode: TransportMode.bus,
              distanceKm: 150),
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
            mode: TransportMode.tra,
            distanceKm: 340),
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
            mode: TransportMode.tra,
            distanceKm: 340),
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
          mode: TransportMode.tra,
          distanceKm: 340),
      throwsA(isA<StateError>()),
    );
    expect(seen, isEmpty);
  });
}
