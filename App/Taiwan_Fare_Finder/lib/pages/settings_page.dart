import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:go_router/go_router.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:provider/provider.dart';
import 'package:taiwan_fare_finder/controllers/fare_controller.dart';
import 'package:taiwan_fare_finder/controllers/favorites_controller.dart';
import 'package:taiwan_fare_finder/controllers/history_controller.dart';
import 'package:taiwan_fare_finder/controllers/settings_controller.dart';
import 'package:taiwan_fare_finder/localization/tff_localizations.dart';
import 'package:taiwan_fare_finder/models/app_settings.dart';
import 'package:taiwan_fare_finder/nav.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/text_width.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_focus_ring.dart';
import 'package:taiwan_fare_finder/ui/tff_page_scaffold.dart';
import 'package:taiwan_fare_finder/ui/tff_skeleton.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  @override
  void initState() {
    super.initState();
    // Search and Compare share one on-device cache; re-read the counts so a
    // comparison run since the last refresh is reflected here.
    Future.microtask(() {
      if (mounted) context.read<FareController>().reloadCacheStats();
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final muted = text.bodyMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant);
    final settings = context.watch<SettingsController>();
    final fare = context.watch<FareController>();

    return TffPageScaffold(
      title: l10n.settings,
      onClose: () => closePushedPage(context),
      child: LayoutBuilder(
        builder: (context, constraints) {
          const maxContentWidth = 720.0; // tablet/desktop sweet spot

          return Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: constraints.maxWidth < maxContentWidth
                    ? constraints.maxWidth
                    : maxContentWidth,
              ),
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.lg, AppSpacing.md, AppSpacing.xxl),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _Section(
                      title: l10n.language,
                      child: _SegmentRow(
                        value: settings.settings?.localeTag ?? 'en',
                        enabled: !settings.isLoading,
                        onChanged: (v) => context.read<SettingsController>().setLocaleTag(v),
                        items: [
                          _SegmentItem(value: 'en', label: l10n.settingsLanguageEnglish),
                          _SegmentItem(value: 'zh_Hant', label: l10n.settingsLanguageChineseHant),
                          _SegmentItem(value: 'id', label: l10n.settingsLanguageIndonesian),
                        ],
                      ),
                    ),
                    _Section(
                      title: l10n.theme,
                      child: _SegmentRow(
                        value: settings.themeMode.name,
                        enabled: !settings.isLoading,
                        onChanged: (v) {
                          final mode = switch (v) {
                            'light' => ThemeMode.light,
                            'dark' => ThemeMode.dark,
                            _ => ThemeMode.system,
                          };
                          context.read<SettingsController>().setThemeMode(mode);
                        },
                        items: [
                          _SegmentItem(value: ThemeMode.system.name, label: l10n.themeSystem),
                          _SegmentItem(value: ThemeMode.light.name, label: l10n.themeLight),
                          _SegmentItem(value: ThemeMode.dark.name, label: l10n.themeDark),
                        ],
                      ),
                    ),
                    _Section(
                      title: l10n.dataMode,
                      note: l10n.dataModeBody,
                      child: _SegmentRow(
                        value: settings.dataMode.name,
                        enabled: !settings.isLoading,
                        onChanged: (v) {
                          final mode = switch (v) {
                            'api' => DataMode.api,
                            _ => DataMode.mock,
                          };
                          context.read<SettingsController>().setDataMode(mode);
                        },
                        items: [
                          _SegmentItem(value: DataMode.mock.name, label: l10n.dataModeMock),
                          _SegmentItem(value: DataMode.api.name, label: l10n.dataModeApi),
                        ],
                      ),
                    ),
                    TffCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // Merged so the switch is announced with its name:
                          // "Offline mode, switch, off".
                          MergeSemantics(
                            child: Row(
                              children: [
                                Expanded(child: Text(l10n.offlineMode, style: text.titleMedium)),
                                Switch.adaptive(
                                  value: settings.offlineMode,
                                  onChanged: settings.isLoading ? null : (v) => context.read<SettingsController>().setOfflineMode(v),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(l10n.offlineModeBody, style: muted),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xl),
                    _Section(
                      title: l10n.manageOfflineData,
                      note: l10n.manageOfflineDataBody,
                      child: _Rows([
                        _InfoRow(label: l10n.cachedQueries, value: '${fare.cachedQueries}'),
                        _InfoRow(label: l10n.cachedResults, value: '${fare.cachedResults}'),
                        _DangerAction(
                          icon: Icons.delete_outline_rounded,
                          title: l10n.clearOfflineData,
                          onConfirmed: () async {
                            final compare = context.read<CompareFareController>();
                            await context.read<FareController>().clearCache();
                            await compare.clearResults();
                          },
                        ),
                      ]),
                    ),
                    _Section(
                      title: l10n.dataManagement,
                      child: _Rows([
                        _DangerAction(
                          icon: Icons.history_rounded,
                          title: l10n.clearHistory,
                          onConfirmed: () => context.read<HistoryController>().clear(),
                        ),
                        _DangerAction(
                          icon: Icons.bookmark_remove_rounded,
                          title: l10n.clearFavorites,
                          onConfirmed: () => context.read<FavoritesController>().clear(),
                        ),
                      ]),
                    ),
                    _Section(
                      title: l10n.privacy,
                      note: l10n.privacyBody,
                      child: _Rows([
                        _NavLinkRow(icon: Icons.policy_outlined, title: l10n.privacyReadMore, onTap: () => context.push('/privacy')),
                        _NavLinkRow(icon: Icons.description_outlined, title: l10n.termsOfUse, onTap: () => context.push('/terms')),
                      ]),
                    ),
                    _Section(title: l10n.about, child: _AboutRows(dataMode: settings.dataMode)),
                    const _TdxCredit(),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

/// A heading on the page, what it's about, then its board or choices.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child, this.note});

  final String title;
  final String? note;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(header: true, child: Text(title, style: text.titleLarge)),
          if (note != null) ...[
            const SizedBox(height: 6),
            Text(note!, style: text.bodyMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ],
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

/// Rows on one board with hairlines between them.
class _Rows extends StatelessWidget {
  const _Rows(this.rows);

  final List<Widget> rows;

  @override
  Widget build(BuildContext context) => TffCard(
        padding: EdgeInsets.zero,
        child: Column(
          children: [
            for (final (i, row) in rows.indexed) ...[
              if (i > 0) const Divider(),
              row,
            ],
          ],
        ),
      );
}

class _AboutRows extends StatefulWidget {
  const _AboutRows({required this.dataMode});

  final DataMode dataMode;

  @override
  State<_AboutRows> createState() => _AboutRowsState();
}

class _AboutRowsState extends State<_AboutRows> {
  late final Future<PackageInfo> _infoFuture;

  @override
  void initState() {
    super.initState();
    _infoFuture = _loadInfo();
  }

  Future<PackageInfo> _loadInfo() async {
    try {
      return await PackageInfo.fromPlatform();
    } catch (e) {
      debugPrint('_AboutRows: failed to read package info: $e');
      return PackageInfo(
        appName: 'Taiwan Fare Finder',
        packageName: 'taiwan_fare_finder',
        version: '-',
        buildNumber: '-',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);

    final dataModeLabel = switch (widget.dataMode) {
      DataMode.api => l10n.dataModeApi,
      _ => l10n.dataModeMock,
    };

    return FutureBuilder<PackageInfo>(
      future: _infoFuture,
      builder: (context, snap) {
        final loadingVersion = snap.connectionState != ConnectionState.done;
        return _Rows([
          _InfoRow(label: l10n.aboutVersion, value: loadingVersion ? null : '${snap.data!.version} (${snap.data!.buildNumber})'),
          _InfoRow(label: l10n.aboutDataSource, value: dataModeLabel),
        ]);
      },
    );
  }
}

/// TDX's terms ask apps to show its logo and this credit line.
class _TdxCredit extends StatelessWidget {
  const _TdxCredit();

  @override
  Widget build(BuildContext context) {
    final l10n = TffLocalizations.of(context);
    final cs = Theme.of(context).colorScheme;
    final style = Theme.of(context).textTheme.bodySmall?.copyWith(color: cs.onSurfaceVariant, height: 1.45);
    final date = DateFormat.yMMMd(Localizations.localeOf(context).toLanguageTag());
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // The logo has black text, so it needs a white plate in dark mode too.
        Container(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: AppSpacing.xs),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(AppRadius.sm),
            border: Border.all(color: cs.outlineVariant),
          ),
          child: Image.asset('assets/credits/tdx_logo.png', height: 32, semanticLabel: 'TDX'),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.aboutTdxCredit, style: style),
        const SizedBox(height: AppSpacing.xs),
        Text(l10n.aboutMetroDate(date.format(DateTime.parse(stationDataDate))), style: style),
      ],
    );
  }
}

class _NavLinkRow extends StatelessWidget {
  const _NavLinkRow({
    required this.icon,
    required this.title,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;

    return TffFocusRing(
      radius: BorderRadius.circular(AppRadius.sm),
      builder: (context, onFocusChange) => InkWell(
      onTap: onTap,
      onFocusChange: onFocusChange,
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.md,
        ),
        child: Row(
          children: [
            Icon(icon, color: cs.onSurfaceVariant),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Text(
                title,
                style: Theme.of(context).textTheme.titleSmall,
              ),
            ),
            Icon(Icons.chevron_right_rounded, color: cs.onSurfaceVariant),
          ],
        ),
      ),
    ),
    );
  }
}

class _DangerAction extends StatefulWidget {
  const _DangerAction({
    required this.icon,
    required this.title,
    required this.onConfirmed,
  });

  final IconData icon;
  final String title;

  /// Runs after the user accepts the confirmation dialog. The trailing
  /// chevron becomes a spinner and taps are ignored for the duration.
  final Future<void> Function() onConfirmed;

  @override
  State<_DangerAction> createState() => _DangerActionState();
}

class _DangerActionState extends State<_DangerAction> {
  bool _busy = false;

  Future<void> _handleTap() async {
    if (_busy) return;
    final l10n = TffLocalizations.of(context);

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: Text(widget.title),
          content: Text(l10n.confirmDialogBody),
          actions: [
            TextButton(onPressed: () => context.pop(false), child: Text(l10n.cancel)),
            FilledButton(onPressed: () => context.pop(true), child: Text(l10n.confirm)),
          ],
        );
      },
    );
    if (confirmed != true || !mounted) return;

    setState(() => _busy = true);
    try {
      await widget.onConfirmed();
    } catch (e) {
      debugPrint('_DangerAction (${widget.title}) failed: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.cleared)));
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;

    return TffFocusRing(
      radius: BorderRadius.circular(AppRadius.sm),
      builder: (context, onFocusChange) => InkWell(
      onTap: _busy ? null : _handleTap,
      onFocusChange: onFocusChange,
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.md,
        ),
        child: Row(
          children: [
            Icon(widget.icon, color: cs.error.withValues(alpha: _busy ? 0.5 : 1)),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Text(
                widget.title,
                style: Theme.of(context).textTheme.titleSmall?.copyWith(color: _busy ? cs.onSurfaceVariant : cs.error),
              ),
            ),
            _busy
                ? SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2.2, valueColor: AlwaysStoppedAnimation<Color>(cs.onSurfaceVariant)),
                  )
                : Icon(Icons.chevron_right_rounded, color: cs.onSurfaceVariant),
          ],
        ),
      ),
    ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;

  /// Null shows a shimmer placeholder instead (value still loading).
  final String? value;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: 14),
      // The value drops under its label when large text needs the room.
      child: SizedBox(
        width: double.infinity,
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: AppSpacing.md,
          children: [
            Text(label, style: text.bodyMedium),
            value == null
                ? const TffSkeletonBox(height: 14, width: 64)
                : Text(value!, style: text.titleSmall?.copyWith(fontFeatures: tabularFigures)),
          ],
        ),
      ),
    );
  }
}

class _SegmentItem {
  const _SegmentItem({required this.value, required this.label});

  final String value;
  final String label;
}

/// One choice out of a few, on a joined strip. The cells share the width in
/// proportion to their labels; when a label doesn't fit, they stack.
class _SegmentRow extends StatelessWidget {
  const _SegmentRow({
    required this.value,
    required this.onChanged,
    required this.items,
    this.enabled = true,
  });

  final String value;
  final ValueChanged<String> onChanged;
  final List<_SegmentItem> items;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final style = Theme.of(context).textTheme.labelLarge;
    final radius = BorderRadius.circular(AppRadius.sm);

    // One radio-like choice: announced as selected / not selected within its
    // group, 48 dp tall, ripple drawn above the fill (Ink).
    Widget cell(_SegmentItem item) {
      final on = item.value == value;
      final fg = on ? cs.onPrimary : cs.onSurface;
      return Semantics(
        button: true,
        selected: on,
        inMutuallyExclusiveGroup: true,
        enabled: enabled,
        child: TffFocusRing(
          radius: radius,
          onFill: on ? cs.onPrimary : null,
          builder: (context, onFocusChange) => InkWell(
            onTap: enabled ? () => onChanged(item.value) : null,
            onFocusChange: onFocusChange,
            borderRadius: radius,
            child: Ink(
              decoration: BoxDecoration(borderRadius: radius, color: on ? cs.primary : null),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 48),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                  child: Center(
                    heightFactor: 1,
                    child: Text(item.label, textAlign: TextAlign.center, style: style?.copyWith(color: enabled ? fg : fg.withValues(alpha: 0.6))),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Material(
      color: cs.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md), side: BorderSide(color: cs.outline)),
      child: Padding(
        padding: const EdgeInsets.all(4),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final widths = [for (final i in items) textWidth(context, i.label, style) + 20];
            final fits = widths.reduce((a, b) => a + b) <= constraints.maxWidth;
            if (!fits) return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final i in items) cell(i)]);
            final spare = (constraints.maxWidth - widths.reduce((a, b) => a + b)) / items.length;
            return Row(children: [for (final (n, i) in items.indexed) SizedBox(width: widths[n] + spare, child: cell(i))]);
          },
        ),
      ),
    );
  }
}
