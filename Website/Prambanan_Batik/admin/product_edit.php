<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$error = '';
$product = null;

if (isset($_GET['id'])) {
    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ? LIMIT 1');
    $stmt->execute([get_query_param('id', 0, FILTER_VALIDATE_INT) ?: 0]);
    $product = $stmt->fetch() ?: null;
    if (!$product) {
        flash('error', 'We couldn\'t find that product. It may already be deleted.');
        admin_redirect('products.php');
    }
}
$product_id = $product ? (int)$product['id'] : 0;

/** Whether another product already has this value ($column is 'sku' or 'slug'). The database compares, so it follows the unique index. */
function product_value_taken($pdo, $column, $value, $own_id) {
    $stmt = $pdo->prepare("SELECT 1 FROM products WHERE $column = ? AND id <> ? LIMIT 1");
    $stmt->execute([$value, $own_id]);
    return (bool)$stmt->fetchColumn();
}

// Values shown in the form: the saved product, or what was just sent if saving failed.
$form = $product ?: [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $form = [
        'category_id'        => post_string('category_id'),
        'sku'                => post_string('sku'),
        'slug'               => post_string('slug'),
        'name'               => post_string('name'),
        'description'        => post_string('description'),
        'price_display'      => post_string('price_display'),
        'buy_link_shopee'    => post_string('buy_link_shopee'),
        'buy_link_tokopedia' => post_string('buy_link_tokopedia'),
        'buy_link_other'     => post_string('buy_link_other'),
    ];
    // Normalise the slug (lowercase, hyphens); if left blank, make it from the name.
    $slug = slugify($form['slug'] !== '' ? $form['slug'] : $form['name']);
    $action = post_string('action');

    $catStmt = $pdo->prepare('SELECT 1 FROM categories WHERE id = ? LIMIT 1');
    $catStmt->execute([(int)$form['category_id']]);

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Send the form again.';
    } elseif ($action !== ($product ? 'update' : 'create')) {
        $error = 'Something went wrong. Reload the page and try again.';
    } elseif ($form['category_id'] === '' || $form['sku'] === '' || $form['name'] === '' || $form['price_display'] === '') {
        $error = 'Fill in the name, SKU, category and price.';
    } elseif ($slug === '') {
        $error = 'The slug needs at least one letter or number.';
    } elseif (!is_valid_price($form['price_display'])) {
        $error = 'Enter the price in rupiah as digits only, between 0 and 99,999,999 (write 350000, not 350.000).';
    } elseif (!is_valid_buy_link($form['buy_link_shopee']) || !is_valid_buy_link($form['buy_link_tokopedia']) || !is_valid_buy_link($form['buy_link_other'])) {
        $error = 'Buy links must be full web addresses that start with http:// or https://.';
    } elseif (mb_strlen($form['name'], 'UTF-8') > 255 || mb_strlen($form['sku'], 'UTF-8') > 255 || mb_strlen($slug, 'UTF-8') > 255) {
        $error = 'Keep the name, SKU and slug to 255 characters or fewer.';
    } elseif (mb_strlen($form['buy_link_shopee'], 'UTF-8') > 500 || mb_strlen($form['buy_link_tokopedia'], 'UTF-8') > 500 || mb_strlen($form['buy_link_other'], 'UTF-8') > 500) {
        $error = 'Buy links can be 500 characters at most. Copy a shorter link from the store.';
    } elseif (!$catStmt->fetchColumn()) {
        $error = 'That category no longer exists. Pick another one.';
    } elseif (product_value_taken($pdo, 'sku', $form['sku'], $product_id)) {
        $error = 'Another product already uses this SKU.';
    } elseif (product_value_taken($pdo, 'slug', $slug, $product_id)) {
        $error = 'Another product already uses the slug "' . $slug . '". Type a different one.';
    } else {
        $values = [
            (int)$form['category_id'],
            $form['sku'],
            $slug,
            $form['name'],
            $form['description'] !== '' ? $form['description'] : null,
            $form['price_display'],
            $form['buy_link_shopee'] !== '' ? $form['buy_link_shopee'] : null,
            $form['buy_link_tokopedia'] !== '' ? $form['buy_link_tokopedia'] : null,
            $form['buy_link_other'] !== '' ? $form['buy_link_other'] : null,
        ];

        try {
            if ($product) {
                $stmt = $pdo->prepare('UPDATE products SET category_id = ?, sku = ?, slug = ?, name = ?, description = ?, price_display = ?, buy_link_shopee = ?, buy_link_tokopedia = ?, buy_link_other = ?, updated_at = NOW() WHERE id = ?');
                $stmt->execute(array_merge($values, [$product_id]));
                flash('success', 'Product saved.');
                admin_redirect('product_edit.php?id=' . $product_id);
            }
            $stmt = $pdo->prepare('INSERT INTO products (category_id, sku, slug, name, description, price_display, buy_link_shopee, buy_link_tokopedia, buy_link_other) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $stmt->execute($values);
            $new_id = (int)$pdo->lastInsertId();
            flash('success', 'Product created. Add its first photo here.');
            admin_redirect('product_images.php?product_id=' . $new_id);
        } catch (Exception $e) {
            error_log('Failed to save product: ' . $e->getMessage());
            $error = 'We couldn\'t save the product. Try again.';
        }
    }
}

$categories = $pdo->query('SELECT id, name FROM categories ORDER BY name')->fetchAll();

// "350000.00" from the database shows as 350000. Anything that isn't a price is shown as typed.
$price = (string)($form['price_display'] ?? '');
$price = is_valid_price($price) ? (string)(0 + $price) : $price;

admin_header($product ? 'Edit product' : 'Create product', 'products.php', $error);
?>
                <div class="page-header">
                    <?php admin_back_link('products.php', 'Back to products'); ?>
                    <?php if ($product): ?>
                        <div class="page-header-actions">
                            <a href="product_images.php?product_id=<?php echo $product_id; ?>" class="btn btn-secondary">Photos</a>
                            <a href="reviews.php?product=<?php echo $product_id; ?>" class="btn btn-secondary">Reviews</a>
                            <a href="<?php echo SITE_PATH; ?>/product.php?id=<?php echo $product_id; ?>" class="btn btn-secondary" target="_blank" rel="noopener">View in the shop<span class="visually-hidden"> (opens in a new tab)</span></a>
                        </div>
                    <?php endif; ?>
                </div>

                <?php if (!$categories): ?>
                    <?php admin_message('error', 'Every product needs a category, and there are none yet. Create a category first.'); ?>
                <?php endif; ?>

                <div class="form-section">
                    <form method="POST" data-unsaved<?php echo $error !== '' ? ' data-failed' : ''; ?>>
                        <input type="hidden" name="action" value="<?php echo $product ? 'update' : 'create'; ?>">
                        <?php echo csrf_field(); ?>

                        <div class="form-grid">
                            <div class="form-group">
                                <label for="name">Product name <span class="required">(required)</span></label>
                                <input type="text" id="name" name="name" maxlength="255" value="<?php echo escape($form['name'] ?? ''); ?>" required>
                            </div>

                            <div class="form-group">
                                <label for="sku">SKU <span class="required">(required)</span></label>
                                <input type="text" id="sku" name="sku" maxlength="255" value="<?php echo escape($form['sku'] ?? ''); ?>" required>
                            </div>

                            <div class="form-group">
                                <label for="category_id">Category <span class="required">(required)</span></label>
                                <select id="category_id" name="category_id" required>
                                    <option value="">Choose a category</option>
                                    <?php foreach ($categories as $category): ?>
                                        <option value="<?php echo (int)$category['id']; ?>"<?php echo (int)($form['category_id'] ?? 0) === (int)$category['id'] ? ' selected' : ''; ?>><?php echo escape($category['name']); ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>

                            <div class="form-group">
                                <label for="price_display">Price in rupiah <span class="required">(required)</span></label>
                                <input type="text" inputmode="numeric" id="price_display" name="price_display" maxlength="20" value="<?php echo escape($price); ?>" aria-describedby="price_hint" required>
                                <p class="hint" id="price_hint">Digits only: 350000, not 350.000.</p>
                            </div>

                            <div class="form-group full">
                                <label for="description">Description</label>
                                <textarea id="description" name="description" rows="6" aria-describedby="description_hint"><?php echo escape($form['description'] ?? ''); ?></textarea>
                                <p class="hint" id="description_hint">If the name or description says Parang, Kawung, Truntum or Mega Mendung, the product page shows a note about that motif.</p>
                            </div>

                            <div class="form-group full">
                                <label for="buy_link_shopee">Shopee link</label>
                                <input type="url" id="buy_link_shopee" maxlength="500" name="buy_link_shopee" value="<?php echo escape($form['buy_link_shopee'] ?? ''); ?>" placeholder="https://">
                            </div>

                            <div class="form-group full">
                                <label for="buy_link_tokopedia">Tokopedia link</label>
                                <input type="url" id="buy_link_tokopedia" maxlength="500" name="buy_link_tokopedia" value="<?php echo escape($form['buy_link_tokopedia'] ?? ''); ?>" placeholder="https://">
                            </div>

                            <div class="form-group full">
                                <label for="buy_link_other">Another store's link</label>
                                <input type="url" id="buy_link_other" maxlength="500" name="buy_link_other" value="<?php echo escape($form['buy_link_other'] ?? ''); ?>" placeholder="https://">
                            </div>

                            <div class="form-group full">
                                <label for="slug">Slug</label>
                                <input type="text" id="slug" name="slug" maxlength="255" value="<?php echo escape($form['slug'] ?? ''); ?>" aria-describedby="slug_hint">
                                <p class="hint" id="slug_hint">A short name with hyphens. Leave it blank and we'll make one from the product name.</p>
                            </div>
                        </div>

                        <div class="button-group">
                            <button type="submit" class="btn"><?php echo $product ? 'Save product' : 'Create product'; ?></button>
                            <a href="products.php" class="btn btn-secondary">Cancel</a>
                        </div>
                    </form>
                </div>
<?php admin_footer(); ?>
