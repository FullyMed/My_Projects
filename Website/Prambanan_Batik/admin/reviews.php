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

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } else {
        $action = $_POST['action'] ?? '';

        if ($action === 'delete') {
            $id = (int)post_string('id');

            if ($id < 1) {
                $error = 'We couldn\'t find that review.';
            } else {
                try {
                    // Fetch the product_id before deleting so we can update its rating
                    $prodStmt = $pdo->prepare('SELECT product_id FROM reviews WHERE id = ? LIMIT 1');
                    $prodStmt->execute([$id]);
                    $deletedProductId = $prodStmt->fetchColumn();

                    if ($deletedProductId === false) {
                        $error = 'We couldn\'t find that review. It may already be deleted.';
                    } else {
                        // Together, so a failure can't leave the product's rating out of step.
                        $pdo->beginTransaction();
                        $stmt = $pdo->prepare('DELETE FROM reviews WHERE id = ?');
                        $stmt->execute([$id]);

                        $ratingStmt = $pdo->prepare('
                            UPDATE products SET
                                rating_avg   = COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.product_id = products.id), 0),
                                rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.product_id = products.id)
                            WHERE id = ?
                        ');
                        $ratingStmt->execute([$deletedProductId]);
                        $pdo->commit();
                        $message = 'Review deleted.';
                    }
                } catch (Exception $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    error_log('Failed to delete review: ' . $e->getMessage());
                    $error = 'We couldn\'t delete the review. Try again.';
                }
            }
        }
    }
}

$stmt = $pdo->prepare('SELECT r.id, r.content, r.rating, r.reviewer_name, r.verified_purchase, r.created_at, p.name as product_name, p.id as product_id FROM reviews r LEFT JOIN products p ON r.product_id = p.id ORDER BY r.created_at DESC');
$stmt->execute();
$reviews = $stmt->fetchAll();

?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Manage reviews</title>
    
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
                    <li><a href="<?php echo SITE_PATH; ?>/admin/products.php">Products</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/reviews.php" class="active" aria-current="page">Reviews</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/admins.php">Admins</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/admin/logout.php">Log out</a></li>
                </ul>
            </nav>
        </aside>

        <main class="main-content" id="main" tabindex="-1">
            <div class="topbar">
                <h1>Reviews</h1>
                <div class="topbar-user">
                    <span><?php echo htmlspecialchars($admin['email']); ?></span>
                    <a href="<?php echo SITE_PATH; ?>/admin/logout.php">Log out</a>
                </div>
            </div>

            <div class="content">
                <div class="page-header">
                    <h2 class="page-title">Manage reviews</h2>
                    <a href="<?php echo SITE_PATH; ?>/admin/review_edit.php" class="btn">Add review</a>
                </div>

                <?php if ($message): ?>
                    <div class="message success"><?php echo htmlspecialchars($message); ?></div>
                <?php endif; ?>

                <?php if ($error): ?>
                    <div class="message error"><?php echo htmlspecialchars($error); ?></div>
                <?php endif; ?>

                <?php if (count($reviews) > 0): ?>
                    <div class="reviews-list">
                        <?php foreach ($reviews as $review): ?>
                            <div class="review-card">
                                <div class="review-header">
                                    <div>
                                        <div class="review-meta">
                                            <div class="meta-item">
                                                <span class="rating-badge"><?php echo htmlspecialchars($review['rating']); ?></span>
                                                <span><?php echo (int)$review['rating'] === 1 ? 'star' : 'stars'; ?></span>
                                            </div>
                                            <div class="meta-item">
                                                <span class="reviewer-name"><?php echo htmlspecialchars($review['reviewer_name'] ?? 'Anonymous'); ?></span>
                                            </div>
                                            <?php if ($review['verified_purchase']): ?>
                                                <span class="verified-badge">Verified purchase</span>
                                            <?php endif; ?>
                                        </div>
                                    </div>
                                    <div class="review-date">
                                        <?php echo date('M d, Y', strtotime($review['created_at'])); ?>
                                    </div>
                                </div>

                                <?php if ($review['content']): ?>
                                    <div class="review-content"><?php echo nl2br(htmlspecialchars($review['content'])); ?></div>
                                <?php endif; ?>

                                <?php if ($review['product_name']): ?>
                                    <div class="review-product">
                                        Product: <a href="<?php echo SITE_PATH; ?>/admin/product_edit.php?id=<?php echo urlencode($review['product_id']); ?>"><?php echo htmlspecialchars($review['product_name']); ?></a>
                                    </div>
                                <?php endif; ?>

                                <div class="review-actions">
                                    <a href="<?php echo SITE_PATH; ?>/admin/review_edit.php?id=<?php echo urlencode($review['id']); ?>" class="btn">Edit</a>
                                    <form method="POST" style="display: inline;">
                                        <input type="hidden" name="action" value="delete">
                                        <input type="hidden" name="id" value="<?php echo htmlspecialchars($review['id']); ?>">
                                        <input type="hidden" name="csrf_token" value="<?php echo generateCsrfToken(); ?>">
                                        <button type="submit" class="btn btn-danger" onclick="return confirm('Delete this review?')">Delete</button>
                                    </form>
                                </div>
                            </div>
                        <?php endforeach; ?>
                    </div>
                <?php else: ?>
                    <div class="empty-state">
                        <p>No reviews yet.</p>
                        <a href="<?php echo SITE_PATH; ?>/admin/review_edit.php" class="btn">Add the first review</a>
                    </div>
                <?php endif; ?>
            </div>
        </main>
    </div>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
</body>
</html>
