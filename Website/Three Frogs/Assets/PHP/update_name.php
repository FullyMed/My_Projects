<?php
// Dashboard.html: change the account's name. Bookings already made keep the
// name they were made under.
require_once("security.php");
secure_session_start();
ini_set('display_errors', 0);
error_reporting(E_ALL);

header("Content-Type: application/json");
require_once("db_connect.php");

function respond($status, $data) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (!isset($_SESSION['user']) || empty($_SESSION['user']['email']) || !session_user_is_current($conn)) {
    respond(401, ["success" => false, "error" => "Please log in to change your name."]);
}

if (!verify_csrf_token($_POST['csrf_token'] ?? null)) {
    respond(403, ["success" => false, "error" => "Your session timed out. Refresh the page and try again."]);
}

[$name, $problem] = clean_name(text_field($_POST, 'name'));
if ($problem !== null) {
    respond(400, ["success" => false, "error" => $problem]);
}

$stmt = $conn->prepare("UPDATE users SET name = ? WHERE email = ?");
$stmt->bind_param("ss", $name, $_SESSION['user']['email']);
$stmt->execute();
$stmt->close();
$conn->close();

$_SESSION['user']['name'] = $name;

respond(200, ["success" => true, "name" => $name]);
