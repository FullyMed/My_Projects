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
import 'package:taiwan_fare_finder/nav.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.

void main() {
  testWidgets('Compare shows the fares it has and names the ones it lacks',
      (tester) async {
    final en = jsonDecode(File('lib/l10n/app_en.arb').readAsStringSync())
        as Map<String, dynamic>;
    String line(String key, String modes) =>
        (en[key] as String).replaceAll('{modes}', modes);

    SharedPreferences.setMockInitialValues({});
    PackageInfo.setMockInitialValues(
        appName: 'Taiwan Fare Finder',
        packageName: 'com.felix.taiwanfarefinder',
        version: '1.0.0',
        buildNumber: '1',
        buildSignature: '');
    tester.view.physicalSize = const Size(800, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();
    AppRouter.router.go(AppRoutes.compare);
    await tester.pumpAndSettle();
    final compare = tester
        .element(find.byType(Scaffold).first)
        .read<CompareFareController>();

    // This build has no fare source, so HSR and TRA fail when online too.
    Future<void> run({required bool offline}) async {
      final search = compare.search(
          origin: 'Taipei',
          destination: 'Banqiao',
          modes: [TransportMode.hsr, TransportMode.tra, TransportMode.mrt],
          offline: offline,
          dataMode: DataMode.api);
      await tester.runAsync(() => search);
      await tester.pumpAndSettle();
      expect(find.byType(FareResultCard), findsOneWidget);
      expect(find.text(en['sourceOfficial'] as String), findsOneWidget);
    }

    await run(offline: true);
    expect(find.text(line('modesNotSaved', 'HSR • TRA')), findsOneWidget);
    expect(find.text(line('modesFailed', 'HSR • TRA')), findsNothing);

    await run(offline: false);
    expect(find.text(line('modesFailed', 'HSR • TRA')), findsOneWidget);
    expect(find.text(line('modesNotSaved', 'HSR • TRA')), findsNothing);
  });
}
