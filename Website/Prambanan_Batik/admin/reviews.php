<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$product_id = get_query_param('product', 0, FILTER_VALIDATE_INT) ?: 0;
$rating = get_query_param('rating', 0, FILTER_VALIDATE_INT) ?: 0;
$rating = $rating >= 1 && $rating <= 5 ? $rating : 0;
$filters = ['product' => $product_id, 'rating' => $rating];
$page = get_query_param('page', 1, FILTER_VALIDATE_INT) ?: 1;

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post_string('action') === 'delete') {
    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } else {
        $id = (int)post_string('id');
        try {
            // Together, so a failure can't leave the product's rating out of step.
            $pdo->beginTransaction();
            $stmt = $pdo->prepare('SELECT product_id FROM reviews WHERE id = ? LIMIT 1');
            $stmt->execute([$id]);
            $reviewed_product = $stmt->fetchColumn();
            if ($reviewed_product !== false) {
                $pdo->prepare('DELETE FROM reviews WHERE id = ?')->execute([$id]);
                recalculateProductRating($pdo, $reviewed_product);
                flash('success', 'Review deleted.');
            } else {
                flash('error', 'We couldn\'t find that review. It may already be deleted.');
            }
            $pdo->commit();
            admin_redirect(admin_query('reviews.php', $filters + ['page' => $page > 1 ? $page : null]));
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            take_flash();
            error_log('Failed to delete review: ' . $e->getMessage());
            $error = 'We couldn\'t delete the review. Try again.';
        }
    }
}

$where = '1=1';
$params = [];
if ($product_id > 0) {
    $where .= ' AND r.product_id = ?';
    $params[] = $product_id;
}
if ($rating > 0) {
    $where .= ' AND r.rating = ?';
    $params[] = $rating;
}

$stmt = $pdo->prepare("SELECT COUNT(*) FROM reviews r WHERE $where");
$stmt->execute($params);
$pagination = get_pagination($page, (int)$stmt->fetchColumn(), ADMIN_REVIEWS_PER_PAGE);

$reviews = fetch_page($pdo, "
    SELECT r.id, r.title, r.content, r.rating, r.reviewer_name, r.verified_purchase, r.created_at, p.id AS product_id, p.name AS product_name
    FROM reviews r
    JOIN products p ON r.product_id = p.id
    WHERE $where
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT ? OFFSET ?
", $params, ADMIN_REVIEWS_PER_PAGE, $pagination['offset']);

$products = $pdo->query('SELECT id, name FROM products ORDER BY name')->fetchAll();
$filtered = $product_id > 0 || $rating > 0;
$add_url = 'review_edit.php' . ($product_id > 0 ? '?product_id=' . $product_id : '');

admin_header('Reviews', 'reviews.php', $error);
?>
                <div class="page-header">
                    <p class="muted"><?php echo review_count_label($pagination['total_items']); ?><?php echo $filtered ? ' found' : ''; ?></p>
                    <div class="page-header-actions">
                        <a href="<?php echo $add_url; ?>" class="btn">Add review</a>
                    </div>
                </div>

                <form method="GET" class="list-filters" aria-label="Reviews">
                    <div class="form-group">
                        <label for="product">Product</label>
                        <select id="product" name="product">
                            <option value="">All products</option>
                            <?php foreach ($products as $product): ?>
                                <option value="<?php echo (int)$product['id']; ?>"<?php echo (int)$product['id'] === $product_id ? ' selected' : ''; ?>><?php echo escape($product['name']); ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="rating">Rating</label>
                        <select id="rating" name="rating">
                            <option value="">Any rating</option>
                            <?php for ($stars = 5; $stars >= 1; $stars--): ?>
                                <option value="<?php echo $stars; ?>"<?php echo $stars === $rating ? ' selected' : ''; ?>><?php echo $stars === 1 ? '1 star' : $stars . ' stars'; ?></option>
                            <?php endfor; ?>
                        </select>
                    </div>
                    <div class="list-filters-actions">
                        <button type="submit" class="btn btn-secondary">Show</button>
                        <?php if ($filtered): ?><a href="reviews.php" class="back-link">Clear</a><?php endif; ?>
                    </div>
                </form>

                <?php if ($reviews): ?>
                    <ul class="reviews-list">
                        <?php foreach ($reviews as $review): ?>
                            <?php $id = (int)$review['id']; $name = $review['reviewer_name'] ?: 'Anonymous'; ?>
                            <li class="review-card">
                                <div class="review-header">
                                    <div class="review-meta">
                                        <span class="meta-item"><span class="rating-badge"><?php echo (int)$review['rating']; ?></span> <?php echo (int)$review['rating'] === 1 ? 'star' : 'stars'; ?></span>
                                        <span class="reviewer-name"><?php echo escape($name); ?></span>
                                        <?php if ($review['verified_purchase']): ?><span class="verified-badge">Verified purchase</span><?php endif; ?>
                                    </div>
                                    <span class="review-date"><?php echo admin_date($review['created_at']); ?></span>
                                </div>

                                <?php if ($review['title']): ?><h2 class="review-title"><?php echo escape($review['title']); ?></h2><?php endif; ?>
                                <?php if ($review['content']): ?><p class="review-content"><?php echo nl2br(escape($review['content'])); ?></p><?php endif; ?>
                                <p class="review-product">Product: <a href="product_edit.php?id=<?php echo (int)$review['product_id']; ?>"><?php echo escape($review['product_name']); ?></a></p>

                                <div class="review-actions">
                                    <a href="review_edit.php?id=<?php echo $id; ?>" class="btn">Edit<span class="visually-hidden"> the review by <?php echo escape($name); ?></span></a>
                                    <form method="POST" data-confirm="Delete the review by <?php echo escape($name); ?>? The product's rating changes too.">
                                        <input type="hidden" name="action" value="delete">
                                        <input type="hidden" name="id" value="<?php echo $id; ?>">
                                        <?php echo csrf_field(); ?>
                                        <button type="submit" class="btn btn-danger">Delete<span class="visually-hidden"> the review by <?php echo escape($name); ?></span></button>
                                    </form>
                                </div>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                    <?php admin_pagination('reviews.php', $pagination, $filters); ?>
                <?php elseif ($filtered): ?>
                    <div class="empty-state">
                        <p>No reviews match these filters.</p>
                        <a href="reviews.php" class="btn">Show all reviews</a>
                    </div>
                <?php else: ?>
                    <div class="empty-state">
                        <p>No reviews yet.</p>
                        <a href="review_edit.php" class="btn">Add the first review</a>
                    </div>
                <?php endif; ?>
<?php admin_footer(); ?>
