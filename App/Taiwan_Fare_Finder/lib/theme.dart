import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Bundled font family: four static weights (400-700) in `assets/fonts/`,
/// declared in `pubspec.yaml`. No runtime download, no third-party origin.
const String _fontFamily = 'Radio Canada';

/// Tabular figures so prices line up digit for digit down a column.
const List<FontFeature> tabularFigures = [FontFeature.tabularFigures()];

/// Motion tokens. Durations stay short (UI feedback, not decoration) and every
/// animation goes through [TffMotion.of] so "reduce motion" turns it off.
class TffMotion {
  static const Duration press = Duration(milliseconds: 100);
  static const Duration fast = Duration(milliseconds: 160);
  static const Duration medium = Duration(milliseconds: 220);

  /// The route line on a result, drawn once from origin to destination.
  static const Duration draw = Duration(milliseconds: 450);

  /// Strong ease-out: moves at once, settles softly.
  static const Curve easeOut = Cubic(0.23, 1, 0.32, 1);

  /// True when the OS asks for reduced motion.
  static bool reduced(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;

  /// [d], or zero when the OS asks for reduced motion.
  static Duration of(BuildContext context, Duration d) => reduced(context) ? Duration.zero : d;
}

class AppSpacing {
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 16.0;
  static const double lg = 24.0;
  static const double xl = 32.0;
  static const double xxl = 48.0;
}

/// Corners are tight, like a sheet-metal sign: small plates and badges [sm],
/// boards, fields and buttons [md], and only the bottom sheet [lg].
class AppRadius {
  static const double sm = 6.0;
  static const double md = 10.0;
  static const double lg = 16.0;
}

// =============================================================================
// COLORS
// =============================================================================

/// The blue sign field and what's printed on it. Material's [ColorScheme] has
/// no slot for a colored area that stays dark in both themes.
@immutable
class TffSignColors extends ThemeExtension<TffSignColors> {
  const TffSignColors({required this.field, required this.fieldDeep, required this.onField, required this.onFieldMuted});

  /// The app bar, the search form and the route sign.
  final Color field;

  /// The strip under a route sign, the mode picker's track, the side rail.
  final Color fieldDeep;
  final Color onField;
  final Color onFieldMuted;

  static TffSignColors of(BuildContext context) => Theme.of(context).extension<TffSignColors>()!;

  @override
  TffSignColors copyWith({Color? field, Color? fieldDeep, Color? onField, Color? onFieldMuted}) => TffSignColors(
        field: field ?? this.field,
        fieldDeep: fieldDeep ?? this.fieldDeep,
        onField: onField ?? this.onField,
        onFieldMuted: onFieldMuted ?? this.onFieldMuted,
      );

  @override
  TffSignColors lerp(TffSignColors? other, double t) => other == null
      ? this
      : TffSignColors(
          field: Color.lerp(field, other.field, t)!,
          fieldDeep: Color.lerp(fieldDeep, other.fieldDeep, t)!,
          onField: Color.lerp(onField, other.onField, t)!,
          onFieldMuted: Color.lerp(onFieldMuted, other.onFieldMuted, t)!,
        );
}

const _lightSign = TffSignColors(
  field: Color(0xFF1641A8),
  fieldDeep: Color(0xFF0F3187),
  onField: Color(0xFFFFFFFF),
  onFieldMuted: Color(0xFFC9D6F7),
);

const _darkSign = TffSignColors(
  field: Color(0xFF17378C),
  fieldDeep: Color(0xFF102968),
  onField: Color(0xFFFFFFFF),
  onFieldMuted: Color(0xFFC3D0F2),
);

const Color _lightPage = Color(0xFFEDF0F5);
const Color _darkPage = Color(0xFF0C111B);

/// Light: white boards on a cool grey page. Blue is the only accent; amber
/// (tertiary) is used only for "this is an estimate".
const ColorScheme _lightScheme = ColorScheme(
  brightness: Brightness.light,
  primary: Color(0xFF1641A8),
  onPrimary: Color(0xFFFFFFFF),
  primaryContainer: Color(0xFFD9E3FB),
  onPrimaryContainer: Color(0xFF0C2A73),
  secondary: Color(0xFF1641A8),
  onSecondary: Color(0xFFFFFFFF),
  secondaryContainer: Color(0xFFD9E3FB),
  onSecondaryContainer: Color(0xFF0C2A73),
  tertiary: Color(0xFF8F5B00),
  onTertiary: Color(0xFFFFFFFF),
  tertiaryContainer: Color(0xFFFFE7B8),
  onTertiaryContainer: Color(0xFF5C3B00),
  error: Color(0xFFBA1A1A),
  onError: Color(0xFFFFFFFF),
  errorContainer: Color(0xFFFFDAD6),
  onErrorContainer: Color(0xFF410002),
  surface: Color(0xFFFFFFFF),
  onSurface: Color(0xFF0F1A2E),
  surfaceContainerHighest: Color(0xFFE3E8F1),
  onSurfaceVariant: Color(0xFF4A566B),
  outline: Color(0xFF6B778D),
  outlineVariant: Color(0xFFCBD3E0),
  inverseSurface: Color(0xFF1C273B),
  onInverseSurface: Color(0xFFF1F4FA),
  inversePrimary: Color(0xFFA3BDFF),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  surfaceTint: Colors.transparent,
);

const ColorScheme _darkScheme = ColorScheme(
  brightness: Brightness.dark,
  primary: Color(0xFFA3BDFF),
  onPrimary: Color(0xFF0A2360),
  primaryContainer: Color(0xFF1E3F94),
  onPrimaryContainer: Color(0xFFDCE6FF),
  secondary: Color(0xFFA3BDFF),
  onSecondary: Color(0xFF0A2360),
  secondaryContainer: Color(0xFF1E3F94),
  onSecondaryContainer: Color(0xFFDCE6FF),
  tertiary: Color(0xFFF2BE5C),
  onTertiary: Color(0xFF3F2A00),
  tertiaryContainer: Color(0xFF4A3200),
  onTertiaryContainer: Color(0xFFFFDFA3),
  error: Color(0xFFFFB4AB),
  onError: Color(0xFF690005),
  errorContainer: Color(0xFF93000A),
  onErrorContainer: Color(0xFFFFDAD6),
  surface: Color(0xFF161D2A),
  onSurface: Color(0xFFE6EBF5),
  surfaceContainerHighest: Color(0xFF222C3D),
  onSurfaceVariant: Color(0xFFAEB9CC),
  outline: Color(0xFF7F8BA1),
  outlineVariant: Color(0xFF2C3749),
  inverseSurface: Color(0xFFE6EBF5),
  onInverseSurface: Color(0xFF161D2A),
  inversePrimary: Color(0xFF1641A8),
  shadow: Color(0xFF000000),
  scrim: Color(0xFF000000),
  surfaceTint: Colors.transparent,
);

// =============================================================================
// THEMES
// =============================================================================

/// Kept as single instances: [fieldTheme] and [boardTheme] hand them out on
/// every build.
final ThemeData lightTheme = _buildTheme(_lightScheme, _lightSign, _lightPage);
final ThemeData darkTheme = _buildTheme(_darkScheme, _darkSign, _darkPage);

final ThemeData _lightFieldTheme = _buildFieldTheme(lightTheme, _lightSign);
final ThemeData _darkFieldTheme = _buildFieldTheme(darkTheme, _darkSign);

/// The theme for anything that sits on the blue field: white text, and white
/// controls with blue labels.
ThemeData fieldTheme(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? _darkFieldTheme : _lightFieldTheme;

/// The app's normal theme again, for a white board placed on the blue field.
ThemeData boardTheme(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark ? darkTheme : lightTheme;

/// A 2 dp outline on keyboard focus for every Material button, on top of the
/// default focus tint (which is too faint to find on its own).
WidgetStateProperty<BorderSide?> _focusSide(Color color, {double align = BorderSide.strokeAlignInside}) =>
    WidgetStateProperty.resolveWith((states) =>
        states.contains(WidgetState.focused) ? BorderSide(color: color, width: 2, strokeAlign: align) : null);

ThemeData _buildTheme(ColorScheme cs, TffSignColors sign, Color page) {
  // The family is set here too: ThemeData.fontFamily reaches its own text theme,
  // but not the styles handed to the app bar, buttons and dialogs below.
  final text = _textTheme.apply(fontFamily: _fontFamily, bodyColor: cs.onSurface, displayColor: cs.onSurface);
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md));
  OutlineInputBorder inputBorder(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(AppRadius.md), borderSide: BorderSide(color: color, width: width));

  return ThemeData(
    useMaterial3: true,
    colorScheme: cs,
    brightness: cs.brightness,
    fontFamily: _fontFamily,
    textTheme: text,
    extensions: [sign],
    scaffoldBackgroundColor: page,
    // Keyboard focus on web/desktop: a clearly visible tint, not the faint default.
    focusColor: cs.primary.withValues(alpha: 0.18),
    dividerTheme: DividerThemeData(color: cs.outlineVariant, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: sign.field,
      foregroundColor: sign.onField,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: text.titleLarge?.copyWith(color: sign.onField),
      // The bar is blue in both themes, so the clock and battery are white.
      systemOverlayStyle: const SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: Brightness.light,
        statusBarBrightness: Brightness.dark,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: ButtonStyle(side: _focusSide(cs.primary), shape: WidgetStatePropertyAll(shape), textStyle: WidgetStatePropertyAll(text.labelLarge)),
    ),
    // The ring on a filled button sits 3 dp outside it: on the fill itself no
    // single color would show on both blue and white.
    elevatedButtonTheme: ElevatedButtonThemeData(style: ButtonStyle(side: _focusSide(cs.primary, align: 4), shape: WidgetStatePropertyAll(shape))),
    filledButtonTheme: FilledButtonThemeData(style: ButtonStyle(side: _focusSide(cs.primary, align: 4), shape: WidgetStatePropertyAll(shape))),
    outlinedButtonTheme: OutlinedButtonThemeData(style: ButtonStyle(side: _focusSide(cs.primary), shape: WidgetStatePropertyAll(shape))),
    iconButtonTheme: IconButtonThemeData(style: ButtonStyle(side: _focusSide(cs.primary), shape: WidgetStatePropertyAll(shape))),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: cs.surfaceContainerHighest,
      hintStyle: text.bodyLarge?.copyWith(color: cs.onSurfaceVariant),
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
      border: inputBorder(cs.outline),
      enabledBorder: inputBorder(cs.outline),
      disabledBorder: inputBorder(cs.outlineVariant),
      focusedBorder: inputBorder(cs.primary, 2),
    ),
    textSelectionTheme: TextSelectionThemeData(
      cursorColor: cs.primary,
      selectionHandleColor: cs.primary,
      selectionColor: cs.primary.withValues(alpha: 0.28),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: cs.surface,
      dragHandleColor: cs.outline,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.lg))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: cs.surface,
      shape: shape,
      titleTextStyle: text.titleLarge,
      contentTextStyle: text.bodyMedium?.copyWith(color: cs.onSurfaceVariant),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: cs.inverseSurface,
      contentTextStyle: text.bodyMedium?.copyWith(color: cs.onInverseSurface),
      behavior: SnackBarBehavior.floating,
      shape: shape,
    ),
  );
}

ThemeData _buildFieldTheme(ThemeData base, TffSignColors sign) {
  final cs = base.colorScheme.copyWith(
    primary: sign.onField,
    onPrimary: sign.field,
    surface: sign.field,
    onSurface: sign.onField,
    onSurfaceVariant: sign.onFieldMuted,
    surfaceContainerHighest: sign.fieldDeep,
    outline: sign.onFieldMuted,
    outlineVariant: sign.onField.withValues(alpha: 0.28),
  );
  final focus = _focusSide(sign.onField);
  final outside = _focusSide(sign.onField, align: 4);
  return base.copyWith(
    colorScheme: cs,
    textTheme: base.textTheme.apply(bodyColor: sign.onField, displayColor: sign.onField),
    iconTheme: IconThemeData(color: sign.onField),
    focusColor: sign.onField.withValues(alpha: 0.22),
    dividerTheme: DividerThemeData(color: cs.outlineVariant, thickness: 1, space: 1),
    textButtonTheme: TextButtonThemeData(style: base.textButtonTheme.style!.copyWith(side: focus)),
    iconButtonTheme: IconButtonThemeData(style: base.iconButtonTheme.style!.copyWith(side: focus, foregroundColor: WidgetStatePropertyAll(sign.onField))),
    elevatedButtonTheme: ElevatedButtonThemeData(style: base.elevatedButtonTheme.style!.copyWith(side: outside)),
  );
}

/// One family, four weights; each [FontWeight] used here has its own static
/// font file (see pubspec.yaml). Nothing in the app is smaller than 12.
const TextTheme _textTheme = TextTheme(
  // The fare.
  displaySmall: TextStyle(fontSize: 42, fontWeight: FontWeight.w700, height: 1.1, letterSpacing: -0.5),
  // Place names on a route sign.
  headlineSmall: TextStyle(fontSize: 25, fontWeight: FontWeight.w700, height: 1.15, letterSpacing: -0.2),
  // Page titles, place names on the search board, the mode on a fare card.
  titleLarge: TextStyle(fontSize: 21, fontWeight: FontWeight.w700, height: 1.2, letterSpacing: 0),
  titleMedium: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, height: 1.25, letterSpacing: 0),
  titleSmall: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, height: 1.3, letterSpacing: 0),
  bodyLarge: TextStyle(fontSize: 16, fontWeight: FontWeight.w400, height: 1.45, letterSpacing: 0),
  bodyMedium: TextStyle(fontSize: 15, fontWeight: FontWeight.w400, height: 1.45, letterSpacing: 0),
  bodySmall: TextStyle(fontSize: 13, fontWeight: FontWeight.w400, height: 1.4, letterSpacing: 0),
  labelLarge: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, height: 1.25, letterSpacing: 0),
  labelMedium: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, height: 1.25, letterSpacing: 0),
  labelSmall: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, height: 1.25, letterSpacing: 0),
);
