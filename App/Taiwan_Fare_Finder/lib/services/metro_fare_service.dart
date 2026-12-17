import 'dart:math';

import 'package:taiwan_fare_finder/models/fare_result.dart';
import 'package:taiwan_fare_finder/models/route_query.dart';
import 'package:taiwan_fare_finder/models/transport_mode.dart';
import 'package:taiwan_fare_finder/services/location_service.dart';
import 'package:taiwan_fare_finder/services/route_exceptions.dart';
import 'package:taiwan_fare_finder/services/station_tables.dart';
import 'package:taiwan_fare_finder/utils/travel_duration.dart';

/// Metro and light rail fares from the table shipped with the app.
class MetroFareService {
  MetroFareService(this.tables);

  final StationTables tables;

  /// Systems whose trains connect. A trip between two of them has no single
  /// price in TDX: each company sells its own part.
  static const _network = {
    'TRTC': 'north',
    'NTMC': 'north',
    'TYMC': 'north',
    'NTDLRT': 'north',
    'NTALRT': 'north',
    'TMRT': 'central',
    'KRTC': 'south',
    'KLRT': 'south',
  };

  /// Throws [RouteNotServedException] when no metro runs between the places,
  /// and [SplitFareException] when the trip needs two companies' tickets.
  Future<FareResult> fetch(RouteQuery query) async {
    const mode = TransportMode.mrt;
    final from = _stations(query.origin), to = _stations(query.destination);
    if (from.isEmpty) throw RouteNotServedException(mode, query.origin);
    if (to.isEmpty || from.any(to.contains)) {
      throw RouteNotServedException(mode, query.destination);
    }

    final table = await tables.metro();
    _Option? best;
    for (final (system, a) in from) {
      for (final (other, b) in to) {
        if (system != other) continue;
        final fare = table.find(system, a, b);
        if (fare == null) continue;
        final option = _Option(system, a, b, fare);
        if (best == null || option.beats(best)) best = option;
      }
    }

    if (best == null) {
      final networks = from.map((s) => _network[s.$1]).toSet();
      if (to.any((s) => networks.contains(_network[s.$1]))) {
        throw const SplitFareException(mode);
      }
      throw RouteNotServedException(mode, query.destination);
    }

    final fare = best.fare;
    final km = max(1, fare.km.round());
    return FareResult(
      id: 'metro_${best.system.toLowerCase()}_${best.from}_${best.to}',
      userId: query.userId,
      queryKey: query.cacheKey,
      mode: mode,
      distanceKm: km,
      durationMinutes:
          fare.minutes ?? estimateTravelMinutes(mode: mode, distanceKm: km),
      transferSummary: switch (best.changes) {
        0 => 'transfer_direct',
        1 => 'transfer_one',
        _ => 'transfer_two',
      },
      fares: FareBreakdown(
          adult: fare.adult,
          student: fare.student,
          child: fare.child,
          senior: fare.senior),
      notes: [
        if (best.system == 'TRTC') FareNote.taipeiChild,
        if (fare.student == null || fare.child == null || fare.senior == null)
          FareNote.notListed,
      ],
      source: FareSource.official,
      createdAt: table.date,
      updatedAt: DateTime.now(),
    );
  }

  List<(String, String)> _stations(String token) =>
      LocationService.findByAnyName(token)?.metroStations.toList() ?? const [];

  /// How many times you change trains, from the station numbers.
  static int changes(String system, String a, String b) => switch (system) {
        'TRTC' => _taipeiChanges(a, b),
        'KRTC' => a[0] == b[0] ? 0 : 1,
        // Trains run Hongshulin to Kanding or Hongshulin to Fisherman's Wharf.
        'NTDLRT' => _danhaiBranch(a) * _danhaiBranch(b) == 2 ? 1 : 0,
        _ => 0,
      };

  static int _danhaiBranch(String id) => switch (id) {
        'V10' || 'V11' => 1,
        'V26' || 'V27' || 'V28' => 2,
        _ => 0,
      };

  static String _line(String id) => RegExp('^[A-Z]+').stringMatch(id)!;

  static int _taipeiChanges(String a, String b) {
    if (a == b) return 0;
    // Xinbeitou and Xiaobitan are shuttles from the station before the A.
    for (final shuttle in const ['R22A', 'G03A']) {
      final trunk = shuttle.substring(0, 3);
      if (a == shuttle) return b == trunk ? 0 : 1 + _taipeiChanges(trunk, b);
      if (b == shuttle) return a == trunk ? 0 : 1 + _taipeiChanges(a, trunk);
    }
    final lines = {_line(a), _line(b)};
    if (lines.length == 1) {
      if (lines.single != 'O') return 0;
      return _orangeBranch(a) * _orangeBranch(b) == 2 ? 1 : 0;
    }
    // Brown and Orange are the only two lines that never meet.
    return lines.containsAll(const {'BR', 'O'}) ? 2 : 1;
  }

  /// The Orange line splits after Daqiaotou (O12), to Huilong or to Luzhou.
  static int _orangeBranch(String id) {
    final n = int.parse(id.substring(1));
    return n >= 50 ? 2 : (n > 12 ? 1 : 0);
  }
}

class _Option {
  _Option(this.system, this.from, this.to, this.fare)
      : changes = MetroFareService.changes(system, from, to);

  final String system;
  final String from;
  final String to;
  final MetroFare fare;
  final int changes;

  bool beats(_Option other) =>
      fare.adult < other.fare.adult ||
      (fare.adult == other.fare.adult && changes < other.changes);
}
