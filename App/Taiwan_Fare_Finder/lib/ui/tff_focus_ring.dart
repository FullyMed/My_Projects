import 'package:flutter/material.dart';

/// Draws a 2 dp primary-colored outline around an `InkWell`-based control
/// while it has keyboard focus (web / desktop Tab navigation).
///
/// Flutter has no global focus ring, and the default focus tint is easy to
/// miss on our light surfaces. The ring only shows in keyboard ("traditional")
/// highlight mode, so tapping on a phone never leaves an outline behind.
///
/// Pass the `onFocusChange` it hands you to the control's `InkWell`:
///
/// ```dart
/// TffFocusRing(
///   radius: BorderRadius.circular(AppRadius.sm),
///   builder: (context, onFocusChange) => InkWell(onFocusChange: onFocusChange, ...),
/// )
/// ```
class TffFocusRing extends StatefulWidget {
  const TffFocusRing({super.key, required this.builder, required this.radius, this.onFill});

  final Widget Function(BuildContext context, ValueChanged<bool> onFocusChange) builder;
  final BorderRadius radius;

  /// The text color of a filled control. The ring then takes that color and
  /// sits 3 dp inside the fill: on the edge it would blend into whatever is
  /// around the control.
  final Color? onFill;

  @override
  State<TffFocusRing> createState() => _TffFocusRingState();
}

class _TffFocusRingState extends State<TffFocusRing> {
  bool _focused = false;

  void _onFocusChange(bool focused) {
    if (focused != _focused) setState(() => _focused = focused);
  }

  @override
  Widget build(BuildContext context) {
    final keyboard = FocusManager.instance.highlightMode == FocusHighlightMode.traditional;
    final show = _focused && keyboard;
    final inset = widget.onFill == null ? 0.0 : 3.0;
    return Stack(
      fit: StackFit.passthrough,
      children: [
        widget.builder(context, _onFocusChange),
        if (show)
          Positioned.fill(
            left: inset,
            top: inset,
            right: inset,
            bottom: inset,
            child: IgnorePointer(
              child: DecoratedBox(
                position: DecorationPosition.foreground,
                decoration: BoxDecoration(
                  borderRadius: widget.radius - BorderRadius.circular(inset),
                  border: Border.all(color: widget.onFill ?? Theme.of(context).colorScheme.primary, width: 2),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
