<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

// Same order as the tiles on the page.
$stats = $pdo->query('
    SELECT (SELECT COUNT(*) FROM products) AS products,
           (SELECT COUNT(*) FROM categories) AS categories,
           (SELECT COUNT(*) FROM reviews) AS reviews,
           (SELECT COUNT(*) FROM outbound_clicks) AS clicks,
           (SELECT COUNT(*) FROM outbound_clicks WHERE created_at > NOW() - INTERVAL 30 DAY) AS clicks_month
')->fetch();

// What still stops a product from selling. Each line links to the matching list.
$missing = $pdo->query('
    SELECT COALESCE(SUM(NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)), 0) AS photo,
           COALESCE(SUM(COALESCE(p.buy_link_shopee, \'\') = \'\' AND COALESCE(p.buy_link_tokopedia, \'\') = \'\' AND COALESCE(p.buy_link_other, \'\') = \'\'), 0) AS link,
           COALESCE(SUM(p.category_id IS NULL), 0) AS category
    FROM products p
')->fetch();
$missing_labels = ['photo' => 'no photo', 'link' => 'no buy link', 'category' => 'no category'];

$most_clicked = $pdo->query('
    SELECT p.id, p.name, COUNT(*) AS clicks
    FROM outbound_clicks c
    JOIN products p ON p.id = c.product_id
    WHERE c.created_at > NOW() - INTERVAL 30 DAY
    GROUP BY p.id, p.name
    ORDER BY clicks DESC, p.name
    LIMIT 5
')->fetchAll();

$recent_reviews = $pdo->query('
    SELECT r.id, r.reviewer_name, r.rating, r.created_at, p.name AS product_name, p.id AS product_id
    FROM reviews r
    JOIN products p ON r.product_id = p.id
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT 5
')->fetchAll();

admin_header('Dashboard', 'index.php');
?>
                <ul class="stats-grid">
                    <li class="stat-card">
                        <a href="products.php"><span class="stat-number"><?php echo number_format($stats['products'], 0, ',', '.'); ?></span> Products</a>
                    </li>
                    <li class="stat-card">
                        <a href="categories.php"><span class="stat-number"><?php echo number_format($stats['categories'], 0, ',', '.'); ?></span> Categories</a>
                    </li>
                    <li class="stat-card">
                        <a href="reviews.php"><span class="stat-number"><?php echo number_format($stats['reviews'], 0, ',', '.'); ?></span> Reviews</a>
                    </li>
                    <li class="stat-card">
                        <span class="stat-number"><?php echo number_format($stats['clicks_month'], 0, ',', '.'); ?></span> Buy-button clicks in the last 30 days
                        <span class="muted"><?php echo number_format($stats['clicks'], 0, ',', '.'); ?> in total</span>
                    </li>
                </ul>

                <div class="button-group dashboard-actions">
                    <a href="product_edit.php" class="btn">Create product</a>
                    <a href="review_edit.php" class="btn btn-secondary">Add review</a>
                    <a href="import_products.php" class="btn btn-secondary">Import CSV</a>
                </div>

                <section class="section">
                    <h2>Needs attention</h2>
                    <?php if ((int)$stats['products'] === 0): ?>
                        <p class="muted">There are no products yet. Create one, or import a CSV file.</p>
                    <?php elseif (!array_filter(array_map('intval', $missing))): ?>
                        <p class="muted">Nothing. Every product has a photo, a buy link and a category.</p>
                    <?php else: ?>
                        <ul class="todo-list">
                            <?php foreach ($missing_labels as $key => $label): ?>
                                <?php $count = (int)$missing[$key]; ?>
                                <?php if ($count > 0): ?>
                                    <li><a href="products.php?missing=<?php echo $key; ?>"><?php echo $count === 1 ? '1 product has ' : $count . ' products have '; ?><?php echo $label; ?></a></li>
                                <?php endif; ?>
                            <?php endforeach; ?>
                        </ul>
                    <?php endif; ?>
                </section>

                <section class="table-section">
                    <h2>Most clicked in the last 30 days</h2>
                    <?php if ($most_clicked): ?>
                        <table>
                            <thead><tr><th scope="col">Product</th><th scope="col">Clicks to a store</th></tr></thead>
                            <tbody>
                                <?php foreach ($most_clicked as $row): ?>
                                    <tr>
                                        <td><a href="product_edit.php?id=<?php echo (int)$row['id']; ?>"><?php echo escape($row['name']); ?></a></td>
                                        <td class="num"><?php echo number_format($row['clicks'], 0, ',', '.'); ?></td>
                                    </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    <?php else: ?>
                        <p class="muted table-empty">No clicks yet. A click counts when a visitor presses a buy button.</p>
                    <?php endif; ?>
                </section>

                <section class="table-section">
                    <h2>Newest reviews</h2>
                    <?php if ($recent_reviews): ?>
                        <table>
                            <thead><tr><th scope="col">Reviewer</th><th scope="col">Rating</th><th scope="col">Product</th><th scope="col">Date</th></tr></thead>
                            <tbody>
                                <?php foreach ($recent_reviews as $row): ?>
                                    <tr>
                                        <td><a href="review_edit.php?id=<?php echo (int)$row['id']; ?>"><?php echo escape($row['reviewer_name'] ?: 'Anonymous'); ?></a></td>
                                        <td><span class="rating-badge"><?php echo (int)$row['rating']; ?></span> <span class="muted">out of 5</span></td>
                                        <td><a href="product_edit.php?id=<?php echo (int)$row['product_id']; ?>"><?php echo escape($row['product_name']); ?></a></td>
                                        <td class="nowrap"><?php echo admin_date($row['created_at']); ?></td>
                                    </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    <?php else: ?>
                        <p class="muted table-empty">No reviews yet.</p>
                    <?php endif; ?>
                </section>
<?php admin_footer(); ?>
