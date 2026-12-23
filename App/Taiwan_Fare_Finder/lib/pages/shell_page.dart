import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_adaptive.dart';

class ShellPage extends StatelessWidget {
  const ShellPage({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  void _onDestinationSelected(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    final useRail = TffAdaptive.useNavRail(context);
    final extendRail = TffAdaptive.useExtendedNavRail(context);

    final destinations = [
      (icon: Icons.search_rounded, label: l10n.tabSearch),
      (icon: Icons.compare_arrows_rounded, label: l10n.tabCompare),
      (icon: Icons.bookmark_rounded, label: l10n.tabSaved),
    ];

    // ── Wide: NavigationRail on the left ─────────────────────────────────
    if (useRail) {
      final sign = TffSignColors.of(context);
      final label = textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w600);
      return Scaffold(
        body: Row(
          children: [
            Theme(
              data: fieldTheme(context),
              child: NavigationRail(
                extended: extendRail,
                minExtendedWidth: 208,
                // Icons alone would be a guess, so the narrow rail has labels too.
                labelType: extendRail ? NavigationRailLabelType.none : NavigationRailLabelType.all,
                selectedIndex: navigationShell.currentIndex,
                onDestinationSelected: _onDestinationSelected,
                backgroundColor: sign.fieldDeep,
                indicatorColor: sign.onField,
                indicatorShape: _indicatorShape,
                selectedIconTheme: IconThemeData(color: sign.field),
                unselectedIconTheme: IconThemeData(color: sign.onFieldMuted),
                selectedLabelTextStyle: label?.copyWith(color: sign.onField),
                unselectedLabelTextStyle: label?.copyWith(color: sign.onFieldMuted),
                destinations: [
                  for (final d in destinations)
                    NavigationRailDestination(
                      icon: Icon(d.icon),
                      label: Text(d.label),
                    ),
                ],
              ),
            ),
            // The rail keeps clear of a notch on its side, so the page
            // shouldn't leave room for it a second time.
            Expanded(
              child: MediaQuery.removePadding(
                context: context,
                removeLeft: true,
                child: navigationShell,
              ),
            ),
          ],
        ),
      );
    }

    // ── Narrow: bottom NavigationBar ─────────────────────────────────────
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: cs.surface,
          border: Border(top: BorderSide(color: cs.outlineVariant)),
        ),
        child: NavigationBarTheme(
          data: NavigationBarThemeData(
            backgroundColor: Colors.transparent,
            surfaceTintColor: Colors.transparent,
            elevation: 0,
            indicatorColor: cs.primary,
            indicatorShape: _indicatorShape,
            labelTextStyle: WidgetStateProperty.resolveWith((states) => textTheme.labelMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                  color: states.contains(WidgetState.selected) ? cs.onSurface : cs.onSurfaceVariant,
                )),
            iconTheme: WidgetStateProperty.resolveWith((states) =>
                IconThemeData(color: states.contains(WidgetState.selected) ? cs.onPrimary : cs.onSurfaceVariant)),
          ),
          child: NavigationBar(
            height: 72,
            selectedIndex: navigationShell.currentIndex,
            onDestinationSelected: _onDestinationSelected,
            destinations: [
              for (final d in destinations)
                NavigationDestination(icon: Icon(d.icon), label: d.label),
            ],
          ),
        ),
      ),
    );
  }
}

const _indicatorShape = RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(AppRadius.sm)));
