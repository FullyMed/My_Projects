<?php
// Dashboard.html: change the password while logged in. Needs the current one,
// so a phone left unlocked on a table isn't enough to take over an account.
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
    respond(401, ["success" => false, "error" => "Please log in to change your password."]);
}

if (!verify_csrf_token($_POST['csrf_token'] ?? null)) {
    respond(403, ["success" => false, "error" => "Your session timed out. Refresh the page and try again."]);
}

$email = $_SESSION['user']['email'];
// Trimmed like everywhere else a password is typed (signup, login, reset)
$current = trim(text_field($_POST, 'current_password'));
$new = trim(text_field($_POST, 'new_password'));

if ($current === '' || $new === '') {
    respond(400, ["success" => false, "error" => "Please fill in both passwords."]);
}

$problem = password_problem($new);
if ($problem !== null) {
    respond(400, ["success" => false, "error" => $problem]);
}

if (rate_limit_exceeded($conn, 'change_password', $email, 5, 15)) {
    respond(429, ["success" => false, "error" => "Too many tries. Wait a few minutes, then try again."]);
}

$stmt = $conn->prepare("SELECT name, password FROM users WHERE email = ?");
$stmt->bind_param("s", $email);
$stmt->execute();
$stmt->bind_result($name, $hash);
$stmt->fetch();
$stmt->close();

if (!password_verify($current, (string) $hash)) {
    record_attempt($conn, 'change_password', $email);
    respond(403, ["success" => false, "code" => "wrong_password", "error" => "That isn't your current password."]);
}

// All or nothing. Bumping session_version logs every other device out (see
// session_user_is_current()), and an unused reset link stops working too.
$conn->begin_transaction();

$newHash = password_hash($new, PASSWORD_DEFAULT);
$update = $conn->prepare("UPDATE users SET password = ?, session_version = session_version + 1 WHERE email = ?");
$update->bind_param("ss", $newHash, $email);
$update->execute();
$update->close();

$del = $conn->prepare("DELETE FROM password_reset_tokens WHERE email = ?");
$del->bind_param("s", $email);
$del->execute();
$del->close();

$conn->commit();

// This device stays logged in
$versionStmt = $conn->prepare("SELECT session_version FROM users WHERE email = ?");
$versionStmt->bind_param("s", $email);
$versionStmt->execute();
$versionStmt->bind_result($version);
$versionStmt->fetch();
$versionStmt->close();
session_regenerate_id(true);
$_SESSION['user']['session_version'] = (int) $version;

clear_attempts($conn, 'change_password', $email);
$conn->close();

send_site_email(
    $email,
    "Three Frogs - Your password was changed",
    "Hi $name,\r\n\r\n"
    . "The password for your Three Frogs account was just changed, and every other device was logged out.\r\n\r\n"
    . "If that was you, there's nothing else to do.\r\n\r\n"
    . "If it wasn't, set a new password right away:\r\n"
    . site_url() . "/Forgot-password.html\r\n\r\n"
    . "Three Frogs Boardgame"
);

respond(200, ["success" => true]);
