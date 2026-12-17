import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/location_picker_sheet.dart';

Future<List<Location?>> _openPicker(WidgetTester tester, Locale locale) async {
  tester.view.physicalSize = const Size(375, 812);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);

  final picked = <Location?>[];
  await tester.pumpWidget(MaterialApp(
    theme: lightTheme,
    locale: locale,
    supportedLocales: [locale],
    localizationsDelegates: const [
      TffLocalizations.delegate,
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    home: Builder(
      builder: (context) => TextButton(
        onPressed: () async => picked.add(await LocationPickerSheet.show(
            context,
            title: 'Pick',
            initial: null,
            recent: const [],
            popular: LocationService.popular())),
        child: const Text('open'),
      ),
    ),
  ));
  await tester.pumpAndSettle();
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return picked;
}

Future<void> _type(WidgetTester tester, String text) async {
  await tester.enterText(find.byType(TextField), text);
  await tester.pump(const Duration(milliseconds: 400)); // search debounce
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('a city opens to its stations, and picking one returns it',
      (tester) async {
    final picked = await _openPicker(tester, const Locale('en'));
    final browse = find.byType(Scrollable).last;

    // Hualien is in the popular list too; the city group comes after it.
    await tester.scrollUntilVisible(find.text('Yilan'), 300,
        scrollable: browse);
    expect(find.text('Luodong'), findsNothing, reason: 'built when opened');
    await tester.ensureVisible(find.text('Yilan'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Yilan'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Luodong'), 200,
        scrollable: browse);
    await tester.ensureVisible(find.text('Luodong'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Luodong'));
    await tester.pumpAndSettle();
    expect(picked.single?.nameZhHant, '羅東');
  });

  testWidgets('search finds a station by its Chinese name and says what stops',
      (tester) async {
    final picked = await _openPicker(
        tester, const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'));
    await _type(tester, '臺北101');
    final item = find.byType(LocationListItem);
    expect(item, findsOneWidget);
    expect(find.descendant(of: item, matching: find.textContaining('捷運')),
        findsOneWidget);
    await tester.tap(item);
    await tester.pumpAndSettle();
    expect(picked.single?.codes, ['TRTC:R03']);
  });

  testWidgets('long station names fit at 375 dp with 200% text in Indonesian',
      (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 2.0;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await _openPicker(tester, const Locale('id'));
    expect(tester.takeException(), isNull);
    for (final text in ['Marine', 'Exhibition', 'Zuoying', 'zzzz']) {
      await _type(tester, text);
      expect(tester.takeException(), isNull, reason: text);
    }
  });
}
