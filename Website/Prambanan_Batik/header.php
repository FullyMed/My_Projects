<?php

// Only ever included by a page. Opened on its own it has nothing to show.
if (!defined('SITE_PATH')) {
    http_response_code(404);
    exit;
}

$current_page = basename($_SERVER['PHP_SELF']);

// Social-preview (Open Graph / Twitter Card) values. Pages may set $canonical_url,
// $og_image and $og_type before including this file; otherwise these defaults apply.
$full_title = isset($page_title) ? $page_title . ' - ' . SITE_NAME : SITE_NAME;
$page_description = $meta_description ?? DEFAULT_META_DESCRIPTION;
$og_image_url = absolute_url($og_image ?? SITE_PATH . '/assets/images/og-image.png');

// Pages may set $body_class (the home page uses it to lay the header over the cloth) and
// $page_motif, a slug from motifs.php that picks the page's dye colours. $noindex = true keeps a
// page (search results, an empty category) out of search engines. $structured_data is a list of
// schema.org items to print as JSON-LD.
$body_class = $body_class ?? '';
$page_motif = $page_motif ?? 'parang';
?>
<!DOCTYPE html>
<html lang="en" data-motif="<?php echo escape($page_motif); ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?php echo escape($full_title); ?></title>
    <meta name="description" content="<?php echo escape($page_description); ?>">
    <?php if (isset($canonical_url)): ?>
    <link rel="canonical" href="<?php echo escape($canonical_url); ?>">
    <meta property="og:url" content="<?php echo escape($canonical_url); ?>">
    <?php endif; ?>
    <?php if (!empty($noindex)): ?>
    <meta name="robots" content="noindex, follow">
    <?php endif; ?>
    <meta property="og:site_name" content="<?php echo escape(SITE_NAME); ?>">
    <meta property="og:type" content="<?php echo escape($og_type ?? 'website'); ?>">
    <meta property="og:title" content="<?php echo escape($full_title); ?>">
    <meta property="og:description" content="<?php echo escape($page_description); ?>">
    <meta property="og:image" content="<?php echo escape($og_image_url); ?>">
    <meta property="og:locale" content="en_US">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="<?php echo escape($full_title); ?>">
    <meta name="twitter:description" content="<?php echo escape($page_description); ?>">
    <meta name="twitter:image" content="<?php echo escape($og_image_url); ?>">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.ico" sizes="any">
    <link rel="icon" type="image/png" sizes="32x32" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="16x16" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon-16x16.png">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo SITE_PATH; ?>/assets/favicon/apple-touch-icon.png">
    <link rel="mask-icon" href="<?php echo SITE_PATH; ?>/assets/favicon/safari-pinned-tab.svg" color="#141414">
    <link rel="manifest" href="<?php echo SITE_PATH; ?>/assets/favicon/site.webmanifest">
    <meta name="theme-color" content="#efece4">
    <?php // The font is our own copy (assets/fonts), so pages don't contact Google Fonts. ?>
    <link rel="preload" href="<?php echo SITE_PATH; ?>/assets/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="<?php echo asset_url('assets/css/styles.css'); ?>">
    <?php // Styles that hide something until main.js shows it start with .js, so nothing is hidden without JavaScript. ?>
    <script><?php echo JS_FLAG_SCRIPT; ?></script>
    <?php foreach ($structured_data ?? [] as $schema): ?>
    <script type="application/ld+json"><?php echo json_encode(['@context' => 'https://schema.org'] + $schema, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); ?></script>
    <?php endforeach; ?>
</head>
<body<?php echo $body_class !== '' ? ' class="' . escape($body_class) . '"' : ''; ?>>
    <a class="skip-link" href="#main">Skip to content</a>

    <?php if (is_preview_mode()): ?>
        <div class="preview-banner" role="status">
            Preview mode: we can't load our products right now, so these are sample items.
        </div>
    <?php endif; ?>

    <header class="header">
        <div class="header-content">
            <?php // Each page has its own <h1>, so the site name is a plain paragraph. The mark is the favicon's kawung flower. ?>
            <p class="logo">
                <a href="<?php echo SITE_PATH; ?>/">
                    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" fill="#141414"/><g fill="#d9a441"><ellipse cx="16" cy="9" rx="3.6" ry="6.2"/><ellipse cx="16" cy="23" rx="3.6" ry="6.2"/><ellipse cx="9" cy="16" rx="6.2" ry="3.6"/><ellipse cx="23" cy="16" rx="6.2" ry="3.6"/></g><circle cx="16" cy="16" r="1.8" fill="#efece4"/></svg>
                    <?php echo SITE_NAME; ?>
                </a>
            </p>
            <nav class="nav" aria-label="Main">
                <ul>
                    <li><a href="<?php echo SITE_PATH; ?>/"<?php echo $current_page === 'index.php' ? ' class="active" aria-current="page"' : ''; ?>>Home</a></li>
                    <?php // A product page sits inside the collection, so it highlights that link too. ?>
                    <li><a href="<?php echo SITE_PATH; ?>/products.php"<?php echo $current_page === 'products.php' ? ' class="active" aria-current="page"' : ($current_page === 'product.php' ? ' class="active"' : ''); ?>>Batik collection</a></li>
                </ul>
            </nav>
        </div>
    </header>

    <main class="main-content" id="main" tabindex="-1">
