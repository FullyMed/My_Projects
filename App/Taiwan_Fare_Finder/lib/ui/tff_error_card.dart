import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_button.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_plate.dart';

class TffErrorCard extends StatelessWidget {
  const TffErrorCard({super.key, required this.title, required this.message, required this.onRetry});

  final String title;
  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final l10n = TffLocalizations.of(context);
    return TffCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TffPlate(icon: Icons.error_outline_rounded, background: cs.errorContainer, foreground: cs.onErrorContainer),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(height: 6),
                Text(title, style: text.titleLarge),
                const SizedBox(height: 6),
                Text(message, style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
                const SizedBox(height: AppSpacing.xs),
                // Pulled left so the label, not the button's padding, lines up
                // with the text above.
                Transform.translate(
                  offset: const Offset(-12, 0),
                  child: TffTextButton(label: l10n.retry, icon: Icons.refresh_rounded, onPressed: onRetry),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
