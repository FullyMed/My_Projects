import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/controllers/favorites_controller.dart';
import 'package:taiwan_fare_finder/controllers/history_controller.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/search_history_entry.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/favorites_service.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/services/analytics_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_button.dart';
import 'package:taiwan_fare_finder/ui/tff_empty_state.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';
import 'package:taiwan_fare_finder/ui/fare_format.dart';
import 'package:taiwan_fare_finder/ui/tff_field_layout.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_picker.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';
import 'package:taiwan_fare_finder/ui/tff_route_board.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';
import 'package:taiwan_fare_finder/ui/tff_route_sign.dart';
import 'package:taiwan_fare_finder/ui/tff_error_card.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';

class SearchPage extends StatefulWidget {
  const SearchPage({super.key});

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  Location? _origin;
  Location? _destination;
  TransportMode? _mode = TransportMode.hsr;

  /// Id of the last query the form was filled from. A new query (e.g. a
  /// re-run started from the Saved page) refills the form once.
  String? _syncedQueryId;

  void _syncFormWith(FareController fare) {
    final last = fare.lastQuery;
    if (last == null || last.id == _syncedQueryId) return;
    _syncedQueryId = last.id;
    _origin = LocationService.resolve(last.origin);
    _destination = LocationService.resolve(last.destination);
    if (last.modes.isNotEmpty) _mode = last.modes.first;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final fare = context.watch<FareController>();
    _syncFormWith(fare);
    final snack = fare.snackMessage;
    if (snack != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!context.mounted) return;
        final msg = switch (snack) {
          'showing_cached_results' => l10n.showingCachedResults,
          _ => '',
        };
        if (msg.isNotEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(msg),
              behavior: SnackBarBehavior.floating,
              duration: const Duration(seconds: 3),
            ),
          );
        }
        context.read<FareController>().consumeSnackMessage();
      });
    }
    final settings = context.watch<SettingsController>();
    final favorites = context.watch<FavoritesController>();
    final history = context.watch<HistoryController>();

    final canSearch = _origin != null && _destination != null && _origin!.id != _destination!.id && _mode != null;

    final recentLocations = _recentFromHistory(history.history);

    // Everything below describes the route that was actually searched
    // (lastQuery), which can differ from the form once the user edits it.
    final lastQuery = fare.lastQuery;
    final resultsEmpty = fare.results.isEmpty;
    final result = resultsEmpty ? null : fare.results.first;

    return TffPageScaffold(
      title: l10n.tabSearch,
      edgeToEdge: true,
      actions: [
        IconButton(
          tooltip: l10n.settings,
          onPressed: () => context.push('/settings'),
          icon: const Icon(Icons.tune_rounded),
        ),
      ],
      child: TffFieldLayout(
        form: (context) => _SearchForm(
          origin: _origin,
          destination: _destination,
          mode: _mode,
          recent: recentLocations,
          onOriginChanged: (v) => setState(() => _origin = v),
          onDestinationChanged: (v) => setState(() => _destination = v),
          onSwap: () {
            setState(() {
              final a = _origin;
              _origin = _destination;
              _destination = a;
            });
          },
          onModeChanged: (m) => setState(() => _mode = m),
          onSearch: canSearch
              ? () async {
                  final mode = _mode;
                  if (mode == null) return;
                  final fareCtrl = context.read<FareController>();
                  final histCtrl = context.read<HistoryController>();
                  context.read<AnalyticsService>().logEvent('search_run', params: {'type': 'single', 'mode': mode.storageKey});
                  // Read before the await: the form can change while it loads.
                  final origin = _origin!.queryToken;
                  final destination = _destination!.queryToken;
                  await fareCtrl.search(origin: origin, destination: destination, modes: [mode], offline: settings.offlineMode, dataMode: settings.dataMode);
                  await histCtrl.add(origin: origin, destination: destination, modes: [mode]);
                }
              : null,
          isLoading: fare.isLoading,
        ),
        results: _ResultsCard(
          result: result,
          lastQuery: lastQuery,
          resultsEmpty: resultsEmpty,
          unservedModes: fare.unservedModes,
          splitFare: fare.splitFareModes.isNotEmpty,
          isLoading: fare.isLoading,
          errorKey: fare.errorMessage,
          hasSearched: fare.hasSearched,
          inputsComplete: canSearch,
          isFavorite: lastQuery != null && favorites.isFavorite(origin: lastQuery.origin, destination: lastQuery.destination, modes: lastQuery.modes),
          onToggleFavorite: lastQuery == null
              ? null
              : () async {
                  context.read<AnalyticsService>().logEvent('favorite_toggle', params: {'mode': lastQuery.modes.map((m) => m.storageKey).join(',')});
                  final messenger = ScaffoldMessenger.of(context);
                  final done = await context.read<FavoritesController>().toggleFavorite(origin: lastQuery.origin, destination: lastQuery.destination, modes: lastQuery.modes);
                  if (!done) messenger.showSnackBar(SnackBar(content: Text(l10n.favoritesFull(FavoritesService.maxItems)), behavior: SnackBarBehavior.floating));
                },
          onRetry: fare.canRetry ? () => context.read<FareController>().retryLast(offline: settings.offlineMode, dataMode: settings.dataMode) : null,
        ),
      ),
    );
  }
}

List<Location> _recentFromHistory(List<SearchHistoryEntry> history) {
  final seen = <String>{};
  final out = <Location>[];
  for (final entry in history) {
    final originRaw = entry.origin;
    final destRaw = entry.destination;
    final a = LocationService.findByAnyName(originRaw);
    if (a != null && seen.add(a.id)) out.add(a);
    final b = LocationService.findByAnyName(destRaw);
    if (b != null && seen.add(b.id)) out.add(b);
    if (out.length >= 8) break;
  }
  return out;
}

/// The search form, for the blue field.
class _SearchForm extends StatelessWidget {
  const _SearchForm({
    required this.origin,
    required this.destination,
    required this.mode,
    required this.recent,
    required this.onOriginChanged,
    required this.onDestinationChanged,
    required this.onSwap,
    required this.onModeChanged,
    required this.onSearch,
    required this.isLoading,
  });

  final Location? origin;
  final Location? destination;
  final TransportMode? mode;
  final List<Location> recent;
  final ValueChanged<Location?> onOriginChanged;
  final ValueChanged<Location?> onDestinationChanged;
  final VoidCallback onSwap;
  final ValueChanged<TransportMode?> onModeChanged;
  final VoidCallback? onSearch;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TffRouteBoard(
          origin: origin,
          destination: destination,
          recent: recent,
          onOriginChanged: onOriginChanged,
          onDestinationChanged: onDestinationChanged,
          onSwap: onSwap,
          enabled: !isLoading,
        ),
        const SizedBox(height: AppSpacing.md),
        Semantics(
          container: true,
          explicitChildNodes: true,
          label: l10n.transportMode,
          child: TffModePicker(
            selected: {if (mode != null) mode!},
            // Tapping the picked mode again clears it.
            onToggle: (m) => onModeChanged(m == mode ? null : m),
            enabled: !isLoading,
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        TffPrimaryButton(label: l10n.searchFares, icon: Icons.search_rounded, isLoading: isLoading, onPressed: onSearch),
        if (!isLoading && onSearch == null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(
              l10n.searchDisabledHelper,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ),
      ],
    );
  }
}

class _ResultsCard extends StatelessWidget {
  const _ResultsCard({
    required this.result,
    required this.lastQuery,
    required this.resultsEmpty,
    required this.unservedModes,
    required this.splitFare,
    required this.isLoading,
    required this.errorKey,
    required this.hasSearched,
    required this.inputsComplete,
    required this.isFavorite,
    required this.onToggleFavorite,
    required this.onRetry,
  });

  final FareResult? result;

  /// The route that was searched, which the form may no longer show.
  final RouteQuery? lastQuery;
  final bool resultsEmpty;
  final List<TransportMode> unservedModes;
  final bool splitFare;
  final bool isLoading;
  final String? errorKey;
  final bool hasSearched;
  final bool inputsComplete;
  final bool isFavorite;
  final VoidCallback? onToggleFavorite;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);

    TffRouteSign? sign(RouteLineKind line, {String? facts}) => lastQuery == null
        ? null
        : TffRouteSign(
            origin: LocationService.resolve(lastQuery!.origin),
            destination: LocationService.resolve(lastQuery!.destination),
            line: line,
            facts: facts,
            showFacts: true,
          );

    if (isLoading) {
      return FareResultSkeletonCard(sign: sign(RouteLineKind.pending));
    }

    if (errorKey == 'offline_no_cache') {
      return TffEmptyState(title: l10n.noResults, body: l10n.offlineNoCache, icon: Icons.wifi_off_rounded);
    }

    if (errorKey == 'search_failed') {
      return TffErrorCard(title: l10n.errorTitle, message: l10n.errorSearchFailed, onRetry: onRetry);
    }

    if (!hasSearched) {
      if (!inputsComplete) {
        return TffEmptyState(title: l10n.searchEmptyPickTitle, body: l10n.searchEmptyPickBody, icon: Icons.place_rounded);
      }
      return TffEmptyState(title: l10n.searchEmptyReadyTitle, body: l10n.searchEmptyReadyBody, icon: Icons.search_rounded);
    }

    if (resultsEmpty && splitFare) {
      return TffEmptyState(title: l10n.routeSplitFareTitle, body: l10n.routeSplitFareBody, icon: Icons.call_split_rounded);
    }

    if (resultsEmpty && unservedModes.isNotEmpty) {
      return TffEmptyState(
        title: l10n.routeNotServedTitle,
        body: l10n.routeNotServedBody(l10n.modesLabel(unservedModes)),
        icon: Icons.do_not_disturb_alt_rounded,
      );
    }

    if (resultsEmpty) {
      return TffEmptyState(
        title: l10n.searchEmptyNoResultsTitle,
        body: l10n.searchEmptyNoResultsBody,
        icon: Icons.search_off_rounded,
        action: TffTextButton(label: l10n.retry, icon: Icons.refresh_rounded, onPressed: onRetry),
      );
    }

    if (result == null) {
      return TffEmptyState(title: l10n.searchEmptyNoResultsTitle, body: l10n.searchEmptyNoResultsBody, icon: Icons.search_off_rounded);
    }

    final cs = Theme.of(context).colorScheme;
    return FareResultCard(
      result: result!,
      sign: sign(RouteLineKind.of([result!]), facts: formatFacts(l10n, result!)),
      trailing: IconButton(
        tooltip: isFavorite ? l10n.unfavorite : l10n.favorite,
        onPressed: onToggleFavorite,
        icon: Icon(isFavorite ? Icons.bookmark_rounded : Icons.bookmark_border_rounded, color: isFavorite ? cs.primary : cs.onSurfaceVariant),
      ),
    );
  }
}
