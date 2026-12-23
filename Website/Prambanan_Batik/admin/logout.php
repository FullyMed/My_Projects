<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
require_once __DIR__ . '/auth.php';

// Only the Log out button (a form with a token) logs you out. A link or a picture on another
// site that points here does nothing.
if ($_SERVER['REQUEST_METHOD'] === 'POST' && validateCsrfToken($_POST['csrf_token'] ?? '')) {
    logoutAdmin();
}

// Still logged in (an old bookmark of this page)? Then the login page moves on to the dashboard.
header('Location: ' . BASE_URL . '/admin/login.php', true, 303);
exit;
