import 'package:flutter/material.dart';

/// Text for a place with room for one line only (a button, the app bar). When
/// it doesn't fit it shrinks: a label that ends in "…" can lose its meaning.
class TffOneLine extends StatelessWidget {
  const TffOneLine(this.text, {super.key, this.style});

  final String text;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => FittedBox(
        fit: BoxFit.scaleDown,
        alignment: AlignmentDirectional.centerStart,
        child: Text(text, maxLines: 1, style: style),
      );
}
