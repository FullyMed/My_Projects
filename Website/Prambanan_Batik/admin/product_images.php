<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$error = '';
$product_id = get_query_param('product_id', 0, FILTER_VALIDATE_INT) ?: 0;

$stmt = $pdo->prepare('SELECT id, name FROM products WHERE id = ? LIMIT 1');
$stmt->execute([$product_id]);
$product = $stmt->fetch();
if (!$product) {
    flash('error', $product_id ? 'We couldn\'t find that product. It may already be deleted.' : 'Pick a product first, then click Photos.');
    admin_redirect('products.php');
}

/** This product's photo ids in the order the shop shows them. */
function photo_order($pdo, $product_id) {
    $stmt = $pdo->prepare('SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order, id');
    $stmt->execute([$product_id]);
    return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
}

/** Save the photos in this order, numbered from 0. */
function save_photo_order($pdo, $product_id, array $ids) {
    $stmt = $pdo->prepare('UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ?');
    foreach (array_values($ids) as $position => $id) {
        $stmt->execute([$position, $id, $product_id]);
    }
}

$typed = ['image_url' => '', 'alt_text' => ''];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = post_string('action');
    $image_id = (int)post_string('id');
    $image_url = post_string('image_url');
    $alt_text = post_string('alt_text');
    $order = photo_order($pdo, $product_id);
    $position = array_search($image_id, $order, true);
    $done = '';

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } elseif ($action !== 'upload' && $position === false) {
        $error = 'We couldn\'t find that photo. It may already be deleted.';
    } elseif (mb_strlen($alt_text, 'UTF-8') > 255) {
        $error = 'Keep the description to 255 characters or fewer.';
    } else {
        try {
            $pdo->beginTransaction();
            if ($action === 'upload') {
                $exists = $pdo->prepare('SELECT 1 FROM product_images WHERE product_id = ? AND image_url = ? LIMIT 1');
                $exists->execute([$product_id, $image_url]);
                if ($image_url === '') {
                    $error = 'Enter the photo\'s web address.';
                } elseif (strlen($image_url) > 500) {
                    $error = 'That address is too long. Use one of 500 characters or fewer.';
                } elseif (!is_valid_image_url($image_url)) {
                    $error = 'The photo\'s address must start with https://. Browsers won\'t show http:// photos on this site.';
                } elseif ($exists->fetchColumn()) {
                    $error = 'This product already has that photo.';
                } else {
                    // New photos go last, so adding one never changes the main photo.
                    save_photo_order($pdo, $product_id, $order);
                    $stmt = $pdo->prepare('INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?)');
                    $stmt->execute([$product_id, $image_url, $alt_text !== '' ? $alt_text : null, count($order)]);
                    $done = 'Photo added.';
                }
            } elseif ($action === 'describe') {
                $stmt = $pdo->prepare('UPDATE product_images SET alt_text = ? WHERE id = ? AND product_id = ?');
                $stmt->execute([$alt_text !== '' ? $alt_text : null, $image_id, $product_id]);
                $done = 'Description saved.';
            } elseif ($action === 'main' || $action === 'earlier') {
                array_splice($order, $position, 1);
                array_splice($order, $action === 'main' ? 0 : max(0, $position - 1), 0, [$image_id]);
                save_photo_order($pdo, $product_id, $order);
                $done = $action === 'main' ? 'That\'s the main photo now.' : 'Photo moved.';
            } elseif ($action === 'delete') {
                $stmt = $pdo->prepare('DELETE FROM product_images WHERE id = ? AND product_id = ?');
                $stmt->execute([$image_id, $product_id]);
                $done = 'Photo deleted.';
            } else {
                $error = 'Something went wrong. Reload the page and try again.';
            }
            if ($done !== '') {
                // The sitemap's <lastmod> comes from updated_at.
                $pdo->prepare('UPDATE products SET updated_at = NOW() WHERE id = ?')->execute([$product_id]);
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('Failed to change product photos: ' . $e->getMessage());
            $error = 'We couldn\'t save that. Try again.';
        }
    }

    if ($error === '') {
        flash('success', $done);
        admin_redirect('product_images.php?product_id=' . $product_id);
    }
    if ($action === 'upload') {
        $typed = ['image_url' => $image_url, 'alt_text' => $alt_text];
    }
}

$stmt = $pdo->prepare('SELECT id, image_url, alt_text FROM product_images WHERE product_id = ? ORDER BY sort_order, id');
$stmt->execute([$product_id]);
$images = $stmt->fetchAll();

admin_header('Photos of ' . $product['name'], 'products.php', $error);
?>
                <div class="page-header">
                    <?php admin_back_link('products.php', 'Back to products'); ?>
                    <div class="page-header-actions">
                        <a href="product_edit.php?id=<?php echo $product_id; ?>" class="btn btn-secondary">Edit product</a>
                        <a href="<?php echo SITE_PATH; ?>/product.php?id=<?php echo $product_id; ?>" class="btn btn-secondary" target="_blank" rel="noopener">View in the shop<span class="visually-hidden"> (opens in a new tab)</span></a>
                    </div>
                </div>

                <section class="form-section">
                    <h2>Add a photo</h2>
                    <form method="POST">
                        <input type="hidden" name="action" value="upload">
                        <?php echo csrf_field(); ?>
                        <div class="form-group">
                            <label for="image_url">Photo address <span class="required">(required)</span></label>
                            <input type="url" id="image_url" name="image_url" maxlength="500" placeholder="https://" value="<?php echo escape($typed['image_url']); ?>" aria-describedby="image_url_hint" required>
                            <p class="hint" id="image_url_hint">A link to the picture itself, starting with https://. Upright photos (4:5) fit the shop best.</p>
                        </div>
                        <div class="form-group">
                            <label for="alt_text">What the photo shows</label>
                            <input type="text" id="alt_text" name="alt_text" maxlength="255" value="<?php echo escape($typed['alt_text']); ?>" aria-describedby="alt_text_hint">
                            <p class="hint" id="alt_text_hint">For people who use a screen reader, for example: folded parang cloth in brown and cream.</p>
                        </div>
                        <button type="submit" class="btn">Add photo</button>
                    </form>
                </section>

                <?php if ($images): ?>
                    <section class="form-section">
                        <h2><?php echo count($images) === 1 ? '1 photo' : count($images) . ' photos'; ?></h2>
                        <ol class="images-grid">
                            <?php foreach ($images as $i => $image): ?>
                                <?php $photo = 'photo ' . ($i + 1); ?>
                                <li class="image-card">
                                    <div class="image-preview">
                                        <img src="<?php echo escape($image['image_url']); ?>" alt="<?php echo escape($image['alt_text'] ?: $product['name'] . ', ' . $photo); ?>" loading="lazy" data-check="This photo doesn't load. Check its address.">
                                    </div>
                                    <div class="image-info">
                                        <p><strong><?php echo $i === 0 ? 'Main photo' : ucfirst($photo); ?></strong></p>
                                        <form method="POST">
                                            <input type="hidden" name="action" value="describe">
                                            <input type="hidden" name="id" value="<?php echo (int)$image['id']; ?>">
                                            <?php echo csrf_field(); ?>
                                            <div class="form-group">
                                                <label for="alt_<?php echo (int)$image['id']; ?>">What it shows</label>
                                                <input type="text" id="alt_<?php echo (int)$image['id']; ?>" name="alt_text" maxlength="255" value="<?php echo escape($image['alt_text']); ?>">
                                            </div>
                                            <button type="submit" class="btn btn-secondary btn-small">Save<span class="visually-hidden"> what <?php echo $photo; ?> shows</span></button>
                                        </form>
                                        <div class="image-actions">
                                            <?php if ($i > 0): ?>
                                                <form method="POST">
                                                    <input type="hidden" name="id" value="<?php echo (int)$image['id']; ?>">
                                                    <input type="hidden" name="action" value="main">
                                                    <?php echo csrf_field(); ?>
                                                    <button type="submit" class="btn btn-small">Make main<span class="visually-hidden"> photo: <?php echo $photo; ?></span></button>
                                                </form>
                                            <?php endif; ?>
                                            <?php if ($i > 1): ?>
                                                <form method="POST">
                                                    <input type="hidden" name="id" value="<?php echo (int)$image['id']; ?>">
                                                    <input type="hidden" name="action" value="earlier">
                                                    <?php echo csrf_field(); ?>
                                                    <button type="submit" class="btn btn-small">Move earlier<span class="visually-hidden">: <?php echo $photo; ?></span></button>
                                                </form>
                                            <?php endif; ?>
                                            <form method="POST" data-confirm="Delete this photo?">
                                                <input type="hidden" name="id" value="<?php echo (int)$image['id']; ?>">
                                                <input type="hidden" name="action" value="delete">
                                                <?php echo csrf_field(); ?>
                                                <button type="submit" class="btn btn-danger btn-small">Delete<span class="visually-hidden"> <?php echo $photo; ?></span></button>
                                            </form>
                                        </div>
                                    </div>
                                </li>
                            <?php endforeach; ?>
                        </ol>
                    </section>
                <?php else: ?>
                    <p class="muted">No photos yet. Until you add one, the shop shows a stand-in picture.</p>
                <?php endif; ?>
<?php admin_footer(); ?>
