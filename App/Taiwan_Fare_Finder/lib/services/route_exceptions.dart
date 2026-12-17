import 'package:taiwan_fare_finder/models/transport_mode.dart';

/// Thrown when the requested mode can't make the trip: a place has no station
/// for it (e.g. Keelung has no HSR), or both places share one station (New
/// Taipei and Banqiao). Not a failure: `FareService` reports the mode as "not
/// served" instead of failing the whole search.
class RouteNotServedException implements Exception {
  const RouteNotServedException(this.mode, this.city);

  final TransportMode mode;
  final String city;

  @override
  String toString() =>
      'RouteNotServedException: ${mode.storageKey} does not serve "$city"';
}

/// Thrown when the trip is possible but needs tickets from two companies, so
/// there is no single price to show.
class SplitFareException implements Exception {
  const SplitFareException(this.mode);

  final TransportMode mode;

  @override
  String toString() =>
      'SplitFareException: no single ${mode.storageKey} price for this trip';
}
