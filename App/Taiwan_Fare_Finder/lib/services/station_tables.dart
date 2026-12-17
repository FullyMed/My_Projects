import 'dart:convert';

import 'package:flutter/services.dart';

/// Station data shipped inside the app: metro fares, and TRA distances and
/// travel times. Written by `scripts/update_stations.py`.
class StationTables {
  StationTables({AssetBundle? bundle}) : _bundle = bundle;

  final AssetBundle? _bundle;
  Future<TraTable>? _tra;
  Future<MetroTable>? _metro;

  Future<TraTable> tra() => _tra ??= _read('tra.json').then(TraTable.new);

  Future<MetroTable> metro() =>
      _metro ??= _read('metro.json').then(MetroTable.new);

  Future<Map<String, dynamic>> _read(String name) async {
    // load(), not loadString(): loadString decodes big files in an isolate,
    // which never finishes inside a widget test.
    final bytes = await (_bundle ?? rootBundle).load('assets/stations/$name');
    final text = utf8.decode(
        bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes));
    return jsonDecode(text) as Map<String, dynamic>;
  }
}

/// A number for every pair of stations. Each row is one origin, each cell two
/// base-36 digits, so a lookup reads 2 characters and decodes nothing else.
class StationGrid {
  StationGrid(this._index, List<dynamic> rows) : _rows = rows.cast<String>();

  final Map<String, int> _index;
  final List<String> _rows;

  /// Null when a station isn't in the table or the pair has no value.
  int? at(String from, String to) {
    final row = _index[from], col = _index[to];
    if (row == null || col == null) return null;
    final v = int.parse(_rows[row].substring(col * 2, col * 2 + 2), radix: 36);
    return v == 0 ? null : v;
  }
}

Map<String, int> _indexOf(Map<String, dynamic> json) {
  final ids = (json['stations'] as List).cast<String>();
  return {for (var i = 0; i < ids.length; i++) ids[i]: i};
}

class TraTable {
  factory TraTable(Map<String, dynamic> json) {
    final index = _indexOf(json);
    StationGrid grid(String key) => StationGrid(index, json[key] as List);
    return TraTable._(
      (json['express'] as List).cast<String>().toSet(),
      grid('km'),
      grid('expressMinutes'),
      grid('localMinutes'),
    );
  }

  const TraTable._(
      this.expressStops, this.km, this.expressMinutes, this.localMinutes);

  /// Stations where Tze-Chiang, Taroko, Puyuma or EMU3000 trains stop.
  final Set<String> expressStops;
  final StationGrid km;

  /// Fastest train that runs the whole way, or null when you have to change.
  final StationGrid expressMinutes;
  final StationGrid localMinutes;
}

class MetroTable {
  MetroTable(Map<String, dynamic> json)
      : date = DateTime.parse(json['date'] as String),
        _systems = (json['systems'] as Map<String, dynamic>).map(
            (k, v) => MapEntry(k, _MetroSystem(v as Map<String, dynamic>)));

  /// The day these prices were downloaded from TDX.
  final DateTime date;
  final Map<String, _MetroSystem> _systems;

  MetroFare? find(String system, String from, String to) =>
      _systems[system]?.find(from, to);
}

class _MetroSystem {
  factory _MetroSystem(Map<String, dynamic> json) {
    final index = _indexOf(json);
    StationGrid? grid(String key) =>
        json[key] == null ? null : StationGrid(index, json[key] as List);
    return _MetroSystem._(json['tiers'] as List, grid('tier')!, grid('km10')!,
        grid('minutes'));
  }

  const _MetroSystem._(this._tiers, this._tier, this._km10, this._minutes);

  final List<dynamic> _tiers;
  final StationGrid _tier;
  final StationGrid _km10;
  final StationGrid? _minutes;

  MetroFare? find(String from, String to) {
    final n = _tier.at(from, to);
    if (n == null) return null;
    final prices = (_tiers[n - 1] as List).cast<int?>();
    return MetroFare(
      adult: prices[0]!,
      student: prices[1],
      child: prices[2],
      senior: prices[3],
      km: (_km10.at(from, to) ?? 0) / 10,
      minutes: _minutes?.at(from, to),
    );
  }
}

/// One single-ticket price. A passenger type is null when TDX lists no price.
class MetroFare {
  const MetroFare(
      {required this.adult,
      required this.student,
      required this.child,
      required this.senior,
      required this.km,
      required this.minutes});

  final int adult;
  final int? student;
  final int? child;
  final int? senior;
  final double km;
  final int? minutes;
}
