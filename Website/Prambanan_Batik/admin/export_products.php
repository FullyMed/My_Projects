<?php

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();

// Every product as a CSV file that import_products.php reads back.
$products = $pdo->query('
    SELECT p.sku, p.name, p.price_display, p.description, c.name AS category,
           (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url,
           p.buy_link_shopee, p.buy_link_tokopedia, p.buy_link_other
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY p.id
')->fetchAll(PDO::FETCH_NUM);

header('Content-Type: text/csv; charset=UTF-8');
header('Content-Disposition: attachment; filename="prambanan-batik-products-' . date('Y-m-d') . '.csv"');

$out = fopen('php://output', 'w');
fwrite($out, "\xEF\xBB\xBF"); // tells Excel the file is UTF-8
fputcsv($out, ['sku', 'name', 'price', 'description', 'category', 'image_url', 'shopee_link', 'tokopedia_link', 'other_link'], ',', '"', '');
foreach ($products as $row) {
    $row[2] = (string)(0 + $row[2]); // 350000.00 as 350000
    fputcsv($out, array_map(function ($value) {
        $value = (string)$value;
        // A cell that starts like a formula would run in a spreadsheet. The ' in front stops
        // that, and the import takes it off again.
        return preg_match('/^\'*[=+\-@\t\r]/', $value) ? "'" . $value : $value;
    }, $row), ',', '"', '');
}
fclose($out);
