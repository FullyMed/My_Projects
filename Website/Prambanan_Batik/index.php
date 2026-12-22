<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';

$page_title = 'Indonesian batik';
$meta_description = 'Batik cloth, clothing and pieces for the home from Prambanan Batik, with the meaning of each motif. See photos, prices and what other customers thought.';
$canonical_url = BASE_URL . '/';
$body_class = 'page-home';
$load_cloth = true;

$db = null;
$preview_mode = false;
$featured_products = [];

try {
    $db = require __DIR__ . '/db_connect.php';

    if ($db === null) {
        $preview_mode = true;
        send_unavailable_status();
    } else {
        $stmt = $db->prepare('
            SELECT p.id, p.name, p.slug, p.rating_avg, p.rating_count, p.price_display,
                   (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) as image_url,
                   c.name as category
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            ORDER BY p.rating_avg DESC, p.rating_count DESC, p.id ASC
            LIMIT 6
        ');
        $stmt->execute();
        $featured_products = $stmt->fetchAll();
    }
} catch (Exception $e) {
    error_log('Failed to fetch featured products: ' . $e->getMessage());
    $preview_mode = true;
    send_unavailable_status();
}

if ($preview_mode || empty($featured_products)) {
    $preview_mode = true;
    $featured_products = array_slice(get_sample_batik_products(), 0, 6);
}

// How many pieces mention each motif, for the picker's links. Preview mode counts the samples.
$motifs = get_batik_motifs();
try {
    $motif_counts = count_products_by_motif($preview_mode ? null : $db, get_sample_batik_products());
} catch (Exception $e) {
    error_log('Failed to count products by motif: ' . $e->getMessage());
    $motif_counts = array_fill_keys(array_keys($motifs), 0);
}

$_ENV['PREVIEW_MODE'] = $preview_mode;

/** "1 piece" / "3 pieces" */
function piece_count_label($n) {
    return $n === 1 ? '1 piece' : $n . ' pieces';
}

?>
<?php include __DIR__ . '/header.php'; ?>

    <?php echo render_motif_defs(0.9); ?>

    <div class="story" id="story">
        <div class="story-stage" aria-hidden="true">
            <?php // The still cloth: the picture without WebGL, with reduced motion and without JavaScript. ?>
            <svg class="story-still" data-stage="plain" focusable="false">
                <defs>
                    <mask id="still-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
                        <rect width="100%" height="100%" fill="#fff"/>
                        <rect width="100%" height="100%" fill="url(#mp-parang-mask)" data-pattern="mask"/>
                    </mask>
                </defs>
                <g class="still-cloth">
                    <rect width="100%" height="100%" style="fill: var(--cotton)"/>
                    <rect class="still-wax" width="100%" height="100%" fill="url(#mp-parang-wax)" data-pattern="wax"/>
                    <rect class="still-dye" width="100%" height="100%" mask="url(#still-mask)" style="fill: var(--dye)"/>
                    <rect class="still-wax-on-dye" width="100%" height="100%" fill="url(#mp-parang-wax)" data-pattern="wax" opacity="0.9"/>
                </g>
            </svg>
            <div class="canting">
                <svg viewBox="0 0 148 148" focusable="false">
                    <circle cx="6" cy="142" r="9" fill="#ffd27a" opacity="0.35"/>
                    <circle cx="6" cy="142" r="3.5" fill="#ffd27a"/>
                    <path d="M7 141 L23 123" stroke="#8c4a22" stroke-width="3" stroke-linecap="round"/>
                    <ellipse cx="33" cy="113" rx="15" ry="10" transform="rotate(-45 33 113)" fill="#b4693a"/>
                    <ellipse cx="29" cy="111" rx="6" ry="3" transform="rotate(-45 29 111)" fill="#e0a070" opacity="0.7"/>
                    <path d="M42 104 L141 7" stroke="#c9a36a" stroke-width="9" stroke-linecap="round"/>
                    <path d="M42 104 L141 7" stroke="#8f6c3e" stroke-width="9" stroke-linecap="round" stroke-dasharray="1.5 30" opacity="0.8"/>
                </svg>
            </div>
            <p class="story-caption">On the cloth: <span data-motif-name><?php echo escape($motifs['parang']['name']); ?></span></p>
        </div>

        <div class="story-copy">
            <section class="story-block story-intro" data-stage="intro">
                <div class="container">
                    <h1>One line of wax, <span class="dye-word">then dye.</span></h1>
                    <p class="lede">Batik gets its pattern from hot wax: wherever the wax goes, the dye can't. Scroll to watch a cloth go from plain cotton to batik, then see the pieces we sell.</p>
                    <a href="<?php echo SITE_PATH; ?>/products.php" class="btn btn-primary btn-large">See the collection <span class="arrow" aria-hidden="true">&rarr;</span></a>
                </div>
            </section>

            <section class="story-block" data-stage="plain" aria-labelledby="process-title">
                <div class="container">
                    <div class="story-label">
                        <h2 id="process-title">From plain cloth to batik</h2>
                        <p>It starts as plain cotton or silk.</p>
                    </div>
                </div>
            </section>

            <div class="story-block" data-stage="wax">
                <div class="container">
                    <div class="story-label">
                        <p>A maker draws the pattern in dots and lines of hot wax. By hand, that's done with a canting, a small pen that holds the wax.</p>
                    </div>
                </div>
            </div>

            <div class="story-block" data-stage="dye">
                <div class="container">
                    <div class="story-label">
                        <p>Then the cloth goes into the dye. The wax keeps the dye out, so the pattern stays the colour of the cloth.</p>
                    </div>
                </div>
            </div>

            <div class="story-block" data-stage="done">
                <div class="container">
                    <div class="story-label">
                        <p>Boiling water lifts the wax off. For more colours, the maker waxes and dyes again.</p>
                        <p class="source">How batik is made, from <a href="https://ich.unesco.org/en/RL/indonesian-batik-00170" target="_blank" rel="noopener noreferrer">UNESCO's page on Indonesian batik<span class="visually-hidden"> (opens in a new tab)</span></a>, which has been on its list of cultural heritage since 2009.</p>
                    </div>
                </div>
            </div>

            <section class="story-block story-picker" data-stage="pick" aria-labelledby="motifs-title">
                <div class="container">
                    <div class="picker on-dark">
                        <h2 id="motifs-title">Four motifs</h2>
                        <p>Pick one to put it on the cloth. Each one has its own story.</p>

                        <fieldset class="motif-options">
                            <legend class="visually-hidden">Motif</legend>
                            <?php foreach ($motifs as $slug => $motif): ?>
                                <div class="motif-option">
                                    <input type="radio" name="motif" id="motif-<?php echo escape($slug); ?>" value="<?php echo escape($slug); ?>"<?php echo $slug === 'parang' ? ' checked' : ''; ?>>
                                    <label for="motif-<?php echo escape($slug); ?>">
                                        <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><rect width="120" height="120" fill="<?php echo escape($motif['dye']); ?>"/><rect width="120" height="120" fill="url(#mp-<?php echo escape($slug); ?>-cloth)"/></svg>
                                        <?php echo escape($motif['name']); ?>
                                    </label>
                                </div>
                            <?php endforeach; ?>
                        </fieldset>

                        <?php foreach ($motifs as $slug => $motif): ?>
                            <?php $count = $motif_counts[$slug] ?? 0; ?>
                            <div class="motif-panel" data-motif-panel="<?php echo escape($slug); ?>" aria-live="polite">
                                <h3><?php echo escape($motif['name']); ?></h3>
                                <p class="summary"><?php echo escape($motif['summary']); ?></p>
                                <p class="meaning"><?php echo escape($motif['meaning']); ?></p>
                                <p class="source">Source: <a href="<?php echo escape($motif['source_url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo escape($motif['source_name']); ?><span class="visually-hidden"> (opens in a new tab)</span></a></p>
                                <?php if ($count > 0): ?>
                                    <a href="<?php echo SITE_PATH; ?>/products.php?motif=<?php echo urlencode($slug); ?>" class="btn btn-primary">See <?php echo escape($motif['name']); ?> pieces (<?php echo piece_count_label($count); ?>) <span class="arrow" aria-hidden="true">&rarr;</span></a>
                                <?php else: ?>
                                    <p class="none-yet">None in the collection yet.</p>
                                <?php endif; ?>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </section>
        </div>

        <?php // The motif shapes for the 3D cloth (assets/js/cloth.js). ?>
        <script type="application/json" id="motif-data"><?php echo motif_cloth_json(); ?></script>
    </div>

    <section class="section featured-section on-dark">
        <div class="container">
            <h2 class="section-title reveal">Top-rated batik</h2>
            <p class="section-subtitle reveal">The pieces our customers rate highest.</p>
            <div class="products-grid">
                <?php foreach ($featured_products as $product): ?>
                    <article class="product-card">
                        <div class="product-image">
                            <img src="<?php echo escape(product_image_url($product['image_url'] ?? '')); ?>" data-fallback="<?php echo SITE_PATH; ?>/assets/images/product-placeholder.svg" alt="<?php echo escape($product['name']); ?>" loading="lazy" decoding="async">
                        </div>
                        <div class="product-info">
                            <?php if (!empty($product['category'])): ?>
                                <span class="category"><?php echo escape($product['category']); ?></span>
                            <?php endif; ?>
                            <h3><a href="<?php echo SITE_PATH; ?>/product.php?id=<?php echo (int)$product['id']; ?>"><?php echo escape($product['name']); ?></a></h3>
                            <div class="rating">
                                <?php echo get_star_rating($product['rating_avg'] ?? $product['rating'] ?? 0); ?>
                                <span class="rating-value" aria-hidden="true"><?php echo number_format($product['rating_avg'] ?? $product['rating'] ?? 0, 1); ?></span>
                                <span class="review-count"><?php echo review_count_label($product['rating_count'] ?? $product['review_count'] ?? 0); ?></span>
                            </div>
                            <div class="product-footer">
                                <span class="price"><?php echo format_currency($product['price_display'] ?? $product['price'] ?? 0); ?></span>
                                <a href="<?php echo SITE_PATH; ?>/product.php?id=<?php echo (int)$product['id']; ?>" class="btn btn-quiet" tabindex="-1" aria-hidden="true">View</a>
                            </div>
                        </div>
                    </article>
                <?php endforeach; ?>
            </div>
        </div>
    </section>

    <section class="closing">
        <div class="container">
            <h2 class="visually-hidden">Everything we sell</h2>
            <a href="<?php echo SITE_PATH; ?>/products.php" class="closing-link">See the collection <span class="arrow" aria-hidden="true">&rarr;</span></a>
            <p>Every piece we sell, with photos, prices and reviews. When you're ready, you buy it on Shopee or Tokopedia.</p>
        </div>
    </section>

<?php include __DIR__ . '/footer.php'; ?>
