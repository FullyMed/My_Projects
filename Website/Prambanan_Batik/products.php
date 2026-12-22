<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';

$db = null;
$preview_mode = false;
$all_products = [];
$total_products = 0;

$current_page = get_query_param('page', 1, FILTER_VALIDATE_INT) ?: 1;
$category_filter = get_query_param('category', '');
$category_filter = is_string($category_filter) ? trim($category_filter) : '';

// ?motif= only accepts the four motifs in motifs.php; anything else is ignored.
$motifs = get_batik_motifs();
$motif_filter = get_query_param('motif', '');
$motif_filter = is_string($motif_filter) && isset($motifs[$motif_filter]) ? $motif_filter : '';

try {
    $db = require __DIR__ . '/db_connect.php';

    if ($db === null) {
        $preview_mode = true;
        send_unavailable_status();
    } else {
        $where = '1=1';
        $params = [];

        if ($category_filter !== '') {
            $where .= ' AND c.slug = ?';
            $params[] = $category_filter;
        }

        if ($motif_filter !== '') {
            list($motif_sql, $motif_params) = motif_where_clause($motif_filter);
            $where .= ' AND ' . $motif_sql;
            $params = array_merge($params, $motif_params);
        }

        $count_query = "SELECT COUNT(*) as total FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE {$where}";
        $count_stmt = $db->prepare($count_query);
        $count_stmt->execute($params);
        $count_result = $count_stmt->fetch();
        $total_products = (int)($count_result['total'] ?? 0);

        $pagination = get_pagination($current_page, $total_products, ITEMS_PER_PAGE);

        $query = "
            SELECT p.id, p.name, p.slug, p.rating_avg, p.rating_count, p.price_display,
                   (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) as image_url,
                   c.name as category
            FROM products p
            LEFT JOIN categories c ON p.category_id = c.id
            WHERE {$where}
            ORDER BY p.rating_avg DESC, p.rating_count DESC, p.id ASC
            LIMIT ? OFFSET ?
        ";

        $stmt = $db->prepare($query);
        $stmt->execute(array_merge($params, [ITEMS_PER_PAGE, $pagination['offset']]));
        $all_products = $stmt->fetchAll();

        // Sample data is only for a catalog with no products at all. A category that
        // has no products yet gets an empty state below, not fake products.
        if ($total_products === 0 && !$db->query('SELECT 1 FROM products LIMIT 1')->fetchColumn()) {
            $preview_mode = true;
        }
    }
} catch (Exception $e) {
    error_log('Failed to fetch products: ' . $e->getMessage());
    $preview_mode = true;
    send_unavailable_status();
}

if ($preview_mode) {
    $all_products = get_sample_batik_products();

    if ($category_filter !== '') {
        $all_products = array_values(array_filter($all_products, function ($p) use ($category_filter) {
            return slugify($p['category']) === $category_filter;
        }));
    }

    if ($motif_filter !== '') {
        $terms = $motifs[$motif_filter]['terms'];
        $all_products = array_values(array_filter($all_products, function ($p) use ($terms) {
            $text = mb_strtolower($p['name'] . ' ' . ($p['description'] ?? ''), 'UTF-8');
            foreach ($terms as $term) {
                if (mb_strpos($text, $term) !== false) {
                    return true;
                }
            }
            return false;
        }));
    }

    $total_products = count($all_products);
    $pagination = get_pagination($current_page, $total_products, ITEMS_PER_PAGE);
    $all_products = array_slice($all_products, $pagination['offset'], ITEMS_PER_PAGE);
}

$_ENV['PREVIEW_MODE'] = $preview_mode;

$categories_for_filter = [];
if (!$preview_mode && $db !== null) {
    try {
        $cat_stmt = $db->prepare('SELECT name, slug FROM categories ORDER BY name');
        $cat_stmt->execute();
        $categories_for_filter = $cat_stmt->fetchAll();
    } catch (Exception $e) {
        error_log('Failed to fetch categories: ' . $e->getMessage());
    }
}
if ($preview_mode) {
    // Mirrors the categories used by get_sample_batik_products().
    $categories_for_filter = [
        ['name' => 'Traditional Patterns', 'slug' => 'traditional-patterns'],
        ['name' => 'Ready to Wear',        'slug' => 'ready-to-wear'],
        ['name' => 'Fabric & Cloth',       'slug' => 'fabric-cloth'],
        ['name' => 'Traditional Wear',     'slug' => 'traditional-wear'],
        ['name' => 'Regional Styles',      'slug' => 'regional-styles'],
        ['name' => 'Batik Tulis',   'slug' => 'batik-tulis'],
        ['name' => 'Accessories',          'slug' => 'accessories'],
        ['name' => 'Home Decor',           'slug' => 'home-decor'],
    ];
}

$active_category_name = '';
if ($category_filter !== '') {
    foreach ($categories_for_filter as $cat) {
        if ($cat['slug'] === $category_filter) {
            $active_category_name = $cat['name'];
            break;
        }
    }
}

$motif_name = $motif_filter !== '' ? $motifs[$motif_filter]['name'] : '';

if ($motif_name !== '' && $active_category_name !== '') {
    $page_title = "{$motif_name} batik: {$active_category_name}";
    $meta_description = "{$motif_name} batik in {$active_category_name} from Prambanan Batik, with photos, prices in rupiah and reviews from our customers.";
} elseif ($motif_name !== '') {
    $page_title = "{$motif_name} batik";
    $meta_description = "{$motif_name} batik from Prambanan Batik: " . lcfirst($motifs[$motif_filter]['summary']) . " With photos, prices in rupiah and reviews from our customers.";
} elseif ($active_category_name !== '') {
    $page_title = $active_category_name;
    $meta_description = "{$active_category_name} from Prambanan Batik: Indonesian batik with photos, prices in rupiah and reviews from our customers.";
} else {
    $page_title = 'Batik collection';
    $meta_description = 'Everything Prambanan Batik sells: traditional patterns, clothing, fabric, accessories and pieces for the home, with customer ratings and reviews.';
}

$canonical_query = [];
if ($active_category_name !== '') {
    $canonical_query['category'] = $category_filter;
}
if ($motif_filter !== '') {
    $canonical_query['motif'] = $motif_filter;
}
if ($pagination['current_page'] > 1) {
    $canonical_query['page'] = $pagination['current_page'];
}
$canonical_url = BASE_URL . '/products.php' . ($canonical_query ? '?' . http_build_query($canonical_query) : '');

$body_class = 'header-dyed';
if ($motif_filter !== '') {
    $page_motif = $motif_filter;
}

/** A collection URL that keeps the current filters, with $changes applied ('' removes one). */
function collection_url(array $changes = []) {
    global $category_filter, $motif_filter;
    $query = array_filter(array_merge(
        ['category' => $category_filter, 'motif' => $motif_filter],
        $changes
    ), function ($v) { return $v !== '' && $v !== null; });
    return SITE_PATH . '/products.php' . ($query ? '?' . http_build_query($query) : '');
}

?>
<?php include __DIR__ . '/header.php'; ?>

    <?php echo render_motif_defs(1.1); ?>

    <section class="collection-head on-dark">
        <svg class="collection-cloth" aria-hidden="true" focusable="false"><rect width="100%" height="100%" style="fill: var(--dye)"/><rect width="100%" height="100%" fill="url(#mp-<?php echo escape($motif_filter !== '' ? $motif_filter : 'parang'); ?>-cloth)"/></svg>
        <div class="container page-head">
            <h1><?php echo $motif_name !== '' ? escape($motif_name) . ' batik' : 'Batik collection'; ?></h1>
            <?php if ($motif_name !== ''): ?>
                <p class="section-subtitle"><?php echo escape($motifs[$motif_filter]['summary']); ?> <a href="<?php echo SITE_PATH; ?>/#motifs-title">What the motif means</a></p>
            <?php else: ?>
                <p class="section-subtitle">Everything we sell, highest rated first. Pick a category or a motif to narrow it down.</p>
            <?php endif; ?>
        </div>
    </section>

    <section class="products-section">
        <div class="container">
            <div class="products-filters">
                <form method="get" class="filter-form" action="<?php echo SITE_PATH; ?>/products.php">
                    <div class="filter-group">
                        <label for="category">Category</label>
                        <select name="category" id="category">
                            <option value="">All categories</option>
                            <?php foreach ($categories_for_filter as $cat): ?>
                                <option value="<?php echo escape($cat['slug']); ?>" <?php echo $category_filter === $cat['slug'] ? 'selected' : ''; ?>>
                                    <?php echo escape($cat['name']); ?>
                                </option>
                            <?php endforeach; ?>
                        </select>
                        <?php if ($motif_filter !== ''): ?>
                            <input type="hidden" name="motif" value="<?php echo escape($motif_filter); ?>">
                        <?php endif; ?>
                        <noscript><button type="submit" class="btn btn-small btn-secondary">Filter</button></noscript>
                    </div>
                </form>

                <nav class="motif-filter" aria-labelledby="motif-filter-label">
                    <span class="motif-filter-label" id="motif-filter-label">Motif</span>
                    <ul>
                        <li><a href="<?php echo escape(collection_url(['motif' => '', 'page' => ''])); ?>" class="is-plain"<?php echo $motif_filter === '' ? ' aria-current="page"' : ''; ?>>All motifs</a></li>
                        <?php foreach ($motifs as $slug => $motif): ?>
                            <li>
                                <a href="<?php echo escape(collection_url(['motif' => $slug, 'page' => ''])); ?>"<?php echo $motif_filter === $slug ? ' aria-current="page"' : ''; ?>>
                                    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><rect width="120" height="120" fill="<?php echo escape($motif['dye']); ?>"/><rect width="120" height="120" fill="url(#mp-<?php echo escape($slug); ?>-cloth)"/></svg>
                                    <?php echo escape($motif['name']); ?>
                                </a>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                </nav>
            </div>

            <?php if (empty($all_products)): ?>
                <div class="empty-state reveal">
                    <h2>No batik here yet</h2>
                    <?php if ($motif_name !== '' && $active_category_name !== ''): ?>
                        <p>We don't have any <?php echo escape($motif_name); ?> pieces in <?php echo escape($active_category_name); ?> at the moment.</p>
                    <?php elseif ($motif_name !== '' && $category_filter === ''): ?>
                        <p>We don't have any <?php echo escape($motif_name); ?> pieces at the moment.</p>
                    <?php elseif ($active_category_name !== ''): ?>
                        <p>We don't have anything in <?php echo escape($active_category_name); ?> at the moment.</p>
                    <?php else: ?>
                        <p>We don't have a category by that name.</p>
                    <?php endif; ?>
                    <a href="<?php echo SITE_PATH; ?>/products.php" class="btn btn-secondary">See all batik</a>
                </div>
            <?php endif; ?>

            <?php if (!empty($all_products)): ?>
                <h2 class="visually-hidden">Products</h2>
                <p class="results-note"><?php echo $total_products === 1 ? '1 piece' : $total_products . ' pieces'; ?></p>
            <?php endif; ?>
            <div class="products-grid">
                <?php foreach ($all_products as $product): ?>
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

            <?php if ($pagination['total_pages'] > 1): ?>
                <nav class="pagination" aria-label="Pages">
                    <?php if ($pagination['has_prev']): ?>
                        <a href="<?php echo escape(collection_url(['page' => ''])); ?>" class="pagination-link">First</a>
                        <a href="<?php echo escape(collection_url(['page' => $pagination['prev_page'] > 1 ? $pagination['prev_page'] : ''])); ?>" class="pagination-link">Previous</a>
                    <?php endif; ?>

                    <span class="pagination-info">
                        Page <?php echo $pagination['current_page']; ?> of <?php echo $pagination['total_pages']; ?>
                    </span>

                    <?php if ($pagination['has_next']): ?>
                        <a href="<?php echo escape(collection_url(['page' => $pagination['next_page']])); ?>" class="pagination-link">Next</a>
                        <a href="<?php echo escape(collection_url(['page' => $pagination['total_pages']])); ?>" class="pagination-link">Last</a>
                    <?php endif; ?>
                </nav>
            <?php endif; ?>
        </div>
    </section>

<?php include __DIR__ . '/footer.php'; ?>
