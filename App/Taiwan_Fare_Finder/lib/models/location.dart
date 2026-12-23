import 'package:flutter/widgets.dart';

/// A pickable origin/destination: one station, several that share a building
/// or a name, or a whole city (the 13 places the app started with).
///
/// The list itself is generated: see `lib/config/places.g.dart`.
class Location {
  const Location({
    required this.id,
    required this.queryToken,
    required this.nameEn,
    required this.nameZhHant,
    required this.cityEn,
    required this.cityZhHant,
    this.lat,
    this.lng,
    this.codes = const [],
    this.aliases = const [],
  });

  final String id;

  /// What searches and saved routes store. Never change one that has shipped.
  final String queryToken;

  final String nameEn;
  final String nameZhHant;
  final String cityEn;
  final String cityZhHant;
  final double? lat;
  final double? lng;

  /// TDX stations at this place as `SYSTEM:id`, e.g. `TRA:1000`, `TRTC:BL12`.
  final List<String> codes;

  /// Other names on station signs, for search only.
  final List<String> aliases;

  /// A whole city rather than one station.
  bool get isCity => id.startsWith('city_');

  /// This place's station ID in [system] (`THSR` or `TRA`), if it has one.
  String? stationId(String system) {
    for (final (s, id) in _stations) {
      if (s == system) return id;
    }
    return null;
  }

  /// Metro and light rail stations here, as (system, station ID).
  Iterable<(String, String)> get metroStations =>
      _stations.where((s) => s.$1 != 'THSR' && s.$1 != 'TRA');

  Iterable<(String, String)> get _stations => codes.map((c) {
        final i = c.indexOf(':');
        return (c.substring(0, i), c.substring(i + 1));
      });

  // Indonesian uses the English station names, like the signs do.
  String nameForLocale(Locale locale) =>
      locale.languageCode == 'zh' ? nameZhHant : nameEn;

  /// The name in the other language, as Taiwan's station signs show both. Null
  /// when there's only one (an unresolved name from an old save).
  String? otherNameForLocale(Locale locale) {
    final other = locale.languageCode == 'zh' ? nameEn : nameZhHant;
    return other == nameForLocale(locale) ? null : other;
  }

  String cityForLocale(Locale locale) =>
      locale.languageCode == 'zh' ? cityZhHant : cityEn;

  /// Wraps a raw, unresolved name string so the UI can still render it.
  static Location fromRaw(String raw) {
    final trimmed = raw.trim();
    return Location(
      id: 'legacy_${trimmed.toLowerCase()}',
      queryToken: trimmed,
      nameEn: trimmed,
      nameZhHant: trimmed,
      cityEn: trimmed,
      cityZhHant: trimmed,
    );
  }
}
