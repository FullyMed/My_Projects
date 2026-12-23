<?php
require_once("security.php");
secure_session_start();
header("Content-Type: application/json");
ini_set('display_errors', 0);
error_reporting(E_ALL);

require_once("db_connect.php");

function respond($status, $data) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (!verify_csrf_token($_POST['csrf_token'] ?? null)) {
    respond(403, [
        "success" => false,
        "error" => "Your session timed out. Refresh the page and try again."
    ]);
}

// Checked as typed, never "cleaned up": removing odd characters could register
// (and email) a different address than the one the visitor entered.
$email = strtolower(trim(text_field($_POST, 'email')));
$password = trim(text_field($_POST, 'password'));
$avatar = trim(text_field($_POST, 'avatar'));

if (!in_array($avatar, AVATARS, true)) {
    $avatar = AVATARS[0];
}

if (trim(text_field($_POST, 'name')) === '' || !$email || !$password) {
    respond(400, [
        "success" => false,
        "error" => "Please fill in your name, email and password."
    ]);
}

[$name, $nameProblem] = clean_name(text_field($_POST, 'name'));
if ($nameProblem !== null) {
    respond(400, ["success" => false, "error" => $nameProblem]);
}

if (strlen($email) > 255) {
    respond(400, ["success" => false, "error" => "That email address is too long."]);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(400, [
        "success" => false,
        "error" => "That email address doesn't look right."
    ]);
}

$passwordProblem = password_problem($password);
if ($passwordProblem !== null) {
    respond(400, ["success" => false, "error" => $passwordProblem]);
}

$ip = client_ip();
if (rate_limit_exceeded($conn, 'signup_ip', $ip, 8, 60)) {
    respond(429, [
        "success" => false,
        "error" => "Too many sign-ups from this network. Please try again in an hour."
    ]);
}
record_attempt($conn, 'signup_ip', $ip);

function email_taken() {
    respond(409, [
        "success" => false,
        "error" => "There's already an account with that email. Try logging in, or use \"Forgot your password?\" if it's yours."
    ]);
}

$checkStmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
$checkStmt->bind_param("s", $email);
$checkStmt->execute();
$checkStmt->store_result();

if ($checkStmt->num_rows > 0) {
    $checkStmt->close();
    email_taken();
}
$checkStmt->close();

$hashedPassword = password_hash($password, PASSWORD_DEFAULT);

// New accounts start unverified (email_verified_at NULL) — booking is blocked
// until the emailed link is opened (verify_email.php).
$stmt = $conn->prepare("INSERT INTO users (name, email, password, avatar) VALUES (?, ?, ?, ?)");
$stmt->bind_param("ssss", $name, $email, $hashedPassword, $avatar);
try {
    $stmt->execute();
} catch (mysqli_sql_exception $e) {
    // 1062: another request signed up with this email since the check above
    if ($e->getCode() === 1062) {
        email_taken();
    }
    throw $e;
}
$userId = $stmt->insert_id;
$stmt->close();

session_regenerate_id(true);
$_SESSION['user'] = [
    "id" => $userId,
    "name" => $name,
    "email" => $email,
    "avatar" => $avatar,
    "verified" => false,
    "is_staff" => false,
    "session_version" => 0 // the column's default for a new account
];

$emailSent = send_verification_email($conn, $email, $name);
$conn->close();

respond(201, [
    "success" => true,
    "verificationEmailSent" => $emailSent,
    "user" => [
        "name" => $name
    ]
]);
