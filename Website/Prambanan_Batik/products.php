<?php

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/motifs.php';

$db = null;
$preview_mode = false;
$all_products = [];
$total_products = 0;

$current_page = get_query_param('page', 1, FILTER_VALIDATE_INT) ?: 1;
$category_filter = get_string('category', 255);
$search = get_string('q');

// ?motif= only accepts the four motifs in motifs.php; anything else is ignored.
$motifs = get_batik_motifs();
$motif_filter = get_string('motif');
$motif_filter = isset($motifs[$motif_filter]) ? $motif_filter : '';

// The ORDER BY for each choice in the Sort menu. '' is the default and stays out of the URL.
$sort_options = [
    ''           => ['Highest rated', 'p.rating_avg DESC, p.rating_count DESC, p.id ASC'],
    'newest'     => ['Newest first', 'p.created_at DESC, p.id DESC'],
    'price-low'  => ['Lowest price', 'p.price_display ASC, p.id ASC'],
    'price-high' => ['Highest price', 'p.price_display DESC, p.id ASC'],
];
$sort = get_string('sort');
$sort = isset($sort_options[$sort]) ? $sort : '';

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

        if ($search !== '') {
            list($search_sql, $search_params) = search_where_clause($search, ['p.name', 'p.description', 'c.name']);
            $where .= ' AND ' . $search_sql;
            $params = array_merge($params, $search_params);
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
            ORDER BY {$sort_options[$sort][1]}
            LIMIT ? OFFSET ?
        ";

        $all_products = fetch_page($db, $query, $params, ITEMS_PER_PAGE, $pagination['offset']);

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
        $all_products = array_values(array_filter($all_products, function ($p) use ($motif_filter) {
            return motif_in_text($p['name'] . ' ' . $p['description']) === $motif_filter;
        }));
    }

    if ($search !== '') {
        $words = preg_split('/\s+/u', mb_strtolower($search, 'UTF-8'), -1, PREG_SPLIT_NO_EMPTY);
        $all_products = array_values(array_filter($all_products, function ($p) use ($words) {
            $text = mb_strtolower($p['name'] . ' ' . $p['description'] . ' ' . $p['category'], 'UTF-8');
            foreach ($words as $word) {
                if (mb_strpos($text, $word) === false) {
                    return false;
                }
            }
            return true;
        }));
    }

    if ($sort === 'price-low' || $sort === 'price-high') {
        usort($all_products, function ($a, $b) use ($sort) {
            return $sort === 'price-low' ? $a['price_display'] <=> $b['price_display'] : $b['price_display'] <=> $a['price_display'];
        });
    }

    $total_products = count($all_products);
    $pagination = get_pagination($current_page, $total_products, ITEMS_PER_PAGE);
    $all_products = array_slice($all_products, $pagination['offset'], ITEMS_PER_PAGE);
}

$_ENV['PREVIEW_MODE'] = $preview_mode;

$categories_for_filter = [];
if (!$preview_mode && $db !== null) {
    try {
        $cat_stmt = $db->prepare('SELECT name, slug, description FROM categories ORDER BY name');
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
$active_category_text = '';
if ($category_filter !== '') {
    foreach ($categories_for_filter as $cat) {
        if ($cat['slug'] === $category_filter) {
            $active_category_name = $cat['name'];
            $active_category_text = trim((string)($cat['description'] ?? ''));
            break;
        }
    }
}

$motif_name = $motif_filter !== '' ? $motifs[$motif_filter]['name'] : '';

if ($search !== '') {
    $page_title = "Search: {$search}";
    $meta_description = "Batik at Prambanan Batik that matches \"{$search}\", with photos, prices in rupiah and reviews from our customers.";
} elseif ($motif_name !== '' && $active_category_name !== '') {
    $page_title = "{$motif_name} batik: {$active_category_name}";
    $meta_description = "{$motif_name} batik in {$active_category_name} from Prambanan Batik, with photos, prices in rupiah and reviews from our customers.";
} elseif ($motif_name !== '') {
    $page_title = "{$motif_name} batik";
    $meta_description = "{$motif_name} batik from Prambanan Batik: " . lcfirst($motifs[$motif_filter]['summary']) . " With photos, prices in rupiah and reviews from our customers.";
} elseif ($active_category_name !== '') {
    $page_title = $active_category_name;
    $meta_description = $active_category_text !== ''
        ? truncate_text("{$active_category_name} from Prambanan Batik. {$active_category_text}", 155)
        : "{$active_category_name} from Prambanan Batik: Indonesian batik with photos, prices in rupiah and reviews from our customers.";
} else {
    $page_title = 'Batik collection';
    $meta_description = 'Everything Prambanan Batik sells: traditional patterns, clothing, fabric, accessories and pieces for the home, with customer ratings and reviews.';
}

// Search results and pages with nothing on them stay out of search engines.
$noindex = $search !== '' || $total_products === 0;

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
    global $category_filter, $motif_filter, $search, $sort;
    $query = array_filter(array_merge(
        ['q' => $search, 'category' => $category_filter, 'motif' => $motif_filter, 'sort' => $sort],
        $changes
    ), function ($v) { return $v !== '' && $v !== null; });
    return SITE_PATH . '/products.php' . ($query ? '?' . http_build_query($query) : '');
}

?>
<?php include __DIR__ . '/header.php'; ?>

    <?php echo render_motif_defs(1.1); ?>

    <section class="collection-head on-dark">
        <svg class="collection-cloth<?php echo $motif_filter !== '' && $pagination['current_page'] === 1 ? ' is-dyeing' : ''; ?>" aria-hidden="true" focusable="false"><rect width="100%" height="100%" style="fill: var(--dye)"/><rect width="100%" height="100%" fill="url(#mp-<?php echo escape($motif_filter !== '' ? $motif_filter : 'parang'); ?>-cloth)"/></svg>
        <div class="container page-head">
            <h1><?php echo $search !== '' ? 'Search results' : escape($page_title); ?></h1>
            <?php if ($search !== ''): ?>
                <p class="section-subtitle">Pieces that match &ldquo;<?php echo escape($search); ?>&rdquo;<?php echo $active_category_name !== '' ? ' in ' . escape($active_category_name) : ''; ?><?php echo $motif_name !== '' ? ' with the ' . escape($motif_name) . ' motif' : ''; ?>.</p>
            <?php elseif ($motif_name !== ''): ?>
                <p class="section-subtitle"><?php echo escape($motifs[$motif_filter]['summary']); ?> <a href="<?php echo SITE_PATH; ?>/?motif=<?php echo urlencode($motif_filter); ?>#motifs-title">What the motif means</a></p>
            <?php elseif ($active_category_text !== ''): ?>
                <p class="section-subtitle"><?php echo nl2br(escape($active_category_text)); ?></p>
            <?php elseif ($active_category_name !== ''): ?>
                <p class="section-subtitle">Everything we have in this category, with prices in rupiah and customer reviews.</p>
            <?php else: ?>
                <p class="section-subtitle">Everything we sell, highest rated first. Search, or pick a category or a motif to narrow it down.</p>
            <?php endif; ?>
        </div>
    </section>

    <section class="products-section">
        <div class="container">
            <div class="products-filters">
                <form method="get" class="filter-form" action="<?php echo SITE_PATH; ?>/products.php" role="search" aria-label="Batik collection">
                    <div class="filter-group filter-search">
                        <label for="q">Search</label>
                        <input type="search" name="q" id="q" value="<?php echo escape($search); ?>" maxlength="100" placeholder="Scarf, parang, red" autocomplete="off" enterkeyhint="search">
                    </div>
                    <div class="filter-group">
                        <label for="category">Category</label>
                        <select name="category" id="category">
                            <option value="">All categories</option>
                            <?php foreach ($categories_for_filter as $cat): ?>
                                <option value="<?php echo escape($cat['slug']); ?>"<?php echo $category_filter === $cat['slug'] ? ' selected' : ''; ?>><?php echo escape($cat['name']); ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="filter-group">
                        <label for="sort">Sort by</label>
                        <select name="sort" id="sort">
                            <?php foreach ($sort_options as $value => $option): ?>
                                <option value="<?php echo escape($value); ?>"<?php echo $sort === (string)$value ? ' selected' : ''; ?>><?php echo escape($option[0]); ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <?php if ($motif_filter !== ''): ?>
                        <input type="hidden" name="motif" value="<?php echo escape($motif_filter); ?>">
                    <?php endif; ?>
                    <button type="submit" class="btn btn-secondary">Show</button>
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
                    <h2><?php echo $search !== '' ? 'Nothing matches that' : 'No batik here yet'; ?></h2>
                    <?php if ($search !== ''): ?>
                        <p>We couldn't find any batik for &ldquo;<?php echo escape($search); ?>&rdquo;<?php echo $category_filter !== '' || $motif_filter !== '' ? ' with these filters' : ''; ?>. Try one word, or a different one.</p>
                    <?php elseif ($motif_name !== '' && $active_category_name !== ''): ?>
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
                <p class="results-note"><?php echo piece_count_label($total_products); ?><?php if ($search !== '' || $category_filter !== '' || $motif_filter !== ''): ?> <a href="<?php echo SITE_PATH; ?>/products.php">See all batik</a><?php endif; ?></p>
            <?php endif; ?>
            <div class="products-grid">
                <?php foreach ($all_products as $i => $product) { render_product_card($product, $i < 4); } ?>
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
