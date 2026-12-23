<?php

// The buy buttons link here: log the click, then send the visitor on to the store.

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/functions.php';

// Each click has to reach us to be counted, and this address should never be in search results.
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$product_id = get_query_param('id', 0, FILTER_VALIDATE_INT);
$platform = get_string('platform');

if (!$product_id) {
    header('Location: ' . BASE_URL . '/products.php');
    exit;
}

/**
 * Whether this request is a person clicking. Link previews, crawlers and browsers that load a
 * page ahead of time still get sent on, but they aren't counted.
 */
function is_real_click() {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        return false;
    }
    $purpose = ($_SERVER['HTTP_SEC_PURPOSE'] ?? '') . ($_SERVER['HTTP_PURPOSE'] ?? '') . ($_SERVER['HTTP_X_MOZ'] ?? '');
    if (stripos($purpose, 'prefetch') !== false) {
        return false;
    }
    $agent = $_SERVER['HTTP_USER_AGENT'] ?? '';
    return $agent !== '' && !preg_match('/bot\b|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|curl\/|wget|python-|monitor/i', $agent);
}

$db = null;
$buy_url = null;

try {
    $db = require __DIR__ . '/db_connect.php';

    if ($db === null) {
        header('Location: ' . BASE_URL . '/product.php?id=' . $product_id);
        exit;
    }

    $stmt = $db->prepare('SELECT buy_link_shopee AS shopee, buy_link_tokopedia AS tokopedia, buy_link_other AS other FROM products WHERE id = ? LIMIT 1');
    $stmt->execute([$product_id]);
    $links = array_filter($stmt->fetch() ?: []);

    if ($links) {
        // An old link to a store the product has since left goes to one it still has.
        if (!isset($links[$platform])) {
            $platform = (string)key($links);
        }
        $buy_url = $links[$platform];

        if (is_real_click()) {
            try {
                // Trim to the column sizes (user_ip VARCHAR(45), referrer VARCHAR(500)) so an
                // unusually long header can't make MySQL reject the log insert.
                $user_ip = substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 45);
                // mb_scrub() replaces broken UTF-8 bytes, which MySQL would refuse too.
                $user_agent = mb_substr(mb_scrub($_SERVER['HTTP_USER_AGENT'] ?? '', 'UTF-8'), 0, 1000, 'UTF-8');
                $referrer = mb_substr(mb_scrub($_SERVER['HTTP_REFERER'] ?? '', 'UTF-8'), 0, 500, 'UTF-8');

                // A double click opens the store twice but counts once.
                $log_stmt = $db->prepare('
                    INSERT INTO outbound_clicks (product_id, platform, user_ip, user_agent, referrer, created_at)
                    SELECT ?, ?, ?, ?, ?, NOW() FROM DUAL
                    WHERE NOT EXISTS (
                        SELECT 1 FROM outbound_clicks
                        WHERE product_id = ? AND platform = ? AND user_ip = ? AND created_at > NOW() - INTERVAL 5 SECOND
                    )
                ');
                $log_stmt->execute([$product_id, $platform, $user_ip, $user_agent, $referrer, $product_id, $platform, $user_ip]);
            } catch (Exception $e) {
                error_log('Failed to log click: ' . $e->getMessage());
            }
        }
    }
} catch (Exception $e) {
    error_log('Failed to fetch product URL: ' . $e->getMessage());
}

if ($buy_url && preg_match('/^https?:\/\//i', $buy_url)) {
    header('Location: ' . $buy_url);
} else {
    header('Location: ' . BASE_URL . '/product.php?id=' . $product_id);
}
exit;
