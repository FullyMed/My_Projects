<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

// At most this many problems are listed after an import; the rest are counted.
define('IMPORT_MAX_LISTED', 100);

$error = '';

/**
 * A slug not used by any other product: the slugified name, or name-2, name-3, … on a clash
 * (two products with the same name would otherwise fail on the UNIQUE slug index).
 */
function uniqueProductSlug($pdo, $base) {
    $stmt = $pdo->prepare('SELECT 1 FROM products WHERE slug = ? LIMIT 1');
    $slug = $base;
    for ($i = 2; ; $i++) {
        $stmt->execute([$slug]);
        if (!$stmt->fetchColumn()) {
            return $slug;
        }
        $slug = $base . '-' . $i;
    }
}

/**
 * Open an uploaded CSV as clean UTF-8 text and return [handle, delimiter]. Excel's plain "CSV"
 * format isn't UTF-8 (accents would be refused or garbled), and on a computer set to Indonesian
 * it separates columns with semicolons.
 */
function openCsv($path) {
    $text = file_get_contents($path);
    if ($text === false) {
        return [false, ','];
    }
    if (strncmp($text, "\xFF\xFE", 2) === 0 || strncmp($text, "\xFE\xFF", 2) === 0) {
        $text = mb_convert_encoding($text, 'UTF-8', 'UTF-16'); // "Unicode Text"; the BOM says which order
    } elseif (!mb_check_encoding($text, 'UTF-8')) {
        $text = mb_convert_encoding($text, 'UTF-8', 'Windows-1252');
    }
    $text = preg_replace('/^\xEF\xBB\xBF/', '', $text);
    // Old Mac programs end lines with \r alone, which fgetcsv() reads as one long row.
    $text = str_replace(["\r\n", "\r"], "\n", $text);

    // The header row decides the separator: whichever one it uses most.
    $headerRow = strtok(ltrim($text), "\r\n") ?: '';
    $delimiter = ',';
    foreach ([';', "\t"] as $candidate) {
        if (substr_count($headerRow, $candidate) > substr_count($headerRow, $delimiter)) {
            $delimiter = $candidate;
        }
    }

    $handle = fopen('php://temp', 'r+');
    if ($handle) {
        fwrite($handle, $text);
        rewind($handle);
    }
    return [$handle, $delimiter];
}

/**
 * Import the open CSV row by row, each in its own transaction. Returns the report shown after the
 * import, or the message to show when the file can't be used at all.
 */
function importProducts($pdo, $handle, $delimiter) {
    $report = ['inserted' => 0, 'updated' => 0, 'failed' => 0, 'rows' => 0, 'errors' => [], 'notes' => []];

    $categories = $pdo->query('SELECT id, name, slug FROM categories')->fetchAll();
    $findProduct = $pdo->prepare('SELECT id FROM products WHERE sku = ? LIMIT 1');
    $findImage = $pdo->prepare('SELECT 1 FROM product_images WHERE product_id = ? AND image_url = ? LIMIT 1');
    // A new photo goes last, like one added on the Photos page.
    $addImage = $pdo->prepare('
        INSERT INTO product_images (product_id, image_url, sort_order)
        SELECT ?, ?, COALESCE(MAX(sort_order), -1) + 1 FROM product_images WHERE product_id = ?
    ');

    $headers = null;
    $rowNum = 0;

    // Length 0 = no line-length limit, so long descriptions aren't split into bogus rows.
    // Escape '' = plain CSV quoting; PHP's default backslash escape makes a cell that ends
    // in \ swallow the rows after it.
    while (($row = fgetcsv($handle, 0, $delimiter, '"', '')) !== false) {
        $rowNum++;

        // Blank lines, and rows of empty cells that spreadsheets leave at the end.
        if (trim(implode('', $row)) === '') {
            continue;
        }

        if ($headers === null) {
            // Match headers case-insensitively.
            $headers = array_map(function ($h) {
                return strtolower(trim((string)$h));
            }, $row);
            $missing = array_diff(['sku', 'name', 'price'], $headers);
            if ($missing) {
                return 'The first row of the CSV is missing these columns: ' . implode(', ', $missing) . '.';
            }
            continue;
        }

        $report['rows']++;

        if (count($row) !== count($headers)) {
            $report['failed']++;
            $report['errors'][] = "Row $rowNum has " . count($row) . ' columns, but the header row has ' . count($headers) . '. Check for a ' . ([';' => 'semicolon', "\t" => 'tab'][$delimiter] ?? 'comma') . ' that isn\'t inside double quotes.';
            continue;
        }

        $data = array_map(function ($v) {
            // Our export puts a ' in front of cells that a spreadsheet would run as a formula.
            return preg_replace('/^\'(?=\'*[=+\-@])/', '', trim((string)$v));
        }, array_combine($headers, $row));

        $sku = $data['sku'];
        $name = $data['name'];
        $price = $data['price'];
        $description = $data['description'] ?? '';
        $label = "Row $rowNum (SKU " . truncate_text($sku, 40) . ')';

        $problem = '';
        if ($sku === '' || $name === '' || $price === '') {
            $label = "Row $rowNum";
            $problem = 'sku, name and price can\'t be empty.';
        } elseif (mb_strlen($sku, 'UTF-8') > 255) {
            $problem = 'the SKU is longer than 255 characters.';
        } elseif (mb_strlen($name, 'UTF-8') > 255) {
            $problem = 'the name is longer than 255 characters.';
        } elseif (!is_valid_price($price)) {
            // "350.000" would otherwise import as Rp 350.
            $problem = 'the price "' . truncate_text($price, 40) . '" isn\'t a plain number. Write it as digits only, like 350000.';
        }

        // category_id wins when a row has both; category is a name or slug.
        $categoryId = null;
        $wanted = ($data['category_id'] ?? '') !== '' ? $data['category_id'] : ($data['category'] ?? '');
        if ($problem === '' && $wanted !== '') {
            $byId = ($data['category_id'] ?? '') !== '';
            foreach ($categories as $category) {
                $match = $byId
                    ? (string)$category['id'] === $wanted
                    : mb_strtolower($category['name'], 'UTF-8') === mb_strtolower($wanted, 'UTF-8') || $category['slug'] === $wanted;
                if ($match) {
                    $categoryId = (int)$category['id'];
                    break;
                }
            }
            if ($categoryId === null) {
                $problem = 'there\'s no category ' . ($byId ? 'with ID' : 'called') . ' "' . truncate_text($wanted, 40) . '".';
            }
        }

        if ($problem !== '') {
            $report['failed']++;
            $report['errors'][] = "$label: $problem";
            continue;
        }

        // A bad link doesn't stop the row; we save the rest and say so.
        $imageUrl = $data['image_url'] ?? '';
        if ($imageUrl !== '' && !is_valid_image_url($imageUrl)) {
            $report['notes'][] = "$label: we left out the image_url. It must start with https:// and have 500 characters at most.";
            $imageUrl = '';
        }
        $links = [];
        foreach (['shopee_link' => 'buy_link_shopee', 'tokopedia_link' => 'buy_link_tokopedia', 'other_link' => 'buy_link_other'] as $cell => $column) {
            $link = $data[$cell] ?? '';
            if ($link === '') {
                continue;
            }
            if (!is_valid_buy_link($link) || mb_strlen($link, 'UTF-8') > 500) {
                $report['notes'][] = "$label: we left out the $cell. It must start with http:// or https:// and have 500 characters at most.";
                continue;
            }
            $links[$column] = $link;
        }

        // Empty cells aren't in here, so they never wipe what a product already has.
        $values = ['name' => $name, 'price_display' => $price] + $links;
        if ($description !== '') {
            $values['description'] = $description;
        }
        if ($categoryId !== null) {
            $values['category_id'] = $categoryId;
        }

        try {
            $pdo->beginTransaction();

            $findProduct->execute([$sku]);
            $productId = (int)$findProduct->fetchColumn();
            $isNew = $productId === 0;

            // The column names come from the lists above, never from the file.
            if ($isNew) {
                $baseSlug = slugify($name) !== '' ? slugify($name) : slugify($sku);
                // Leave room for a "-2", "-3" ... suffix inside the 255-character slug column.
                $baseSlug = rtrim(mb_substr($baseSlug !== '' ? $baseSlug : 'product', 0, 240, 'UTF-8'), '-');
                $values += ['sku' => $sku, 'slug' => uniqueProductSlug($pdo, $baseSlug)];
                $stmt = $pdo->prepare('INSERT INTO products (' . implode(', ', array_keys($values)) . ') VALUES (' . rtrim(str_repeat('?, ', count($values)), ', ') . ')');
                $stmt->execute(array_values($values));
                $productId = (int)$pdo->lastInsertId();
            } else {
                $stmt = $pdo->prepare('UPDATE products SET ' . implode(' = ?, ', array_keys($values)) . ' = ?, updated_at = NOW() WHERE id = ?');
                $stmt->execute(array_merge(array_values($values), [$productId]));
            }

            // Importing the same CSV again must not add the same photo twice.
            if ($imageUrl !== '') {
                $findImage->execute([$productId, $imageUrl]);
                if (!$findImage->fetchColumn()) {
                    $addImage->execute([$productId, $imageUrl, $productId]);
                }
            }

            $pdo->commit();
            $report[$isNew ? 'inserted' : 'updated']++;
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log("CSV import row $rowNum failed: " . $e->getMessage());
            $report['failed']++;
            $report['errors'][] = "$label: we couldn't save this row. Check its values.";
        }
    }

    if ($headers === null) {
        return 'That file is empty.';
    }
    return $report['rows'] === 0 ? 'The CSV has a header row but no products under it.' : $report;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $file = $_FILES['csv_file'] ?? null;

    if (!$_POST && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        // Over post_max_size, PHP drops the whole form, the CSRF token included.
        $error = 'That file is bigger than the server allows.';
    } elseif (!validateCsrfToken($_POST['csrf_token'] ?? '')) {
        $error = 'Your session expired. Reload the page and try again.';
    } elseif (!is_array($file) || is_array($file['error']) || $file['error'] === UPLOAD_ERR_NO_FILE) {
        $error = 'Choose a CSV file to upload.';
    } elseif ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
        $error = 'That file is bigger than the server allows.';
    } elseif ($file['error'] !== UPLOAD_ERR_OK) {
        $error = 'The upload didn\'t finish. Try again.';
    } elseif ($file['size'] === 0) {
        $error = 'That file is empty.';
    } elseif ($file['size'] > 5 * 1024 * 1024) {
        $error = 'That file is over 5 MB. Split it into smaller files.';
    } elseif (strtolower(pathinfo($file['name'], PATHINFO_EXTENSION)) !== 'csv') {
        $error = 'Upload a .csv file.';
    } else {
        list($handle, $delimiter) = openCsv($file['tmp_name']);
        if (!$handle) {
            $error = 'We couldn\'t read that file. Try uploading it again.';
        } else {
            set_time_limit(300);
            $report = importProducts($pdo, $handle, $delimiter);
            fclose($handle);

            if (is_string($report)) {
                $error = $report;
            } else {
                $report['more'] = max(0, count($report['errors']) - IMPORT_MAX_LISTED) + max(0, count($report['notes']) - IMPORT_MAX_LISTED);
                $report['errors'] = array_slice($report['errors'], 0, IMPORT_MAX_LISTED);
                $report['notes'] = array_slice($report['notes'], 0, IMPORT_MAX_LISTED);
                $_SESSION['import_report'] = $report;

                if ($report['inserted'] + $report['updated'] === 0) {
                    flash('error', 'We didn\'t import any rows. The list below says why.');
                } elseif ($report['failed'] > 0) {
                    flash('success', 'Import finished, but we skipped some rows. The list below says why.');
                } elseif ($report['notes']) {
                    flash('success', 'Import finished. We saved every row, but left out some links. The list below says which.');
                } else {
                    flash('success', 'Import finished. We saved every row.');
                }
                admin_redirect('import_products.php');
            }
        }
    }
}

// Left by the import that just ran; shown once.
$report = $_SESSION['import_report'] ?? null;
unset($_SESSION['import_report']);

$columns = [
    ['sku', true, 'Your product code. A row with a SKU that already exists updates that product.'],
    ['name', true, 'Product name.'],
    ['price', true, 'Price in rupiah, digits only: 350000, not 350.000 or Rp 350.000.'],
    ['description', false, 'Product description.'],
    ['category', false, 'The name of a category you already have.'],
    ['category_id', false, 'The category\'s number instead of its name. If a row has both, the number counts.'],
    ['image_url', false, 'A link to a photo. It must start with https://.'],
    ['shopee_link', false, 'The product\'s page on Shopee.'],
    ['tokopedia_link', false, 'The product\'s page on Tokopedia.'],
    ['other_link', false, 'The product\'s page on another store.'],
];
$categories = $pdo->query('SELECT id, name FROM categories ORDER BY name')->fetchAll();

admin_header('Import products', 'products.php', $error);
?>
                <div class="page-header">
                    <?php admin_back_link('products.php', 'Back to products'); ?>
                </div>

                <?php if ($report): ?>
                    <section class="section">
                        <h2>Import summary</h2>
                        <ul class="report-section">
                            <li class="report-card"><span class="report-number"><?php echo $report['inserted']; ?></span> <span class="report-label">Added</span></li>
                            <li class="report-card"><span class="report-number"><?php echo $report['updated']; ?></span> <span class="report-label">Updated</span></li>
                            <li class="report-card<?php echo $report['failed'] > 0 ? ' failed' : ''; ?>"><span class="report-number"><?php echo $report['failed']; ?></span> <span class="report-label">Skipped</span></li>
                        </ul>

                        <?php foreach (['errors' => 'Skipped rows', 'notes' => 'Links we left out'] as $key => $heading): ?>
                            <?php if ($report[$key]): ?>
                                <h3><?php echo $heading; ?></h3>
                                <ul class="errors-list" tabindex="0" aria-label="<?php echo $heading; ?>">
                                    <?php foreach ($report[$key] as $line): ?>
                                        <li><?php echo escape($line); ?></li>
                                    <?php endforeach; ?>
                                </ul>
                            <?php endif; ?>
                        <?php endforeach; ?>
                        <?php if ($report['more'] > 0): ?>
                            <p class="muted">And <?php echo $report['more']; ?> more. Fix these first, then import the file again.</p>
                        <?php endif; ?>
                    </section>
                <?php endif; ?>

                <section class="form-section">
                    <h2>Upload a CSV file</h2>
                    <form method="POST" enctype="multipart/form-data">
                        <input type="hidden" name="action" value="import">
                        <?php echo csrf_field(); ?>

                        <div class="form-group">
                            <div class="file-input-wrapper">
                                <input type="file" id="csv_file" name="csv_file" accept=".csv" required>
                                <label for="csv_file" class="file-input-label">
                                    <span class="file-input-icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4"/><path d="m7 8 5-5 5 5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
                                    <span>Drop a CSV file here or <strong>choose one</strong></span>
                                    <span class="file-name" id="file-name"></span>
                                </label>
                            </div>
                        </div>

                        <div class="button-group">
                            <button type="submit" class="btn">Import products</button>
                            <a href="products.php" class="btn btn-secondary">Cancel</a>
                        </div>
                    </form>
                </section>

                <section class="section">
                    <h2>What the file needs</h2>
                    <p>The first row names the columns, in any order. The easiest start is <a href="export_products.php" download>your current products as a CSV file</a>: change it in a spreadsheet, then upload it here.</p>
                    <div class="table-scroll" role="region" aria-label="Columns in the file" tabindex="0">
                        <table class="template-table">
                            <thead><tr><th scope="col">Column</th><th scope="col">What goes in it</th></tr></thead>
                            <tbody>
                                <?php foreach ($columns as $column): ?>
                                    <tr>
                                        <td class="nowrap"><strong><?php echo $column[0]; ?></strong><?php echo $column[1] ? ' <span class="required">(required)</span>' : ''; ?></td>
                                        <td><?php echo escape($column[2]); ?></td>
                                    </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    </div>
                    <?php if ($categories): ?>
                        <p class="muted">Your categories: <?php echo escape(implode(' · ', array_map(function ($c) { return $c['name'] . ' (' . $c['id'] . ')'; }, $categories))); ?></p>
                    <?php else: ?>
                        <p class="muted">You have no categories yet, so leave those two columns out.</p>
                    <?php endif; ?>

                    <h3>Example</h3>
                    <pre class="csv-example" tabindex="0">sku,name,price,description,category,image_url,shopee_link
PRMB-101,Sogan Parang Cloth,650000,"Parang motif, sogan brown",Traditional Patterns,https://example.com/parang.jpg,https://shopee.co.id/example
PRMB-102,Kawung Batik Shirt,275000,Cotton shirt with the kawung motif,Ready to Wear,,
PRMB-103,Indigo Table Runner,150000,,,,</pre>
                    <p>For a SKU you already have, empty cells leave the product as it is. Put double quotes around any value that contains a comma. Files saved from Excel work as they are, including ones that separate columns with semicolons.</p>
                </section>
<?php admin_footer(); ?>
