import 'dart:math';

import 'package:taiwan_fare_finder/models/transport_mode.dart';

/// Speed + boarding estimate for a given transport mode and distance.
///
/// Used by both [FareService] (mock path) and [TdxFareService] (API fallback).
/// Keep the two callers in sync by updating only this file.
int estimateTravelMinutes({required TransportMode mode, required int distanceKm}) {
  final boardingMin = switch (mode) {
    TransportMode.hsr => 18,
    TransportMode.tra => 14,
    TransportMode.mrt => 10,
    TransportMode.bus => 8,
    TransportMode.youBike => 4,
  };
  return max(6, rideMinutes(mode: mode, distanceKm: distanceKm) + boardingMin);
}

/// Up to here a bus is a city bus; past it, a coach on the freeway.
const cityBusMaxKm = 30;

/// The ride itself, without getting on.
int rideMinutes({required TransportMode mode, required int distanceKm}) {
  final speedKmh = switch (mode) {
    TransportMode.hsr => 235,
    TransportMode.tra => 105,
    TransportMode.mrt => 36,
    TransportMode.bus => distanceKm > cityBusMaxKm ? 70 : 22,
    TransportMode.youBike => 14,
  };
  return max(1, (distanceKm / speedKmh * 60).round());
}

/// TRA trips with no train that runs the whole way: slower, plus a wait for the
/// second train. [express] when both ends are express stops.
int estimateTraMinutesWithChange({required int distanceKm, required bool express}) =>
    (distanceKm / (express ? 85 : 55) * 60).round() + 25;
