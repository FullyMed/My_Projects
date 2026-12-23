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
    // The SQL mode is MySQL 8's default. XAMPP's MariaDB is looser and silently cuts long values,
    // so without it the same mistake would pass here and fail on the live server.
    $pdo->exec("SET time_zone = '" . date('P') . "', sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");

    if (DEBUG_MODE) {
        error_log('Database connection successful');
    }
} catch (PDOException $e) {
    error_log('Database connection failed: ' . $e->getMessage());
    $pdo = null;
}

return $pdo;
