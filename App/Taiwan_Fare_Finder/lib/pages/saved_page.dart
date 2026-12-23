import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/controllers/favorites_controller.dart';
import 'package:taiwan_fare_finder/controllers/history_controller.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/models/favorite_route.dart';
import 'package:taiwan_fare_finder/models/search_history_entry.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/nav.dart';
import 'package:taiwan_fare_finder/services/analytics_service.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';
import 'package:taiwan_fare_finder/ui/tff_adaptive.dart';
import 'package:taiwan_fare_finder/ui/tff_button.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_empty_state.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';
import 'package:taiwan_fare_finder/ui/tff_plate.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';

class SavedPage extends StatefulWidget {
  const SavedPage({super.key});

  @override
  State<SavedPage> createState() => _SavedPageState();
}

class _SavedPageState extends State<SavedPage>
    with SingleTickerProviderStateMixin {
  // Created eagerly: on wide layouts the tab bar is never built, and a lazy
  // initializer would first run inside dispose() and throw.
  late final TabController _tab;

  @override
  void initState() {
    super.initState();
    _tab = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tab.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final fav = context.watch<FavoritesController>();
    final hist = context.watch<HistoryController>();
    final settings = context.watch<SettingsController>();
    final isWide = TffAdaptive.isWide(context);

    final favContent = _buildFavoritesContent(context, l10n, fav, settings);
    final histContent = _buildHistoryContent(context, l10n, hist, settings, showHeader: !isWide);

    return TffPageScaffold(
      title: l10n.tabSaved,
      actions: [
        IconButton(
          tooltip: l10n.settings,
          onPressed: () => context.push('/settings'),
          icon: const Icon(Icons.tune_rounded),
        ),
      ],
      child: isWide
          ? _WideLayout(
              favContent: favContent,
              histContent: histContent,
              favCount: fav.favorites.length,
              histCount: hist.history.length,
              onClearHistory: hist.history.isEmpty
                  ? null
                  : () async {
                      final histCtrl = context.read<HistoryController>();
                      final confirmed = await _confirmClearHistory(context);
                      if (confirmed != true) return;
                      await histCtrl.clear();
                    },
            )
          : _NarrowLayout(
              tab: _tab,
              favContent: favContent,
              histContent: histContent,
            ),
    );
  }

  Widget _buildFavoritesContent(
    BuildContext context,
    TffLocalizations l10n,
    FavoritesController fav,
    SettingsController settings,
  ) {
    if (fav.isLoading) return const RouteTileSkeletonList();
    if (fav.favorites.isEmpty) {
      return TffEmptyState(
        title: l10n.emptyFavorites,
        body: l10n.emptyFavoritesBody,
        icon: Icons.bookmark_border_rounded,
      );
    }
    return _FavoritesList(
      items: fav.favorites,
      offline: settings.offlineMode,
      dataMode: settings.dataMode,
    );
  }

  Widget _buildHistoryContent(
    BuildContext context,
    TffLocalizations l10n,
    HistoryController hist,
    SettingsController settings, {
    bool showHeader = true,
  }) {
    if (hist.isLoading) return const RouteTileSkeletonList();
    if (hist.history.isEmpty) {
      return TffEmptyState(
        title: l10n.emptyHistory,
        body: l10n.emptyHistoryBody,
        icon: Icons.history_rounded,
      );
    }
    return _HistoryList(
      items: hist.history,
      offline: settings.offlineMode,
      dataMode: settings.dataMode,
      showHeader: showHeader,
    );
  }
}

// ── Wide layout: two side-by-side columns ─────────────────────────────────────

class _WideLayout extends StatelessWidget {
  const _WideLayout({
    required this.favContent,
    required this.histContent,
    required this.favCount,
    required this.histCount,
    required this.onClearHistory,
  });

  final Widget favContent;
  final Widget histContent;
  final int favCount;
  final int histCount;
  final VoidCallback? onClearHistory;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);

    // Same minimum height on both headers (History's has a 48 dp "Clear all"
    // button), so the two lists start level.
    Widget column(String title, int count, Widget content, {Widget? action}) => Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(AppSpacing.md, 12, AppSpacing.md, 0),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Row(
                    children: [
                      // Title and count sit together; the action goes to the right.
                      Expanded(
                        child: Row(
                          children: [
                            Flexible(child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
                            if (count > 0) ...[
                              const SizedBox(width: 10),
                              _Count(count),
                            ],
                          ],
                        ),
                      ),
                      if (action != null) Flexible(child: Align(alignment: AlignmentDirectional.centerEnd, child: action)),
                    ],
                  ),
                ),
              ),
              Expanded(child: content),
            ],
          ),
        );

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        column(l10n.favorites, favCount, favContent),
        const VerticalDivider(),
        column(
          l10n.history,
          histCount,
          histContent,
          action: histCount == 0 ? null : TffTextButton(label: l10n.clearAll, icon: Icons.delete_sweep_rounded, onPressed: onClearHistory),
        ),
      ],
    );
  }
}

class _Count extends StatelessWidget {
  const _Count(this.count);

  final int count;

  @override
  Widget build(BuildContext context) => Text(
        '$count',
        style: Theme.of(context)
            .textTheme
            .titleLarge
            ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant, fontWeight: FontWeight.w500, fontFeatures: tabularFigures),
      );
}

// ── Narrow layout: tabbed ─────────────────────────────────────────────────────

class _NarrowLayout extends StatelessWidget {
  const _NarrowLayout({
    required this.tab,
    required this.favContent,
    required this.histContent,
  });

  final TabController tab;
  final Widget favContent;
  final Widget histContent;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // The tabs belong to the blue field that continues from the app bar.
        Theme(data: fieldTheme(context), child: Builder(builder: _tabs)),
        Expanded(
          child: TabBarView(
            controller: tab,
            children: [favContent, histContent],
          ),
        ),
      ],
    );
  }

  Widget _tabs(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final label = Theme.of(context).textTheme.labelLarge;
    final radius = BorderRadius.circular(AppRadius.sm);

    return Material(
      color: cs.surface,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.xs, AppSpacing.md, AppSpacing.md),
        child: Material(
          color: cs.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(AppRadius.md),
          child: Padding(
            padding: const EdgeInsets.all(4),
            child: TabBar(
              controller: tab,
              dividerHeight: 0,
              // The fill covers the whole tab, so longer labels ("Saved
              // routes", "Rute tersimpan") never spill outside it.
              indicatorSize: TabBarIndicatorSize.tab,
              splashBorderRadius: radius,
              labelPadding: const EdgeInsets.symmetric(horizontal: 12),
              indicator: BoxDecoration(color: cs.primary, borderRadius: radius),
              labelColor: cs.onPrimary,
              unselectedLabelColor: cs.onSurface,
              labelStyle: label,
              unselectedLabelStyle: label,
              // A tab label is one line; with large system text it shrinks
              // to fit instead of being clipped ("Rute tersim" at 200%).
              tabs: [
                for (final label in [l10n.favorites, l10n.history])
                  Tab(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(label, maxLines: 1),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Favorites list ─────────────────────────────────────────────────────────────

class _FavoritesList extends StatelessWidget {
  const _FavoritesList({
    required this.items,
    required this.offline,
    required this.dataMode,
  });

  final List<FavoriteRoute> items;
  final bool offline;
  final DataMode dataMode;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(
          AppSpacing.md, AppSpacing.md, AppSpacing.md, AppSpacing.xxl),
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (context, i) {
        final f = items[i];
        final favController = context.read<FavoritesController>();
        return Dismissible(
          key: ValueKey('fav_${f.id}'),
          direction: DismissDirection.endToStart,
          background: const _SwipeDeleteBg(),
          onDismissed: (_) => favController.remove(f.id),
          child: _RouteTile(
            title: LocationService.routeLabel(
                f.origin, f.destination, l10n.locale),
            modes: f.modes,
            onRun: () => _rerunSaved(context,
                type: 'favorite',
                origin: f.origin,
                destination: f.destination,
                modes: f.modes,
                offline: offline,
                dataMode: dataMode),
            trailing: IconButton(
              tooltip: l10n.delete,
              onPressed: () => favController.remove(f.id),
              icon: Icon(Icons.delete_outline_rounded,
                  color: cs.onSurfaceVariant),
            ),
          ),
        );
      },
    );
  }

}

// ── History list ──────────────────────────────────────────────────────────────

class _HistoryList extends StatelessWidget {
  const _HistoryList({
    required this.items,
    required this.offline,
    required this.dataMode,
    this.showHeader = true,
  });

  final List<SearchHistoryEntry> items;
  final bool offline;
  final DataMode dataMode;
  final bool showHeader;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final histController = context.read<HistoryController>();

    return Column(
      children: [
        // The tab above already says "History".
        if (showHeader)
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.xs, AppSpacing.xs, 0),
            child: Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TffTextButton(
                label: l10n.clearAll,
                icon: Icons.delete_sweep_rounded,
                onPressed: () async {
                  final confirmed = await _confirmClearHistory(context);
                  if (confirmed != true) return;
                  await histController.clear();
                },
              ),
            ),
          ),
        Expanded(
          child: ListView.separated(
            padding: EdgeInsets.fromLTRB(
                AppSpacing.md, showHeader ? AppSpacing.xs : AppSpacing.md, AppSpacing.md, AppSpacing.xxl),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (context, i) {
              final h = items[i];
              return Dismissible(
                key: ValueKey('hist_${h.id}'),
                direction: DismissDirection.endToStart,
                background: const _SwipeDeleteBg(),
                onDismissed: (_) => histController.remove(h.id),
                child: _RouteTile(
                  title: LocationService.routeLabel(
                      h.origin, h.destination, l10n.locale),
                  modes: h.modes,
                  onRun: () => _rerunSaved(context,
                      type: 'history',
                      origin: h.origin,
                      destination: h.destination,
                      modes: h.modes,
                      offline: offline,
                      dataMode: dataMode),
                  trailing: IconButton(
                    tooltip: l10n.delete,
                    onPressed: () => histController.remove(h.id),
                    icon: Icon(Icons.delete_outline_rounded,
                        color: cs.onSurfaceVariant),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }

}

// ── Shared tile ───────────────────────────────────────────────────────────────

class _RouteTile extends StatelessWidget {
  const _RouteTile({
    required this.title,
    required this.modes,
    required this.onRun,
    required this.trailing,
  });

  final String title;
  final List<TransportMode> modes;
  final VoidCallback onRun;
  final Widget trailing;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final l10n = TffLocalizations.of(context);

    // An InkWell (not a bare GestureDetector) so tapping the tile shows a
    // ripple; TffCard's transparent Material lets it paint above the card.
    return TffCard(
      padding: EdgeInsets.zero,
      child: TffFocusRing(
        radius: BorderRadius.circular(AppRadius.md),
        builder: (context, onFocusChange) => InkWell(
          onFocusChange: onFocusChange,
          onTap: onRun,
          child: Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(12, 12, AppSpacing.xs, 12),
            child: LayoutBuilder(
              builder: (context, constraints) {
                // On phones the labelled button would squeeze the route name
                // down to a few letters; the whole tile re-runs anyway, so go
                // icon-only.
                final compact = constraints.maxWidth < 480;
                // With large system text on a phone, the two buttons beside
                // the route left it narrower than "Kaohsiung" at 200%, so the
                // name got cut. Then the buttons move under the route.
                final stacked = compact && MediaQuery.textScalerOf(context).scale(16) > 24;
                final label = Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: text.titleMedium),
                    const SizedBox(height: 2),
                    Text(l10n.modesLabel(modes), style: text.bodySmall?.copyWith(color: cs.onSurfaceVariant)),
                  ],
                );
                final actions = [
                  trailing,
                  if (compact)
                    IconButton(
                      tooltip: l10n.rerun,
                      onPressed: onRun,
                      icon: Icon(Icons.play_arrow_rounded, color: cs.primary),
                    )
                  else
                    TffTextButton(label: l10n.rerun, icon: Icons.play_arrow_rounded, onPressed: onRun),
                ];
                if (stacked) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      label,
                      Row(mainAxisAlignment: MainAxisAlignment.end, children: actions),
                    ],
                  );
                }
                return Row(
                  children: [
                    // The plate says which page the route opens on: its one
                    // mode, or a comparison.
                    if (constraints.maxWidth >= 300) ...[
                      if (modes.length == 1) TffPlate.mode(modes.first) else const TffPlate(icon: Icons.compare_arrows_rounded),
                      const SizedBox(width: 12),
                    ],
                    Expanded(child: label),
                    const SizedBox(width: AppSpacing.xs),
                    ...actions,
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/// Re-runs a saved route: single-mode routes open on Search, multi-mode ones on
/// Compare. Navigates first so the page's loading skeleton is visible while
/// the search runs; the page refills its form from the new query.
void _rerunSaved(
  BuildContext context, {
  required String type,
  required String origin,
  required String destination,
  required List<TransportMode> modes,
  required bool offline,
  required DataMode dataMode,
}) {
  final single = modes.length == 1;
  final FareController fareCtrl = single
      ? context.read<FareController>()
      : context.read<CompareFareController>();
  final histCtrl = context.read<HistoryController>();
  context.read<AnalyticsService>().logEvent('saved_rerun', params: {
    'type': type,
    'modes': modes.map((e) => e.storageKey).join(','),
  });

  context.go(single ? AppRoutes.search : AppRoutes.compare);
  unawaited(fareCtrl
      .search(
          origin: origin,
          destination: destination,
          modes: modes,
          offline: offline,
          dataMode: dataMode)
      .then((_) => histCtrl.add(
          origin: origin, destination: destination, modes: modes)));
}

Future<bool?> _confirmClearHistory(BuildContext context) async {
  final l10n = TffLocalizations.of(context);
  return showDialog<bool>(
    context: context,
    builder: (context) {
      return AlertDialog(
        title: Text(l10n.clearHistory),
        content: Text(l10n.confirmDialogBody),
        actions: [
          TextButton(
              onPressed: () => context.pop(false), child: Text(l10n.cancel)),
          FilledButton(
              onPressed: () => context.pop(true), child: Text(l10n.confirm)),
        ],
      );
    },
  );
}

class _SwipeDeleteBg extends StatelessWidget {
  const _SwipeDeleteBg();

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Container(
      alignment: Alignment.centerRight,
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
      decoration: BoxDecoration(
        color: cs.errorContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Icon(Icons.delete_rounded, color: cs.onErrorContainer),
    );
  }
}
