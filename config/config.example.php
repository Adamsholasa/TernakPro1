<?php
/**
 * Contoh konfigurasi lokal aplikasi TernakPOS.
 *
 * CARA PAKAI:
 * 1. Salin file ini menjadi: config/config.local.php
 * 2. Sesuaikan host, nama database, username, dan password MySQL lokal Anda.
 * 3. JANGAN pernah meng-commit config/config.local.php ke repositori Git.
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

return [
    'db_host' => '127.0.0.1',
    'db_port' => 3306,
    'db_name' => 'ternak_pos',
    'db_user' => 'root',
    'db_pass' => '',

    // Set true hanya jika aplikasi sudah berjalan di HTTPS
    'session_secure' => false,

    // Zona waktu aplikasi (WIB)
    'timezone' => 'Asia/Jakarta',
];
