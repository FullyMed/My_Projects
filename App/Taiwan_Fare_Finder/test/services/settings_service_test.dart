import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/config/app_config.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/services/local_storage_service.dart';
import 'package:taiwan_fare_finder/services/settings_service.dart';

SettingsService _service({required bool liveFares}) => SettingsService(
    storage: const LocalStorageService(), liveFaresAvailable: liveFares);

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('a new install starts in API mode when the build can reach TDX',
      () async {
    final service = _service(liveFares: true);
    expect((await service.load(userId: 'u1')).dataMode, DataMode.api);
    // Saved, so it stays the same on the next start.
    expect((await service.load(userId: 'u1')).dataMode, DataMode.api);
  });

  test('a new install starts in Mock mode when the build has no fare source',
      () async {
    final settings = await _service(liveFares: false).load(userId: 'u1');
    expect(settings.dataMode, DataMode.mock);
  });

  test('a saved Mock choice survives an update', () async {
    final old = _service(liveFares: false);
    await old.save(await old.load(userId: 'u1'));

    final settings = await _service(liveFares: true).load(userId: 'u1');
    expect(settings.dataMode, DataMode.mock);
  });

  test('the controller uses the same default before settings have loaded', () {
    for (final live in [true, false]) {
      final controller =
          SettingsController(settingsService: _service(liveFares: live));
      expect(controller.dataMode, live ? DataMode.api : DataMode.mock);
    }
  });

  test('a tap before the user is known does not reset saved settings', () async {
    final service = _service(liveFares: true);
    await service.save((await service.load(userId: 'u1'))
        .copyWith(localeTag: 'id', offlineMode: true));

    final controller = SettingsController(settingsService: service);
    await controller.setThemeMode(ThemeMode.dark);
    await controller.setLocaleTag('zh_Hant');
    await controller.setOfflineMode(false);
    await controller.setDataMode(DataMode.mock);
    await controller.bindUser('u1');

    expect(controller.settings!.localeTag, 'id');
    expect(controller.offlineMode, isTrue);
    expect(controller.dataMode, DataMode.api);
  });

  test('a web build needs the proxy; other builds can use credentials', () {
    bool can({bool proxy = false, bool credentials = false, bool web = false}) =>
        AppConfig.canReachTdx(
            hasProxy: proxy, hasDirectCredentials: credentials, isWeb: web);

    expect(can(proxy: true, web: true), isTrue);
    expect(can(proxy: true), isTrue);
    expect(can(credentials: true), isTrue);
    expect(can(credentials: true, web: true), isFalse);
    expect(can(), isFalse);
  });
}
