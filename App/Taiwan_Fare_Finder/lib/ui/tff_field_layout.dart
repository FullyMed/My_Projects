import 'package:flutter/material.dart';
import 'package:taiwan_fare_finder/theme.dart';
import 'package:taiwan_fare_finder/ui/tff_adaptive.dart';

/// The layout Search and Compare share: the form on the blue field that
/// continues from the app bar, the results on the page.
///
/// Phones get one scrolling column. From 840 dp the form becomes a blue panel
/// beside the results, and each column scrolls on its own, down to the bottom
/// edge, so a sideways phone doesn't lose a strip of its height.
class TffFieldLayout extends StatelessWidget {
  const TffFieldLayout({super.key, required this.form, required this.results});

  /// Built inside [fieldTheme], so its colors are the ones for the blue field.
  final WidgetBuilder form;
  final Widget results;

  @override
  Widget build(BuildContext context) {
    final field = TffSignColors.of(context).field;
    final page = Theme.of(context).scaffoldBackgroundColor;
    final themedForm = Theme(data: fieldTheme(context), child: Builder(builder: form));

    return LayoutBuilder(
      builder: (context, constraints) {
        if (TffAdaptive.isWide(context)) {
          return Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                width: (constraints.maxWidth * 0.42).clamp(340.0, 460.0),
                child: Material(
                  color: field,
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.sm, AppSpacing.lg, AppSpacing.xxl),
                    child: themedForm,
                  ),
                ),
              ),
              Expanded(
                child: SafeArea(
                  left: false,
                  top: false,
                  bottom: false,
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.lg, AppSpacing.lg, AppSpacing.xxl),
                    child: Align(
                      alignment: AlignmentDirectional.topStart,
                      child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720), child: results),
                    ),
                  ),
                ),
              ),
            ],
          );
        }

        // Capped so a large phone or small tablet doesn't stretch the board.
        Widget column(Widget child, EdgeInsets padding) => SafeArea(
              top: false,
              bottom: false,
              child: Center(
                heightFactor: 1,
                child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: Padding(padding: padding, child: child)),
              ),
            );
        return Stack(
          children: [
            // Seen only when an iOS scroll bounces past either end.
            Positioned.fill(child: Column(children: [Expanded(child: ColoredBox(color: field, child: const SizedBox.expand())), const Spacer()])),
            SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Material(
                    color: field,
                    child: column(themedForm, const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.xs, AppSpacing.md, 20)),
                  ),
                  Container(
                    color: page,
                    constraints: BoxConstraints(minHeight: constraints.maxHeight / 2),
                    alignment: Alignment.topCenter,
                    child: column(SizedBox(width: double.infinity, child: results), const EdgeInsets.fromLTRB(AppSpacing.md, 20, AppSpacing.md, AppSpacing.xxl)),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}
