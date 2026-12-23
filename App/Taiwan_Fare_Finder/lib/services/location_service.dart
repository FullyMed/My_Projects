import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:taiwan_fare_finder/config/places.g.dart';
import 'package:taiwan_fare_finder/models/location.dart';

class LocationService {
  /// Curated list that should feel helpful even before the user has history.
  static List<Location> popular() => const [
        'Taipei',
        'Banqiao',
        'Taoyuan',
        'Hsinchu',
        'Taichung',
        'Tainan',
        'Kaohsiung',
        'tra:7000', // Hualien
      ].map((t) => _byToken[t.toLowerCase()]!).toList();

  static final RegExp _punctuation = RegExp(r'[\s\p{P}\p{S}]+', unicode: true);
  static final RegExp _stationWord = RegExp(r'(station|車站|站)$');

  /// How names are compared: 臺 and 台 are two ways to write the same
  /// character, "suao" should find Su'ao, and "花蓮站" should find 花蓮.
  /// `squash` in scripts/update_stations.py does the same.
  static String _normalize(String raw) {
    final name =
        raw.toLowerCase().replaceAll('臺', '台').replaceAll(_punctuation, '');
    final short = name.replaceFirst(_stationWord, '');
    return short.isEmpty ? name : short;
  }

  static final Map<String, Location> _byToken = {
    for (final l in places) l.queryToken.toLowerCase(): l,
  };

  /// City places come last in [places], so a code leads to its own station.
  static final Map<String, Location> _byCode = () {
    final map = <String, Location>{};
    for (final l in places) {
      for (final c in l.codes) {
        map.putIfAbsent(c.toLowerCase(), () => l);
      }
    }
    return map;
  }();

  static final List<_SearchEntry> _index = [
    // Cities first, so "Taoyuan" offers the city before the stations in it.
    for (final l in [
      ...places.where((l) => l.isCity),
      ...places.where((l) => !l.isCity),
    ])
      _SearchEntry(
        l,
        [l.nameEn, l.nameZhHant, ...l.aliases].map(_normalize).toList(),
        [l.cityEn, l.cityZhHant].map(_normalize).toList(),
      ),
  ];

  /// Places matching [query], best first: the exact name, then names that
  /// start with it, then names that contain it, then stations in that city.
  static List<Location> filter(String query) {
    final q = _normalize(query);
    if (q.isEmpty) return const [];
    final ranked = List.generate(4, (_) => <Location>[]);
    for (final e in _index) {
      final rank = e.names.contains(q)
          ? 0
          : e.names.any((n) => n.startsWith(q))
              ? 1
              : e.names.any((n) => n.contains(q))
                  ? 2
                  : e.cities.any((c) => c.contains(q))
                      ? 3
                      : -1;
      if (rank >= 0) ranked[rank].add(e.location);
    }
    return [for (final r in ranked) ...r];
  }

  /// The place for a stored token, a station code or an exact name.
  static Location? findByAnyName(String raw) {
    final key = raw.trim().toLowerCase();
    final known = _byToken[key] ?? _byCode[key];
    if (known != null) return known;

    final q = _normalize(raw);
    if (q.isEmpty) return null;
    for (final e in _index) {
      if (e.names.contains(q)) return e.location;
    }
    debugPrint('LocationService: could not map "$raw" to a place.');
    return null;
  }

  /// Localized display name for a stored query token (e.g. a history entry's
  /// "Taipei" → "台北"); unknown names are shown as-is.
  static String displayName(String raw, Locale locale) =>
      resolve(raw).nameForLocale(locale);

  /// The place for a stored query token, or a display-only one when the name
  /// can't be found any more.
  static Location resolve(String raw) => findByAnyName(raw) ?? Location.fromRaw(raw);

  /// Localized "Origin → Destination" label for stored query tokens.
  static String routeLabel(String origin, String destination, Locale locale) =>
      '${displayName(origin, locale)} → ${displayName(destination, locale)}';

  /// [locations] by English city name, north to south, the city itself first.
  static Map<String, List<Location>> groupByCityEn(Iterable<Location> locations) {
    final map = {for (final c in cityOrder) c: <Location>[]};
    for (final l in locations) {
      map.putIfAbsent(l.cityEn, () => <Location>[]).add(l);
    }
    map.removeWhere((_, list) => list.isEmpty);
    int cityFirst(Location l) => l.isCity ? (l.nameEn == l.cityEn ? 0 : 1) : 2;
    for (final list in map.values) {
      list.sort((a, b) {
        final c = cityFirst(a).compareTo(cityFirst(b));
        return c != 0 ? c : a.nameEn.compareTo(b.nameEn);
      });
    }
    return map;
  }

  /// Roads and tracks bend, so a trip is about a quarter longer than the
  /// straight line between two places.
  static const _detour = 1.25;

  /// Estimated travel distance in km between two stored tokens, at least 1.
  static int roadKm(String origin, String destination) {
    final a = findByAnyName(origin), b = findByAnyName(destination);
    if (a?.lat == null || b?.lat == null) return 1;
    double rad(double deg) => deg * pi / 180;
    final h = pow(sin(rad(b!.lat! - a!.lat!) / 2), 2) +
        cos(rad(a.lat!)) *
            cos(rad(b.lat!)) *
            pow(sin(rad(b.lng! - a.lng!) / 2), 2);
    return max(1, (12742 * asin(sqrt(h)) * _detour).round());
  }
}

class _SearchEntry {
  const _SearchEntry(this.location, this.names, this.cities);

  final Location location;
  final List<String> names;
  final List<String> cities;
}
