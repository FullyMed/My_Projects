import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_picker.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';
import 'package:taiwan_fare_finder/ui/tff_route_sign.dart';
import 'package:taiwan_fare_finder/ui/tff_time_board.dart';

// The parts of the station-sign design that say something: a solid line is an
// official price and a dashed one is an estimate, wherever a line is drawn.

final _en = jsonDecode(File('lib/l10n/app_en.arb').readAsStringSync()) as Map<String, dynamic>;

// The app's delegate reads an asset, which rootBundle caches on the first
// test's fake clock. This one is ready at once, for every test.
class _Strings extends LocalizationsDelegate<TffLocalizations> {
  const _Strings();
  @override
  bool isSupported(Locale locale) => true;
  @override
  bool shouldReload(_Strings old) => false;
  @override
  Future<TffLocalizations> load(Locale locale) =>
      SynchronousFuture(TffLocalizations(locale, {for (final e in _en.entries) if (e.value case final String v) e.key: v}));
}

FareResult _fare(TransportMode mode, int adult, int minutes, {bool mock = false}) {
  final now = DateTime(2026, 12, 24);
  return FareResult(
    id: mock ? 'mock_$adult' : 'live_$adult',
    userId: 'local',
    queryKey: 'q',
    mode: mode,
    fares: FareBreakdown(adult: adult),
    durationMinutes: minutes,
    distanceKm: 30,
    transferSummary: 'transfer_direct',
    source: mock ? FareSource.mock : FareSource.live,
    createdAt: now,
    updatedAt: now,
  );
}

Future<void> _pump(WidgetTester tester, Widget child, {double width = 390, double scale = 1, bool reduced = false}) async {
  tester.view.physicalSize = Size(width, 900);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(
    theme: lightTheme,
    localizationsDelegates: const [_Strings()],
    home: MediaQuery(
      data: MediaQueryData(size: Size(width, 900), textScaler: TextScaler.linear(scale), disableAnimations: reduced),
      child: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  ));
}

Widget _sign(RouteLineKind line, [String to = 'Kaohsiung']) =>
    TffRouteSign(origin: LocationService.resolve('Taipei'), destination: LocationService.resolve(to), line: line);

List<T> _painters<T>(WidgetTester tester) =>
    [for (final p in tester.widgetList<CustomPaint>(find.byType(CustomPaint))) if (p.painter case final T painter) painter];

void main() {
  test('a line is dashed only when every fare is an estimate', () {
    final live = _fare(TransportMode.hsr, 160, 17), mock = _fare(TransportMode.bus, 22, 88, mock: true);
    expect(RouteLineKind.of([live]), RouteLineKind.official);
    expect(RouteLineKind.of([mock]), RouteLineKind.estimate);
    expect(RouteLineKind.of([live, mock]), RouteLineKind.official);
  });

  testWidgets('the sign shows both languages and reads as one label', (tester) async {
    final semantics = tester.ensureSemantics();
    await _pump(tester, _sign(RouteLineKind.official));
    expect(find.text('Taipei'), findsOneWidget);
    expect(find.text('台北'), findsOneWidget);
    expect(find.bySemanticsLabel('Taipei → Kaohsiung'), findsOneWidget);
    expect(find.bySemanticsLabel('台北'), findsNothing);
    semantics.dispose();
  });

  // The test font is much wider than the real one, so side by side needs 900 dp.
  testWidgets('the line is drawn from the origin, and stays faint while loading', (tester) async {
    await _pump(tester, _sign(RouteLineKind.pending), width: 900);
    await tester.pump(const Duration(seconds: 1));
    expect(_painters<RouteLinePainter>(tester).single.progress, 0);

    await _pump(tester, _sign(RouteLineKind.estimate), width: 900);
    await tester.pump(TffMotion.draw ~/ 2);
    expect(_painters<RouteLinePainter>(tester).single.progress, inExclusiveRange(0, 1));
    await tester.pumpAndSettle();
    final done = _painters<RouteLinePainter>(tester).single;
    expect(done.progress, 1);
    expect(done.kind, RouteLineKind.estimate);
  });

  testWidgets('with reduced motion the line is there at once', (tester) async {
    await _pump(tester, _sign(RouteLineKind.official), width: 900, reduced: true);
    expect(_painters<RouteLinePainter>(tester).single.progress, 1);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('names that do not fit side by side stack', (tester) async {
    await _pump(tester, _sign(RouteLineKind.official), width: 320, scale: 2);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(_painters<RouteLinePainter>(tester), isEmpty);
    expect(_painters<RouteTrackPainter>(tester), hasLength(2));
    expect(tester.getTopLeft(find.text('Kaohsiung')).dy, greaterThan(tester.getBottomLeft(find.text('Taipei')).dy));
  });

  testWidgets('the time board explains the dashed line only when there is one', (tester) async {
    final live = [_fare(TransportMode.hsr, 160, 17), _fare(TransportMode.tra, 99, 24)];
    await _pump(tester, TffTimeBoard(results: live));
    await tester.pumpAndSettle();
    expect(find.text(r'NT$160'), findsOneWidget);
    expect(find.text('24 min'), findsOneWidget);
    expect(find.text(_en['estimateLineLegend'] as String), findsNothing);

    await _pump(tester, TffTimeBoard(results: [...live, _fare(TransportMode.bus, 22, 88, mock: true)]));
    await tester.pumpAndSettle();
    expect(find.text(_en['estimateLineLegend'] as String), findsOneWidget);
  });

  for (final (width, scale) in [(320.0, 1.0), (320.0, 2.0), (390.0, 1.0)]) {
    testWidgets('mode picker at $width dp and ${scale}x text: whole labels, 48 dp targets', (tester) async {
      final semantics = tester.ensureSemantics();
      final tapped = <TransportMode>[];
      await _pump(
          tester,
          Builder(
              builder: (context) => Theme(
                  data: fieldTheme(context),
                  child: TffModePicker(selected: const {TransportMode.tra}, onToggle: tapped.add))),
          width: width,
          scale: scale);
      expect(tester.takeException(), isNull);
      for (final cell in find.descendant(of: find.byType(TffModePicker), matching: find.byType(InkWell)).evaluate()) {
        expect(cell.size!.shortestSide, greaterThanOrEqualTo(48));
      }
      expect(tester.getSemantics(find.bySemanticsLabel(_en['modesTRA'] as String)),
          isSemantics(isSelected: true, isButton: true, isInMutuallyExclusiveGroup: true));
      await tester.tap(find.text(_en['modesYouBike'] as String));
      expect(tapped, [TransportMode.youBike]);
      semantics.dispose();
    });
  }

  testWidgets('keyboard focus on a selected mode draws the ring inside its white cell', (tester) async {
    await _pump(
        tester,
        Builder(
            builder: (context) => Theme(
                data: fieldTheme(context), child: TffModePicker(selected: const {TransportMode.hsr}, onToggle: (_) {}))));
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pumpAndSettle();
    final focusRing = find.byType(TffFocusRing).first;
    final ring = find.descendant(
        of: focusRing,
        matching: find.byWidgetPredicate((w) => w is DecoratedBox && w.position == DecorationPosition.foreground));
    expect(tester.getRect(ring), tester.getRect(focusRing).deflate(3));
  });
}
