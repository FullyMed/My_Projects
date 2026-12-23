import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/controllers/history_controller.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/models/search_history_entry.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/analytics_service.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';
import 'package:taiwan_fare_finder/ui/text_width.dart';
import 'package:taiwan_fare_finder/ui/tff_button.dart';
import 'package:taiwan_fare_finder/ui/tff_empty_state.dart';
import 'package:taiwan_fare_finder/ui/tff_error_card.dart';
import 'package:taiwan_fare_finder/ui/tff_field_layout.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_picker.dart';
import 'package:taiwan_fare_finder/ui/tff_one_line.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';
import 'package:taiwan_fare_finder/ui/tff_route_board.dart';
import 'package:taiwan_fare_finder/ui/tff_route_line.dart';
import 'package:taiwan_fare_finder/ui/tff_route_sign.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';
import 'package:taiwan_fare_finder/ui/tff_time_board.dart';

class ComparePage extends StatefulWidget {
  const ComparePage({super.key});

  @override
  State<ComparePage> createState() => _ComparePageState();
}

class _ComparePageState extends State<ComparePage> {
  Location? _origin;
  Location? _destination;
  final Set<TransportMode> _modes = {
    TransportMode.hsr,
    TransportMode.tra,
    TransportMode.mrt
  };
  CompareSort _sort = CompareSort.cheapest;

  /// Id of the last query the form was filled from (see SearchPage).
  String? _syncedQueryId;

  void _syncFormWith(FareController fare) {
    final last = fare.lastQuery;
    if (last == null || last.id == _syncedQueryId) return;
    _syncedQueryId = last.id;
    _origin = LocationService.resolve(last.origin);
    _destination = LocationService.resolve(last.destination);
    _modes
      ..clear()
      ..addAll(last.modes);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final fare = context.watch<CompareFareController>();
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
        context.read<CompareFareController>().consumeSnackMessage();
      });
    }
    final settings = context.watch<SettingsController>();
    final history = context.watch<HistoryController>();

    final sorted = [...fare.results]
      ..sort((a, b) => _compareResults(a, b, _sort));

    // The route the results belong to (the form may have been edited since).
    final lastQuery = fare.lastQuery;
    TffRouteSign? sign(RouteLineKind line) => lastQuery == null
        ? null
        : TffRouteSign(
            origin: LocationService.resolve(lastQuery.origin),
            destination: LocationService.resolve(lastQuery.destination),
            line: line,
            standalone: true,
          );

    late final Widget results;
    if (fare.isLoading) {
      results = CompareResultsSkeletonList(
        sign: sign(RouteLineKind.pending),
        count: lastQuery?.modes.length ?? 3,
      );
    } else if (fare.errorMessage == 'offline_no_cache') {
      results = TffEmptyState(
          title: l10n.noResults,
          body: l10n.offlineNoCache,
          icon: Icons.wifi_off_rounded);
    } else if (fare.errorMessage == 'search_failed') {
      results = TffErrorCard(
        title: l10n.errorTitle,
        message: l10n.errorSearchFailed,
        onRetry: fare.canRetry
            ? () => context.read<CompareFareController>().retryLast(
                offline: settings.offlineMode,
                dataMode: settings.dataMode)
            : null,
      );
    } else if (sorted.isEmpty && fare.splitFareModes.isNotEmpty) {
      results = TffEmptyState(
          title: l10n.routeSplitFareTitle,
          body: l10n.routeSplitFareBody,
          icon: Icons.call_split_rounded);
    } else if (sorted.isEmpty && fare.unservedModes.isNotEmpty) {
      results = TffEmptyState(
          title: l10n.routeNotServedTitle,
          body: l10n.routeNotServedBody(
              l10n.modesLabel(fare.unservedModes)),
          icon: Icons.do_not_disturb_alt_rounded);
    } else if (sorted.isEmpty) {
      results = TffEmptyState(
          title: l10n.noResults,
          body: l10n.pickRouteFirst,
          icon: Icons.compare_arrows_rounded);
    } else {
      results = _CompareResults(
        results: sorted,
        sign: sign(RouteLineKind.of(sorted)),
        sort: _sort,
        onSortChanged: (v) => setState(() => _sort = v),
        notes: [
          if (fare.unservedModes.isNotEmpty)
            (
              Icons.do_not_disturb_alt_rounded,
              l10n.routeNotServedList(
                  l10n.modesLabel(fare.unservedModes))
            ),
          if (fare.splitFareModes.isNotEmpty)
            (Icons.call_split_rounded, l10n.routeSplitFareList),
          if (fare.failedModes.isNotEmpty)
            fare.lastSearchOffline
                ? (
                    Icons.wifi_off_rounded,
                    l10n.modesNotSaved(l10n.modesLabel(fare.failedModes))
                  )
                : (
                    Icons.error_outline_rounded,
                    l10n.modesFailed(l10n.modesLabel(fare.failedModes))
                  ),
        ],
      );
    }

    return TffPageScaffold(
      title: l10n.tabCompare,
      edgeToEdge: true,
      actions: [
        IconButton(
          tooltip: l10n.settings,
          onPressed: () => context.push('/settings'),
          icon: const Icon(Icons.tune_rounded),
        ),
      ],
      child: TffFieldLayout(
        form: (context) => _form(context, l10n, fare, settings, _recentFromHistory(history.history)),
        results: results,
      ),
    );
  }

  /// Built inside the field theme (see [TffFieldLayout]).
  Widget _form(BuildContext context, TffLocalizations l10n, FareController fare, SettingsController settings, List<Location> recent) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final canCompare = _origin != null && _destination != null && _origin!.id != _destination!.id && _modes.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l10n.compareHint, style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
        const SizedBox(height: 12),
        TffRouteBoard(
          origin: _origin,
          destination: _destination,
          recent: recent,
          onOriginChanged: (v) => setState(() => _origin = v),
          onDestinationChanged: (v) => setState(() => _destination = v),
          onSwap: () {
            setState(() {
              final a = _origin;
              _origin = _destination;
              _destination = a;
            });
          },
          enabled: !fare.isLoading,
        ),
        const SizedBox(height: AppSpacing.sm),
        // Wraps the buttons onto their own line when a translation is too long
        // to share one row (e.g. Indonesian on phones).
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(l10n.compareSelectedCountLabel(_modes.length), style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
            Wrap(
              children: [
                TffTextButton(
                  label: l10n.selectAll,
                  onPressed: fare.isLoading || _modes.length == TransportMode.values.length
                      ? null
                      : () => setState(() => _modes.addAll(TransportMode.values)),
                ),
                TffTextButton(
                  label: l10n.clear,
                  onPressed: fare.isLoading || _modes.isEmpty ? null : () => setState(() => _modes.clear()),
                ),
              ],
            ),
          ],
        ),
        Semantics(
          container: true,
          explicitChildNodes: true,
          label: l10n.transportModes,
          child: TffModePicker(
            multiple: true,
            selected: _modes,
            onToggle: (m) => setState(() => _modes.contains(m) ? _modes.remove(m) : _modes.add(m)),
            enabled: !fare.isLoading,
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        TffPrimaryButton(
          label: l10n.compareFares,
          icon: Icons.compare_arrows_rounded,
          isLoading: fare.isLoading,
          onPressed: canCompare
              ? () async {
                  final modes = _modes.toList();
                  final fareCtrl = context.read<CompareFareController>();
                  final histCtrl = context.read<HistoryController>();
                  context
                      .read<AnalyticsService>()
                      .logEvent('search_run', params: {
                    'type': 'compare',
                    'modes': modes.map((e) => e.storageKey).join(',')
                  });
                  // Read before the await: the form can change while
                  // it loads.
                  final origin = _origin!.queryToken;
                  final destination = _destination!.queryToken;
                  await fareCtrl.search(
                      origin: origin,
                      destination: destination,
                      modes: modes,
                      offline: settings.offlineMode,
                      dataMode: settings.dataMode);
                  await histCtrl.add(
                      origin: origin,
                      destination: destination,
                      modes: modes);
                }
              : null,
        ),
        if (!fare.isLoading && !canCompare)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(l10n.compareDisabledHelper, style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
          ),
      ],
    );
  }
}

enum CompareSort { cheapest, fastest, fewestTransfers }

int _compareResults(FareResult a, FareResult b, CompareSort sort) {
  final modeOrder = _modeOrderIndex;
  final modeCmp = (modeOrder[a.mode] ?? 99).compareTo(modeOrder[b.mode] ?? 99);
  int cmp;
  switch (sort) {
    case CompareSort.cheapest:
      cmp = a.fares.adult.compareTo(b.fares.adult);
      if (cmp != 0) return cmp;
      cmp = a.durationMinutes.compareTo(b.durationMinutes);
      if (cmp != 0) return cmp;
      return modeCmp;
    case CompareSort.fastest:
      cmp = a.durationMinutes.compareTo(b.durationMinutes);
      if (cmp != 0) return cmp;
      cmp = a.fares.adult.compareTo(b.fares.adult);
      if (cmp != 0) return cmp;
      return modeCmp;
    case CompareSort.fewestTransfers:
      cmp = _transferCount(a.transferSummary)
          .compareTo(_transferCount(b.transferSummary));
      if (cmp != 0) return cmp;
      cmp = a.fares.adult.compareTo(b.fares.adult);
      if (cmp != 0) return cmp;
      cmp = a.durationMinutes.compareTo(b.durationMinutes);
      if (cmp != 0) return cmp;
      return modeCmp;
  }
}

/// "Sort by" and its menu. They share a row 2:3, unless a word of the label
/// would break in the middle; then the menu goes below.
class _SortControl extends StatelessWidget {
  const _SortControl({required this.sort, required this.onChanged});

  final CompareSort sort;
  final ValueChanged<CompareSort> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final style = Theme.of(context).textTheme.titleSmall;
    final label = Text(l10n.compareSortLabel, style: style);
    final menu = DropdownButtonFormField<CompareSort>(
      value: sort,
      // Constrain labels to the field width so long translations shrink
      // instead of overflowing.
      isExpanded: true,
      borderRadius: BorderRadius.circular(AppRadius.md),
      decoration: InputDecoration(
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        fillColor: Theme.of(context).colorScheme.surface,
      ),
      items: [
        DropdownMenuItem(value: CompareSort.cheapest, child: TffOneLine(l10n.compareSortCheapest)),
        DropdownMenuItem(value: CompareSort.fastest, child: TffOneLine(l10n.compareSortFastest)),
        DropdownMenuItem(value: CompareSort.fewestTransfers, child: TffOneLine(l10n.compareSortFewestTransfers)),
      ],
      onChanged: (v) => onChanged(v ?? CompareSort.cheapest),
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        final labelRoom = (constraints.maxWidth - AppSpacing.md) * 2 / 5;
        final fits = l10n.compareSortLabel.split(' ').every((word) => textWidth(context, word, style) <= labelRoom);
        if (!fits) {
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [label, const SizedBox(height: AppSpacing.sm), menu]);
        }
        return Row(
          children: [
            Expanded(flex: 2, child: label),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              flex: 3,
              child: Align(
                alignment: AlignmentDirectional.centerEnd,
                child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 220), child: menu),
              ),
            ),
          ],
        );
      },
    );
  }
}

final Map<TransportMode, int> _modeOrderIndex = {
  TransportMode.hsr: 0,
  TransportMode.tra: 1,
  TransportMode.mrt: 2,
  TransportMode.bus: 3,
  TransportMode.youBike: 4,
};

int _transferCount(String summary) {
  final s = summary.toLowerCase().trim();
  if (s.isEmpty) return 99;
  if (s == 'transfer_direct') return 0;
  if (s == 'transfer_one') return 1;
  if (s == 'transfer_needed') return 1;
  if (s == 'transfer_one_to_two') return 2;
  if (s == 'transfer_two') return 2;
  if (s == 'transfer_dock_swap') return 0;
  if (s.contains('direct')) return 0;
  final m = RegExp(r'\d+').firstMatch(s);
  if (m == null) return 99;
  return int.tryParse(m.group(0)!) ?? 99;
}

List<Location> _recentFromHistory(List<SearchHistoryEntry> history) {
  final seen = <String>{};
  final out = <Location>[];
  for (final entry in history) {
    final a = LocationService.findByAnyName(entry.origin);
    if (a != null && seen.add(a.id)) out.add(a);
    final b = LocationService.findByAnyName(entry.destination);
    if (b != null && seen.add(b.id)) out.add(b);
    if (out.length >= 8) break;
  }
  return out;
}

class _CompareResults extends StatelessWidget {
  const _CompareResults({required this.results, required this.sort, required this.onSortChanged, this.sign, this.notes = const []});

  /// Already sorted.
  final List<FareResult> results;
  final CompareSort sort;
  final ValueChanged<CompareSort> onSortChanged;
  final TffRouteSign? sign;

  /// Modes without a fare in API mode and why, e.g. "Not served on this
  /// route: HSR".
  final List<(IconData, String)> notes;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    const gap = SizedBox(height: AppSpacing.md);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (sign != null) ...[sign!, gap],
        for (final (icon, note) in notes) ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 20, color: cs.onSurfaceVariant),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text(note, style: text.bodyMedium)),
            ],
          ),
          gap,
        ],
        // One result has nothing to sort or compare with.
        if (results.length > 1) ...[
          _SortControl(sort: sort, onChanged: onSortChanged),
          gap,
          TffTimeBoard(results: results),
          gap,
        ],
        for (final (i, r) in results.indexed) ...[
          if (i > 0) gap,
          FareResultCard(result: r),
        ],
      ],
    );
  }
}
