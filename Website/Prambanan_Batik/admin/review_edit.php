<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$error = '';
$review = null;

if (isset($_GET['id'])) {
    $stmt = $pdo->prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1');
    $stmt->execute([get_query_param('id', 0, FILTER_VALIDATE_INT) ?: 0]);
    $review = $stmt->fetch() ?: null;
    if (!$review) {
        flash('error', 'We couldn\'t find that review. It may already be deleted.');
        admin_redirect('reviews.php');
    }
}

// Values shown in the form: the saved review, or what was just sent if saving failed.
$saved_date = $review ? date('Y-m-d', strtotime($review['created_at'])) : '';
$form = $review ?: ['product_id' => get_query_param('product_id', 0, FILTER_VALIDATE_INT) ?: 0];
$form['review_date'] = $saved_date;

/** Whether $date is a real "2026-12-23" date, from 2000 up to today. */
function is_valid_review_date($date) {
    $parsed = DateTime::createFromFormat('!Y-m-d', $date);
    return $parsed && $parsed->format('Y-m-d') === $date && $date >= '2000-01-01' && $date <= date('Y-m-d');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $form = [
        'product_id'        => (int)post_string('product_id'),
        'rating'            => (int)post_string('rating'),
        'title'             => post_string('title'),
        'content'           => post_string('content'),
        'reviewer_name'     => post_string('reviewer_name'),
        'reviewer_email'    => post_string('reviewer_email'),
        'verified_purchase' => isset($_POST['verified_purchase']) ? 1 : 0,
        'review_date'       => post_string('review_date'),
    ];

    $productStmt = $pdo->prepare('SELECT 1 FROM products WHERE id = ? LIMIT 1');
    $productStmt->execute([$form['product_id']]);

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Send the form again.';
    } elseif (post_string('action') !== ($review ? 'update' : 'create')) {
        $error = 'Something went wrong. Reload the page and try again.';
    } elseif ($form['product_id'] < 1 || $form['rating'] < 1 || $form['rating'] > 5) {
        $error = 'Pick a product and a rating from 1 to 5.';
    } elseif (!$productStmt->fetchColumn()) {
        $error = 'That product no longer exists. Pick another one.';
    } elseif (mb_strlen($form['title'], 'UTF-8') > 255 || mb_strlen($form['reviewer_name'], 'UTF-8') > 255) {
        $error = 'Keep the title and the reviewer\'s name to 255 characters or fewer.';
    } elseif ($form['reviewer_email'] !== '' && (!is_valid_email($form['reviewer_email']) || strlen($form['reviewer_email']) > 255)) {
        $error = 'The reviewer\'s email address doesn\'t look right.';
    } elseif ($form['review_date'] !== '' && !is_valid_review_date($form['review_date'])) {
        $error = 'The date must be a real one, and not later than today.';
    } else {
        // A new date is saved as noon that day. The same date (or none) leaves the time alone.
        $created_at = $review ? $review['created_at'] : date('Y-m-d H:i:s');
        if ($form['review_date'] !== '' && $form['review_date'] !== substr($created_at, 0, 10)) {
            $created_at = $form['review_date'] === date('Y-m-d') ? date('Y-m-d H:i:s') : $form['review_date'] . ' 12:00:00';
        }
        $values = [
            $form['product_id'],
            $form['rating'],
            $form['title'] !== '' ? $form['title'] : null,
            $form['content'] !== '' ? $form['content'] : null,
            $form['reviewer_name'] !== '' ? $form['reviewer_name'] : null,
            $form['reviewer_email'] !== '' ? $form['reviewer_email'] : null,
            $form['verified_purchase'],
            $created_at,
        ];

        try {
            $pdo->beginTransaction();
            if ($review) {
                $stmt = $pdo->prepare('UPDATE reviews SET product_id = ?, rating = ?, title = ?, content = ?, reviewer_name = ?, reviewer_email = ?, verified_purchase = ?, created_at = ?, updated_at = NOW() WHERE id = ?');
                $stmt->execute(array_merge($values, [(int)$review['id']]));
                // If the review moved to a different product, the old product's rating changes too.
                if ((int)$review['product_id'] !== $form['product_id']) {
                    recalculateProductRating($pdo, (int)$review['product_id']);
                }
            } else {
                $stmt = $pdo->prepare('INSERT INTO reviews (product_id, rating, title, content, reviewer_name, reviewer_email, verified_purchase, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
                $stmt->execute($values);
            }
            recalculateProductRating($pdo, $form['product_id']);
            $pdo->commit();
            flash('success', $review ? 'Review saved.' : 'Review added.');
            admin_redirect($review ? 'review_edit.php?id=' . (int)$review['id'] : 'reviews.php');
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('Failed to save review: ' . $e->getMessage());
            $error = 'We couldn\'t save the review. Try again.';
        }
    }
}

$products = $pdo->query('SELECT id, name FROM products ORDER BY name')->fetchAll();
$rating_labels = [5 => '5 - Excellent', 4 => '4 - Good', 3 => '3 - Average', 2 => '2 - Poor', 1 => '1 - Terrible'];

admin_header($review ? 'Edit review' : 'Add review', 'reviews.php', $error);
?>
                <div class="page-header">
                    <?php admin_back_link('reviews.php', 'Back to reviews'); ?>
                </div>

                <div class="form-section">
                    <form method="POST" data-unsaved<?php echo $error !== '' ? ' data-failed' : ''; ?>>
                        <input type="hidden" name="action" value="<?php echo $review ? 'update' : 'create'; ?>">
                        <?php echo csrf_field(); ?>

                        <div class="form-grid">
                            <div class="form-group">
                                <label for="product_id">Product <span class="required">(required)</span></label>
                                <select id="product_id" name="product_id" required>
                                    <option value="">Choose a product</option>
                                    <?php foreach ($products as $product): ?>
                                        <option value="<?php echo (int)$product['id']; ?>"<?php echo (int)$form['product_id'] === (int)$product['id'] ? ' selected' : ''; ?>><?php echo escape($product['name']); ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>

                            <div class="form-group">
                                <label for="rating">Rating <span class="required">(required)</span></label>
                                <select id="rating" name="rating" required>
                                    <option value="">Choose a rating</option>
                                    <?php foreach ($rating_labels as $value => $label): ?>
                                        <option value="<?php echo $value; ?>"<?php echo (int)($form['rating'] ?? 0) === $value ? ' selected' : ''; ?>><?php echo $label; ?></option>
                                    <?php endforeach; ?>
                                </select>
                            </div>

                            <div class="form-group">
                                <label for="reviewer_name">Reviewer's name</label>
                                <input type="text" id="reviewer_name" name="reviewer_name" maxlength="255" value="<?php echo escape($form['reviewer_name'] ?? ''); ?>" aria-describedby="reviewer_name_hint">
                                <p class="hint" id="reviewer_name_hint">Left blank, the shop shows "Anonymous".</p>
                            </div>

                            <div class="form-group">
                                <label for="reviewer_email">Reviewer's email</label>
                                <input type="email" id="reviewer_email" name="reviewer_email" maxlength="255" value="<?php echo escape($form['reviewer_email'] ?? ''); ?>" autocomplete="off" aria-describedby="reviewer_email_hint">
                                <p class="hint" id="reviewer_email_hint">For your records. The shop never shows it.</p>
                            </div>

                            <div class="form-group">
                                <label for="review_date">Date of the review</label>
                                <input type="date" id="review_date" name="review_date" min="2000-01-01" max="<?php echo date('Y-m-d'); ?>" value="<?php echo escape($form['review_date']); ?>" aria-describedby="review_date_hint">
                                <p class="hint" id="review_date_hint"><?php echo $review ? 'When the customer wrote it.' : 'When the customer wrote it. Left blank, we use today.'; ?></p>
                            </div>

                            <div class="form-group full">
                                <label for="title">Title</label>
                                <input type="text" id="title" name="title" maxlength="255" value="<?php echo escape($form['title'] ?? ''); ?>">
                            </div>

                            <div class="form-group full">
                                <label for="content">Review text</label>
                                <textarea id="content" name="content" rows="6"><?php echo escape($form['content'] ?? ''); ?></textarea>
                            </div>

                            <div class="form-group full checkbox-group">
                                <input type="checkbox" id="verified_purchase" name="verified_purchase"<?php echo !empty($form['verified_purchase']) ? ' checked' : ''; ?>>
                                <label for="verified_purchase">Verified purchase</label>
                            </div>
                        </div>

                        <div class="button-group">
                            <button type="submit" class="btn"><?php echo $review ? 'Save review' : 'Add review'; ?></button>
                            <a href="reviews.php" class="btn btn-secondary">Cancel</a>
                        </div>
                    </form>
                </div>
<?php admin_footer(); ?>
