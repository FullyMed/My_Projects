<?php

// Creates an admin account from the command line, for the first admin of a new site:
//     php admin/create-admin.php you@example.com
// It asks for the password. Opened in a browser it does nothing.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

function stop($message) {
    fwrite(STDERR, $message . "\n");
    exit(1);
}

$email = trim($argv[1] ?? '');
if ($email === '') {
    stop('Add the email address: php admin/create-admin.php you@example.com');
}
if ($pdo === null) {
    stop('We can\'t reach the database. Check that MySQL is running and that the DB_* settings in .env are right.');
}

fwrite(STDOUT, 'Password for ' . $email . ' (8 characters or more, shown as you type): ');
$password = rtrim((string)fgets(STDIN), "\r\n");

$problem = createAdmin($pdo, $email, $password, $password);
if ($problem !== '') {
    stop($problem);
}
fwrite(STDOUT, 'Admin account created. Log in at ' . BASE_URL . "/admin/login.php\n");
