import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/main.dart';
import 'package:taiwan_fare_finder/nav.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.
//
// Metro fares ship with the app, so in API mode they need no network. Run at
// 375 dp with 200% text in Indonesian, the tightest layout the app has.

Map<String, dynamic> _arb(String tag) =>
    jsonDecode(File('lib/l10n/app_$tag.arb').readAsStringSync())
        as Map<String, dynamic>;

void main() {
  final id = _arb('id');
  const ts = '2026-12-17T09:00:00.000';

  Map<String, dynamic> history(String hid, String to, List<String> modes) => {
        'id': hid,
        'userId': 'u1',
        'origin': 'trtc:bl18', // Taipei City Hall
        'destination': to,
        'modes': modes,
        'ranAt': ts,
        'created_at': ts,
        'updated_at': ts,
      };

  setUp(() {
    PackageInfo.setMockInitialValues(
        appName: 'Taiwan Fare Finder',
        packageName: 'com.felix.taiwanfarefinder',
        version: '1.0.0',
        buildNumber: '1',
        buildSignature: '');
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
        'themeMode': 'light',
        'localeTag': 'id',
        'offlineMode': false,
        'dataMode': 'api',
        'created_at': ts,
        'updated_at': ts
      }),
      'tff_history': jsonEncode([
        history('h1', 'trtc:r28', ['mrt']), // Tamsui, same company
        history('h2', 'tymc:a12', ['mrt']), // the airport, another company
        history('h3', 'tymc:a12', ['mrt', 'bus']),
      ]),
    });
  });

  testWidgets('metro: official price, split fare on Search and on Compare',
      (tester) async {
    tester.view.physicalSize = const Size(375, 3000);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2.0;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();

    Future<void> rerun(int index) async {
      AppRouter.router.go(AppRoutes.saved);
      await tester.pumpAndSettle();
      await tester.tap(find.text(id['history'] as String).first);
      await tester.pumpAndSettle();
      // Each re-run adds itself on top, so count from the bottom.
      await tester.tap(find.byTooltip(id['rerun'] as String).at(index));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }

    await rerun(0);
    expect(find.byType(FareResultCard), findsOneWidget);
    expect(find.text(id['sourceOfficial'] as String), findsOneWidget);
    expect(find.text(id['noteMetroTaipeiChild'] as String), findsOneWidget);
    expect(find.text('NT\$55'), findsOneWidget);

    final rows = find.byTooltip(id['rerun'] as String);
    AppRouter.router.go(AppRoutes.saved);
    await tester.pumpAndSettle();
    final added = rows.evaluate().length - 3;

    await rerun(1 + added);
    expect(find.byType(FareResultCard), findsNothing);
    expect(find.text(id['routeSplitFareTitle'] as String), findsOneWidget);

    AppRouter.router.go(AppRoutes.saved);
    await tester.pumpAndSettle();
    await rerun(rows.evaluate().length - 1);
    expect(find.byType(FareResultCard), findsOneWidget, reason: 'the bus');
    expect(find.text(id['routeSplitFareList'] as String), findsOneWidget);

    AppRouter.router.go(AppRoutes.settings);
    await tester.pumpAndSettle();
    expect(find.text(id['aboutTdxCredit'] as String), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
