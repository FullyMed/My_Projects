import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';

/// "NT$1,490" (or "NT$1.490" in Indonesian).
String formatFare(BuildContext context, int amount) =>
    'NT\$${NumberFormat.decimalPattern(Localizations.localeOf(context).toLanguageTag()).format(amount)}';

/// "105 min"
String formatMinutes(TffLocalizations l10n, int minutes) => '$minutes ${l10n.minutesShort}';

/// Distance, travel time and transfers: "340 km • 105 min • Direct".
String formatFacts(TffLocalizations l10n, FareResult result) =>
    '${result.distanceKm} ${l10n.kmShort} • ${formatMinutes(l10n, result.durationMinutes)} • ${_transferText(l10n, result.transferSummary)}';

String _transferText(TffLocalizations l10n, String keyOrText) => switch (keyOrText) {
      'transfer_direct' => l10n.transferDirect,
      'transfer_one' => l10n.transferOne,
      'transfer_one_to_two' => l10n.transferOneToTwo,
      'transfer_two' => l10n.transferTwo,
      'transfer_needed' => l10n.transferNeeded,
      'transfer_dock_swap' => l10n.transferDockSwap,
      _ => keyOrText,
    };
