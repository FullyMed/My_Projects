import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_icon.dart';

/// A small blue pictogram plate, like the ones on station signs. Decoration
/// only: the text beside it says the same thing.
class TffPlate extends StatelessWidget {
  const TffPlate({super.key, required IconData this.icon, this.background, this.foreground}) : mode = null;
  const TffPlate.mode(TransportMode this.mode, {super.key, this.background, this.foreground}) : icon = null;

  final IconData? icon;
  final TransportMode? mode;
  final Color? background;
  final Color? foreground;

  @override
  Widget build(BuildContext context) {
    final sign = TffSignColors.of(context);
    final fg = foreground ?? sign.onField;
    return ExcludeSemantics(
      child: Container(
        width: 40,
        height: 40,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: background ?? sign.field, borderRadius: BorderRadius.circular(AppRadius.sm)),
        child: mode != null ? TffModeIcon(mode!, color: fg) : Icon(icon, size: 24, color: fg),
      ),
    );
  }
}
