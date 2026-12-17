import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/metro_fare_service.dart';
import 'package:taiwan_fare_finder/services/route_exceptions.dart';
import 'package:taiwan_fare_finder/services/station_tables.dart';

// Runs against the fares that ship with the app, so a bad rebuild fails here.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final service = MetroFareService(StationTables());

  Future<FareResult> fare(String from, String to) {
    final now = DateTime(2026, 12, 17);
    return service.fetch(RouteQuery(
        id: 'q',
        userId: 'u',
        origin: from,
        destination: to,
        modes: const [TransportMode.mrt],
        createdAt: now,
        updatedAt: now));
  }

  test('Taipei Metro: official price, and who the child fare is for', () async {
    final r = await fare('trtc:r02', 'trtc:r01'); // Xiangshan to Guangci
    expect(r.fares.adult, 20);
    expect(r.fares.child, 8);
    expect(r.fares.senior, 8);
    expect(r.fares.student, isNull);
    expect(r.notes, [FareNote.taipeiChild, FareNote.notListed]);
    expect(r.source, FareSource.official);
    expect(r.fetchedAt, DateTime.parse(stationDataDate));
    expect(r.isMock, isFalse);
  });

  test('Airport MRT: price and real minutes', () async {
    final r = await fare('Taipei', 'tymc:a12');
    expect(r.fares.adult, 160);
    expect(r.durationMinutes, inInclusiveRange(35, 55));
    expect(r.transferSummary, 'transfer_direct');
  });

  test('Sanying line, new in TDX: every passenger type is listed', () async {
    final r = await fare('ntmc:lb01', 'ntmc:lb12'); // Dingpu to Yingtao Fude
    expect(r.fares.adult, 35);
    expect(r.fares.student, 35);
    expect(r.notes, isEmpty);
  });

  test('a place with several stations uses the cheapest, then fewest changes',
      () async {
    // Ximen (BL11, G12) to Taipei Main Station (BL12, R10).
    final r = await fare('trtc:bl11', 'Taipei');
    expect(r.id, 'metro_trtc_BL11_BL12');
    expect(r.transferSummary, 'transfer_direct');
  });

  test('two companies: no single price', () async {
    for (final (a, b) in [
      ('trtc:r02', 'ntmc:y12'), // Taipei Metro, Circular line
      ('ntmc:lb06', 'ntmc:y12'), // Sanying, Circular: one company, no price
      ('tymc:a12', 'trtc:r28'), // airport, Tamsui
    ]) {
      await expectLater(fare(a, b), throwsA(isA<SplitFareException>()),
          reason: '$a to $b');
    }
  });

  test('cities whose metros do not connect, and places without one', () async {
    for (final (a, b) in [
      ('Taipei', 'Kaohsiung'),
      ('trtc:r02', 'tmrt:g9'),
      ('Taipei', 'tra:7000'),
      ('tra:7000', 'Taipei'),
      ('Banqiao', 'New Taipei'), // the same stations
    ]) {
      await expectLater(fare(a, b), throwsA(isA<RouteNotServedException>()),
          reason: '$a to $b');
    }
  });

  test('changes of train', () {
    int trtc(String a, String b) => MetroFareService.changes('TRTC', a, b);
    expect(trtc('BL01', 'BL23'), 0);
    expect(trtc('R02', 'BL18'), 1);
    expect(trtc('BR01', 'O54'), 2);
    expect(trtc('R22', 'R22A'), 0); // the Xinbeitou shuttle itself
    expect(trtc('R22A', 'R28'), 1);
    expect(trtc('R22A', 'G03A'), 3);
    expect(trtc('O21', 'O54'), 1); // the Orange line's two branches
    expect(trtc('O12', 'O54'), 0);
    expect(MetroFareService.changes('KRTC', 'OT1', 'O1'), 0);
    expect(MetroFareService.changes('KRTC', 'RK1', 'O1'), 1);
    expect(MetroFareService.changes('NTDLRT', 'V11', 'V26'), 1);
    expect(MetroFareService.changes('NTDLRT', 'V01', 'V26'), 0);
  });

  test('every metro station has a price to some other station', () async {
    final table = await StationTables().metro();
    // System, then station ID, then the place it belongs to: TDX also prices
    // a change of platform inside one station, which nobody can search.
    final bySystem = <String, Map<String, String>>{};
    for (final l in places) {
      for (final (system, id) in l.metroStations) {
        bySystem.putIfAbsent(system, () => {}).putIfAbsent(id, () => l.id);
      }
    }
    expect(bySystem.length, 8);
    bySystem.forEach((system, ids) {
      for (final a in ids.keys) {
        final fares = [
          for (final b in ids.keys)
            if (ids[a] != ids[b]) table.find(system, a, b)
        ].nonNulls;
        expect(fares, isNotEmpty, reason: '$system $a');
        for (final f in fares) {
          expect(f.adult, inInclusiveRange(20, 160), reason: '$system $a');
          expect(f.km, greaterThan(0), reason: '$system $a');
        }
      }
    });
  });

  test('every TRA station in the list has distances', () async {
    final tra = await StationTables().tra();
    for (final l in places) {
      final id = l.stationId('TRA');
      if (id == null || id == '1000') continue;
      expect(tra.km.at('1000', id), isNotNull, reason: l.queryToken);
    }
  });
}
