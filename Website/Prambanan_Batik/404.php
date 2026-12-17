<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';

// product.php sets $db_failed when it can't look a product up: that's a 503, not a missing page.
$is_unavailable = !empty($db_failed);

if ($is_unavailable) {
    send_unavailable_status();
    $page_title = 'Page unavailable';
    $meta_description = "We can't load this page at Prambanan Batik right now. Try again in a few minutes.";
} else {
    http_response_code(404);
    $page_title = 'Page not found';
    $meta_description = "We couldn't find this page at Prambanan Batik. Go back to the home page or browse the batik collection.";
}

?>
<?php include __DIR__ . '/header.php'; ?>

    <section class="error-page">
        <div class="container">
            <?php if ($is_unavailable): ?>
                <span class="error-code">503</span>
                <h1>We can't load this page right now</h1>
                <p>Something is wrong on our side. Try again in a few minutes.</p>
            <?php else: ?>
                <span class="error-code">404</span>
                <h1>Page not found</h1>
                <p>We couldn't find that page. The link may be old, or the product may no longer be listed.</p>
            <?php endif; ?>
            <div class="error-actions">
                <a href="<?php echo SITE_PATH; ?>/" class="btn btn-primary">Go to the home page</a>
                <a href="<?php echo SITE_PATH; ?>/products.php" class="btn btn-secondary">Browse batik</a>
            </div>
        </div>
    </section>

<?php include __DIR__ . '/footer.php'; ?>
