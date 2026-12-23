import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';

// Flutter picks the status bar icon color from the app bar's color. Ours is
// transparent, which it takes for black, so in light mode the clock and
// battery were white on a pale page (found on the emulator, 2026-12-23).

void main() {
  for (final (name, theme, icons) in [
    ('light', lightTheme, Brightness.dark),
    ('dark', darkTheme, Brightness.light),
  ]) {
    testWidgets('$name mode: the status bar icons stand out', (tester) async {
      await tester.pumpWidget(MaterialApp(
          theme: theme,
          home: const TffPageScaffold(title: 'Search', child: SizedBox())));
      final style = SystemChrome.latestStyle!;
      expect(style.statusBarIconBrightness, icons); // Android
      expect(style.statusBarBrightness, theme.brightness); // iOS
    });
  }
}
