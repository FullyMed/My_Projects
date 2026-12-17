import 'package:taiwan_fare_finder/models/transport_mode.dart';

/// Prices for one trip. [student], [child] and [senior] are null when there is
/// no official price: the UI leaves the row out instead of guessing one.
class FareBreakdown {
  const FareBreakdown({required this.adult, this.student, this.child, this.senior, this.studentEstimated = false});

  final int adult;
  final int? student;
  final int? child;
  final int? senior;

  /// True when [student] is a guess. Only results saved before 2026-12-17 have
  /// it: live HSR and TRA results used to carry an 85% estimate.
  final bool studentEstimated;

  FareBreakdown copyWith({int? adult, int? student, int? child, int? senior, bool? studentEstimated}) => FareBreakdown(adult: adult ?? this.adult, student: student ?? this.student, child: child ?? this.child, senior: senior ?? this.senior, studentEstimated: studentEstimated ?? this.studentEstimated);

  Map<String, dynamic> toJson() => {"adult": adult, "student": student, "child": child, "senior": senior, "studentEstimated": studentEstimated};

  static FareBreakdown fromJson(Map<String, dynamic> json) => FareBreakdown(adult: _i(json["adult"]) ?? 0, student: _i(json["student"]), child: _i(json["child"]), senior: _i(json["senior"]), studentEstimated: json["studentEstimated"] == true);

  static int? _i(dynamic v) {
    if (v == null) return null;
    if (v is int) return v;
    return int.tryParse(v.toString());
  }
}

/// Where a fare came from. [live] was downloaded from TDX just now; [official]
/// is a TDX price shipped with the app, dated by [FareResult.fetchedAt].
enum FareSource { mock, cache, live, official }

/// A line under the prices that says what they cover. Saved with the result,
/// so never rename a [key].
class FareNote {
  const FareNote(this.key, [this.price]);

  /// Student and early-bird discounts depend on the train.
  static const discountsVary = FareNote('discounts_vary');

  /// Key of the note that carries the local-train [price] when the prices
  /// shown are for an express.
  static const localPriceKey = 'tra_local_price';

  /// Only local trains run the whole way, so the prices are for those.
  static const localOnly = FareNote('tra_local_only');

  /// Local-train prices for a trip with a change; an express leg costs more.
  static const localWithChange = FareNote('tra_local_change');

  /// Taipei Metro's child fare is only for children registered there.
  static const taipeiChild = FareNote('metro_taipei_child');

  /// Some passenger types have no listed price, so they aren't shown.
  static const notListed = FareNote('metro_not_listed');

  final String key;
  final int? price;

  String toJson() => price == null ? key : '$key:$price';

  static FareNote fromJson(String v) {
    final i = v.indexOf(':');
    return i < 0 ? FareNote(v) : FareNote(v.substring(0, i), int.tryParse(v.substring(i + 1)));
  }

  @override
  bool operator ==(Object other) => other is FareNote && other.key == key && other.price == price;

  @override
  int get hashCode => Object.hash(key, price);

  @override
  String toString() => 'FareNote(${toJson()})';
}

class FareResult {
  const FareResult({required this.id, required this.userId, required this.queryKey, required this.mode, required this.distanceKm, required this.durationMinutes, required this.transferSummary, required this.fares, required this.source, required this.createdAt, required this.updatedAt, this.notes = const []});

  final String id;
  final String userId;
  final String queryKey;
  final TransportMode mode;
  final int distanceKm;
  final int durationMinutes;
  final String transferSummary;
  final FareBreakdown fares;
  final FareSource source;
  final DateTime createdAt;
  final DateTime updatedAt;
  final List<FareNote> notes;

  /// When the fare was fetched or made up. Not [updatedAt]: that moves every
  /// time a saved result is opened, to keep recently used routes in the cache.
  DateTime get fetchedAt => createdAt;

  /// True for made-up numbers. Saved results lose their original [source], but
  /// mock ones keep their `mock_` id (see `FareService._stableIdForMock`).
  bool get isMock => source == FareSource.mock || id.startsWith('mock_');

  /// A metro price that came with the app. Its date is a day, not a moment.
  bool get isBundled => id.startsWith('metro_');

  /// Compatibility accessor for the spec wording “durationMin”.
  int get durationMin => durationMinutes;

  FareResult copyWith({String? id, String? userId, String? queryKey, TransportMode? mode, int? distanceKm, int? durationMinutes, String? transferSummary, FareBreakdown? fares, FareSource? source, DateTime? createdAt, DateTime? updatedAt, List<FareNote>? notes}) => FareResult(id: id ?? this.id, userId: userId ?? this.userId, queryKey: queryKey ?? this.queryKey, mode: mode ?? this.mode, distanceKm: distanceKm ?? this.distanceKm, durationMinutes: durationMinutes ?? this.durationMinutes, transferSummary: transferSummary ?? this.transferSummary, fares: fares ?? this.fares, source: source ?? this.source, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt, notes: notes ?? this.notes);

  Map<String, dynamic> toJson() => {
    "id": id,
    "userId": userId,
    "queryKey": queryKey,
    "mode": mode.storageKey,
    "distanceKm": distanceKm,
    // New canonical key name:
    "durationMin": durationMinutes,
    // Backward compatible key name:
    "durationMinutes": durationMinutes,
    "transferSummary": transferSummary,
    "fares": fares.toJson(),
    "notes": notes.map((n) => n.toJson()).toList(),
    "source": source.name,
    "created_at": createdAt.toIso8601String(),
    "updated_at": updatedAt.toIso8601String(),
  };

  static FareResult? fromJson(Map<String, dynamic> json) {
    final mode = TransportModeX.fromStorageKey((json["mode"] ?? "").toString());
    if (mode == null) return null;
    final faresJson = json["fares"];
    if (faresJson is! Map<String, dynamic>) return null;
    return FareResult(
      id: (json["id"] ?? "").toString(),
      userId: (json["userId"] ?? "").toString(),
      queryKey: (json["queryKey"] ?? "").toString(),
      mode: mode,
      distanceKm: _i(json["distanceKm"]) ?? 0,
      durationMinutes: _i(json["durationMin"]) ?? _i(json["durationMinutes"]) ?? 0,
      transferSummary: (json["transferSummary"] ?? "").toString(),
      fares: FareBreakdown.fromJson(faresJson),
      source: _source((json["source"] ?? "cache").toString()),
      createdAt: _dt(json["created_at"]) ?? DateTime.now(),
      updatedAt: _dt(json["updated_at"]) ?? DateTime.now(),
      notes: json["notes"] is List ? (json["notes"] as List).whereType<String>().map(FareNote.fromJson).toList() : const [],
    );
  }

  static FareSource _source(String v) => switch (v) { "mock" => FareSource.mock, "live" => FareSource.live, "official" => FareSource.official, _ => FareSource.cache };

  static int? _i(dynamic v) {
    if (v == null) return null;
    if (v is int) return v;
    return int.tryParse(v.toString());
  }

  static DateTime? _dt(dynamic v) {
    if (v == null) return null;
    if (v is DateTime) return v;
    if (v is int) return DateTime.fromMillisecondsSinceEpoch(v);
    if (v is String) return DateTime.tryParse(v);
    return null;
  }
}
