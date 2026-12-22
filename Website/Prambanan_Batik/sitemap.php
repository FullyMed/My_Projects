<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';
$pdo = require __DIR__ . '/db_connect.php';

// With the database down the product list is missing, so answer 503: search engines then keep
// the sitemap they have. The XML stays valid either way.
// Category and motif pages are listed only when they have products, so no empty page gets indexed.
$products = [];
$categories = [];
$motif_pages = [];
if ($pdo === null) {
    send_unavailable_status();
} else {
    try {
        $stmt = $pdo->prepare('SELECT id, updated_at FROM products ORDER BY updated_at DESC, id ASC');
        $stmt->execute();
        $products = $stmt->fetchAll();

        $stmt = $pdo->prepare('SELECT c.slug, MAX(p.updated_at) AS updated_at FROM categories c JOIN products p ON p.category_id = c.id GROUP BY c.id, c.slug ORDER BY c.name');
        $stmt->execute();
        $categories = $stmt->fetchAll();

        foreach (count_products_by_motif($pdo) as $slug => $count) {
            if ($count > 0) {
                $motif_pages[] = $slug;
            }
        }
    } catch (Exception $e) {
        error_log('Sitemap product query failed: ' . $e->getMessage());
        send_unavailable_status();
    }
}

header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . PHP_EOL;
?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/'); ?></loc>
        <changefreq>weekly</changefreq>
        <priority>1.0</priority>
    </url>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/products.php'); ?></loc>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>
    <?php foreach ($categories as $category): ?>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/products.php?' . http_build_query(['category' => $category['slug']])); ?></loc>
        <?php if (!empty($category['updated_at'])): ?>
        <lastmod><?php echo date('c', strtotime($category['updated_at'])); ?></lastmod>
        <?php endif; ?>
        <changefreq>weekly</changefreq>
        <priority>0.6</priority>
    </url>
    <?php endforeach; ?>
    <?php foreach ($motif_pages as $motif_slug): ?>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/products.php?' . http_build_query(['motif' => $motif_slug])); ?></loc>
        <changefreq>weekly</changefreq>
        <priority>0.6</priority>
    </url>
    <?php endforeach; ?>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/terms.php'); ?></loc>
        <changefreq>yearly</changefreq>
        <priority>0.3</priority>
    </url>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/privacy.php'); ?></loc>
        <changefreq>yearly</changefreq>
        <priority>0.3</priority>
    </url>
    <?php foreach ($products as $product): ?>
    <url>
        <loc><?php echo htmlspecialchars(BASE_URL . '/product.php?id=' . (int)$product['id']); ?></loc>
        <?php if (!empty($product['updated_at'])): ?>
        <lastmod><?php echo date('c', strtotime($product['updated_at'])); ?></lastmod>
        <?php endif; ?>
        <changefreq>monthly</changefreq>
        <priority>0.7</priority>
    </url>
    <?php endforeach; ?>
</urlset>
