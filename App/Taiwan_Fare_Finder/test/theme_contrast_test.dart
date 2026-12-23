import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:taiwan_fare_finder/theme.dart';

// WCAG AA for the color pairs the app really uses: 4.5:1 for text, 3:1 for
// icons, lines and the edges of controls. Change a color in lib/theme.dart and
// this says what stopped being readable.

double _ratio(Color a, Color b) {
  final x = a.computeLuminance() + 0.05, y = b.computeLuminance() + 0.05;
  return x > y ? x / y : y / x;
}

void main() {
  for (final (name, theme) in [('light', lightTheme), ('dark', darkTheme)]) {
    test('$name colors pass WCAG AA', () {
      final cs = theme.colorScheme;
      final page = theme.scaffoldBackgroundColor;
      final sign = theme.extension<TffSignColors>()!;

      final text = {
        'text on page': (cs.onSurface, page),
        'text on a board': (cs.onSurface, cs.surface),
        'muted text on page': (cs.onSurfaceVariant, page),
        'muted text on a board': (cs.onSurfaceVariant, cs.surface),
        'Saved badge, disabled button': (cs.onSurfaceVariant, cs.surfaceContainerHighest),
        'typed text': (cs.onSurface, cs.surfaceContainerHighest),
        'text button on page': (cs.primary, page),
        'Choose a place': (cs.primary, cs.surface),
        'button, selected segment': (cs.onPrimary, cs.primary),
        'Live badge, selected place': (cs.onPrimaryContainer, cs.primaryContainer),
        'Mock data badge': (cs.onTertiaryContainer, cs.tertiaryContainer),
        'clear actions': (cs.error, cs.surface),
        'error plate, swipe to delete': (cs.onErrorContainer, cs.errorContainer),
        'text on the field': (sign.onField, sign.field),
        'muted text on the field': (sign.onFieldMuted, sign.field),
        'text on the deep field': (sign.onField, sign.fieldDeep),
        'muted text on the deep field': (sign.onFieldMuted, sign.fieldDeep),
        'snack bar': (cs.onInverseSurface, cs.inverseSurface),
      };
      final graphics = {
        'route line and focus ring on a board': (cs.primary, cs.surface),
        'focus ring on the page': (cs.primary, page),
        'control edge on page': (cs.outline, page),
        'control edge on a board': (cs.outline, cs.surface),
        'selected mode against its strip': (sign.onField, sign.fieldDeep),
      };
      final failed = [
        for (final MapEntry(:key, value: (a, b)) in text.entries)
          if (_ratio(a, b) < 4.5) '$key ${_ratio(a, b).toStringAsFixed(2)}',
        for (final MapEntry(:key, value: (a, b)) in graphics.entries)
          if (_ratio(a, b) < 3) '$key ${_ratio(a, b).toStringAsFixed(2)}',
      ];
      expect(failed, isEmpty);
    });
  }
}
