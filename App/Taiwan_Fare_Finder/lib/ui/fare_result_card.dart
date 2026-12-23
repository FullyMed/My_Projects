import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/fare_format.dart';
import 'package:taiwan_fare_finder/ui/tff_badge.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_icon.dart';
import 'package:taiwan_fare_finder/ui/tff_route_sign.dart';

/// One fare result.
///
/// - An optional [sign] fills the top: the route, and its distance, time and
///   transfers. Without one, those facts come after the prices.
/// - Then the mode, the source badge (Live / Official price / Mock data /
///   Saved) and an optional [trailing] action.
/// - The adult fare is the big number. The other passenger fares sit in ruled
///   rows below it, label on the left and price on the right, so they stay
///   readable at any width and any system text size. A passenger type without
///   an official price has no row.
/// - Notes under the prices say what they cover (see [FareNote]), and the last
///   line says when the result was fetched.
class FareResultCard extends StatelessWidget {
  const FareResultCard({super.key, required this.result, this.sign, this.trailing});

  final FareResult result;
  final TffRouteSign? sign;

  /// Optional widget at the far right of the mode's row (the save button).
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final localeTag = Localizations.localeOf(context).toLanguageTag();
    final updatedFmt = result.isBundled ? DateFormat.yMMMd(localeTag) : DateFormat.yMMMd(localeTag).add_Hm();
    String money(int v) => formatFare(context, v);

    final fares = result.fares;
    final tiers = [
      if (fares.student case final price?)
        (label: fares.studentEstimated ? '${l10n.student} (${l10n.estimatedShort})' : l10n.student, value: money(price)),
      if (fares.child case final price?) (label: l10n.child, value: money(price)),
      if (fares.senior case final price?) (label: l10n.senior, value: money(price)),
    ];
    final notes = [
      for (final n in result.notes)
        if (_noteText(l10n, n, money) case final line?) line,
    ];
    final muted = text.bodySmall?.copyWith(color: cs.onSurfaceVariant);

    return TffCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (sign != null) sign!,
          Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    // Mode and badge share a Wrap: with large system text the
                    // badge drops under the mode instead of overflowing.
                    Expanded(
                      child: Wrap(
                        spacing: 10,
                        runSpacing: AppSpacing.xs,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Row(mainAxisSize: MainAxisSize.min, children: [
                            TffModeIcon(result.mode, color: cs.primary),
                            const SizedBox(width: AppSpacing.sm),
                            Flexible(child: Text(l10n.modeLabel(result.mode), style: text.titleLarge)),
                          ]),
                          _SourceBadge(source: result.source),
                          // Saved estimates must not pass for real fares.
                          if (result.source == FareSource.cache && result.isMock) const _SourceBadge(source: FareSource.mock),
                        ],
                      ),
                    ),
                    if (trailing != null) trailing!,
                  ],
                ),
                const SizedBox(height: 12),
                MergeSemantics(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(l10n.adult, style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
                      // A price must never end in "…": with large system text
                      // it shrinks to fit the card instead (NT$1,490 was cut
                      // to "NT$1.4…" at 200%).
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: Text(money(fares.adult), style: text.displaySmall?.copyWith(fontFeatures: tabularFigures), maxLines: 1),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                for (final t in tiers) ...[
                  const Divider(),
                  // Read as one item by screen readers: "Child, NT$745".
                  MergeSemantics(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      child: SizedBox(
                        width: double.infinity,
                        // Label and price share one line when they fit. With
                        // large system text the price drops under the label, so
                        // the label wraps between words instead of splitting
                        // one ("perkira-an" at 200%).
                        child: Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: AppSpacing.sm,
                          children: [
                            Text(t.label, style: text.bodyLarge),
                            Text(t.value, style: text.titleMedium?.copyWith(fontFeatures: tabularFigures)),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
                const Divider(),
                const SizedBox(height: 12),
                for (final note in notes) ...[
                  Text(note, style: muted),
                  const SizedBox(height: 6),
                ],
                if (sign == null) ...[
                  Text(formatFacts(l10n, result), style: text.titleSmall?.copyWith(fontFeatures: tabularFigures)),
                  const SizedBox(height: 6),
                ],
                Text('${l10n.lastUpdated}: ${updatedFmt.format(result.fetchedAt)}', style: muted),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// Null for a key this version doesn't know (a save from a newer one).
  String? _noteText(TffLocalizations l10n, FareNote note, String Function(int) money) {
    if (note.key == FareNote.localPriceKey) {
      return note.price == null ? null : l10n.noteTraLocalPrice(money(note.price!));
    }
    return switch (note) {
      FareNote.discountsVary => l10n.noteDiscountsVary,
      FareNote.localOnly => l10n.noteTraLocalOnly,
      FareNote.localWithChange => l10n.noteTraLocalChange,
      FareNote.taipeiChild => l10n.noteMetroTaipeiChild,
      FareNote.notListed => l10n.noteMetroNotListed,
      _ => null,
    };
  }
}

/// Where a fare came from. Live and Official price (blue) are TDX prices:
/// downloaded just now, or shipped with the app and dated. Mock data is an
/// amber caution with a dashed edge; Saved is neutral.
class _SourceBadge extends StatelessWidget {
  const _SourceBadge({required this.source});

  final FareSource source;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    return switch (source) {
      FareSource.live => TffBadge(label: l10n.sourceLive, icon: Icons.bolt_rounded, foreground: cs.onPrimaryContainer, background: cs.primaryContainer),
      FareSource.official => TffBadge(label: l10n.sourceOfficial, icon: Icons.verified_rounded, foreground: cs.onPrimaryContainer, background: cs.primaryContainer),
      FareSource.mock =>
        TffBadge(label: l10n.sourceMock, icon: Icons.science_rounded, foreground: cs.onTertiaryContainer, background: cs.tertiaryContainer, dashed: true),
      FareSource.cache => TffBadge(label: l10n.sourceCached, icon: Icons.cloud_done_rounded),
    };
  }
}
