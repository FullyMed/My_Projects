import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/text_width.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_icon.dart';

/// The five transport modes on one strip, for the blue field: one choice on
/// Search, any number on Compare ([multiple]). Selection changes at once, with
/// no motion: people switch modes many times a session.
///
/// Five equal cells when every label fits, otherwise the cells wrap at their
/// natural width (large text, long labels).
class TffModePicker extends StatelessWidget {
  const TffModePicker({super.key, required this.selected, required this.onToggle, this.multiple = false, this.enabled = true});

  final Set<TransportMode> selected;

  /// Called with the tapped mode, whether it was selected or not.
  final ValueChanged<TransportMode> onToggle;
  final bool multiple;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final labelStyle = Theme.of(context).textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w600);

    Widget cell(TransportMode mode, {required bool stacked}) {
      final on = selected.contains(mode);
      final fg = on ? cs.onPrimary : cs.onSurface;
      final radius = BorderRadius.circular(AppRadius.sm);
      final label = Text(l10n.modeLabel(mode), maxLines: 1, style: labelStyle?.copyWith(color: fg));
      return Semantics(
        button: true,
        selected: on,
        enabled: enabled,
        inMutuallyExclusiveGroup: !multiple,
        child: TffFocusRing(
          radius: radius,
          onFill: on ? cs.onPrimary : null,
          builder: (context, onFocusChange) => InkWell(
            onTap: enabled ? () => onToggle(mode) : null,
            onFocusChange: onFocusChange,
            borderRadius: radius,
            child: Ink(
              decoration: BoxDecoration(color: on ? cs.primary : null, borderRadius: radius),
              padding: stacked ? const EdgeInsets.symmetric(vertical: 8) : const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: stacked
                  ? Column(mainAxisSize: MainAxisSize.min, children: [TffModeIcon(mode, color: fg), const SizedBox(height: 4), label])
                  : ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 28),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [TffModeIcon(mode, color: fg), const SizedBox(width: 8), Flexible(child: label)]),
                    ),
            ),
          ),
        ),
      );
    }

    return AnimatedOpacity(
      duration: TffMotion.of(context, TffMotion.fast),
      opacity: enabled ? 1 : 0.65,
      child: Material(
        color: cs.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Padding(
          padding: const EdgeInsets.all(4),
          child: LayoutBuilder(
            builder: (context, constraints) {
              const modes = TransportMode.values;
              final room = (constraints.maxWidth - 4 * (modes.length - 1)) / modes.length - 4;
              final fits = modes.every((m) => textWidth(context, l10n.modeLabel(m), labelStyle) <= room);
              if (fits) {
                return Row(spacing: 4, children: [for (final m in modes) Expanded(child: cell(m, stacked: true))]);
              }
              return SizedBox(
                width: double.infinity,
                child: Wrap(spacing: 4, runSpacing: 4, children: [for (final m in modes) cell(m, stacked: false)]),
              );
            },
          ),
        ),
      ),
    );
  }
}
