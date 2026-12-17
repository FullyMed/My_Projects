<?php

if (session_status() === PHP_SESSION_NONE) {
    session_name(SESSION_NAME);
    session_start();
}

// The admin panel should never appear in search results, even if robots.txt isn't served.
if (!headers_sent()) {
    header('X-Robots-Tag: noindex, nofollow');
}

function isAdminLoggedIn() {
    if (!isset($_SESSION['admin_id']) || !isset($_SESSION['admin_email'])) {
        return false;
    }
    if (!isset($_SESSION['admin_login_time']) || (time() - $_SESSION['admin_login_time']) > SESSION_TIMEOUT) {
        // Drop the admin identity but keep the session itself alive (not session_destroy()),
        // so the CSRF token generated for the login form right after this gets saved.
        unset($_SESSION['admin_id'], $_SESSION['admin_email'], $_SESSION['admin_password_mark'], $_SESSION['admin_login_time']);
        session_regenerate_id(true);
        return false;
    }
    $_SESSION['admin_login_time'] = time();
    return true;
}

/**
 * Stop with a friendly 503 page when the database is unavailable. Every admin page needs the
 * DB, and calling ->prepare() on null would otherwise be an uncaught fatal Error.
 */
function requireDatabase($pdo) {
    if ($pdo !== null) {
        return;
    }
    http_response_code(503);
    header('Retry-After: 60');
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Database unavailable</title>
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.ico" sizes="any">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo SITE_PATH; ?>/assets/favicon/apple-touch-icon.png">
    <link rel="stylesheet" href="<?php echo asset_url('admin/admin.css'); ?>">
</head>
<body>
    <div class="content" style="max-width: 560px; margin: 4rem auto;">
        <div class="message error">
            The admin panel can't reach the database right now. Check that MySQL is running and that the
            DB_* settings (in <code>.env</code> or the server environment) are correct, then reload this page.
        </div>
    </div>
</body>
</html>
    <?php
    exit;
}

function generateCsrfToken() {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function validateCsrfToken($token) {
    return isset($_SESSION['csrf_token']) && is_string($token) && hash_equals($_SESSION['csrf_token'], $token);
}

/**
 * A short mark of the current password, kept in the session. It changes with every new
 * password, so sessions that signed in with the old one can be told apart.
 */
function passwordMark($passwordHash) {
    return hash('sha256', $passwordHash);
}

function requireAdminLogin($pdo = null) {
    if (isAdminLoggedIn() && $pdo !== null) {
        // Re-check the account on every request, so a deleted admin, or anyone signed in with
        // a password that has since been changed, loses access immediately instead of staying
        // signed in until their session times out.
        try {
            $stmt = $pdo->prepare('SELECT email, password_hash FROM admin_users WHERE id = ? LIMIT 1');
            $stmt->execute([$_SESSION['admin_id']]);
            $account = $stmt->fetch();
            if (!$account || !hash_equals(passwordMark($account['password_hash']), $_SESSION['admin_password_mark'] ?? '')) {
                logoutAdmin();
            } else {
                $_SESSION['admin_email'] = $account['email'];
            }
        } catch (Exception $e) {
            error_log('Admin session check failed: ' . $e->getMessage());
        }
    }
    if (!isAdminLoggedIn()) {
        header('Location: ' . BASE_URL . '/admin/login.php');
        exit;
    }
}

function getAdminSession() {
    if (isAdminLoggedIn()) {
        return [
            'id' => $_SESSION['admin_id'],
            'email' => $_SESSION['admin_email'],
        ];
    }
    return null;
}

// Valid-format bcrypt hash with no matching plaintext. Verified against on a miss so that
// "unknown email" and "wrong password" take the same amount of time (timing-safe lookup).
define('DUMMY_PASSWORD_HASH', '$2y$12$Y.nYtL4wJ6HPjR/sAr96XucPXkKcSyeeYOyLWMCR8sJmmPWraHlD2');

function loginAdmin($pdo, $email, $password) {
    try {
        $stmt = $pdo->prepare('SELECT id, email, password_hash FROM admin_users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $admin = $stmt->fetch();

        $hashToCheck = $admin['password_hash'] ?? DUMMY_PASSWORD_HASH;
        $passwordOk = password_verify($password, $hashToCheck);

        if (!$admin || !$passwordOk) {
            return ['success' => false, 'message' => 'That email address and password don\'t match.'];
        }

        // Regenerate the session ID on privilege change to prevent session fixation.
        session_regenerate_id(true);

        $_SESSION['admin_id'] = $admin['id'];
        $_SESSION['admin_email'] = $admin['email'];
        $_SESSION['admin_password_mark'] = passwordMark($admin['password_hash']);
        $_SESSION['admin_login_time'] = time();

        return ['success' => true, 'message' => 'Logged in.'];
    } catch (Exception $e) {
        error_log('Admin login error: ' . $e->getMessage());
        return ['success' => false, 'message' => 'Something went wrong while logging you in. Try again.'];
    }
}

function logoutAdmin() {
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }

    session_destroy();
    return true;
}

function createAdmin($pdo, $email, $password) {
    try {
        $passwordHash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

        $stmt = $pdo->prepare('INSERT INTO admin_users (email, password_hash, created_at) VALUES (?, ?, NOW())');
        $stmt->execute([$email, $passwordHash]);

        return ['success' => true, 'message' => 'Admin account created.'];
    } catch (Exception $e) {
        error_log('Admin creation error: ' . $e->getMessage());
        return ['success' => false, 'message' => 'We couldn\'t create the account. Try again.'];
    }
}

function updateAdminPassword($pdo, $adminId, $newPassword) {
    try {
        $passwordHash = password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 12]);

        $stmt = $pdo->prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?');
        $stmt->execute([$passwordHash, $adminId]);

        return ['success' => true, 'message' => 'Password changed.'];
    } catch (Exception $e) {
        error_log('Password update error: ' . $e->getMessage());
        return ['success' => false, 'message' => 'We couldn\'t change the password. Try again.'];
    }
}

// Max failed attempts per IP before lockout; window is 15 minutes.
define('LOGIN_MAX_ATTEMPTS', 5);
define('LOGIN_LOCKOUT_MINUTES', 15);

function isLoginRateLimited($pdo, $ip) {
    if ($pdo === null) return false;
    try {
        // privacy.php promises failed-login records last about a day, so prune on every
        // login page view as well as after each failed attempt.
        $pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < DATE_SUB(NOW(), INTERVAL 1 DAY)')->execute();

        $stmt = $pdo->prepare('
            SELECT COUNT(*) FROM login_attempts
            WHERE ip_address = ?
              AND attempted_at > DATE_SUB(NOW(), INTERVAL ' . LOGIN_LOCKOUT_MINUTES . ' MINUTE)
        ');
        $stmt->execute([$ip]);
        return (int)$stmt->fetchColumn() >= LOGIN_MAX_ATTEMPTS;
    } catch (Exception $e) {
        return false;
    }
}

function recordFailedLoginAttempt($pdo, $ip) {
    if ($pdo === null) return;
    try {
        $stmt = $pdo->prepare('INSERT INTO login_attempts (ip_address) VALUES (?)');
        $stmt->execute([$ip]);
        // Prune old rows to keep the table small
        $pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < DATE_SUB(NOW(), INTERVAL 1 DAY)')->execute();
    } catch (Exception $e) {
        error_log('Failed to record login attempt: ' . $e->getMessage());
    }
}

function clearLoginAttempts($pdo, $ip) {
    if ($pdo === null) return;
    try {
        $stmt = $pdo->prepare('DELETE FROM login_attempts WHERE ip_address = ?');
        $stmt->execute([$ip]);
    } catch (Exception $e) {
        error_log('Failed to clear login attempts: ' . $e->getMessage());
    }
}
