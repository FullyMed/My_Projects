import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_card.dart';
import 'package:taiwan_fare_finder/ui/tff_route_sign.dart';

/// A lightweight, dependency-free skeleton shimmer.
///
/// Use [TffSkeletonBox] to compose placeholders, or the provided
/// higher-level skeletons for common screens.
class TffSkeletonBox extends StatefulWidget {
  const TffSkeletonBox({super.key, required this.height, this.width, this.radius = AppRadius.sm});

  final double height;
  final double? width;
  final double radius;

  @override
  State<TffSkeletonBox> createState() => _TffSkeletonBoxState();
}

class _TffSkeletonBoxState extends State<TffSkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Pulse only when the OS allows motion; otherwise hold a steady tone.
    if (TffMotion.reduced(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    if (TffMotion.reduced(context)) {
      return Container(
        height: widget.height,
        width: widget.width,
        decoration: BoxDecoration(color: cs.onSurface.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(widget.radius)),
      );
    }
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = _c.value;
        // Gentle pulse between 8% and 16% of the text color: visible on the
        // white light-mode card and the charcoal dark-mode one.
        final a = 0.08 + 0.08 * (1 - (t - 0.5).abs() * 2);
        return Container(
          height: widget.height,
          width: widget.width,
          decoration: BoxDecoration(color: cs.onSurface.withValues(alpha: a), borderRadius: BorderRadius.circular(widget.radius)),
        );
      },
    );
  }
}

/// Placeholder shaped like a [FareResultCard]: mode and badge, the big price,
/// three passenger rows, the last line. The route is already known while a
/// search runs, so the real [sign] goes on top, with its line still faint.
class FareResultSkeletonCard extends StatelessWidget {
  const FareResultSkeletonCard({super.key, this.sign});

  final TffRouteSign? sign;

  @override
  Widget build(BuildContext context) {
    return TffCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (sign != null) sign!,
          Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(
                  height: 48,
                  child: Row(children: [
                    TffSkeletonBox(height: 24, width: 84),
                    SizedBox(width: 10),
                    TffSkeletonBox(height: 24, width: 64),
                  ]),
                ),
                const SizedBox(height: 12),
                const TffSkeletonBox(height: 14, width: 44),
                const SizedBox(height: AppSpacing.sm),
                const TffSkeletonBox(height: 40, width: 160),
                const SizedBox(height: AppSpacing.md),
                for (var i = 0; i < 3; i++) ...[
                  const Divider(),
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 13),
                    child: Row(children: [
                      Expanded(child: Align(alignment: AlignmentDirectional.centerStart, child: TffSkeletonBox(height: 16, width: 72))),
                      TffSkeletonBox(height: 16, width: 64),
                    ]),
                  ),
                ],
                const Divider(),
                const SizedBox(height: AppSpacing.md),
                const TffSkeletonBox(height: 12, width: 170),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Placeholder for Compare: the route sign, the board of prices and times,
/// then the first card.
class CompareResultsSkeletonList extends StatelessWidget {
  const CompareResultsSkeletonList({super.key, this.sign, this.count = 3});

  final TffRouteSign? sign;

  /// How many modes were asked for.
  final int count;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (sign != null) ...[sign!, const SizedBox(height: AppSpacing.md)],
        if (count > 1) ...[
          TffCard(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.xs),
            child: Column(
              children: [
                for (var i = 0; i < count; i++) ...[
                  if (i > 0) const Divider(),
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 14),
                    child: Column(
                      children: [
                        Row(children: [
                          Expanded(child: Align(alignment: AlignmentDirectional.centerStart, child: TffSkeletonBox(height: 18, width: 84))),
                          TffSkeletonBox(height: 18, width: 72),
                        ]),
                        SizedBox(height: 10),
                        TffSkeletonBox(height: 8),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        const FareResultSkeletonCard(),
      ],
    );
  }
}

/// Placeholder for one saved-route tile: plate, two lines, the delete and
/// re-run buttons on the right.
class RouteTileSkeleton extends StatelessWidget {
  const RouteTileSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return const TffCard(
      child: Row(
        children: [
          TffSkeletonBox(height: 40, width: 40),
          SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TffSkeletonBox(height: 17, width: 140),
                SizedBox(height: AppSpacing.sm),
                TffSkeletonBox(height: 13, width: 80),
              ],
            ),
          ),
          SizedBox(width: 12),
          TffSkeletonBox(height: 24, width: 24),
          SizedBox(width: AppSpacing.lg),
          TffSkeletonBox(height: 24, width: 24),
          SizedBox(width: 12),
        ],
      ),
    );
  }
}

/// Skeleton list used on the Saved page (Favorites / History tabs) while the
/// controller loads its initial data.
class RouteTileSkeletonList extends StatelessWidget {
  const RouteTileSkeletonList({super.key, this.count = 4});

  final int count;

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.md, AppSpacing.md, AppSpacing.xxl),
      itemCount: count,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (_, __) => const RouteTileSkeleton(),
    );
  }
}
