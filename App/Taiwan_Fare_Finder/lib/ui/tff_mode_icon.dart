import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';

/// The pictogram of one transport mode. Material has no high-speed train (its
/// `train` and `directions_railway` look the same at 24 px), so HSR gets a
/// drawn one with the 700T's long nose.
class TffModeIcon extends StatelessWidget {
  const TffModeIcon(this.mode, {super.key, this.size = 24, this.color});

  final TransportMode mode;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? IconTheme.of(context).color ?? Theme.of(context).colorScheme.onSurface;
    final icon = switch (mode) {
      TransportMode.hsr => null,
      TransportMode.tra => Icons.directions_railway_rounded,
      TransportMode.mrt => Icons.directions_subway_rounded,
      TransportMode.bus => Icons.directions_bus_rounded,
      TransportMode.youBike => Icons.directions_bike_rounded,
    };
    if (icon != null) return Icon(icon, size: size, color: c);
    return CustomPaint(size: Size.square(size), painter: _HsrPainter(c));
  }
}

class _HsrPainter extends CustomPainter {
  const _HsrPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24, size.height / 24);
    final train = Path()
      ..fillType = PathFillType.evenOdd
      // Body, with the nose to the right.
      ..moveTo(3, 6)
      ..lineTo(10.5, 6)
      ..cubicTo(15.5, 6, 20, 10, 22, 14.2)
      ..cubicTo(22.7, 15.7, 21.8, 17, 20.2, 17)
      ..lineTo(3, 17)
      ..quadraticBezierTo(2, 17, 2, 16)
      ..lineTo(2, 7)
      ..quadraticBezierTo(2, 6, 3, 6)
      ..close()
      // Side windows and the windscreen.
      ..addRRect(RRect.fromLTRBR(4, 8.6, 7, 11.8, const Radius.circular(0.6)))
      ..addRRect(RRect.fromLTRBR(8.6, 8.6, 11.6, 11.8, const Radius.circular(0.6)))
      ..moveTo(13.4, 8.7)
      ..cubicTo(15.4, 9.2, 17.2, 10.4, 18.3, 11.8)
      ..lineTo(13.4, 11.8)
      ..close();
    final paint = Paint()..color = color;
    canvas
      ..drawPath(train, paint)
      ..drawRRect(RRect.fromLTRBR(2, 18.6, 22, 20.2, const Radius.circular(0.8)), paint);
  }

  @override
  bool shouldRepaint(_HsrPainter old) => old.color != color;
}
