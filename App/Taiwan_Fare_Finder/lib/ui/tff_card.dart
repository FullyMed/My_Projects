import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';

/// A flat board: white on the grey page in light mode, a lifted slate in dark
/// mode, with a hairline edge and no shadow.
///
/// The child sits on a transparent [Material], so `InkWell` ripples inside the
/// card paint above the card's background instead of hidden underneath it. It
/// clips its child, so a [TffRouteSign] can fill the top edge to edge.
class TffCard extends StatelessWidget {
  const TffCard({super.key, required this.child, this.padding = const EdgeInsets.all(AppSpacing.md)});

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final radius = BorderRadius.circular(AppRadius.md);
    return DecoratedBox(
      decoration: BoxDecoration(color: cs.surface, borderRadius: radius, border: Border.all(color: cs.outlineVariant)),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}
