import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/text_width.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';

/// The route a result belongs to, as a blue station sign: both places in both
/// languages, joined by a line that is solid for official prices and dashed
/// for estimates. The line is drawn once, from origin to destination, when a
/// result arrives.
///
/// The two names sit side by side when they fit and stack when they don't, at
/// any width and text size.
class TffRouteSign extends StatefulWidget {
  const TffRouteSign({super.key, required this.origin, required this.destination, required this.line, this.facts, this.showFacts = false, this.standalone = false});

  final Location origin;
  final Location destination;
  final RouteLineKind line;

  /// Distance, time and transfers, on the darker strip along the bottom.
  final String? facts;

  /// Keeps the strip in place (with a placeholder) while [facts] is loading.
  final bool showFacts;

  /// Rounds the sign's own corners. Off when it tops a card, which clips it.
  final bool standalone;

  @override
  State<TffRouteSign> createState() => _TffRouteSignState();
}

class _TffRouteSignState extends State<TffRouteSign> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: TffMotion.draw);
  late final Animation<double> _progress = CurvedAnimation(parent: _c, curve: Curves.easeInOutCubic);
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) _draw();
  }

  @override
  void didUpdateWidget(TffRouteSign old) {
    super.didUpdateWidget(old);
    final sameRoute = old.origin.id == widget.origin.id && old.destination.id == widget.destination.id;
    if (!sameRoute || (old.line == RouteLineKind.pending) != (widget.line == RouteLineKind.pending)) _draw();
  }

  void _draw() {
    _started = true;
    if (widget.line == RouteLineKind.pending) {
      _c.value = 0;
    } else if (TffMotion.reduced(context)) {
      _c.value = 1;
    } else {
      _c.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Theme(data: fieldTheme(context), child: Builder(builder: _buildSign));
  }

  Widget _buildSign(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final sign = TffSignColors.of(context);
    final text = Theme.of(context).textTheme;
    final nameStyle = text.headlineSmall;
    final otherStyle = text.bodyMedium?.copyWith(color: sign.onFieldMuted, height: 1.25);

    String name(Location l) => l.nameForLocale(l10n.locale);
    String? other(Location l) => l.otherNameForLocale(l10n.locale);

    final names = LayoutBuilder(
      builder: (context, constraints) {
        double width(Location l) {
          final a = textWidth(context, name(l), nameStyle);
          final b = textWidth(context, other(l) ?? '', otherStyle);
          return a > b ? a : b;
        }

        const lineRoom = 12.0 + 56 + 12;
        final sideBySide = width(widget.origin) + width(widget.destination) + lineRoom <= constraints.maxWidth;

        if (sideBySide) {
          Widget place(Location l, CrossAxisAlignment align) => Column(
                crossAxisAlignment: align,
                children: [
                  Text(name(l), style: nameStyle),
                  if (other(l) case final o?) Text(o, style: otherStyle),
                ],
              );
          return Row(
            children: [
              place(widget.origin, CrossAxisAlignment.start),
              const SizedBox(width: 12),
              Expanded(
                child: SizedBox(
                  height: 20,
                  child: AnimatedBuilder(
                    animation: _progress,
                    builder: (context, _) => CustomPaint(painter: RouteLinePainter(color: sign.onField, kind: widget.line, progress: _progress.value)),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              place(widget.destination, CrossAxisAlignment.end),
            ],
          );
        }

        Widget row(Location l, RouteTrackPart part) => AnimatedBuilder(
              animation: _progress,
              builder: (context, child) => CustomPaint(
                painter: RouteTrackPainter(part: part, markColor: sign.onField, lineColor: sign.onField, kind: widget.line, progress: _progress.value, x: 7),
                child: child,
              ),
              child: Padding(
                padding: const EdgeInsetsDirectional.only(start: 28, top: 6, bottom: 6),
                child: SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    spacing: 10,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(name(l), style: nameStyle),
                      if (other(l) case final o?) Text(o, style: otherStyle),
                    ],
                  ),
                ),
              ),
            );
        return Column(
          children: [
            row(widget.origin, RouteTrackPart.origin),
            row(widget.destination, RouteTrackPart.destination),
          ],
        );
      },
    );

    final band = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ColoredBox(
          color: sign.field,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, 14, AppSpacing.md, 14),
            // One item for screen readers: "Taipei → Kaohsiung".
            child: Semantics(
              container: true,
              header: true,
              label: '${name(widget.origin)} → ${name(widget.destination)}',
              excludeSemantics: true,
              child: names,
            ),
          ),
        ),
        if (widget.facts != null || widget.showFacts)
          ColoredBox(
            color: sign.fieldDeep,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: 10),
              child: widget.facts == null
                  ? const Align(alignment: AlignmentDirectional.centerStart, child: TffSkeletonBox(height: 19, width: 170, radius: AppRadius.sm))
                  : Text(widget.facts!, style: text.titleSmall?.copyWith(fontFeatures: tabularFigures)),
            ),
          ),
      ],
    );
    if (!widget.standalone) return band;
    return ClipRRect(borderRadius: BorderRadius.circular(AppRadius.md), child: band);
  }
}
