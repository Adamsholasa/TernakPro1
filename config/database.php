<?php
/**
 * Koneksi database PDO (MySQL / MariaDB) untuk TernakPOS.
 * Membaca kredensial dari config/config.local.php (tidak dilacak Git).
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

/**
 * Mengambil konfigurasi lokal aplikasi (cached per request).
 */
function ambil_konfigurasi(): array
{
    static $config = null;

    if ($config !== null) {
        return $config;
    }

    $localPath = __DIR__ . '/config.local.php';
    if (!is_file($localPath)) {
        throw new RuntimeException(
            'File config/config.local.php tidak ditemukan. Salin config/config.example.php menjadi config/config.local.php.'
        );
    }

    $loaded = require $localPath;
    if (!is_array($loaded)) {
        throw new RuntimeException('Format config/config.local.php tidak valid.');
    }

    $config = array_merge([
        'db_host'        => '127.0.0.1',
        'db_port'        => 3306,
        'db_name'        => 'ternak_pos',
        'db_user'        => 'root',
        'db_pass'        => '',
        'session_secure' => false,
        'timezone'       => 'Asia/Jakarta',
    ], $loaded);

    date_default_timezone_set((string) $config['timezone']);

    return $config;
}

/**
 * Mengembalikan instance PDO tunggal per request dengan pengaturan aman.
 */
function get_db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $cfg = ambil_konfigurasi();

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $cfg['db_host'],
        (int) $cfg['db_port'],
        $cfg['db_name']
    );

    $pdo = new PDO($dsn, (string) $cfg['db_user'], (string) $cfg['db_pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    return $pdo;
}
