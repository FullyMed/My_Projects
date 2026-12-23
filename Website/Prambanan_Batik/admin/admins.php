<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$error = '';
$open_id = 0;       // the account whose password form stays open after a mistake
$typed_email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = post_string('action');
    $id = (int)post_string('id');

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } elseif ($action === 'create') {
        $typed_email = post_string('email');
        $error = createAdmin($pdo, $typed_email, post_string('password', false), post_string('confirm', false));
        if ($error === '') {
            flash('success', 'Admin account created.');
        }
    } elseif ($action === 'delete') {
        // Your own account can't go, so there's always at least one left.
        if ($id === (int)$admin['id']) {
            $error = 'You can\'t delete your own account.';
        } else {
            try {
                $stmt = $pdo->prepare('DELETE FROM admin_users WHERE id = ?');
                $stmt->execute([$id]);
                if ($stmt->rowCount() > 0) {
                    flash('success', 'Admin account deleted.');
                } else {
                    $error = 'We couldn\'t find that admin account.';
                }
            } catch (Exception $e) {
                error_log('Failed to delete admin: ' . $e->getMessage());
                $error = 'We couldn\'t delete the account. Try again.';
            }
        }
    } elseif ($action === 'change_password') {
        $password = post_string('new_password', false);
        $error = passwordError($password, post_string('confirm_password', false));
        if ($error === '') {
            try {
                $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
                $stmt = $pdo->prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?');
                $stmt->execute([$hash, $id]);
                // A fresh bcrypt hash always differs from the old one, so 0 rows means no such admin.
                if ($stmt->rowCount() === 0) {
                    $error = 'We couldn\'t find that admin account.';
                } else {
                    if ($id === (int)$admin['id']) {
                        // Keep this browser signed in; every other session of this account ends.
                        session_regenerate_id(true);
                        $_SESSION['admin_password_mark'] = passwordMark($hash);
                    }
                    flash('success', 'Password changed. Anyone else signed in to that account is signed out.');
                }
            } catch (Exception $e) {
                error_log('Failed to update admin password: ' . $e->getMessage());
                $error = 'We couldn\'t change the password. Try again.';
            }
        }
        $open_id = $error !== '' ? $id : 0;
    } else {
        $error = 'Something went wrong. Reload the page and try again.';
    }

    if ($error === '') {
        admin_redirect('admins.php');
    }
}

$admins = $pdo->query('SELECT id, email, created_at FROM admin_users ORDER BY created_at, id')->fetchAll();

admin_header('Admins', 'admins.php', $error);
?>
                <ul class="admin-list">
                    <?php foreach ($admins as $account): ?>
                        <?php $id = (int)$account['id']; $is_self = $id === (int)$admin['id']; ?>
                        <li class="admin-card">
                            <div class="admin-info">
                                <span class="admin-avatar" aria-hidden="true"><?php echo escape(mb_strtoupper(mb_substr($account['email'], 0, 1, 'UTF-8'), 'UTF-8')); ?></span>
                                <div>
                                    <p class="admin-email"><?php echo escape($account['email']); ?><?php if ($is_self): ?> <span class="self-badge">You</span><?php endif; ?></p>
                                    <p class="muted">Added <?php echo admin_date($account['created_at']); ?></p>
                                </div>
                            </div>

                            <?php if (!$is_self): ?>
                                <form method="POST" class="admin-delete" data-confirm="Delete the admin account <?php echo escape($account['email']); ?>?">
                                    <input type="hidden" name="action" value="delete">
                                    <input type="hidden" name="id" value="<?php echo $id; ?>">
                                    <?php echo csrf_field(); ?>
                                    <button type="submit" class="btn btn-danger">Delete<span class="visually-hidden"> <?php echo escape($account['email']); ?></span></button>
                                </form>
                            <?php endif; ?>

                            <details class="pw-form"<?php echo $open_id === $id ? ' open' : ''; ?>>
                                <summary>Change password<span class="visually-hidden"> of <?php echo escape($account['email']); ?></span></summary>
                                <form method="POST">
                                    <input type="hidden" name="action" value="change_password">
                                    <input type="hidden" name="id" value="<?php echo $id; ?>">
                                    <?php echo csrf_field(); ?>
                                    <div class="form-grid">
                                        <div class="form-group">
                                            <label for="new_password_<?php echo $id; ?>">New password (8 characters or more)</label>
                                            <input type="password" id="new_password_<?php echo $id; ?>" name="new_password" required minlength="8" autocomplete="new-password">
                                        </div>
                                        <div class="form-group">
                                            <label for="confirm_password_<?php echo $id; ?>">Type it again</label>
                                            <input type="password" id="confirm_password_<?php echo $id; ?>" name="confirm_password" required minlength="8" autocomplete="new-password">
                                        </div>
                                    </div>
                                    <button type="submit" class="btn">Save password</button>
                                </form>
                            </details>
                        </li>
                    <?php endforeach; ?>
                </ul>

                <section class="form-section">
                    <h2>Add an admin</h2>
                    <form method="POST">
                        <input type="hidden" name="action" value="create">
                        <?php echo csrf_field(); ?>

                        <div class="form-grid">
                            <div class="form-group">
                                <label for="email">Email <span class="required">(required)</span></label>
                                <input type="email" id="email" name="email" maxlength="255" value="<?php echo escape($typed_email); ?>" autocomplete="off" required>
                            </div>
                            <div class="form-group">
                                <label for="password">Password, 8 characters or more <span class="required">(required)</span></label>
                                <input type="password" id="password" name="password" autocomplete="new-password" required minlength="8">
                            </div>
                            <div class="form-group">
                                <label for="confirm">Type the password again <span class="required">(required)</span></label>
                                <input type="password" id="confirm" name="confirm" autocomplete="new-password" required minlength="8">
                            </div>
                        </div>

                        <div class="button-group">
                            <button type="submit" class="btn">Create admin</button>
                        </div>
                    </form>
                </section>
<?php admin_footer(); ?>
