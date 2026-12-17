import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';

void main() {
  test('臺 and 台 both find the same places', () {
    for (final name in ['北', '中', '南']) {
      final usual = LocationService.filter('台$name').map((l) => l.id).toList();
      expect(usual, isNotEmpty);
      expect(LocationService.filter('臺$name').map((l) => l.id), usual);
      expect(LocationService.findByAnyName('臺$name')?.id, usual.first);
    }
  });
}
