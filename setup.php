<?php
// Create the first administrator. Usage: php setup.php "Full Name" 12345678 "StrongPassword"
if (PHP_SAPI !== 'cli') { http_response_code(403); exit('CLI only'); }
if ($argc < 4) exit("Usage: php setup.php \"Full Name\" NATIONAL_ID PASSWORD\n");
define('EVX_LIB', true);
require __DIR__ . '/api/index.php';
$pdo = db();
$h = nidHash($argv[2]);
$pdo->prepare("INSERT INTO users(name,nid_hash,pw,role,created) VALUES(?,?,?,'admin',?) ON CONFLICT(nid_hash) DO UPDATE SET role='admin'")
    ->execute([$argv[1], $h, password_hash($argv[3], PASSWORD_DEFAULT), time()]);
echo "Admin ready. Log in at portal.html with that National ID and password.\n";
