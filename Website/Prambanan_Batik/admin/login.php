<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);

$error = '';
$success = '';
$email = '';

if (isAdminLoggedIn()) {
    header('Location: ' . BASE_URL . '/admin/index.php');
    exit;
}

$ip = $_SERVER['REMOTE_ADDR'] ?? '';

if (isLoginRateLimited($pdo, $ip)) {
    $error = 'Too many failed attempts. Wait ' . LOGIN_LOCKOUT_MINUTES . ' minutes, then try again.';
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = is_string($_POST['email'] ?? null) ? trim($_POST['email']) : '';
    $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Try logging in again.';
    } elseif ($email === '' || $password === '') {
        $error = 'Enter your email address and password.';
    } else {
        $result = loginAdmin($pdo, $email, $password);
        if ($result['success']) {
            clearLoginAttempts($pdo, $ip);
            header('Location: ' . BASE_URL . '/admin/index.php');
            exit;
        } else {
            recordFailedLoginAttempt($pdo, $ip);
            $error = $result['message'];
        }
    }
}

?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin login</title>
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.ico" sizes="any">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo SITE_PATH; ?>/assets/favicon/apple-touch-icon.png">
    <link rel="stylesheet" href="<?php echo asset_url('admin/admin.css'); ?>">
    <style>
        /* The login page: one cotton sheet on deep indigo. Uses admin.css's variables and font. */
        .login-container {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            background: var(--admin-sidebar-bg);
            padding: 1rem;
        }
        .login-box {
            background: var(--admin-bg);
            padding: 2.5rem;
            width: 100%;
            max-width: 400px;
        }
        .login-brand {
            margin-bottom: 2rem;
        }
        .login-brand h1 {
            font-size: 2rem;
            font-weight: 700;
            letter-spacing: -0.035em;
            line-height: 1.05;
            color: var(--admin-primary);
            margin: 0 0 0.375rem;
        }
        .login-brand p {
            font-size: 0.9375rem;
            color: var(--admin-muted);
            margin: 0;
        }
        .form-group {
            margin-bottom: 1.25rem;
        }
        .form-group input {
            font-size: 1rem;
        }
        .btn-login {
            width: 100%;
            padding: 0.75rem;
            min-height: 3rem;
            background: var(--admin-primary);
            color: var(--admin-bg);
            border: none;
            border-radius: 0;
            font-family: inherit;
            font-weight: 600;
            font-size: 1rem;
            cursor: pointer;
            transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
            margin-top: 0.5rem;
        }
        @media (hover: hover) and (pointer: fine) {
            .btn-login:hover { background: var(--admin-secondary); }
        }
        .btn-login:active { transform: scale(0.97); }
        .btn-login:focus-visible { outline: 2px solid var(--admin-primary); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) {
            .btn-login:active { transform: none; }
        }
        .error-message,
        .success-message {
            padding: 0.75rem 1rem;
            margin-bottom: 1.25rem;
            border-left: 3px solid;
            font-size: 0.9375rem;
        }
        .error-message { background: #f6e4df; color: #6e1d12; border-color: var(--admin-danger); }
        .success-message { background: #e6efe5; color: #22462f; border-color: #3a6b49; }
        @media (max-width: 480px) {
            .login-box { padding: 1.75rem 1.25rem; }
        }
        /* Loading state: also in admin.css and assets/css/styles.css; change all three together. */
        .btn-login.is-loading {
            color: transparent;
            pointer-events: none;
            position: relative;
        }
        .btn-login.is-loading::after {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 1em;
            height: 1em;
            margin: -0.5em 0 0 -0.5em;
            border: 2px solid rgba(239, 236, 228, 0.35);
            border-top-color: var(--admin-bg);
            border-radius: 50%;
            animation: btn-spinner 0.6s linear infinite;
        }
        @keyframes btn-spinner {
            to { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <main id="main">
    <div class="login-container">
        <div class="login-box">
            <div class="login-brand">
                <h1>Prambanan Batik</h1>
                <p>Admin panel</p>
            </div>

            <?php if ($error): ?>
                <div class="error-message"><?php echo htmlspecialchars($error); ?></div>
            <?php endif; ?>

            <?php if ($success): ?>
                <div class="success-message"><?php echo htmlspecialchars($success); ?></div>
            <?php endif; ?>

            <form method="POST">
                <input type="hidden" name="csrf_token" value="<?php echo generateCsrfToken(); ?>">
                <div class="form-group">
                    <label for="email">Email</label>
                    <input
                        type="email"
                        id="email"
                        name="email"
                        value="<?php echo escape($email ?? ''); ?>"
                        placeholder="admin@example.com"
                        autocomplete="username"
                        required
                        <?php echo empty($email) ? 'autofocus' : ''; ?>
                    >
                </div>

                <div class="form-group">
                    <label for="password">Password</label>
                    <input
                        type="password"
                        id="password"
                        name="password"
                        placeholder="Enter your password"
                        autocomplete="current-password"
                        required
                        <?php echo !empty($email) ? 'autofocus' : ''; ?>
                    >
                </div>

                <button type="submit" class="btn-login">Log in</button>
            </form>
        </div>
    </div>
    </main>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
</body>
</html>
