import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/main.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/nav.dart';

// Own file on purpose: AppRouter.router is a static singleton, so each app
// instance under test gets a fresh isolate.
//
// No text may end in "…" on a phone, in any language, at normal or large text.
// An ellipsis isn't an overflow error, so nothing else notices it: until
// 2026-12-23 the Settings and "no single price" explanations lost their last
// words at normal size. The app's real font is loaded, because the test font
// is much wider and would report cuts that don't happen.

const _font = 'Radio Canada';

void main() {
  testWidgets('no text is cut off on a phone', (tester) async {
    await tester.runAsync(() async {
      final loader = FontLoader(_font);
      for (final w in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
        loader.addFont(Future.value(ByteData.sublistView(
            File('assets/fonts/RadioCanada-$w.ttf').readAsBytesSync())));
      }
      await loader.load();
    });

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
        {'id': 'f1', 'userId': 'u1', 'label': '', 'origin': 'New Taipei', 'destination': 'Kaohsiung', 'modes': ['hsr', 'tra', 'mrt', 'bus', 'youbike'], 'created_at': ts, 'updated_at': ts},
      ]),
    });
    tester.view.physicalSize = const Size(375, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await tester.pumpWidget(const TffApp());
    await tester.pumpAndSettle();
    final context = tester.element(find.byType(Scaffold).first);
    final settings = context.read<SettingsController>();
    final fare = context.read<FareController>();
    final compare = context.read<CompareFareController>();

    final cut = <String>{};
    void check(String where) {
      expect(tester.takeException(), isNull, reason: where);
      for (final element in find.byType(RichText).evaluate()) {
        final p = element.renderObject! as RenderParagraph;
        if (p.didExceedMaxLines) cut.add('$where: "${p.text.toPlainText()}"');
        // Narrower than its longest word: that word breaks in the middle.
        // (Chinese may wrap between any two characters.)
        if (!where.startsWith('zh') && p.getMinIntrinsicWidth(double.infinity) > p.size.width + 0.5) {
          cut.add('$where, broken word: "${p.text.toPlainText()}"');
        }
      }
    }

    Future<void> search(String where, String origin, String destination,
        TransportMode mode, {bool offline = false}) async {
      final run = fare.search(
          origin: origin,
          destination: destination,
          modes: [mode],
          offline: offline,
          dataMode: DataMode.api);
      await tester.runAsync(() => run);
      await tester.pumpAndSettle();
      check(where);
    }

    for (final scale in [1.0, 1.3, 2.0]) {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      for (final tag in ['en', 'zh_Hant', 'id']) {
        final at = '$tag x$scale';
        await settings.setLocaleTag(tag);
        for (final route in [AppRoutes.search, AppRoutes.compare, AppRoutes.saved, AppRoutes.settings, AppRoutes.terms, AppRoutes.privacy, '/no-such-page']) {
          AppRouter.router.go(route);
          await tester.pumpAndSettle();
          check('$at $route');
        }
        AppRouter.router.go(AppRoutes.search);
        await search('$at metro', 'trtc:r02', 'trtc:bl18', TransportMode.mrt);
        await search('$at two companies', 'trtc:r02', 'ntmc:y12', TransportMode.mrt);
        await search('$at not served', 'Keelung', 'Taipei', TransportMode.hsr);
        await search('$at nothing saved', 'Taipei', 'Tainan', TransportMode.tra, offline: true);
        await search('$at failed', 'Taipei', 'Tainan', TransportMode.tra);
        AppRouter.router.go(AppRoutes.compare);
        await tester.runAsync(() => compare.search(
            origin: 'New Taipei', destination: 'Kaohsiung', modes: TransportMode.values, offline: false, dataMode: DataMode.mock));
        await tester.pumpAndSettle();
        check('$at compare');
      }
    }
    expect(cut, isEmpty, reason: cut.join('\n'));

    // Messages in a fixed space (404, empty Saved tab) scroll when the space
    // is too low for them, e.g. a phone on its side.
    tester.view.physicalSize = const Size(640, 340);
    AppRouter.router.go('/no-such-page');
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull, reason: '404, landscape');
    AppRouter.router.go(AppRoutes.saved);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Riwayat').first);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull, reason: 'empty history, landscape');
  });
}
