import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/main.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/pages/compare_page.dart';
import 'package:taiwan_fare_finder/ui/tff_time_board.dart';
import 'package:taiwan_fare_finder/nav.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.

Map<String, dynamic> _arb(String tag) =>
    jsonDecode(File('lib/l10n/app_$tag.arb').readAsStringSync())
        as Map<String, dynamic>;

void main() {
  final id = _arb('id');
  const ts = '2026-10-01T09:00:00.000';

  setUp(() {
    PackageInfo.setMockInitialValues(
        appName: 'Taiwan Fare Finder',
        packageName: 'com.felix.taiwanfarefinder',
        version: '1.0.0',
        buildNumber: '1',
        buildSignature: '');
    // Indonesian has the longest labels; the test font is also wider than
    // real fonts, so this is a conservative phone-width layout check.
    SharedPreferences.setMockInitialValues({
      'tff_user': jsonEncode({
        'id': 'u1',
        'displayName': 'Local User',
        'created_at': ts,
        'updated_at': ts
      }),
      'tff_settings': jsonEncode({
        'id': 's1',
        'userId': 'u1',
        'themeMode': 'system',
        'localeTag': 'id',
        'offlineMode': false,
        'dataMode': 'mock',
        'created_at': ts,
        'updated_at': ts
      }),
    });
  });

  testWidgets('every page fits a 375 dp phone in Indonesian', (tester) async {
    tester.view.physicalSize = const Size(375, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();

    await tester.tap(find.text(id['tabCompare'] as String).last);
    await tester.pumpAndSettle();

    // A RenderFlex overflow is reported as a test exception.
    expect(tester.takeException(), isNull);
    expect(find.text(id['selectAll'] as String), findsOneWidget);

    // With results: the sort control and the board of prices and times.
    final compare = tester.element(find.byType(ComparePage)).read<CompareFareController>();
    await tester.runAsync(() => compare.search(
        origin: 'New Taipei', destination: 'Kaohsiung', modes: TransportMode.values, offline: false, dataMode: DataMode.mock));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text(id['compareSortLabel'] as String), findsOneWidget);
    expect(find.byType(TffTimeBoard), findsOneWidget);

    // Every other page at the same width.
    for (final route in [
      AppRoutes.search,
      AppRoutes.saved,
      AppRoutes.settings,
      AppRoutes.terms,
      AppRoutes.privacy,
      '/no-such-page',
    ]) {
      AppRouter.router.go(route);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: route);
    }
  });
}
