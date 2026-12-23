import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';

/// A small label for where a fare came from ("Live", "Mock data", "Saved").
///
/// Colors are solid (no opacity over the card), so the label contrast is the
/// same on any surface. [dashed] gives it the dashed edge that means
/// "estimate" everywhere in the app.
class TffBadge extends StatelessWidget {
  const TffBadge({super.key, required this.label, required this.icon, this.background, this.foreground, this.dashed = false});

  final String label;
  final IconData icon;
  final Color? background;
  final Color? foreground;
  final bool dashed;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final fg = foreground ?? cs.onSurfaceVariant;
    return CustomPaint(
      foregroundPainter: dashed ? _DashedEdgePainter(fg) : null,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: background ?? cs.surfaceContainerHighest, borderRadius: BorderRadius.circular(AppRadius.sm)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 15, color: fg),
            const SizedBox(width: 5),
            Flexible(child: Text(label, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: fg, fontWeight: FontWeight.w600))),
          ],
        ),
      ),
    );
  }
}

class _DashedEdgePainter extends CustomPainter {
  const _DashedEdgePainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final edge = Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & size).deflate(0.5), const Radius.circular(AppRadius.sm - 0.5)));
    for (final m in edge.computeMetrics()) {
      for (var d = 0.0; d < m.length; d += 7) {
        canvas.drawPath(m.extractPath(d, d + 4), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_DashedEdgePainter old) => old.color != color;
}
