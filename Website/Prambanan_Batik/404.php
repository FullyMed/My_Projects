<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';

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

$body_class = 'header-dyed';

?>
<?php include __DIR__ . '/header.php'; ?>

    <?php echo render_motif_defs(1.1); ?>
    <section class="error-page on-dark">
        <svg class="error-cloth" aria-hidden="true" focusable="false"><rect width="100%" height="100%" style="fill: var(--dye)"/><rect width="100%" height="100%" fill="url(#mp-parang-cloth)"/></svg>
        <div class="container">
            <?php if ($is_unavailable): ?>
                <h1>We can't load this page right now</h1>
                <p>Something is wrong on our side. Try again in a few minutes.</p>
            <?php else: ?>
                <h1>Page not found</h1>
                <p>We couldn't find that page. The link may be old, or the product may no longer be listed.</p>
            <?php endif; ?>
            <div class="error-actions">
                <a href="<?php echo SITE_PATH; ?>/" class="btn btn-primary">Go to the home page</a>
                <a href="<?php echo SITE_PATH; ?>/products.php" class="btn btn-secondary">Browse batik</a>
            </div>
            <p class="error-code">Error <?php echo $is_unavailable ? '503' : '404'; ?></p>
        </div>
    </section>

<?php include __DIR__ . '/footer.php'; ?>
