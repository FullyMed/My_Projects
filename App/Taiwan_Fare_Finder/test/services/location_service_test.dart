import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';

String? _first(String query) {
  final found = LocationService.filter(query);
  return found.isEmpty ? null : found.first.queryToken;
}

void main() {
  test('臺 and 台 both find the same places', () {
    for (final name in ['北', '中', '南']) {
      final usual = LocationService.filter('台$name').map((l) => l.id).toList();
      expect(usual, isNotEmpty);
      expect(LocationService.filter('臺$name').map((l) => l.id), usual);
      expect(LocationService.findByAnyName('臺$name')?.id, usual.first);
    }
  });

  test('routes saved before the station list grew still open', () {
    const ids = {
      'Taipei': 'city_taipei',
      'New Taipei': 'city_new_taipei',
      'Banqiao': 'city_banqiao',
      'Taoyuan': 'city_taoyuan',
      'Hsinchu': 'city_hsinchu',
      'Miaoli': 'city_miaoli',
      'Taichung': 'city_taichung',
      'Changhua': 'city_changhua',
      'Yunlin': 'city_yunlin',
      'Chiayi': 'city_chiayi',
      'Tainan': 'city_tainan',
      'Kaohsiung': 'city_kaohsiung',
      'Keelung': 'city_keelung',
    };
    ids.forEach((token, id) {
      final l = LocationService.findByAnyName(token);
      expect(l?.id, id);
      expect(l?.queryToken, token);
    });
  });

  test('every place can be found again from what a saved route stores', () {
    for (final l in places) {
      expect(LocationService.findByAnyName(l.queryToken), same(l));
      // If two stations are merged later, the code they were saved under must
      // still lead to a place that has it.
      for (final code in l.codes) {
        expect(LocationService.findByAnyName(code)?.codes, contains(code));
      }
    }
  });

  test('a station code leads to the station, not to the city around it', () {
    String? id(String code) => LocationService.findByAnyName(code)?.id;
    expect(id('THSR:1070'), 'tra_4340');
    expect(id('TRA:3470'), 'tra_3470');
    expect(id('TRA:1020'), 'city_banqiao');
    expect(id('trtc:bl12'), 'city_taipei');
  });

  test('names are unique in each language, and every city is in the order', () {
    for (final locale in const [Locale('en'), Locale('zh'), Locale('id')]) {
      final names = places.map((l) => l.nameForLocale(locale)).toList();
      expect(names.toSet().length, names.length);
    }
    expect(places.map((l) => l.cityEn).toSet(), cityOrder.toSet());
  });

  test('search: the best match comes first', () {
    expect(_first('Taipei'), 'Taipei');
    expect(_first('hualien'), 'tra:7000');
    expect(_first('花蓮'), 'tra:7000');
    expect(_first("Su'ao"), 'tra:7120');
    expect(_first('suao'), 'tra:7120');
    expect(_first('斗六'), 'tra:3470');
    expect(_first('南港'), 'tra:0980');
    expect(_first('airport terminal 1'), 'tymc:a12');
  });

  test('search: station names people read on signs', () {
    expect(_first('台北車站'), 'Taipei');
    expect(_first('Taipei Main Station'), 'Taipei');
    expect(_first('花蓮站'), 'tra:7000');
    expect(_first('高鐵左營'), 'tra:4340');
    expect(_first('taipei 101'), 'trtc:r03');
  });

  test('search: a city name also finds the stations in it', () {
    final found = LocationService.filter('Yilan').map((l) => l.queryToken);
    expect(found.first, 'tra:7190');
    expect(found, contains('tra:7160')); // Luodong
  });

  test('search: nothing but spaces or symbols finds nothing', () {
    expect(LocationService.filter('  '), isEmpty);
    expect(LocationService.filter("'-"), isEmpty);
    expect(LocationService.findByAnyName(' '), isNull);
    expect(LocationService.findByAnyName('Atlantis'), isNull);
  });

  test('two stations with the same name can be told apart', () {
    const en = Locale('en');
    expect(LocationService.displayName('tra:1100', en), 'Zhongli (Taoyuan)');
    expect(LocationService.displayName('tra:7170', en), 'Zhongli (Yilan)');
    expect(LocationService.displayName('trtc:bl18', const Locale('zh')),
        '市政府（台北）');
    expect(LocationService.displayName('tmrt:g9', const Locale('zh')),
        '市政府（台中）');
  });

  test('browse: cities run north to south, the city itself comes first', () {
    final groups = LocationService.groupByCityEn(places);
    expect(groups.keys.toList(), cityOrder);
    for (final city in ['Taipei', 'Taichung', 'Kaohsiung']) {
      expect(groups[city]!.first.queryToken, city);
    }
  });

  test('modes at a place come from its station codes', () {
    Location at(String token) => LocationService.findByAnyName(token)!;
    expect(at('Keelung').stationId('THSR'), isNull);
    expect(at('Taipei').stationId('THSR'), '1000');
    expect(at('Taipei').metroStations.toList(),
        [('TRTC', 'BL12'), ('TRTC', 'R10'), ('TYMC', 'A1')]);
    expect(at('tra:7000').metroStations, isEmpty);
  });

  test('distance between two places is close to the real one', () {
    int km(String a, String b) => LocationService.roadKm(a, b);
    expect(km('Taipei', 'Kaohsiung'), inInclusiveRange(330, 400));
    expect(km('trtc:r02', 'trtc:bl18'), inInclusiveRange(1, 4));
    expect(km('Taipei', 'Taipei'), 1);
    expect(km('Atlantis', 'Taipei'), 1);
  });
}
