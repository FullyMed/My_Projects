import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

// The app reads the ARB files at runtime, so nothing else notices a string
// that is missing: the screen just shows its key.

Map<String, String> _strings(String tag) => {
      for (final e in (jsonDecode(File('lib/l10n/app_$tag.arb').readAsStringSync())
              as Map<String, dynamic>)
          .entries)
        if (!e.key.startsWith('@')) e.key: e.value as String,
    };

List<String> _placeholders(String text) =>
    RegExp(r'\{\w+\}').allMatches(text).map((m) => m[0]!).toList()..sort();

void main() {
  final all = {for (final tag in ['en', 'zh', 'zh_Hant', 'id']) tag: _strings(tag)};
  final en = all['en']!;

  test('every language has the same strings with the same placeholders', () {
    for (final MapEntry(key: tag, value: strings) in all.entries) {
      expect(strings.keys.toSet(), en.keys.toSet(), reason: tag);
      for (final key in en.keys) {
        expect(strings[key]!.trim(), isNotEmpty, reason: '$tag $key');
        expect(_placeholders(strings[key]!), _placeholders(en[key]!),
            reason: '$tag $key');
      }
    }
  });

  test('zh is a copy of zh_Hant (there is no Simplified Chinese)', () {
    expect(all['zh'], all['zh_Hant']);
  });

  test('TffLocalizations has a getter for every string, and no others', () {
    final code =
        File('lib/localization/tff_localizations.dart').readAsStringSync();
    final used =
        RegExp(r"_t\('(\w+)'\)").allMatches(code).map((m) => m[1]!).toSet();
    expect(used, en.keys.toSet());
  });
}
