<?php

// The parts every admin page shares: the page shell, messages, tokens and paging.
// Only ever included (by auth.php).
if (!defined('SITE_PATH')) {
    http_response_code(404);
    exit;
}

/** Everything up to </head>. */
function admin_head($title) {
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?php echo escape($title); ?> - Prambanan Batik admin</title>
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.ico" sizes="any">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo SITE_PATH; ?>/assets/favicon/apple-touch-icon.png">
    <link rel="stylesheet" href="<?php echo asset_url('admin/admin.css'); ?>">
</head>
    <?php
}

/**
 * The page shell with the sidebar and top bar. $active is the sidebar page to mark (its file name).
 * Shows any message left by flash(), then $error (a problem with the form just sent).
 */
function admin_header($title, $active, $error = '') {
    $pages = [
        'index.php' => 'Dashboard',
        'products.php' => 'Products',
        'categories.php' => 'Categories',
        'reviews.php' => 'Reviews',
        'admins.php' => 'Admins',
    ];
    admin_head($title);
    ?>
<body>
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="admin-container">
        <aside class="sidebar">
            <div class="sidebar-header">
                <p class="sidebar-title">Admin panel</p>
                <p>Prambanan Batik</p>
            </div>
            <nav aria-label="Admin">
                <ul class="sidebar-nav">
                    <?php foreach ($pages as $file => $label): ?>
                        <li><a href="<?php echo SITE_PATH; ?>/admin/<?php echo $file; ?>"<?php echo $file === $active ? ' class="active" aria-current="page"' : ''; ?>><?php echo $label; ?></a></li>
                    <?php endforeach; ?>
                    <li><a href="<?php echo SITE_PATH; ?>/" target="_blank" rel="noopener">View the shop<span class="visually-hidden"> (opens in a new tab)</span></a></li>
                </ul>
            </nav>
        </aside>

        <main class="main-content" id="main" tabindex="-1">
            <div class="topbar">
                <h1><?php echo escape($title); ?></h1>
                <div class="topbar-user">
                    <span><?php echo escape($_SESSION['admin_email'] ?? ''); ?></span>
                    <form method="POST" action="<?php echo SITE_PATH; ?>/admin/logout.php">
                        <?php echo csrf_field(); ?>
                        <button type="submit" class="btn btn-secondary btn-small">Log out</button>
                    </form>
                </div>
            </div>

            <div class="content">
    <?php
    foreach (take_flash() as $message) {
        admin_message($message['type'], $message['text']);
    }
    if ($error !== '') {
        admin_message('error', $error);
    }
}

function admin_footer() {
    ?>
            </div>
        </main>
    </div>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
    <script src="<?php echo asset_url('admin/admin.js'); ?>"></script>
</body>
</html>
    <?php
}

/** One message box. admin.js moves the focus to it, so screen readers read it out. */
function admin_message($type, $text) {
    echo '<div class="message ' . ($type === 'error' ? 'error' : 'success') . '" role="' . ($type === 'error' ? 'alert' : 'status') . '">' . escape($text) . "</div>\n";
}

/** Keep a message for the next page. Use it with admin_redirect() after a form has worked. */
function flash($type, $text) {
    $_SESSION['flash'][] = ['type' => $type, 'text' => $text];
}

function take_flash() {
    $messages = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $messages;
}

/**
 * Go to another admin page and stop. Every form that worked ends with this, so reloading the
 * page can't send the form a second time.
 */
function admin_redirect($page) {
    header('Location: ' . BASE_URL . '/admin/' . $page, true, 303);
    exit;
}

function csrf_field() {
    return '<input type="hidden" name="csrf_token" value="' . generateCsrfToken() . '">';
}

/** Link back to the list a page belongs to. */
function admin_back_link($page, $label) {
    echo '<a href="' . SITE_PATH . '/admin/' . escape($page) . '" class="back-link"><span aria-hidden="true">&larr;</span> ' . escape($label) . "</a>\n";
}

/**
 * An address for this page with the filters that are set: admin_query('products.php', ['q' => $q]).
 */
function admin_query($page, array $filters) {
    $query = http_build_query(array_filter($filters, function ($value) { return $value !== '' && $value !== null && $value !== 0; }));
    return $page . ($query !== '' ? '?' . $query : '');
}

/** Previous / next links under a long list. $filters are kept in the links. */
function admin_pagination($page, array $pagination, array $filters) {
    if ($pagination['total_pages'] <= 1) {
        return;
    }
    $url = function ($number) use ($page, $filters) {
        return SITE_PATH . '/admin/' . escape(admin_query($page, $filters + ['page' => $number > 1 ? $number : null]));
    };
    ?>
                <nav class="pagination" aria-label="Pages">
                    <?php if ($pagination['has_prev']): ?><a class="btn btn-secondary btn-small" href="<?php echo $url($pagination['prev_page']); ?>">Previous</a><?php endif; ?>
                    <span>Page <?php echo $pagination['current_page']; ?> of <?php echo $pagination['total_pages']; ?></span>
                    <?php if ($pagination['has_next']): ?><a class="btn btn-secondary btn-small" href="<?php echo $url($pagination['next_page']); ?>">Next</a><?php endif; ?>
                </nav>
    <?php
}

/** "Dec 23, 2026" */
function admin_date($timestamp) {
    return date('M j, Y', strtotime($timestamp));
}

/**
 * Recalculate the saved rating_avg / rating_count of one product (see CLAUDE.md). Call it after
 * every change to a review, inside the same transaction.
 */
function recalculateProductRating($pdo, $productId) {
    $stmt = $pdo->prepare('
        UPDATE products SET
            rating_avg   = COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.product_id = products.id), 0),
            rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.product_id = products.id)
        WHERE id = ?
    ');
    $stmt->execute([$productId]);
}
