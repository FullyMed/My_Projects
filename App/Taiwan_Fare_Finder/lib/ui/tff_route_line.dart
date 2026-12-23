import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/models/fare_result.dart';

/// What a route line says about the price next to it. This is the app's one
/// graphic idea, so it means the same thing everywhere: solid = an official
/// price, dashed = an estimate.
enum RouteLineKind {
  pending,
  official,
  estimate;

  /// Dashed only when every one of [results] is an estimate.
  static RouteLineKind of(Iterable<FareResult> results) => results.every((r) => r.isMock) ? estimate : official;
}

const double _stroke = 3;
const double _markRadius = 6;

/// A straight line from [a] to [b], solid or dashed.
void paintRouteLine(Canvas canvas, Offset a, Offset b, Color color, {bool dashed = false, double stroke = _stroke}) {
  final length = (b - a).distance;
  if (length <= 0) return;
  final paint = Paint()
    ..color = color
    ..strokeWidth = stroke;
  if (!dashed) {
    canvas.drawLine(a, b, paint);
    return;
  }
  const dash = 7.0, gap = 5.0;
  final step = (b - a) / length;
  for (var d = 0.0; d < length; d += dash + gap) {
    canvas.drawLine(a + step * d, a + step * (d + dash).clamp(0, length).toDouble(), paint);
  }
}

void _paintOrigin(Canvas canvas, Offset c, Color color) => canvas.drawCircle(
    c,
    _markRadius - _stroke / 2,
    Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = _stroke);

void _paintDestination(Canvas canvas, Offset c, Color color) => canvas.drawCircle(c, _markRadius, Paint()..color = color);

/// Line + the faint placeholder it's drawn over while [progress] runs 0 to 1.
void _paintProgress(Canvas canvas, Offset a, Offset b, Color color, RouteLineKind kind, double progress) {
  final p = kind == RouteLineKind.pending ? 0.0 : progress;
  if (p < 1) paintRouteLine(canvas, a, b, color.withValues(alpha: 0.32 * (1 - p)));
  if (p > 0) paintRouteLine(canvas, a, Offset.lerp(a, b, p)!, color, dashed: kind == RouteLineKind.estimate);
}

/// Origin ring, line, destination dot, left to right.
class RouteLinePainter extends CustomPainter {
  const RouteLinePainter({required this.color, required this.kind, required this.progress});

  final Color color;
  final RouteLineKind kind;
  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    final y = size.height / 2;
    final from = Offset(_markRadius, y), to = Offset(size.width - _markRadius, y);
    _paintOrigin(canvas, from, color);
    _paintProgress(canvas, from.translate(_markRadius, 0), to.translate(-_markRadius, 0), color, kind, progress);
    _paintDestination(canvas, to, color);
  }

  @override
  bool shouldRepaint(RouteLinePainter old) => old.color != color || old.kind != kind || old.progress != progress;
}

/// Which part of a vertical track a row carries.
enum RouteTrackPart { origin, through, destination }

/// One row's share of a vertical track: the origin ring with the line leaving
/// down, the line passing through, or the line arriving at the destination
/// dot. Rows can be any height, so the marks stay level with their names.
class RouteTrackPainter extends CustomPainter {
  const RouteTrackPainter({
    required this.part,
    required this.markColor,
    required this.lineColor,
    this.kind = RouteLineKind.official,
    this.progress = 1,
    this.x = 24,
  });

  final RouteTrackPart part;
  final Color markColor;
  final Color lineColor;
  final RouteLineKind kind;

  /// Of the whole track; the origin row draws the first half.
  final double progress;
  final double x;

  @override
  void paint(Canvas canvas, Size size) {
    final mark = Offset(x, size.height / 2);
    final top = Offset(x, 0), bottom = Offset(x, size.height);
    switch (part) {
      case RouteTrackPart.origin:
        _paintProgress(canvas, mark.translate(0, _markRadius), bottom, lineColor, kind, (progress * 2).clamp(0, 1));
        _paintOrigin(canvas, mark, markColor);
      case RouteTrackPart.through:
        _paintProgress(canvas, top, bottom, lineColor, kind, progress);
      case RouteTrackPart.destination:
        _paintProgress(canvas, top, mark.translate(0, -_markRadius), lineColor, kind, (progress * 2 - 1).clamp(0, 1));
        _paintDestination(canvas, mark, markColor);
    }
  }

  @override
  bool shouldRepaint(RouteTrackPainter old) =>
      old.part != part || old.markColor != markColor || old.lineColor != lineColor || old.kind != kind || old.progress != progress || old.x != x;
}
