<?php
require_once("security.php");

header("Content-Type: application/json");
ini_set('display_errors', 0);
error_reporting(E_ALL);

// POST only: a link or a picture on another site could send a GET and log
// someone out without them asking.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    header("Allow: POST");
    echo json_encode([
        "success" => false,
        "error" => "Use the \"Log out\" button to log out."
    ]);
    exit;
}

if (!secure_session_start()) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error" => "We couldn't log you out. Please try again."
    ]);
    exit;
}

try {
    $_SESSION = [];

    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000,
            $params["path"], $params["domain"],
            $params["secure"], $params["httponly"]
        );
    }

    if (!session_destroy()) {
        throw new Exception("Failed to destroy session.");
    }

    http_response_code(200);
    echo json_encode(["success" => true]);
} catch (Exception $e) {
    error_log("Logout error: " . $e->getMessage());

    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error"   => "We couldn't log you out. Please try again."
    ]);
}
?>