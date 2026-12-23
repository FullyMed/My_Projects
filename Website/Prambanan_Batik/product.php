<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';

$db = null;
$preview_mode = false;
$db_failed = false;
$product = null;
$images = [];
$reviews = [];
$more_products = [];

$product_id = get_query_param('id', 0, FILTER_VALIDATE_INT);

if (!$product_id) {
    header('Location: ' . BASE_URL . '/products.php');
    exit;
}

try {
    $db = require __DIR__ . '/db_connect.php';

    if ($db === null) {
        $preview_mode = true;
        $db_failed = true;
    } else {
        $stmt = $db->prepare('
            SELECT p.id, p.name, p.slug, p.rating_avg, p.rating_count, p.price_display, p.description,
                   p.buy_link_shopee, p.buy_link_tokopedia, p.buy_link_other, p.category_id,
                   c.name as category, c.slug as category_slug
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            WHERE p.id = ?
            LIMIT 1
        ');
        $stmt->execute([$product_id]);
        $product = $stmt->fetch();

        if (!$product) {
            // An empty catalog shows sample data (the preview cards link here); otherwise
            // an unknown product id is a real 404, not a fake product page.
            $preview_mode = !$db->query('SELECT 1 FROM products LIMIT 1')->fetchColumn();
        } else {
            // The first photo is the main one; the rest show as thumbnails under it.
            $images_stmt = $db->prepare('SELECT image_url, alt_text FROM product_images WHERE product_id = ? ORDER BY sort_order, id');
            $images_stmt->execute([$product_id]);
            $images = $images_stmt->fetchAll();
            $product['image_url'] = $images[0]['image_url'] ?? null;
            $product['image_alt'] = $images[0]['alt_text'] ?? null;

            $reviews_stmt = $db->prepare('
                SELECT id, reviewer_name, rating, title, content, created_at
                FROM reviews
                WHERE product_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT ?
            ');
            $reviews_stmt->bindValue(1, $product_id, PDO::PARAM_INT);
            $reviews_stmt->bindValue(2, REVIEWS_PER_PAGE, PDO::PARAM_INT);
            $reviews_stmt->execute();
            $reviews = $reviews_stmt->fetchAll();

            // "More batik": pieces from the same category first, then the highest rated.
            $more_stmt = $db->prepare('
                SELECT p.id, p.name, p.rating_avg, p.rating_count, p.price_display,
                       (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) as image_url,
                       c.name as category
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                WHERE p.id <> ?
                ORDER BY (p.category_id <=> ?) DESC, p.rating_avg DESC, p.rating_count DESC, p.id ASC
                LIMIT 4
            ');
            $more_stmt->execute([$product_id, $product['category_id']]);
            $more_products = $more_stmt->fetchAll();
        }
    }
} catch (Exception $e) {
    error_log('Failed to fetch product: ' . $e->getMessage());
    $product = null;
    $images = [];
    $reviews = [];
    $more_products = [];
    $preview_mode = true;
    $db_failed = true;
}

if ($db_failed) {
    send_unavailable_status();
}

if ($preview_mode) {
    $product = null;
    foreach (get_sample_batik_products() as $p) {
        if ($p['id'] === $product_id) {
            $product = $p;
            break;
        }
    }

    if ($product) {
        $more_products = array_slice(array_values(array_filter(get_sample_batik_products(), function ($p) use ($product_id) {
            return $p['id'] !== $product_id;
        })), 0, 4);

        // Sample data has no category slug; derive it the same way the DB slugs were made.
        $product['category_slug'] = slugify($product['category']);

        $reviews = [
            [
                'id' => 1,
                'reviewer_name' => 'Siti Nurhaliza',
                'rating' => 5,
                'content' => 'The wax lines are fine and even, and the colour looks the same as in the photo. Arrived well packed.',
                'created_at' => date('Y-m-d H:i:s', strtotime('-5 days')),
            ],
            [
                'id' => 2,
                'reviewer_name' => 'Bambang',
                'rating' => 5,
                'content' => 'Bought it as a gift for my mother. She wore it to a wedding the same week.',
                'created_at' => date('Y-m-d H:i:s', strtotime('-2 days')),
            ],
            [
                'id' => 3,
                'reviewer_name' => 'Dewi',
                'rating' => 4,
                'content' => 'Soft cotton and a nice pattern. The dye ran a little in the first wash, so wash it on its own.',
                'created_at' => date('Y-m-d H:i:s', strtotime('-1 day')),
            ],
        ];
    }
}

if (!$product) {
    require __DIR__ . '/404.php';
    exit;
}

$page_title = $product['name'];

if (!empty($product['description'])) {
    $meta_description = truncate_text($product['description'], 155);
} else {
    $product_category = $product['category'] ?? 'Batik';
    $meta_description = "{$product['name']}, {$product_category} from Prambanan Batik. See photos, the price and customer reviews.";
}

$canonical_url = BASE_URL . '/product.php?id=' . (int)$product['id'];
$og_type = 'product';
if (!empty($product['image_url'])) {
    $og_image = $product['image_url'];
}

$_ENV['PREVIEW_MODE'] = $preview_mode;

// When the name or description names one of our four motifs, the page takes that motif's
// colours and says what it means (with its source).
$product_motif = motif_in_text($product['name'] . ' ' . ($product['description'] ?? ''));
if ($product_motif !== null) {
    $page_motif = $product_motif;
}

// Structured data for search engines. Never for sample items: their prices and ratings aren't real.
if (!$preview_mode) {
    $product_schema = [
        '@type' => 'Product',
        'name' => $product['name'],
        'description' => !empty($product['description']) ? $product['description'] : $meta_description,
        'url' => $canonical_url,
        'offers' => [
            '@type' => 'Offer',
            'url' => $canonical_url,
            'price' => number_format((float)$product['price_display'], 0, '.', ''),
            'priceCurrency' => 'IDR',
        ],
    ];
    if ($images) {
        $product_schema['image'] = array_column($images, 'image_url');
    }
    if ((int)$product['rating_count'] > 0) {
        $product_schema['aggregateRating'] = [
            '@type' => 'AggregateRating',
            'ratingValue' => number_format((float)$product['rating_avg'], 1, '.', ''),
            'reviewCount' => (int)$product['rating_count'],
        ];
    }

    $trail = [['Home', '/'], ['Batik collection', '/products.php']];
    if (!empty($product['category'])) {
        $trail[] = [$product['category'], '/products.php?' . http_build_query(['category' => $product['category_slug']])];
    }
    $trail[] = [$product['name'], '/product.php?id=' . (int)$product['id']];
    $crumbs = [];
    foreach ($trail as $i => $step) {
        $crumbs[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $step[0], 'item' => BASE_URL . $step[1]];
    }

    $structured_data = [$product_schema, ['@type' => 'BreadcrumbList', 'itemListElement' => $crumbs]];
}

?>
<?php include __DIR__ . '/header.php'; ?>
    <?php if ($product_motif !== null) echo render_motif_defs(1.1); ?>

    <section class="product-detail">
        <div class="container">
            <nav class="breadcrumb" aria-label="Breadcrumb">
                <a href="<?php echo SITE_PATH; ?>/">Home</a>
                <span aria-hidden="true">/</span>
                <a href="<?php echo SITE_PATH; ?>/products.php">Batik collection</a>
                <?php if (!empty($product['category'])): ?>
                    <span aria-hidden="true">/</span>
                    <a href="<?php echo SITE_PATH; ?>/products.php?category=<?php echo urlencode($product['category_slug'] ?? ''); ?>"><?php echo escape($product['category']); ?></a>
                <?php endif; ?>
                <span class="breadcrumb-here"><span aria-hidden="true">/</span> <span aria-current="page"><?php echo escape($product['name']); ?></span></span>
            </nav>

            <div class="product-layout">
                <div class="product-media">
                <div class="product-image-section" data-magnifier>
                    <img src="<?php echo escape(product_image_url($product['image_url'] ?? '')); ?>" data-fallback="<?php echo SITE_PATH; ?>/assets/images/product-placeholder.svg" alt="<?php echo escape(!empty($product['image_alt']) ? $product['image_alt'] : $product['name']); ?>" class="product-main-image" fetchpriority="high">
                </div>
                <?php // The magnifier (initMagnifier in main.js). The button is for keyboards; it appears once the script runs. ?>
                <div class="zoom-bar" hidden>
                    <p class="zoom-hint"><span class="hint-pointer">Point at the photo to look closer.</span><span class="hint-touch">Tap the photo to zoom in, then drag to look around.</span></p>
                    <button type="button" class="btn btn-small btn-secondary zoom-toggle" aria-pressed="false" aria-describedby="zoom-keys">Zoom in</button>
                    <span class="visually-hidden" id="zoom-keys">When zoomed in, use the arrow keys to look around and Escape to zoom out.</span>
                </div>
                <?php if (count($images) > 1): ?>
                    <?php // Plain links to the photos, so they work without JavaScript; main.js swaps the main photo instead. ?>
                    <ul class="product-thumbs" aria-label="Product photos">
                        <?php foreach ($images as $i => $image): ?>
                            <?php $image_alt = !empty($image['alt_text']) ? $image['alt_text'] : $product['name'] . ', photo ' . ($i + 1); ?>
                            <li><a href="<?php echo escape($image['image_url']); ?>"<?php echo $i === 0 ? ' aria-current="true"' : ''; ?>><img src="<?php echo escape($image['image_url']); ?>" alt="<?php echo escape($image_alt); ?>" loading="lazy" decoding="async"></a></li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
                </div>

                <div class="product-details-section">
                    <h1><?php echo escape($product['name']); ?></h1>

                    <div class="rating-section">
                        <?php if ((int)$product['rating_count'] > 0): ?>
                            <?php echo get_star_rating($product['rating_avg'], 'star-rating star-rating-lg'); ?>
                            <span class="rating-text"><?php echo number_format((float)$product['rating_avg'], 1); ?> out of 5</span>
                            <span class="review-text"><?php if ($reviews): ?><a href="#reviews"><?php echo review_count_label($product['rating_count'], 'customer review'); ?></a><?php else: ?><?php echo review_count_label($product['rating_count'], 'customer review'); ?><?php endif; ?></span>
                        <?php else: ?>
                            <span class="review-text">No reviews yet</span>
                        <?php endif; ?>
                    </div>

                    <div class="price-section">
                        <span class="price"><?php echo format_currency($product['price_display'] ?? $product['price'] ?? 0); ?></span>
                    </div>

                    <?php if ($product_motif !== null): ?>
                        <?php $pm = get_batik_motifs()[$product_motif]; ?>
                        <div class="product-motif on-dark">
                            <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><rect width="120" height="120" fill="<?php echo escape($pm['dye']); ?>"/><rect width="120" height="120" fill="url(#mp-<?php echo escape($product_motif); ?>-cloth)"/></svg>
                            <div>
                                <strong>The motif: <?php echo escape($pm['name']); ?></strong>
                                <p><?php echo escape($pm['meaning']); ?> Source: <a href="<?php echo escape($pm['source_url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo escape($pm['source_name']); ?><span class="visually-hidden"> (opens in a new tab)</span></a>.</p>
                                <p><a href="<?php echo SITE_PATH; ?>/products.php?motif=<?php echo urlencode($product_motif); ?>">More <?php echo escape($pm['name']); ?> pieces</a></p>
                            </div>
                        </div>
                    <?php endif; ?>

                    <?php if (!empty($product['description'])): ?>
                        <div class="product-description">
                            <h2>Description</h2>
                            <p><?php echo nl2br(escape($product['description'])); ?></p>
                        </div>
                    <?php endif; ?>

                    <div class="action-buttons">
                        <?php if (!empty($product['buy_link_shopee'])): ?>
                            <a href="<?php echo SITE_PATH; ?>/go.php?id=<?php echo (int)$product['id']; ?>&amp;platform=shopee" class="btn btn-primary btn-large" target="_blank" rel="noopener nofollow">Buy on Shopee<span class="visually-hidden"> (opens in a new tab)</span></a>
                        <?php endif; ?>
                        <?php if (!empty($product['buy_link_tokopedia'])): ?>
                            <a href="<?php echo SITE_PATH; ?>/go.php?id=<?php echo (int)$product['id']; ?>&amp;platform=tokopedia" class="btn btn-primary btn-large" target="_blank" rel="noopener nofollow">Buy on Tokopedia<span class="visually-hidden"> (opens in a new tab)</span></a>
                        <?php endif; ?>
                        <?php if (!empty($product['buy_link_other'])): ?>
                            <a href="<?php echo SITE_PATH; ?>/go.php?id=<?php echo (int)$product['id']; ?>&amp;platform=other" class="btn btn-primary btn-large" target="_blank" rel="noopener nofollow">Buy now<span class="visually-hidden"> (opens in a new tab)</span></a>
                        <?php endif; ?>
                        <?php if (empty($product['buy_link_shopee']) && empty($product['buy_link_tokopedia']) && empty($product['buy_link_other'])): ?>
                            <a href="https://shopee.co.id/search?keyword=<?php echo urlencode($product['name']); ?>" class="btn btn-primary btn-large" target="_blank" rel="noopener noreferrer">Search on Shopee<span class="visually-hidden"> (opens in a new tab)</span></a>
                        <?php endif; ?>
                        <a href="<?php echo SITE_PATH; ?>/products.php" class="btn btn-secondary btn-large">Back to the collection</a>
                    </div>
                </div>
            </div>

            <?php if (!empty($reviews)): ?>
                <div class="reviews-section" id="reviews">
                    <h2 class="reveal">Customer reviews</h2>
                    <div class="reviews-list">
                        <?php foreach ($reviews as $review): ?>
                            <article class="review-item reveal">
                                <div class="review-header">
                                    <div class="review-info">
                                        <div class="reviewer-avatar" aria-hidden="true"><?php echo escape(mb_strtoupper(mb_substr(trim((string)$review['reviewer_name']), 0, 1, 'UTF-8'), 'UTF-8') ?: '?'); ?></div>
                                        <div>
                                            <strong><?php echo escape($review['reviewer_name'] ?: 'Anonymous'); ?></strong>
                                            <div class="review-rating"><?php echo get_star_rating($review['rating']); ?></div>
                                        </div>
                                    </div>
                                    <time class="review-date" datetime="<?php echo date('Y-m-d', strtotime($review['created_at'])); ?>"><?php echo time_ago($review['created_at']); ?></time>
                                </div>
                                <?php if (!empty($review['title'])): ?>
                                    <h3 class="review-title"><?php echo escape($review['title']); ?></h3>
                                <?php endif; ?>
                                <?php if (!empty($review['content'])): ?>
                                    <p class="review-text"><?php echo nl2br(escape($review['content'])); ?></p>
                                <?php endif; ?>
                            </article>
                        <?php endforeach; ?>
                    </div>
                    <?php if (!$preview_mode && (int)$product['rating_count'] > count($reviews)): ?>
                        <p class="reviews-note">These are the newest <?php echo count($reviews); ?> of <?php echo review_count_label($product['rating_count']); ?>.</p>
                    <?php endif; ?>
                </div>
            <?php endif; ?>

            <?php if ($more_products): ?>
                <div class="more-section">
                    <h2 class="reveal">More batik</h2>
                    <div class="products-grid">
                        <?php foreach ($more_products as $more) { render_product_card($more); } ?>
                    </div>
                </div>
            <?php endif; ?>
        </div>
    </section>

<?php include __DIR__ . '/footer.php'; ?>
