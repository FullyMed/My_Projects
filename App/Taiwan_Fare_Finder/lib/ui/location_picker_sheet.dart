import 'dart:async';

import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/location.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_empty_state.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';

/// Bottom-sheet location picker designed for large lists.
///
/// Provides:
/// - Search w/ debounce
/// - Recent + Popular sections when search is empty
/// - Optional grouping (city)
/// - Localized primary + secondary labels
class LocationPickerSheet extends StatefulWidget {
  const LocationPickerSheet({
    super.key,
    required this.title,
    required this.initial,
    required this.recent,
    required this.popular,
    this.enableCityGrouping = true,
  });

  final String title;
  final Location? initial;
  final List<Location> recent;
  final List<Location> popular;
  final bool enableCityGrouping;

  static Future<Location?> show(
    BuildContext context, {
    required String title,
    required Location? initial,
    required List<Location> recent,
    required List<Location> popular,
    bool enableCityGrouping = true,
  }) {
    return showModalBottomSheet<Location>(
      context: context,
      // Root navigator, so the sheet and its scrim cover the shell's bottom
      // bar. On the tab's own navigator the nav tabs stayed tappable under it.
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: Theme.of(context).colorScheme.surface,
      builder: (context) => LocationPickerSheet(
        title: title,
        initial: initial,
        recent: recent,
        popular: popular,
        enableCityGrouping: enableCityGrouping,
      ),
    );
  }

  @override
  State<LocationPickerSheet> createState() => _LocationPickerSheetState();
}

class _LocationPickerSheetState extends State<LocationPickerSheet> {
  final _controller = TextEditingController();
  Timer? _debounce;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _controller.addListener(_onChanged);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.removeListener(_onChanged);
    _controller.dispose();
    super.dispose();
  }

  void _onChanged() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 380), () {
      if (!mounted) return;
      setState(() => _query = _controller.text);
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;

    final q = _query.trim();
    final searching = q.isNotEmpty;
    final results = searching ? LocationService.filter(q) : const <Location>[];

    final bottomPad = MediaQuery.viewInsetsOf(context).bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(AppSpacing.md, 0, AppSpacing.md, AppSpacing.md + bottomPad),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(child: Text(widget.title, style: Theme.of(context).textTheme.titleLarge)),
              IconButton(
                tooltip: l10n.cancel,
                onPressed: () => Navigator.of(context).pop(),
                icon: Icon(Icons.close_rounded, color: cs.onSurface),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(
            controller: _controller,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: Icon(Icons.search_rounded, color: cs.onSurfaceVariant),
              hintText: l10n.locationPickerSearchTitle,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Flexible(
            // Its own Material, because an Ink paints on the nearest one: on the
            // sheet's, scrolled rows showed behind the title and search box.
            child: Material(
              type: MaterialType.transparency,
              child: AnimatedSwitcher(
                duration: TffMotion.of(context, TffMotion.fast),
                switchInCurve: Curves.easeOut,
                switchOutCurve: Curves.easeIn,
                child: searching
                    ? _SearchResultsList(
                        key: const ValueKey('search'),
                        results: results,
                        onPick: (l) => Navigator.of(context).pop(l),
                        selectedId: widget.initial?.id,
                      )
                    : _BrowseSections(
                        key: const ValueKey('browse'),
                        recent: widget.recent,
                        popular: widget.popular,
                        enableCityGrouping: widget.enableCityGrouping,
                        onPick: (l) => Navigator.of(context).pop(l),
                        selectedId: widget.initial?.id,
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SearchResultsList extends StatelessWidget {
  const _SearchResultsList({super.key, required this.results, required this.onPick, required this.selectedId});

  final List<Location> results;
  final ValueChanged<Location> onPick;
  final String? selectedId;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    if (results.isEmpty) {
      return TffEmptyState(title: l10n.locationPickerNoResultsTitle, body: l10n.locationPickerNoResultsBody, icon: Icons.location_off_rounded);
    }
    return ListView.separated(
      itemCount: results.length,
      separatorBuilder: (_, __) => const Divider(),
      itemBuilder: (context, i) => LocationListItem(location: results[i], selected: results[i].id == selectedId, onTap: () => onPick(results[i])),
    );
  }
}

class _BrowseSections extends StatelessWidget {
  const _BrowseSections({super.key, required this.recent, required this.popular, required this.enableCityGrouping, required this.onPick, required this.selectedId});

  final List<Location> recent;
  final List<Location> popular;
  final bool enableCityGrouping;
  final ValueChanged<Location> onPick;
  final String? selectedId;

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final groups = enableCityGrouping ? LocationService.groupByCityEn(places) : const <String, List<Location>>{};

    List<Widget> list(List<Location> locations) => [
          for (final l in locations) ...[
            const Divider(),
            LocationListItem(location: l, selected: l.id == selectedId, onTap: () => onPick(l)),
          ],
        ];

    return ListView(
      children: [
        if (recent.isNotEmpty) ...[
          _SectionHeader(title: l10n.locationPickerRecentTitle),
          ...list(recent),
          const SizedBox(height: AppSpacing.lg),
        ],
        _SectionHeader(title: l10n.locationPickerPopularTitle),
        ...list(popular),
        if (enableCityGrouping) ...[
          const SizedBox(height: AppSpacing.lg),
          _SectionHeader(title: l10n.locationPickerBrowseByCity),
          for (final entry in groups.entries) ...[
            const Divider(),
            _CityGroupTile(locations: entry.value, onPick: onPick, selectedId: selectedId),
          ],
        ],
        const SizedBox(height: AppSpacing.xxl),
      ],
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Semantics(
      header: true,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(AppSpacing.sm, 0, AppSpacing.sm, AppSpacing.sm),
        child: Text(title, style: Theme.of(context).textTheme.titleSmall?.copyWith(color: cs.onSurfaceVariant)),
      ),
    );
  }
}

class _CityGroupTile extends StatefulWidget {
  const _CityGroupTile({required this.locations, required this.onPick, required this.selectedId});

  final List<Location> locations;
  final ValueChanged<Location> onPick;
  final String? selectedId;

  @override
  State<_CityGroupTile> createState() => _CityGroupTileState();
}

class _CityGroupTileState extends State<_CityGroupTile> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final radius = BorderRadius.circular(AppRadius.sm);

    return Column(
      children: [
        Semantics(
          expanded: _expanded,
          child: TffFocusRing(
            radius: radius,
            builder: (context, onFocusChange) => InkWell(
              onFocusChange: onFocusChange,
              borderRadius: radius,
              onTap: () => setState(() => _expanded = !_expanded),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 14),
                child: Row(
                  children: [
                    Expanded(child: Text(widget.locations.first.cityForLocale(TffLocalizations.of(context).locale), style: text.titleMedium)),
                    // How many places are inside.
                    Text('${widget.locations.length}', style: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant, fontFeatures: tabularFigures)),
                    const SizedBox(width: AppSpacing.sm),
                    AnimatedRotation(
                      duration: TffMotion.of(context, TffMotion.medium),
                      curve: TffMotion.easeOut,
                      turns: _expanded ? 0.5 : 0,
                      child: Icon(Icons.expand_more_rounded, color: cs.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        // Built only when open: the biggest city has over 100 stations.
        AnimatedSize(
          duration: TffMotion.of(context, TffMotion.medium),
          curve: TffMotion.easeOut,
          alignment: Alignment.topCenter,
          child: !_expanded
              ? const SizedBox(width: double.infinity)
              : Padding(
                  padding: const EdgeInsetsDirectional.only(start: AppSpacing.md, bottom: AppSpacing.sm),
                  child: Column(
                    children: [
                      for (final l in widget.locations) ...[
                        const Divider(),
                        LocationListItem(location: l, selected: l.id == widget.selectedId, onTap: () => widget.onPick(l)),
                      ],
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}

/// One place in the picker: its name, then a line with the name in the other
/// language, the city, and what stops there.
class LocationListItem extends StatelessWidget {
  const LocationListItem({super.key, required this.location, required this.onTap, required this.selected});

  final Location location;
  final VoidCallback onTap;
  final bool selected;

  /// "台北 • HSR • TRA • MRT", or with the city when the name doesn't already
  /// say it: "礁溪 • Yilan • TRA".
  static String subtitleFor(Location l, TffLocalizations l10n) {
    final modes = [
      if (l.stationId('THSR') != null) TransportMode.hsr,
      if (l.stationId('TRA') != null) TransportMode.tra,
      if (l.metroStations.isNotEmpty) TransportMode.mrt,
    ];
    final city = l.cityForLocale(l10n.locale);
    return [
      if (l.otherNameForLocale(l10n.locale) case final other?) other,
      if (city != l.nameForLocale(l10n.locale)) city,
      if (modes.isNotEmpty) l10n.modesLabel(modes),
    ].join(' • ');
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final text = Theme.of(context).textTheme;
    final radius = BorderRadius.circular(AppRadius.sm);

    return Semantics(
      selected: selected,
      child: TffFocusRing(
        radius: radius,
        builder: (context, onFocusChange) => InkWell(
          onFocusChange: onFocusChange,
          borderRadius: radius,
          onTap: onTap,
          child: Ink(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 11),
            decoration: BoxDecoration(borderRadius: radius, color: selected ? cs.primaryContainer : null),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(location.nameForLocale(l10n.locale), style: text.titleMedium?.copyWith(color: selected ? cs.onPrimaryContainer : null)),
                      const SizedBox(height: 2),
                      Text(subtitleFor(location, l10n), style: text.bodySmall?.copyWith(color: selected ? cs.onPrimaryContainer : cs.onSurfaceVariant)),
                    ],
                  ),
                ),
                if (selected) ...[
                  const SizedBox(width: 12),
                  Icon(Icons.check_rounded, color: cs.onPrimaryContainer),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
