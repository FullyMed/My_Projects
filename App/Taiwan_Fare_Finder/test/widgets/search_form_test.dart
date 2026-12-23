import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/main.dart';
import 'package:taiwan_fare_finder/ui/location_field.dart';
import 'package:taiwan_fare_finder/ui/location_picker_sheet.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.

void main() {
  testWidgets('swap moves a single place, and a full saved list says so',
      (tester) async {
    final en = jsonDecode(File('lib/l10n/app_en.arb').readAsStringSync())
        as Map<String, dynamic>;
    const ts = '2026-10-22T09:00:00.000';
    PackageInfo.setMockInitialValues(
        appName: 'Taiwan Fare Finder',
        packageName: 'com.felix.taiwanfarefinder',
        version: '1.0.0',
        buildNumber: '1',
        buildSignature: '');
    SharedPreferences.setMockInitialValues({
      'tff_user': jsonEncode({'id': 'u1', 'displayName': 'Local User', 'created_at': ts, 'updated_at': ts}),
      'tff_favorites': jsonEncode([
        for (var i = 0; i < 100; i++)
          {'id': 'f$i', 'userId': 'u1', 'label': '', 'origin': 'Taipei', 'destination': 'Place $i', 'modes': ['bus'], 'created_at': ts, 'updated_at': ts},
      ]),
    });
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();

    Future<void> pick(int field, String name) async {
      await tester.tap(find.byType(LocationField).at(field));
      await tester.pumpAndSettle();
      await tester.tap(find
          .descendant(
              of: find.byType(LocationPickerSheet), matching: find.text(name))
          .first);
      await tester.pumpAndSettle();
    }

    String? place(int field) =>
        tester.widget<LocationField>(find.byType(LocationField).at(field)).value?.nameEn;

    for (final tab in ['tabSearch', 'tabCompare']) {
      await tester.tap(find.text(en[tab] as String).last);
      await tester.pumpAndSettle();
      await pick(0, 'Taipei');
      await tester.tap(find.byTooltip(en['swap'] as String));
      await tester.pumpAndSettle();
      expect((place(0), place(1)), (null, 'Taipei'), reason: tab);
    }

    // The 101st saved route: nothing was saved and nothing said so.
    await tester.tap(find.text(en['tabSearch'] as String).last);
    await tester.pumpAndSettle();
    await pick(0, 'Kaohsiung');
    await tester.tap(find.widgetWithText(ElevatedButton, en['searchFares'] as String));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip(en['favorite'] as String));
    await tester.pumpAndSettle();
    expect(find.text((en['favoritesFull'] as String).replaceAll('{count}', '100')),
        findsOneWidget);
    expect(find.byTooltip(en['favorite'] as String), findsOneWidget);
  });
}
