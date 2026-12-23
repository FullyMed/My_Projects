import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/fare_format.dart';
import 'package:taiwan_fare_finder/ui/text_width.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_icon.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';

/// Every mode of a comparison at a glance: the adult price, and the travel
/// time as a line whose length is in proportion to the slowest mode. As on the
/// route sign, a dashed line is an estimate.
class TffTimeBoard extends StatefulWidget {
  const TffTimeBoard({super.key, required this.results});

  /// In the order to show them.
  final List<FareResult> results;

  @override
  State<TffTimeBoard> createState() => _TffTimeBoardState();
}

class _TffTimeBoardState extends State<TffTimeBoard> with SingleTickerProviderStateMixin {
  /// 300 ms per line, each starting 40 ms after the one above.
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 460));
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (TffMotion.reduced(context)) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final results = widget.results;
    final slowest = results.map((r) => r.durationMinutes).fold(1, (a, b) => a > b ? a : b);

    // One width for every time label, or the lines wouldn't share a scale.
    final timeStyle = text.labelMedium?.copyWith(color: cs.onSurfaceVariant, fontFeatures: tabularFigures);
    final timeWidth = results.map((r) => textWidth(context, formatMinutes(l10n, r.durationMinutes), timeStyle)).fold(0.0, (a, b) => a > b ? a : b);

    return TffCard(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.xs),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (i, r) in results.indexed) ...[
            if (i > 0) const Divider(),
            // Read as one item: "HSR, NT$1,490, 105 min".
            MergeSemantics(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // The price drops under the name when large text needs it.
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: AppSpacing.md,
                      children: [
                        Row(mainAxisSize: MainAxisSize.min, children: [
                          TffModeIcon(r.mode, size: 22, color: cs.primary),
                          const SizedBox(width: AppSpacing.sm),
                          Flexible(child: Text(l10n.modeLabel(r.mode), style: text.titleMedium)),
                        ]),
                        Text(formatFare(context, r.fares.adult), style: text.titleMedium?.copyWith(fontWeight: FontWeight.w700, fontFeatures: tabularFigures)),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: SizedBox(
                            height: 12,
                            child: AnimatedBuilder(
                              animation: _c,
                              builder: (context, _) {
                                final begin = i * 40 / 460;
                                final grown = Interval(begin, begin + 300 / 460, curve: TffMotion.easeOut).transform(_c.value);
                                return CustomPaint(
                                  painter: _TimeLinePainter(share: r.durationMinutes / slowest * grown, color: cs.primary, track: cs.outlineVariant, dashed: r.isMock),
                                );
                              },
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        SizedBox(width: timeWidth, child: Text(formatMinutes(l10n, r.durationMinutes), textAlign: TextAlign.end, style: timeStyle)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (results.any((r) => r.isMock)) ...[
            const Divider(),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(
                children: [
                  CustomPaint(size: const Size(31, 12), painter: _TimeLinePainter(share: 1, color: cs.primary, track: Colors.transparent, dashed: true)),
                  const SizedBox(width: 12),
                  Expanded(child: Text(l10n.estimateLineLegend, style: text.bodySmall?.copyWith(color: cs.onSurfaceVariant))),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _TimeLinePainter extends CustomPainter {
  const _TimeLinePainter({required this.share, required this.color, required this.track, required this.dashed});

  final double share;
  final Color color;
  final Color track;
  final bool dashed;

  @override
  void paint(Canvas canvas, Size size) {
    final y = size.height / 2;
    final end = size.width * share.clamp(0, 1);
    // A hairline to the end of the scale, starting where the line stops.
    if (track != Colors.transparent) paintRouteLine(canvas, Offset(end, y), Offset(size.width, y), track, stroke: 1);
    paintRouteLine(canvas, Offset(0, y), Offset(end, y), color, dashed: dashed, stroke: 5);
  }

  @override
  bool shouldRepaint(_TimeLinePainter old) => old.share != share || old.color != color || old.track != track || old.dashed != dashed;
}
