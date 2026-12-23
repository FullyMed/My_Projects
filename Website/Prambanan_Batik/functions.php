<?php

// Only ever included by a page. Opened on its own it has nothing to show.
if (!defined('SITE_PATH')) {
    http_response_code(404);
    exit;
}

/**
 * Escape a value for HTML output. Null (e.g. an optional DB column) renders as an empty string.
 */
function escape($string) {
    // ENT_SUBSTITUTE: a broken character shows as a question mark instead of blanking the whole value.
    return htmlspecialchars((string)$string, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * SITE_PATH-prefixed URL for a local static asset, with a cache-busting ?v=<mtime> so the
 * long-lived browser caching set in .htaccess never serves a stale file after a deploy.
 */
function asset_url($path) {
    $path = '/' . ltrim($path, '/');
    $file = __DIR__ . $path;
    return SITE_PATH . $path . (is_file($file) ? '?v=' . filemtime($file) : '');
}

/**
 * Turn a root-relative URL (e.g. SITE_PATH . '/page.php') into an absolute one using BASE_URL's
 * origin. Already-absolute http(s) URLs are returned unchanged. Used for canonical/Open Graph tags.
 */
function absolute_url($url) {
    if (preg_match('/^https?:\/\//i', $url)) {
        return $url;
    }
    $parts = parse_url(BASE_URL);
    $origin = ($parts['scheme'] ?? 'http') . '://' . ($parts['host'] ?? 'localhost') . (isset($parts['port']) ? ':' . $parts['port'] : '');
    return $origin . '/' . ltrim($url, '/');
}

/**
 * Product image URL, or the local placeholder when a product has no image yet.
 */
function product_image_url($url) {
    $url = trim((string)$url);
    return $url !== '' ? $url : SITE_PATH . '/assets/images/product-placeholder.svg';
}

/**
 * Convert string to URL-friendly slug
 */
function slugify($string) {
    $string = mb_strtolower(trim($string), 'UTF-8');
    $string = preg_replace('/[^\w\s-]/u', '', $string);
    $string = preg_replace('/[\s-]+/', '-', $string);
    $string = trim($string, '-');
    return $string;
}

/**
 * Calculate pagination data
 */
function get_pagination($current_page, $total_items, $items_per_page = ITEMS_PER_PAGE) {
    $current_page = max(1, (int)$current_page);
    $total_pages = (int)ceil($total_items / $items_per_page);
    $current_page = min($current_page, max(1, $total_pages));

    return [
        'current_page' => $current_page,
        'total_pages' => $total_pages,
        'total_items' => $total_items,
        'items_per_page' => $items_per_page,
        'offset' => ($current_page - 1) * $items_per_page,
        'has_prev' => $current_page > 1,
        'has_next' => $current_page < $total_pages,
        'prev_page' => $current_page - 1,
        'next_page' => $current_page + 1,
    ];
}

/**
 * Check if preview mode is active: either the global constant or the per-request flag set via $_ENV.
 */
function is_preview_mode() {
    return PREVIEW_MODE === true || (isset($_ENV['PREVIEW_MODE']) && $_ENV['PREVIEW_MODE'] === true);
}

/**
 * Mark the response as temporarily unavailable (the database is down). Visitors still see the
 * sample items, but search engines keep our real pages instead of indexing the samples.
 * Call it before any output.
 */
function send_unavailable_status() {
    if (!headers_sent()) {
        http_response_code(503);
        header('Retry-After: 600');
    }
}

/**
 * Get formatted currency (IDR)
 */
function format_currency($amount) {
    return 'Rp ' . number_format($amount, 0, ',', '.');
}

/**
 * Star rating as an image of five stars, filled to the exact rating (4.3 fills 86%).
 * The stars are drawn in CSS (.star-rating in styles.css); screen readers get the
 * aria-label instead. Pass $class to size it ("star-rating star-rating-lg").
 */
function get_star_rating($rating, $class = 'star-rating') {
    $rating = max(0, min(5, (float)$rating));
    $label = 'Rated ' . rtrim(rtrim(number_format($rating, 1, '.', ''), '0'), '.') . ' out of 5';
    return '<span class="' . escape($class) . '" role="img" aria-label="' . escape($label) . '"'
        . ' style="--rating: ' . number_format($rating, 2, '.', '') . '"></span>';
}

/**
 * "1 review" / "12 reviews" (optionally with a different noun, e.g. "customer review").
 */
function review_count_label($count, $noun = 'review') {
    $count = (int)$count;
    return number_format($count, 0, ',', '.') . ' ' . $noun . ($count === 1 ? '' : 's');
}

/**
 * Truncate text to specified length
 */
function truncate_text($text, $length = 100, $suffix = '...') {
    if (mb_strlen($text, 'UTF-8') <= $length) {
        return $text;
    }
    return mb_substr($text, 0, $length - mb_strlen($suffix, 'UTF-8'), 'UTF-8') . $suffix;
}

/**
 * Get time ago string (e.g., "2 days ago")
 */
function time_ago($timestamp) {
    $time = strtotime($timestamp);
    $current = time();
    $diff = $current - $time;

    if ($diff < 60) {
        return 'just now';
    } elseif ($diff < 3600) {
        $minutes = floor($diff / 60);
        return $minutes . ' minute' . ($minutes > 1 ? 's' : '') . ' ago';
    } elseif ($diff < 86400) {
        $hours = floor($diff / 3600);
        return $hours . ' hour' . ($hours > 1 ? 's' : '') . ' ago';
    } elseif ($diff < 604800) {
        $days = floor($diff / 86400);
        return $days . ' day' . ($days > 1 ? 's' : '') . ' ago';
    } elseif ($diff < 2592000) {
        $weeks = floor($diff / 604800);
        return $weeks . ' week' . ($weeks > 1 ? 's' : '') . ' ago';
    } elseif ($diff < 31536000) {
        $months = floor($diff / 2592000);
        return $months . ' month' . ($months > 1 ? 's' : '') . ' ago';
    } else {
        $years = floor($diff / 31536000);
        return $years . ' year' . ($years > 1 ? 's' : '') . ' ago';
    }
}

/**
 * Validate email address
 */
function is_valid_email($email) {
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/**
 * Validate an admin-entered outbound buy link. Empty is allowed (link is optional);
 * a non-empty value must start with http:// or https:// and name a site, so it can never
 * resolve to a javascript:/data: URI or other non-http scheme when used as a redirect target.
 */
function is_valid_buy_link($url) {
    $url = trim((string)$url);
    return $url === '' || preg_match('/^https?:\/\/[^\s\/?#]+[^\x00-\x1F]*$/iD', $url) === 1;
}

/**
 * Validate a product photo URL. It must be https://, because the Content-Security-Policy in
 * config.php (and browsers on an https site) block http:// images.
 */
function is_valid_image_url($url) {
    return strlen($url) <= 500 && preg_match('/^https:\/\/[^\s\/?#]+[^\x00-\x1F]*$/iD', $url) === 1;
}

/**
 * Validate a price typed as plain digits, with at most two decimals (DECIMAL(10,2) column).
 * Indonesian thousands separators are refused: PHP and MySQL would both read "350.000" as Rp 350.
 */
function is_valid_price($price) {
    return preg_match('/^\d{1,8}(\.\d{1,2})?$/D', (string)$price) === 1;
}

/**
 * Get query parameter safely
 */
function get_query_param($key, $default = null, $filter = FILTER_DEFAULT) {
    return isset($_GET[$key]) ? filter_var($_GET[$key], $filter) : $default;
}

/**
 * A GET field as trimmed text ('' when missing or sent as an array), cut to $max characters.
 * For search boxes and filters.
 */
function get_string($key, $max = 100) {
    $value = $_GET[$key] ?? '';
    return is_string($value) ? mb_substr(trim(mb_scrub($value, 'UTF-8')), 0, $max, 'UTF-8') : '';
}

/**
 * A POST field as a string ('' when missing, or when a crafted request sends an array
 * like name[]=x, which would otherwise make trim()/strlen() throw a TypeError). Trimmed values
 * also get broken characters replaced, because the database refuses those.
 */
function post_string($key, $trim = true) {
    $value = $_POST[$key] ?? '';
    if (!is_string($value)) {
        return '';
    }
    return $trim ? trim(mb_scrub($value, 'UTF-8')) : $value;
}

/**
 * SQL for "every typed word appears in at least one of these columns", as [condition, parameters].
 * $columns are names written in our own code, never input. The words are escaped, so % and _
 * match themselves.
 */
function search_where_clause($search, array $columns) {
    $parts = [];
    $params = [];
    foreach (array_slice(preg_split('/\s+/u', $search, -1, PREG_SPLIT_NO_EMPTY) ?: [], 0, 8) as $word) {
        $like = '%' . str_replace(['|', '%', '_'], ['||', '|%', '|_'], $word) . '%';
        $parts[] = '(' . implode(' OR ', array_map(function ($c) { return $c . " LIKE ? ESCAPE '|'"; }, $columns)) . ')';
        foreach ($columns as $_) {
            $params[] = $like;
        }
    }
    return [$parts ? '(' . implode(' AND ', $parts) . ')' : '1=1', $params];
}

/**
 * Run a SELECT that ends in "LIMIT ? OFFSET ?". The two numbers are bound as integers, because
 * some MySQL versions refuse them as text.
 */
function fetch_page($pdo, $sql, array $params, $limit, $offset) {
    $stmt = $pdo->prepare($sql);
    $i = 0;
    foreach ($params as $value) {
        $stmt->bindValue(++$i, $value);
    }
    $stmt->bindValue(++$i, (int)$limit, PDO::PARAM_INT);
    $stmt->bindValue(++$i, (int)$offset, PDO::PARAM_INT);
    $stmt->execute();
    return $stmt->fetchAll();
}

/** "1 piece" / "3 pieces" */
function piece_count_label($count) {
    $count = (int)$count;
    return $count === 1 ? '1 piece' : number_format($count, 0, ',', '.') . ' pieces';
}

/**
 * One product in a grid (home page, collection, "More batik" on a product page). The caller's
 * SELECT gives id, name, rating_avg, rating_count, price_display, image_url and category.
 * Pass $eager for the first row of a page, so its photos don't wait for the lazy loader.
 */
function render_product_card($product, $eager = false) {
    $url = SITE_PATH . '/product.php?id=' . (int)$product['id'];
    $reviews = (int)($product['rating_count'] ?? 0);
    ?>
                    <article class="product-card">
                        <div class="product-image">
                            <img src="<?php echo escape(product_image_url($product['image_url'] ?? '')); ?>" data-fallback="<?php echo SITE_PATH; ?>/assets/images/product-placeholder.svg" alt="<?php echo escape($product['name']); ?>"<?php echo $eager ? '' : ' loading="lazy"'; ?> decoding="async">
                        </div>
                        <div class="product-info">
                            <?php if (!empty($product['category'])): ?>
                                <span class="category"><?php echo escape($product['category']); ?></span>
                            <?php endif; ?>
                            <h3><a href="<?php echo $url; ?>"><?php echo escape($product['name']); ?></a></h3>
                            <div class="rating">
                                <?php if ($reviews > 0): ?>
                                    <?php echo get_star_rating($product['rating_avg']); ?>
                                    <span class="rating-value" aria-hidden="true"><?php echo number_format((float)$product['rating_avg'], 1); ?></span>
                                    <span class="review-count"><?php echo review_count_label($reviews); ?></span>
                                <?php else: ?>
                                    <span class="review-count">No reviews yet</span>
                                <?php endif; ?>
                            </div>
                            <div class="product-footer">
                                <span class="price"><?php echo format_currency($product['price_display'] ?? 0); ?></span>
                                <a href="<?php echo $url; ?>" class="btn btn-quiet" tabindex="-1" aria-hidden="true">View</a>
                            </div>
                        </div>
                    </article>
    <?php
}

/**
 * Get sample batik products for preview mode
 */
function get_sample_batik_products($limit = null) {
    $products = [
        [
            'id' => 1,
            'name' => 'Parang Sogan Batik Cloth',
            'slug' => 'parang-sogan-batik-cloth',
            'category' => 'Traditional Patterns',
            'rating_avg' => 4.8,
            'rating_count' => 342,
            'price_display' => 350000,
            'image_url' => 'https://images.unsplash.com/photo-1616125162686-770bf85622b9?auto=format&fit=crop&w=600&q=80',
            'description' => 'Cotton cloth in the parang pattern: rows of slanting S-shapes in cream on sogan brown, the classic colour of Central Javanese batik. Wear it as a kain or take it to your tailor.',
        ],
        [
            'id' => 2,
            'name' => 'Pekalongan Batik Wrap Skirt',
            'slug' => 'pekalongan-batik-wrap-skirt',
            'category' => 'Ready to Wear',
            'rating_avg' => 4.6,
            'rating_count' => 218,
            'price_display' => 450000,
            'image_url' => 'https://images.unsplash.com/photo-1630929436231-91f4c6fe4884?auto=format&fit=crop&w=600&q=80',
            'description' => 'A wrap skirt cut from Pekalongan batik, the north-coast style known for its bright colours. Wear it with a kebaya to a wedding or with a plain top on a normal day.',
        ],
        [
            'id' => 3,
            'name' => 'Cirebon Batik Fabric',
            'slug' => 'cirebon-batik-fabric',
            'category' => 'Fabric & Cloth',
            'rating_avg' => 4.7,
            'rating_count' => 289,
            'price_display' => 280000,
            'image_url' => 'https://images.unsplash.com/photo-1444362408440-274ecb6fc730?auto=format&fit=crop&w=600&q=80',
            'description' => 'Batik cotton from Cirebon, sold as fabric for your own tailor. Cirebon batik often mixes cloud and flower motifs.',
        ],
        [
            'id' => 4,
            'name' => 'Long-Sleeve Batik Shirt',
            'slug' => 'long-sleeve-batik-shirt',
            'category' => 'Traditional Wear',
            'rating_avg' => 4.5,
            'rating_count' => 156,
            'price_display' => 320000,
            'image_url' => 'https://images.unsplash.com/photo-1680345575812-2f6878d7d775?auto=format&fit=crop&w=600&q=80',
            'description' => 'A long-sleeved shirt in brown and cream batik. In Indonesia a batik shirt counts as formal wear, so this one works for the office, a wedding or a family dinner.',
        ],
        [
            'id' => 5,
            'name' => 'Lasem Red Batik Cloth',
            'slug' => 'lasem-red-batik-cloth',
            'category' => 'Regional Styles',
            'rating_avg' => 4.9,
            'rating_count' => 405,
            'price_display' => 520000,
            'image_url' => 'https://images.unsplash.com/photo-1680345575909-99633d4b6f46?auto=format&fit=crop&w=600&q=80',
            'description' => 'Lasem, a small town on Java\'s north coast, is known for its deep red dye. This cloth pairs that red with indigo.',
        ],
        [
            'id' => 6,
            'name' => 'Hand-Drawn Batik Tulis',
            'slug' => 'hand-drawn-batik-tulis',
            'category' => 'Batik Tulis',
            'rating_avg' => 4.9,
            'rating_count' => 178,
            'price_display' => 850000,
            'image_url' => 'https://images.unsplash.com/photo-1604973104381-870c92f10343?auto=format&fit=crop&w=600&q=80',
            'description' => 'Batik tulis is drawn by hand with a canting, a small copper pen that lays down hot wax one line at a time. One cloth can take weeks to finish, which is why it costs more than stamped batik.',
        ],
        [
            'id' => 7,
            'name' => 'Yogyakarta Batik Scarf',
            'slug' => 'yogyakarta-batik-scarf',
            'category' => 'Accessories',
            'rating_avg' => 4.4,
            'rating_count' => 97,
            'price_display' => 185000,
            'image_url' => 'https://images.unsplash.com/photo-1672716912554-c23ba8fac4ce?auto=format&fit=crop&w=600&q=80',
            'description' => 'A light scarf in Yogyakarta-style batik. Wear it around your neck or over your shoulders.',
        ],
        [
            'id' => 8,
            'name' => 'Indigo Batik Wall Hanging',
            'slug' => 'indigo-batik-wall-hanging',
            'category' => 'Home Decor',
            'rating_avg' => 4.6,
            'rating_count' => 134,
            'price_display' => 420000,
            'image_url' => 'https://images.unsplash.com/photo-1586319826907-1ff4aadbaddc?auto=format&fit=crop&w=600&q=80',
            'description' => 'Blue and white batik with geometric motifs, hemmed and ready to hang on a wall.',
        ],
    ];

    if ($limit) {
        return array_slice($products, 0, $limit);
    }

    return $products;
}
