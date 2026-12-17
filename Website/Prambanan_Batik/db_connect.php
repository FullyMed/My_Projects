<?php

require_once __DIR__ . '/config.php';

$pdo = null;

try {
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        DB_HOST,
        DB_PORT,
        DB_NAME
    );

    $pdo = new PDO(
        $dsn,
        DB_USER,
        DB_PASSWORD,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );

    // TIMESTAMP columns come back in the connection's time zone, and PHP reads them as
    // SITE_TIMEZONE. Without this, a database server on UTC makes every date 7 hours wrong.
    $pdo->exec("SET time_zone = '" . date('P') . "'");

    if (DEBUG_MODE) {
        error_log('Database connection successful');
    }
} catch (PDOException $e) {
    error_log('Database connection failed: ' . $e->getMessage());
    $pdo = null;
}

return $pdo;
