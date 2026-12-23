import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_plate.dart';

/// A sign plate and a message, for a page or list with nothing to show. Where
/// it fills a space with a fixed height (a tab, the picker with the keyboard
/// open) it brings its own margins and scrolls when it doesn't fit.
class TffEmptyState extends StatelessWidget {
  const TffEmptyState({super.key, required this.title, required this.body, this.icon, this.action});

  final String title;
  final String body;
  final IconData? icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final message = Align(
      alignment: AlignmentDirectional.topStart,
      heightFactor: 1,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TffPlate(icon: icon ?? Icons.route_rounded),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(height: 6),
                  Text(title, style: text.titleLarge),
                  const SizedBox(height: 6),
                  Text(body, style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
                  if (action != null) ...[const SizedBox(height: AppSpacing.md), action!],
                ],
              ),
            ),
          ],
        ),
      ),
    );
    return LayoutBuilder(
      builder: (context, constraints) =>
          constraints.hasBoundedHeight ? SingleChildScrollView(padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.lg), child: message) : message,
    );
  }
}
