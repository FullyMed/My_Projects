import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/ui/tff_one_line.dart';

/// Standard page: app bar + safe-area body on the flat, tinted page color
/// (`scaffoldBackgroundColor`). Cards provide the contrast, not a gradient.
class TffPageScaffold extends StatelessWidget {
  const TffPageScaffold({super.key, required this.title, required this.child, this.actions});

  final String title;
  final Widget child;
  final List<Widget>? actions;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: TffOneLine(title),
        actions: actions,
      ),
      body: SafeArea(child: child),
    );
  }
}
