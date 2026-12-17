<?php
// Booking business rules — the single server-side source for booking.php and
// the staff endpoints. Keep in sync with Booking.js, Booking.html, and the
// booking section (§4) of Terms-of-Use.html.
const TABLE_COUNT      = 4;       // bookings that may overlap at any moment (one booking = one table)
const MAX_PEOPLE       = 8;       // per booking / table
const OPEN_TIME        = "12:00";
const CLOSE_TIME       = "22:00";
const MAX_DAYS_AHEAD   = 30;      // latest bookable date = today + this many days
const MAX_UPCOMING     = 3;       // bookings per account that haven't ended yet
const CANCEL_LIMIT     = 2;       // customer self-cancellations per calendar month

// Most tables in use at any one moment between $start and $end ("HH:MM").
// $bookings: active bookings on that date, each with start_time and end_time.
// Back-to-back bookings share a table, so counting overlaps isn't enough. The
// peak can only change when a booking starts, so checking those moments is.
function peak_tables_in_use(array $bookings, string $start, string $end): int {
    $checkpoints = [$start];
    foreach ($bookings as $b) {
        if ($b['start_time'] > $start && $b['start_time'] < $end) {
            $checkpoints[] = $b['start_time'];
        }
    }
    $peak = 0;
    foreach ($checkpoints as $t) {
        $inUse = count(array_filter($bookings, fn($b) => $b['start_time'] <= $t && $b['end_time'] > $t));
        $peak = max($peak, $inUse);
    }
    return $peak;
}
