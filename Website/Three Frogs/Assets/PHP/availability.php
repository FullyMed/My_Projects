<?php
// Booking.html: how many tables are free in each opening hour of one date.
// Only counts and the visitor's own hours, never who the other bookings are for.
// booking.php still checks everything again when the booking is made.
require_once("security.php");
secure_session_start();
ini_set('display_errors', 0);
error_reporting(E_ALL);

header("Content-Type: application/json");
require_once("db_connect.php");
require_once("booking_rules.php");

function respond($status, $data) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (!isset($_SESSION['user']) || empty($_SESSION['user']['email']) || !session_user_is_current($conn)) {
    respond(401, ["success" => false, "error" => "Please log in to see which hours are free."]);
}

$data = json_decode(file_get_contents("php://input"), true);
$date = is_array($data) ? text_field($data, 'date') : '';
$dateObj = DateTime::createFromFormat('!Y-m-d', $date);
if (!$dateObj || $dateObj->format('Y-m-d') !== $date) {
    respond(400, ["success" => false, "error" => "That date isn't valid."]);
}
if ($date < date('Y-m-d') || $date > date('Y-m-d', strtotime('+' . MAX_DAYS_AHEAD . ' days'))) {
    respond(400, ["success" => false, "error" => "You can book from today up to " . MAX_DAYS_AHEAD . " days ahead."]);
}

$stmt = $conn->prepare("
    SELECT email, TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time
    FROM bookings
    WHERE date = ? AND status = 'active'
");
$stmt->bind_param("s", $date);
$stmt->execute();
$bookings = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();
$conn->close();

$email = $_SESSION['user']['email'];
$own = array_values(array_filter($bookings, fn($b) => strcasecmp($b['email'], $email) === 0));
$ownByHour = tables_in_use_by_hour($own);
$now = date('Y-m-d H:i');

$hours = [];
foreach (tables_in_use_by_hour($bookings) as $hour => $used) {
    $hours[] = [
        "start" => $hour,
        "end"   => sprintf("%02d:00", (int) substr($hour, 0, 2) + 1),
        "free"  => max(0, TABLE_COUNT - $used),
        "yours" => $ownByHour[$hour] > 0,
        "past"  => "$date $hour" <= $now
    ];
}

respond(200, ["success" => true, "date" => $date, "hours" => $hours]);
