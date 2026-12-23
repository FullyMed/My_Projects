import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/main.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.

void main() {
  testWidgets('a sideways phone uses the full height on Search and Compare',
      (tester) async {
    PackageInfo.setMockInitialValues(
        appName: 'Taiwan Fare Finder',
        packageName: 'com.felix.taiwanfarefinder',
        version: '1.0.0',
        buildNumber: '1',
        buildSignature: '');
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(914, 411);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();

    // Compare kept a 48 px strip empty under its columns, out of the 411 there
    // are (found on the emulator, 2026-12-23).
    for (final icon in [Icons.search_rounded, Icons.compare_arrows_rounded]) {
      await tester.tap(find.descendant(
          of: find.byType(NavigationRail), matching: find.byIcon(icon)));
      await tester.pumpAndSettle();
      final columns = find.byType(SingleChildScrollView).hitTestable();
      expect(columns, findsNWidgets(2), reason: '$icon');
      for (var i = 0; i < 2; i++) {
        final column = columns.at(i);
        final scroll = tester.state<ScrollableState>(
            find.descendant(of: column, matching: find.byType(Scrollable)).first);
        if (scroll.position.maxScrollExtent == 0) continue; // it all fits
        expect(tester.getBottomLeft(column).dy, 411, reason: '$icon, column $i');
      }
    }
  });
}
