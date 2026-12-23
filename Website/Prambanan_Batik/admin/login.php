<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);

if (isAdminLoggedIn()) {
    admin_redirect('index.php');
}

$error = '';
$email = '';
$ip = $_SERVER['REMOTE_ADDR'] ?? '';

if (isLoginRateLimited($pdo, $ip)) {
    $error = 'Too many failed attempts. Wait ' . LOGIN_LOCKOUT_MINUTES . ' minutes, then try again.';
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = post_string('email');
    $password = post_string('password', false);

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Try logging in again.';
    } elseif ($email === '' || $password === '') {
        $error = 'Enter your email address and password.';
    } else {
        $result = loginAdmin($pdo, $email, $password);
        if ($result['success']) {
            clearLoginAttempts($pdo, $ip);
            unset($_SESSION['login_notice']);
            header('Location: ' . takeReturnUrl(), true, 303);
            exit;
        }
        recordFailedLoginAttempt($pdo, $ip);
        $error = $result['message'];
    }
}

$notice = $_SESSION['login_notice'] ?? '';
unset($_SESSION['login_notice']);

admin_head('Log in');
?>
<body class="login-page">
    <main id="main" class="login-box">
        <div class="login-brand">
            <h1>Prambanan Batik</h1>
            <p>Admin panel</p>
        </div>

        <?php if ($error !== ''): ?>
            <div class="message error" role="alert"><?php echo escape($error); ?></div>
        <?php elseif ($notice !== ''): ?>
            <div class="message notice" role="status"><?php echo escape($notice); ?></div>
        <?php endif; ?>

        <form method="POST">
            <?php echo csrf_field(); ?>
            <div class="form-group">
                <label for="email">Email</label>
                <input type="email" id="email" name="email" value="<?php echo escape($email); ?>" autocomplete="username" required<?php echo $email === '' ? ' autofocus' : ''; ?>>
            </div>
            <div class="form-group">
                <label for="password">Password</label>
                <input type="password" id="password" name="password" autocomplete="current-password" required<?php echo $email !== '' ? ' autofocus' : ''; ?>>
            </div>
            <button type="submit" class="btn btn-login">Log in</button>
        </form>
    </main>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
</body>
</html>
