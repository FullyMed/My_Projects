<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

$error = '';
$edit = null;
if (isset($_GET['edit'])) {
    $stmt = $pdo->prepare('SELECT id, name, slug, description FROM categories WHERE id = ? LIMIT 1');
    $stmt->execute([get_query_param('edit', 0, FILTER_VALIDATE_INT) ?: 0]);
    $edit = $stmt->fetch() ?: null;
    if (!$edit) {
        flash('error', 'We couldn\'t find that category. It may already be deleted.');
        admin_redirect('categories.php');
    }
}

// Values shown in the form: the saved category, or what was just sent if saving failed.
$form = $edit ?: ['name' => '', 'slug' => '', 'description' => ''];

/** Whether another category already has this value ($column is 'name' or 'slug'). */
function category_value_taken($pdo, $column, $value, $own_id) {
    $stmt = $pdo->prepare("SELECT 1 FROM categories WHERE $column = ? AND id <> ? LIMIT 1");
    $stmt->execute([$value, $own_id]);
    return (bool)$stmt->fetchColumn();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = post_string('action');

    if (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } elseif ($action === 'delete') {
        try {
            $id = (int)post_string('id');
            // Products in this category are kept; the foreign key sets their category_id to NULL.
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM products WHERE category_id = ?');
            $stmt->execute([$id]);
            $orphaned = (int)$stmt->fetchColumn();

            $stmt = $pdo->prepare('DELETE FROM categories WHERE id = ?');
            $stmt->execute([$id]);
            if ($stmt->rowCount() > 0) {
                flash('success', 'Category deleted.' . ($orphaned > 0 ? ' ' . $orphaned . ($orphaned === 1 ? ' product now has' : ' products now have') . ' no category.' : ''));
            } else {
                flash('error', 'We couldn\'t find that category. It may already be deleted.');
            }
            admin_redirect('categories.php');
        } catch (Exception $e) {
            error_log('Failed to delete category: ' . $e->getMessage());
            $error = 'We couldn\'t delete the category. Try again.';
        }
    } elseif ($action === ($edit ? 'update' : 'create')) {
        $own_id = $edit ? (int)$edit['id'] : 0;
        $form = [
            'name' => post_string('name'),
            'slug' => post_string('slug'),
            'description' => post_string('description'),
        ];
        // Normalise the slug (lowercase, hyphens); if left blank, make it from the name.
        $slug = slugify($form['slug'] !== '' ? $form['slug'] : $form['name']);

        if ($form['name'] === '') {
            $error = 'Enter a name for the category.';
        } elseif ($slug === '') {
            $error = 'The slug needs at least one letter or number.';
        } elseif (mb_strlen($form['name'], 'UTF-8') > 255 || mb_strlen($slug, 'UTF-8') > 255) {
            $error = 'Keep the name and slug to 255 characters or fewer.';
        } elseif (strlen($form['description']) > 65535) {
            // A TEXT column holds 65,535 bytes.
            $error = 'That description is too long. Keep it to about 60,000 characters.';
        } elseif (category_value_taken($pdo, 'name', $form['name'], $own_id)) {
            $error = 'Another category already uses that name.';
        } elseif (category_value_taken($pdo, 'slug', $slug, $own_id)) {
            $error = 'Another category already uses the slug "' . $slug . '". Type a different one.';
        } else {
            $values = [$form['name'], $slug, $form['description'] !== '' ? $form['description'] : null];
            try {
                if ($edit) {
                    $stmt = $pdo->prepare('UPDATE categories SET name = ?, slug = ?, description = ?, updated_at = NOW() WHERE id = ?');
                    $stmt->execute(array_merge($values, [$own_id]));
                    flash('success', 'Category saved.');
                } else {
                    $stmt = $pdo->prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)');
                    $stmt->execute($values);
                    flash('success', 'Category created.');
                }
                admin_redirect('categories.php');
            } catch (Exception $e) {
                error_log('Failed to save category: ' . $e->getMessage());
                $error = 'We couldn\'t save the category. Try again.';
            }
        }
    } else {
        $error = 'Something went wrong. Reload the page and try again.';
    }
}

$categories = $pdo->query('
    SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) AS products
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id, c.name, c.slug, c.description
    ORDER BY c.name
')->fetchAll();

admin_header('Categories', 'categories.php', $error);
?>
                <section class="form-section">
                    <h2><?php echo $edit ? 'Edit category' : 'New category'; ?></h2>
                    <form method="POST" data-unsaved<?php echo $error !== '' ? ' data-failed' : ''; ?>>
                        <input type="hidden" name="action" value="<?php echo $edit ? 'update' : 'create'; ?>">
                        <?php echo csrf_field(); ?>

                        <div class="form-grid">
                            <div class="form-group">
                                <label for="name">Name <span class="required">(required)</span></label>
                                <input type="text" id="name" name="name" maxlength="255" value="<?php echo escape($form['name']); ?>" required>
                            </div>
                            <div class="form-group">
                                <label for="slug">Slug</label>
                                <input type="text" id="slug" name="slug" maxlength="255" value="<?php echo escape($form['slug']); ?>" aria-describedby="slug_hint">
                                <p class="hint" id="slug_hint">The end of the category's web address. Leave it blank and we'll make one from the name.</p>
                            </div>
                            <div class="form-group full">
                                <label for="description">Description</label>
                                <textarea id="description" name="description" rows="3" aria-describedby="description_hint"><?php echo escape($form['description']); ?></textarea>
                                <p class="hint" id="description_hint">Visitors see this under the category's name in the shop.</p>
                            </div>
                        </div>

                        <div class="button-group">
                            <button type="submit" class="btn"><?php echo $edit ? 'Save category' : 'Create category'; ?></button>
                            <?php if ($edit): ?><a href="categories.php" class="btn btn-secondary">Cancel</a><?php endif; ?>
                        </div>
                    </form>
                </section>

                <?php if ($categories): ?>
                <div class="table-section">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Name</th>
                                <th scope="col">Products</th>
                                <th scope="col">Description</th>
                                <th scope="col">Slug</th>
                                <th scope="col">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach ($categories as $category): ?>
                                <?php $id = (int)$category['id']; $count = (int)$category['products']; ?>
                                <tr>
                                    <td><?php echo escape($category['name']); ?></td>
                                    <td class="num"><?php if ($count > 0): ?><a href="products.php?category=<?php echo $id; ?>"><?php echo $count === 1 ? '1 product' : $count . ' products'; ?></a><?php else: ?><span class="muted">None</span><?php endif; ?></td>
                                    <td><?php echo escape(truncate_text($category['description'] ?? '', 60)); ?></td>
                                    <td><?php echo escape($category['slug']); ?></td>
                                    <td>
                                        <div class="action-buttons">
                                            <a href="categories.php?edit=<?php echo $id; ?>" class="btn">Edit<span class="visually-hidden"> <?php echo escape($category['name']); ?></span></a>
                                            <form method="POST" action="categories.php" data-confirm="Delete <?php echo escape($category['name']); ?>?<?php echo $count > 0 ? ' Its products stay in the shop, but they\'ll have no category.' : ''; ?>">
                                                <input type="hidden" name="action" value="delete">
                                                <input type="hidden" name="id" value="<?php echo $id; ?>">
                                                <?php echo csrf_field(); ?>
                                                <button type="submit" class="btn btn-danger">Delete<span class="visually-hidden"> <?php echo escape($category['name']); ?></span></button>
                                            </form>
                                        </div>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        </tbody>
                    </table>
                </div>
                <?php else: ?>
                <p class="muted">No categories yet. Create the first one above; every product needs one.</p>
                <?php endif; ?>
<?php admin_footer(); ?>
