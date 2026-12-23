import 'package:flutter/material.dart';

/// Width of [text] on one line at the current system text size. Used to pick
/// between a side-by-side and a stacked layout before building it.
double textWidth(BuildContext context, String text, TextStyle? style) {
  final painter = TextPainter(
    text: TextSpan(text: text, style: DefaultTextStyle.of(context).style.merge(style)),
    textDirection: Directionality.of(context),
    textScaler: MediaQuery.textScalerOf(context),
    locale: Localizations.maybeLocaleOf(context),
    maxLines: 1,
  )..layout();
  final width = painter.width;
  painter.dispose();
  // Rounded up with a little slack, so a label that "just fits" never wraps.
  return width.ceilToDouble() + 1;
}
