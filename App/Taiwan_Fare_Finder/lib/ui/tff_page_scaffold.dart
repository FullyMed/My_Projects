import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_one_line.dart';

/// Standard page: the blue app bar over a body on the flat page color
/// (`scaffoldBackgroundColor`).
class TffPageScaffold extends StatelessWidget {
  const TffPageScaffold({super.key, required this.title, required this.child, this.actions, this.onClose, this.edgeToEdge = false});

  final String title;
  final Widget child;
  final List<Widget>? actions;

  /// For pages pushed over the tabs: one close button, on the left, instead of
  /// the automatic back arrow.
  final VoidCallback? onClose;

  /// The child paints its own background into the screen's edges and keeps its
  /// content clear of them itself ([TffFieldLayout]).
  final bool edgeToEdge;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: PreferredSize(
        preferredSize: const Size.fromHeight(kToolbarHeight),
        // The field theme, so focus rings on the bar's buttons are white.
        child: Theme(
          data: fieldTheme(context),
          child: AppBar(
            automaticallyImplyLeading: false,
            leading: onClose == null
                ? null
                : IconButton(tooltip: TffLocalizations.of(context).cancel, onPressed: onClose, icon: const Icon(Icons.close_rounded)),
            titleSpacing: onClose == null ? AppSpacing.md : AppSpacing.xs,
            title: TffOneLine(title),
            actions: [...?actions, const SizedBox(width: AppSpacing.xs)],
          ),
        ),
      ),
      body: edgeToEdge ? child : SafeArea(child: child),
    );
  }
}
