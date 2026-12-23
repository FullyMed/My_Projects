<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$missing_options = [
    'photo' => 'No photo',
    'link' => 'No buy link',
    'category' => 'No category',
];
$missing_sql = [
    'photo' => 'NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)',
    'link' => "COALESCE(p.buy_link_shopee, '') = '' AND COALESCE(p.buy_link_tokopedia, '') = '' AND COALESCE(p.buy_link_other, '') = ''",
    'category' => 'p.category_id IS NULL',
];

$search = get_string('q');
$category_id = get_query_param('category', 0, FILTER_VALIDATE_INT) ?: 0;
$missing = get_string('missing');
$missing = isset($missing_options[$missing]) ? $missing : '';
$filters = ['q' => $search, 'category' => $category_id, 'missing' => $missing];
$page = get_query_param('page', 1, FILTER_VALIDATE_INT) ?: 1;

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post_string('action') === 'delete') {
    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } else {
        try {
            $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
            $stmt->execute([(int)post_string('id')]);
            // 0 rows means the product was already gone (deleted in another tab, or a stray id).
            if ($stmt->rowCount() > 0) {
                flash('success', 'Product deleted.');
            } else {
                flash('error', 'We couldn\'t find that product. It may already be deleted.');
            }
            admin_redirect(admin_query('products.php', $filters + ['page' => $page > 1 ? $page : null]));
        } catch (Exception $e) {
            error_log('Failed to delete product: ' . $e->getMessage());
            $error = 'We couldn\'t delete the product. Try again.';
        }
    }
}

list($where, $params) = search_where_clause($search, ['p.name', 'p.sku']);
if ($category_id > 0) {
    $where .= ' AND p.category_id = ?';
    $params[] = $category_id;
}
if ($missing !== '') {
    $where .= ' AND (' . $missing_sql[$missing] . ')';
}

$stmt = $pdo->prepare("SELECT COUNT(*) FROM products p WHERE $where");
$stmt->execute($params);
$pagination = get_pagination($page, (int)$stmt->fetchColumn(), ADMIN_PRODUCTS_PER_PAGE);

$products = fetch_page($pdo, "
    SELECT p.id, p.name, p.sku, p.price_display, p.created_at, c.name AS category_name,
           (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url,
           ({$missing_sql['link']}) AS no_link
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE $where
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT ? OFFSET ?
", $params, ADMIN_PRODUCTS_PER_PAGE, $pagination['offset']);

$categories = $pdo->query('SELECT id, name FROM categories ORDER BY name')->fetchAll();
$filtered = $search !== '' || $category_id > 0 || $missing !== '';

admin_header('Products', 'products.php', $error);
?>
                <div class="page-header">
                    <p class="muted"><?php echo $pagination['total_items'] === 1 ? '1 product' : number_format($pagination['total_items'], 0, ',', '.') . ' products'; ?><?php echo $filtered ? ' found' : ''; ?></p>
                    <div class="page-header-actions">
                        <a href="product_edit.php" class="btn">Create product</a>
                        <a href="import_products.php" class="btn btn-secondary">Import CSV</a>
                        <a href="export_products.php" class="btn btn-secondary" download>Export CSV</a>
                    </div>
                </div>

                <form method="GET" class="list-filters" role="search" aria-label="Products">
                    <div class="form-group">
                        <label for="q">Name or SKU</label>
                        <input type="search" id="q" name="q" maxlength="100" value="<?php echo escape($search); ?>">
                    </div>
                    <div class="form-group">
                        <label for="category">Category</label>
                        <select id="category" name="category">
                            <option value="">All categories</option>
                            <?php foreach ($categories as $category): ?>
                                <option value="<?php echo (int)$category['id']; ?>"<?php echo (int)$category['id'] === $category_id ? ' selected' : ''; ?>><?php echo escape($category['name']); ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="missing">Missing</label>
                        <select id="missing" name="missing">
                            <option value="">Show all</option>
                            <?php foreach ($missing_options as $value => $label): ?>
                                <option value="<?php echo $value; ?>"<?php echo $value === $missing ? ' selected' : ''; ?>><?php echo $label; ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="list-filters-actions">
                        <button type="submit" class="btn btn-secondary">Show</button>
                        <?php if ($filtered): ?><a href="products.php" class="back-link">Clear</a><?php endif; ?>
                    </div>
                </form>

                <?php if ($products): ?>
                <div class="table-section">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Product</th>
                                <th scope="col">SKU</th>
                                <th scope="col">Category</th>
                                <th scope="col">Price</th>
                                <th scope="col">Added</th>
                                <th scope="col">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach ($products as $product): ?>
                                <?php $id = (int)$product['id']; ?>
                                <tr>
                                    <td>
                                        <div class="product-cell">
                                            <span class="thumb"><?php if ($product['image_url']): ?><img src="<?php echo escape($product['image_url']); ?>" alt="" width="48" height="48" loading="lazy"><?php endif; ?></span>
                                            <span>
                                                <a href="product_edit.php?id=<?php echo $id; ?>"><?php echo escape($product['name']); ?></a>
                                                <?php if (!$product['image_url']): ?><span class="flag">No photo</span><?php endif; ?>
                                                <?php if ($product['no_link']): ?><span class="flag">No buy link</span><?php endif; ?>
                                            </span>
                                        </div>
                                    </td>
                                    <td class="nowrap"><?php echo escape($product['sku']); ?></td>
                                    <td><?php if ($product['category_name'] !== null): ?><?php echo escape($product['category_name']); ?><?php else: ?><span class="flag">None</span><?php endif; ?></td>
                                    <td class="nowrap num"><?php echo escape(format_currency($product['price_display'])); ?></td>
                                    <td class="nowrap"><?php echo admin_date($product['created_at']); ?></td>
                                    <td>
                                        <div class="action-buttons">
                                            <a href="product_edit.php?id=<?php echo $id; ?>" class="btn">Edit<span class="visually-hidden"> <?php echo escape($product['name']); ?></span></a>
                                            <a href="product_images.php?product_id=<?php echo $id; ?>" class="btn">Photos<span class="visually-hidden"> of <?php echo escape($product['name']); ?></span></a>
                                            <form method="POST" data-confirm="Delete <?php echo escape($product['name']); ?>? Its photos, reviews and click history go too. You can't undo this.">
                                                <input type="hidden" name="action" value="delete">
                                                <input type="hidden" name="id" value="<?php echo $id; ?>">
                                                <?php echo csrf_field(); ?>
                                                <button type="submit" class="btn btn-danger">Delete<span class="visually-hidden"> <?php echo escape($product['name']); ?></span></button>
                                            </form>
                                        </div>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        </tbody>
                    </table>
                </div>
                <?php admin_pagination('products.php', $pagination, $filters); ?>
                <?php else: ?>
                <div class="empty-state">
                    <?php if ($filtered): ?>
                        <p>No products match. Try another word, or clear the filters.</p>
                        <a href="products.php" class="btn">Show all products</a>
                    <?php else: ?>
                        <p>No products yet.</p>
                        <a href="product_edit.php" class="btn">Create the first product</a>
                    <?php endif; ?>
                </div>
                <?php endif; ?>
<?php admin_footer(); ?>
