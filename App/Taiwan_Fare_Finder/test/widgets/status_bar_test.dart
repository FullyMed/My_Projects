import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';

// The app bar is blue in both themes, so the clock and battery must be white
// in both. The app sets them itself: when the bar was still transparent,
// Flutter's own guess put white icons on a pale page (emulator, 2026-12-23).

void main() {
  for (final (name, theme) in [('light', lightTheme), ('dark', darkTheme)]) {
    testWidgets('$name mode: the status bar icons stand out', (tester) async {
      await tester.pumpWidget(MaterialApp(
          theme: theme,
          home: const TffPageScaffold(title: 'Search', child: SizedBox())));
      final style = SystemChrome.latestStyle!;
      expect(style.statusBarIconBrightness, Brightness.light); // Android
      expect(style.statusBarBrightness, Brightness.dark); // iOS
      final bar = tester.widget<Material>(find.descendant(of: find.byType(AppBar), matching: find.byType(Material)).first);
      expect(bar.color!.computeLuminance(), lessThan(0.1));
    });
  }
}
