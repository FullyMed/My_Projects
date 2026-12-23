import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/location_picker_sheet.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';

/// One end of the route on a [TffRouteBoard]. Tapping it opens the picker.
class LocationField extends StatelessWidget {
  const LocationField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    required this.recent,
    required this.popular,
    required this.trackPart,
    this.enabled = true,
  });

  /// Where the track runs and where the text starts, from the left edge.
  static const double trackX = 22;
  static const double textStart = 44;

  final String label;
  final Location? value;
  final ValueChanged<Location?> onChanged;
  final List<Location> recent;
  final List<Location> popular;

  /// This field's share of the track down the left side.
  final RouteTrackPart trackPart;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;

    final display = value == null ? '' : value!.nameForLocale(l10n.locale);
    final subtitle = value == null ? '' : LocationListItem.subtitleFor(value!, l10n);

    Future<void> pick() async {
      final picked = await LocationPickerSheet.show(
        context,
        title: label,
        initial: value,
        recent: recent,
        popular: popular,
      );
      if (picked != null) onChanged(picked);
    }

    final place = value == null
        ? Text(l10n.locationPickerCtaChoose, key: const ValueKey('empty'), style: text.titleMedium?.copyWith(color: cs.primary, height: 1.45))
        : Column(
            key: ValueKey(value!.id),
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(display, style: text.titleLarge),
              if (subtitle.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(subtitle, style: text.bodySmall?.copyWith(color: cs.onSurfaceVariant)),
              ],
            ],
          );

    // One button for screen readers: "Origin, Taipei" (or "Origin, Choose a place").
    // excludeSemantics drops the InkWell's tap action, so the node needs its
    // own onTap or a TalkBack/VoiceOver double-tap does nothing.
    return Semantics(
      button: true,
      enabled: enabled,
      label: '$label, ${value == null ? l10n.locationPickerCtaChoose : display}',
      onTap: enabled ? pick : null,
      excludeSemantics: true,
      child: IgnorePointer(
        ignoring: !enabled,
        child: TffFocusRing(
          radius: BorderRadius.circular(AppRadius.md),
          builder: (context, onFocusChange) => InkWell(
            onFocusChange: onFocusChange,
            borderRadius: BorderRadius.circular(AppRadius.md),
            onTap: enabled ? pick : null,
            child: CustomPaint(
              painter: RouteTrackPainter(part: trackPart, markColor: cs.primary, lineColor: cs.primary, x: trackX),
              child: Padding(
                padding: const EdgeInsetsDirectional.only(start: textStart, top: 12, bottom: 12, end: AppSpacing.sm),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(label, style: text.labelMedium?.copyWith(color: cs.onSurfaceVariant)),
                    // On a swap the names cross: each one arrives from the
                    // other field's side.
                    AnimatedSwitcher(
                      duration: TffMotion.of(context, TffMotion.medium),
                      switchInCurve: TffMotion.easeOut,
                      switchOutCurve: const Threshold(1),
                      layoutBuilder: (current, previous) => Stack(alignment: AlignmentDirectional.topStart, children: [...previous, if (current != null) current]),
                      transitionBuilder: (child, animation) => SlideTransition(
                        position: Tween(begin: Offset(0, trackPart == RouteTrackPart.origin ? 0.7 : -0.7), end: Offset.zero).animate(animation),
                        child: FadeTransition(opacity: animation, child: child),
                      ),
                      child: place,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
