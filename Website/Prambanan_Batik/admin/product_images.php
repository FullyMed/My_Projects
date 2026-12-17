<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$message = '';
$error = '';
$product = null;
$productId = get_query_param('product_id', 0, FILTER_VALIDATE_INT) ?: 0;

if (!$productId) {
    $error = 'Pick a product first: open the Products list and click Images.';
} else {
    $stmt = $pdo->prepare('SELECT id, name FROM products WHERE id = ? LIMIT 1');
    $stmt->execute([$productId]);
    $product = $stmt->fetch() ?: null;

    if (!$product) {
        $error = 'We couldn\'t find that product.';
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $product) {
    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } else {
        $action = $_POST['action'] ?? '';

        if ($action === 'upload') {
            $imageUrl = post_string('image_url');
            $altText = post_string('alt_text');
            $sortOrder = (int)post_string('sort_order');

            if ($imageUrl === '') {
                $error = 'Enter an image URL.';
            } elseif (strlen($imageUrl) > 500) {
                $error = 'That image URL is too long. Use one of 500 characters or fewer.';
            } elseif (!is_valid_image_url($imageUrl)) {
                $error = 'The image URL must start with https://. Browsers won\'t show http:// photos on this site.';
            } else {
                try {
                    $stmt = $pdo->prepare('INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?)');
                    $stmt->execute([$productId, $imageUrl, $altText !== '' ? mb_substr($altText, 0, 255, 'UTF-8') : null, $sortOrder]);
                    // Bump updated_at so the sitemap's <lastmod> reflects the image change.
                    $pdo->prepare('UPDATE products SET updated_at = NOW() WHERE id = ?')->execute([$productId]);
                    $message = 'Image added.';
                } catch (Exception $e) {
                    error_log('Failed to add product image: ' . $e->getMessage());
                    $error = 'We couldn\'t add the image. Try again.';
                }
            }
        } elseif ($action === 'delete') {
            $imageId = (int)post_string('id');

            if ($imageId < 1) {
                $error = 'We couldn\'t find that image.';
            } else {
                try {
                    // Scoped to this product so a stray id can't delete another product's image.
                    $stmt = $pdo->prepare('DELETE FROM product_images WHERE id = ? AND product_id = ?');
                    $stmt->execute([$imageId, $productId]);
                    if ($stmt->rowCount() > 0) {
                        $pdo->prepare('UPDATE products SET updated_at = NOW() WHERE id = ?')->execute([$productId]);
                        $message = 'Image deleted.';
                    } else {
                        $error = 'We couldn\'t find that image.';
                    }
                } catch (Exception $e) {
                    error_log('Failed to delete product image: ' . $e->getMessage());
                    $error = 'We couldn\'t delete the image. Try again.';
                }
            }
        }
    }
}

$images = [];
if ($product) {
    $stmt = $pdo->prepare('SELECT id, image_url, alt_text, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC');
    $stmt->execute([$productId]);
    $images = $stmt->fetchAll();
}

?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Manage product images</title>
    
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="<?php echo SITE_PATH; ?>/assets/favicon/favicon.ico" sizes="any">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo SITE_PATH; ?>/assets/favicon/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="<?php echo asset_url('admin/admin.css'); ?>">
</head>
<body>
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="admin-container">
        <aside class="sidebar">
            <div class="sidebar-header">
                <h2>Admin panel</h2>
            </div>
            <nav aria-label="Admin">
                <ul class="sidebar-nav">
                    <li><a href="<?php echo SITE_PATH; ?>/admin/index.php">Dashboard</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/categories.php">Categories</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/products.php" class="active" aria-current="page">Products</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/reviews.php">Reviews</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/admins.php">Admins</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/logout.php">Log out</a></li>
                </ul>
            </nav>
        </aside>

        <main class="main-content" id="main" tabindex="-1">
            <div class="topbar">
                <h1>Product images</h1>
                <div class="topbar-user">
                    <span><?php echo htmlspecialchars($admin['email']); ?></span>
                    <a href="<?php echo SITE_PATH; ?>/admin/logout.php">Log out</a>
                </div>
            </div>

            <div class="content">
                <div class="page-header">
                    <a href="<?php echo SITE_PATH; ?>/admin/products.php" class="back-link">← Back to products</a>
                </div>

                <?php if ($message): ?>
                    <div class="message success"><?php echo htmlspecialchars($message); ?></div>
                <?php endif; ?>

                <?php if ($error): ?>
                    <div class="message error"><?php echo htmlspecialchars($error); ?></div>
                <?php endif; ?>

                <?php if ($product): ?>
                    <div class="form-section">
                        <h3>Product: <?php echo htmlspecialchars($product['name']); ?></h3>
                    </div>

                    <div class="form-section">
                        <h3>Add image</h3>
                        <form method="POST">
                            <input type="hidden" name="action" value="upload">
                            <input type="hidden" name="csrf_token" value="<?php echo generateCsrfToken(); ?>">

                            <div class="form-grid">
                                <div class="form-group full">
                                    <label for="image_url">Image URL <span class="required">*</span></label>
                                    <input type="url" id="image_url" name="image_url" maxlength="500" placeholder="https://" required>
                                </div>

                                <div class="form-group full">
                                    <label for="alt_text">Alt text</label>
                                    <input type="text" id="alt_text" name="alt_text" maxlength="255" placeholder="What the photo shows, for screen readers">
                                </div>

                                <div class="form-group full">
                                    <label for="sort_order">Sort order <span class="optional">(lowest number is the main product photo)</span></label>
                                    <input type="number" id="sort_order" name="sort_order" value="0">
                                </div>
                            </div>

                            <button type="submit" class="btn">Add image</button>
                        </form>
                    </div>

                    <?php if (count($images) > 0): ?>
                        <div class="form-section">
                            <h3>Product images</h3>
                            <div class="images-grid">
                                <?php foreach ($images as $image): ?>
                                    <div class="image-card">
                                        <div class="image-preview">
                                            <img src="<?php echo htmlspecialchars($image['image_url']); ?>" alt="<?php echo htmlspecialchars($image['alt_text'] ?? ''); ?>">
                                        </div>
                                        <div class="image-info">
                                            <?php if ($image['alt_text']): ?>
                                                <div class="image-alt"><?php echo htmlspecialchars($image['alt_text']); ?></div>
                                            <?php endif; ?>
                                            <div class="image-sort">Order: <?php echo htmlspecialchars($image['sort_order']); ?></div>
                                            <div class="image-actions">
                                                <form method="POST">
                                                    <input type="hidden" name="action" value="delete">
                                                    <input type="hidden" name="id" value="<?php echo htmlspecialchars($image['id']); ?>">
                                                    <input type="hidden" name="csrf_token" value="<?php echo generateCsrfToken(); ?>">
                                                    <button type="submit" class="btn btn-danger" onclick="return confirm('Delete this image?')">Delete</button>
                                                </form>
                                            </div>
                                        </div>
                                    </div>
                                <?php endforeach; ?>
                            </div>
                        </div>
                    <?php else: ?>
                        <div class="form-section">
                            <p class="muted">No images yet. Add one above.</p>
                        </div>
                    <?php endif; ?>
                <?php endif; ?>
            </div>
        </main>
    </div>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
</body>
</html>
