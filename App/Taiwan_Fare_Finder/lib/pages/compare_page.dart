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
import 'package:taiwan_fare_finder/ui/tff_adaptive.dart';
import 'package:taiwan_fare_finder/ui/fare_result_card.dart';
import 'package:taiwan_fare_finder/ui/location_field.dart';
import 'package:taiwan_fare_finder/ui/tff_button.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_empty_state.dart';
import 'package:taiwan_fare_finder/ui/tff_error_card.dart';
import 'package:taiwan_fare_finder/ui/tff_mode_chip.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';
import 'package:taiwan_fare_finder/ui/tff_swap_button.dart';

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
    _origin = LocationService.findByAnyName(last.origin) ?? Location.fromRaw(last.origin);
    _destination = LocationService.findByAnyName(last.destination) ?? Location.fromRaw(last.destination);
    _modes
      ..clear()
      ..addAll(last.modes);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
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

    final canCompare = _origin != null &&
        _destination != null &&
        _origin!.id != _destination!.id &&
        _modes.isNotEmpty;
    final recentLocations = _recentFromHistory(history.history);

    final sorted = [...fare.results]
      ..sort((a, b) => _compareResults(a, b, _sort));

    return TffPageScaffold(
      title: l10n.tabCompare,
      actions: [
        IconButton(
          tooltip: l10n.settings,
          onPressed: () => context.push('/settings'),
          icon: Icon(Icons.tune_rounded, color: cs.onSurface),
        ),
        const SizedBox(width: AppSpacing.sm),
      ],
      child: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = TffAdaptive.isWide(context);

          final form = TffCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                        child: Text(l10n.compareFares,
                            style: Theme.of(context).textTheme.titleLarge)),
                    TffSwapButton(
                      tooltip: l10n.swap,
                      enabled: !fare.isLoading,
                      onPressed: () {
                        if (_origin == null || _destination == null) return;
                        setState(() {
                          final a = _origin;
                          _origin = _destination;
                          _destination = a;
                        });
                      },
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(l10n.compareHint,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(color: cs.onSurfaceVariant),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis),
                const SizedBox(height: AppSpacing.lg),
                LocationField(
                    label: l10n.origin,
                    value: _origin,
                    recent: recentLocations,
                    popular: LocationService.popular(),
                    onChanged: (v) => setState(() => _origin = v),
                    enabled: !fare.isLoading),
                const SizedBox(height: AppSpacing.md),
                LocationField(
                    label: l10n.destination,
                    value: _destination,
                    recent: recentLocations,
                    popular: LocationService.popular(),
                    onChanged: (v) => setState(() => _destination = v),
                    enabled: !fare.isLoading),
                const SizedBox(height: AppSpacing.lg),
                Text(l10n.transportModes,
                    style: Theme.of(context)
                        .textTheme
                        .labelLarge
                        ?.copyWith(color: cs.onSurfaceVariant)),
                const SizedBox(height: AppSpacing.sm),
                // Wraps the buttons onto their own line when a translation
                // is too long to share one row (e.g. Indonesian on phones).
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(l10n.compareSelectedCountLabel(_modes.length),
                        style: Theme.of(context)
                            .textTheme
                            .bodySmall
                            ?.copyWith(color: cs.onSurfaceVariant)),
                    Wrap(
                      children: [
                        TffTextButton(
                          label: l10n.selectAll,
                          icon: Icons.select_all_rounded,
                          onPressed: fare.isLoading
                              ? null
                              : () {
                                  setState(() {
                                    _modes
                                      ..clear()
                                      ..addAll(TransportMode.values);
                                  });
                                },
                        ),
                        TffTextButton(
                          label: l10n.clear,
                          icon: Icons.clear_all_rounded,
                          onPressed: (fare.isLoading || _modes.isEmpty)
                              ? null
                              : () => setState(() => _modes.clear()),
                        ),
                      ],
                    ),
                  ],
                ),
                Wrap(
                  spacing: 10,
                  runSpacing: 2, // chips pad their own 48 dp tap target
                  children: [
                    _multiChip(context, TransportMode.hsr, l10n.modesHSR,
                        enabled: !fare.isLoading),
                    _multiChip(context, TransportMode.tra, l10n.modesTRA,
                        enabled: !fare.isLoading),
                    _multiChip(context, TransportMode.mrt, l10n.modesMRT,
                        enabled: !fare.isLoading),
                    _multiChip(context, TransportMode.bus, l10n.modesBus,
                        enabled: !fare.isLoading),
                    _multiChip(
                        context, TransportMode.youBike, l10n.modesYouBike,
                        enabled: !fare.isLoading),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                Row(
                  children: [
                    // Label and dropdown share the row (2:3, dropdown capped at
                    // 220) so long translations wrap between words, not mid-word.
                    Expanded(
                        flex: 2,
                        child: Text(l10n.compareSortLabel,
                            style: Theme.of(context)
                                .textTheme
                                .labelLarge
                                ?.copyWith(color: cs.onSurfaceVariant))),
                    const SizedBox(width: AppSpacing.md),
                    Flexible(
                      flex: 3,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 220),
                        child: DropdownButtonFormField<CompareSort>(
                          value: _sort,
                          // Constrain labels to the field width so long
                          // translations ellipsize instead of overflowing.
                          isExpanded: true,
                          decoration: InputDecoration(
                            isDense: true,
                            contentPadding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 12),
                            filled: true,
                            fillColor: cs.surfaceContainerHighest
                                .withValues(alpha: 0.55),
                            border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(AppRadius.lg),
                                borderSide: BorderSide(
                                    color: cs.outline.withValues(alpha: 0.2))),
                            enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(AppRadius.lg),
                                borderSide: BorderSide(
                                    color: cs.outline.withValues(alpha: 0.2))),
                          ),
                          items: [
                            DropdownMenuItem(
                                value: CompareSort.cheapest,
                                child: Text(l10n.compareSortCheapest,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: CompareSort.fastest,
                                child: Text(l10n.compareSortFastest,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: CompareSort.fewestTransfers,
                                child: Text(l10n.compareSortFewestTransfers,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis)),
                          ],
                          onChanged: fare.isLoading
                              ? null
                              : (v) => setState(
                                  () => _sort = v ?? CompareSort.cheapest),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.lg),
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
                AnimatedSwitcher(
                  duration: TffMotion.of(context, TffMotion.fast),
                  child: (!fare.isLoading && !canCompare)
                      ? Padding(
                          padding: const EdgeInsets.only(top: AppSpacing.sm),
                          child: Text(
                            l10n.compareDisabledHelper,
                            textAlign: TextAlign.center,
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(color: cs.onSurfaceVariant),
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          );

          late final Widget results;
          if (fare.isLoading) {
            results = const CompareResultsSkeletonList();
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
              routeLabel: fare.lastQuery == null
                  ? null
                  : LocationService.routeLabel(fare.lastQuery!.origin,
                      fare.lastQuery!.destination, l10n.locale),
              notes: [
                if (fare.unservedModes.isNotEmpty)
                  (
                    Icons.do_not_disturb_alt_rounded,
                    l10n.routeNotServedList(
                        l10n.modesLabel(fare.unservedModes))
                  ),
                if (fare.splitFareModes.isNotEmpty)
                  (Icons.call_split_rounded, l10n.routeSplitFareList),
              ],
            );
          }

          if (!isWide) {
            return SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.xxl
                ),
              child: Column(
                children: [
                  form,
                  const SizedBox(height: AppSpacing.lg),
                  results
                ],
              ),
            );
          }

          return Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.lg, AppSpacing.lg, AppSpacing.xxl),
            // Capped at 1200 wide, like Search, so cards don't stretch across
            // a big monitor.
            child: Align(
              alignment: AlignmentDirectional.topStart,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1200),
                child: SizedBox(
                  height: constraints.maxHeight,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Flexible(
                        flex: 5,
                        child: SingleChildScrollView(child: form),
                      ),
                      const SizedBox(width: AppSpacing.lg),
                      Flexible(
                        flex: 6,
                        child: SingleChildScrollView(child: results),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _multiChip(BuildContext context, TransportMode mode, String label,
      {required bool enabled}) {
    final selected = _modes.contains(mode);
    return TffModeChip(
      mode: mode,
      selected: selected,
      label: label,
      enabled: enabled,
      onSelected: (v) {
        setState(() {
          if (v) {
            _modes.add(mode);
          } else {
            _modes.remove(mode);
          }
        });
      },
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
  const _CompareResults(
      {required this.results, this.routeLabel, this.notes = const []});

  final List<FareResult> results;

  /// Localized route the results belong to (the form may have been edited).
  final String? routeLabel;

  /// Modes skipped in API mode and why, e.g. "Not served on this route: HSR".
  final List<(IconData, String)> notes;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (icon, note) in notes) ...[
          TffCard(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: [
                Icon(icon, size: 20, color: cs.onSurfaceVariant),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(note,
                      style: Theme.of(context)
                          .textTheme
                          .bodyMedium
                          ?.copyWith(color: cs.onSurfaceVariant)),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        for (final r in results) ...[
          FareResultCard(result: r, subtitle: routeLabel),
          const SizedBox(height: AppSpacing.lg),
        ]
      ],
    );
  }
}