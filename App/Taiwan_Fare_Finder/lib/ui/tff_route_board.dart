import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/location_field.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';
import 'package:taiwan_fare_finder/ui/tff_swap_button.dart';

/// Where from, where to, and the swap button, on one white board. Shared by
/// Search and Compare; it sits on the blue field but uses the normal theme.
class TffRouteBoard extends StatelessWidget {
  const TffRouteBoard({
    super.key,
    required this.origin,
    required this.destination,
    required this.recent,
    required this.onOriginChanged,
    required this.onDestinationChanged,
    required this.onSwap,
    required this.enabled,
  });

  final Location? origin;
  final Location? destination;
  final List<Location> recent;
  final ValueChanged<Location?> onOriginChanged;
  final ValueChanged<Location?> onDestinationChanged;
  final VoidCallback onSwap;
  final bool enabled;

  @override
  Widget build(BuildContext context) => Theme(data: boardTheme(context), child: Builder(builder: _buildBoard));

  Widget _buildBoard(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final popular = LocationService.popular();
    final from = LocationField(
        label: l10n.origin, value: origin, recent: recent, popular: popular, onChanged: onOriginChanged, enabled: enabled, trackPart: RouteTrackPart.origin);
    final to = LocationField(
        label: l10n.destination, value: destination, recent: recent, popular: popular, onChanged: onDestinationChanged, enabled: enabled, trackPart: RouteTrackPart.destination);
    final swap = TffSwapButton(tooltip: l10n.swap, onPressed: onSwap, enabled: enabled);
    const divider = Divider(indent: LocationField.textStart);

    // Beside the names the button takes 60 dp, which splits long station names
    // mid-word at large text sizes. Then it gets a row of its own.
    final large = MediaQuery.textScalerOf(context).scale(16) > 22;

    return TffCard(
      padding: EdgeInsets.zero,
      child: large
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                from,
                CustomPaint(
                  painter: RouteTrackPainter(part: RouteTrackPart.through, markColor: cs.primary, lineColor: cs.primary, x: LocationField.trackX),
                  child: Row(children: [
                    const Expanded(child: divider),
                    Padding(padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm), child: swap),
                  ]),
                ),
                to,
              ],
            )
          : Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      from,
                      // Through the gap the 1 dp divider leaves in the track.
                      CustomPaint(
                        painter: RouteTrackPainter(part: RouteTrackPart.through, markColor: cs.primary, lineColor: cs.primary, x: LocationField.trackX),
                        child: divider,
                      ),
                      to,
                    ],
                  ),
                ),
                Padding(padding: const EdgeInsetsDirectional.only(start: AppSpacing.xs, end: AppSpacing.sm), child: swap),
              ],
            ),
    );
  }
}
