<?php
/**
 * Helper autentikasi, sesi PHP, hak akses berbasis peran, proteksi CSRF,
 * dan pembatasan percobaan login (rate limiting tanpa tabel tambahan).
 *
 * ============================================================================
 * MATRIKS HAK AKSES PERAN TERNAKPOS (ACUAN SELURUH ENDPOINT API)
 * ============================================================================
 * 1. peran = 'pemilik'
 *    - Boleh  : kelola pengguna (CRUD & aktif/nonaktif akun), kelola pengaturan
 *               sistem (ambang stok menipis & info usaha), lihat dashboard,
 *               pantau stok ternak & kartu mutasi (baca saja), lihat & cetak/
 *               export seluruh laporan (stok, pembelian, penjualan,
 *               pengeluaran, dan keuangan/arus kas), serta lihat daftar pengeluaran.
 *    - Dilarang: menginput/mengubah master operasional, mengubah data stok,
 *                menginput transaksi pembelian, menginput/mengubah/membatalkan
 *                transaksi penjualan/pembayaran, atau mengubah data pengeluaran.
 *
 * 2. peran = 'admin_kasir'
 *    - Boleh  : kelola master data operasional (ras_lembu, kandang, pemasok,
 *               pelanggan), kelola stok ternak (update bobot berkala, pindah
 *               kandang, ubah status karantina), input transaksi pembelian &
 *               cetak nota, input transaksi penjualan/booking/pelunasan/
 *               konfirmasi ambil/pembatalan & cetak faktur/kwitansi/surat jalan,
 *               catat/ubah/batalkan pengeluaran operasional, serta lihat
 *               ringkasan dashboard operasional.
 *    - Dilarang: mengelola data pengguna (pengguna), mengubah pengaturan
 *                sistem global (pengaturan), atau mengakses laporan pemilik.
 * ============================================================================
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

const LOGIN_MAX_PERCOBAAN_AKUN = 5;    // Maksimal salah password per IP + username
const LOGIN_MAX_PERCOBAAN_IP   = 20;   // Batas pengaman per IP untuk berbagai username
const LOGIN_JENDELA_DETIK      = 900;  // Jendela perhitungan percobaan (15 menit)
const LOGIN_KUNCI_DETIK        = 300;  // Lama waktu tunggu setelah terkunci (5 menit)

/**
 * Memulai sesi PHP dengan cookie HttpOnly dan SameSite=Lax.
 */
function mulai_sesi(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $cfg = ambil_konfigurasi();
    $isHttps = !empty($cfg['session_secure'])
        || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443);

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');

    session_name('TERNAKPOS_SESSID');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_start();
}

/**
 * Menyimpan data login ke sesi baru (session_regenerate_id mencegah session fixation).
 */
function buat_sesi_login(array $user): string
{
    mulai_sesi();
    session_regenerate_id(true);

    $csrfToken = bin2hex(random_bytes(32));

    $_SESSION['user_id']      = (int) $user['id'];
    $_SESSION['username']     = (string) $user['username'];
    $_SESSION['nama_lengkap'] = (string) $user['nama_lengkap'];
    $_SESSION['peran']        = (string) $user['peran'];
    $_SESSION['csrf_token']   = $csrfToken;
    $_SESSION['login_at']     = time();

    return $csrfToken;
}

/**
 * Menghapus sesi login dan cookie sesi secara tuntas.
 */
function hapus_sesi_login(): void
{
    mulai_sesi();

    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => $params['path'] ?: '/',
            'domain'   => $params['domain'] ?: '',
            'secure'   => (bool) $params['secure'],
            'httponly' => (bool) $params['httponly'],
            'samesite' => $params['samesite'] ?: 'Lax',
        ]);
    }

    session_destroy();
}

/**
 * Mengambil atau membuat token CSRF milik sesi aktif.
 */
function ambil_token_csrf(): string
{
    mulai_sesi();
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * Membaca header X-CSRF-Token dari permintaan klien.
 */
function ambil_header_csrf(): string
{
    if (!empty($_SERVER['HTTP_X_CSRF_TOKEN'])) {
        return trim((string) $_SERVER['HTTP_X_CSRF_TOKEN']);
    }

    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $nama => $nilai) {
            if (strcasecmp((string) $nama, 'X-CSRF-Token') === 0) {
                return trim((string) $nilai);
            }
        }
    }

    return '';
}

/**
 * Memverifikasi token CSRF pada setiap permintaan yang mengubah data.
 */
function wajib_csrf(): void
{
    mulai_sesi();

    $tokenSesi  = $_SESSION['csrf_token'] ?? '';
    $tokenKlien = ambil_header_csrf();

    if ($tokenSesi === '' || $tokenKlien === '' || !hash_equals($tokenSesi, $tokenKlien)) {
        json_error('Token keamanan tidak valid atau sesi kedaluwarsa. Muat ulang halaman lalu coba lagi.', 403);
    }
}

/**
 * Memastikan pengguna sudah login dan akunnya masih aktif di database.
 * Untuk metode yang mengubah data (POST/PUT/PATCH/DELETE), token CSRF ikut diverifikasi.
 */
function wajib_login(bool $cekCsrfOtomatis = true): array
{
    mulai_sesi();

    if (empty($_SESSION['user_id'])) {
        json_error('Silakan masuk terlebih dahulu untuk mengakses layanan ini.', 401);
    }

    $pdo = get_db();
    $stmt = $pdo->prepare(
        'SELECT id, username, nama_lengkap, peran, status_aktif
         FROM pengguna
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->execute([':id' => (int) $_SESSION['user_id']]);
    $user = $stmt->fetch();

    // Jika akun dihapus atau dinonaktifkan oleh Pemilik, akhiri sesi segera
    if (!$user || (int) $user['status_aktif'] !== 1) {
        hapus_sesi_login();
        json_error('Sesi tidak valid atau akun Anda telah dinonaktifkan.', 401);
    }

    // Sinkronkan perubahan nama/peran terbaru ke sesi
    $_SESSION['username']     = (string) $user['username'];
    $_SESSION['nama_lengkap'] = (string) $user['nama_lengkap'];
    $_SESSION['peran']        = (string) $user['peran'];

    $metode = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($cekCsrfOtomatis && in_array($metode, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        wajib_csrf();
    }

    return [
        'id'           => (int) $user['id'],
        'username'     => (string) $user['username'],
        'nama_lengkap' => (string) $user['nama_lengkap'],
        'peran'        => (string) $user['peran'],
        'csrf_token'   => ambil_token_csrf(),
    ];
}

/**
 * Memastikan pengguna sudah login DAN memiliki salah satu peran yang diizinkan.
 */
function wajib_peran(array $peranDiizinkan, bool $cekCsrfOtomatis = true): array
{
    $user = wajib_login($cekCsrfOtomatis);

    if (!in_array($user['peran'], $peranDiizinkan, true)) {
        json_error('Anda tidak memiliki hak akses untuk melakukan tindakan ini.', 403);
    }

    return $user;
}

// ============================================================================
// PEMBATASAN PERCOBAAN LOGIN (RATE LIMITING BERBASIS FILE TEMP + FLOCK)
// Tanpa tabel baru, tetap efektif meski cookie sesi dihapus oleh klien.
// ============================================================================

function direktori_rate_limit(): string
{
    $dir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'ternakpos_login_rl';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    return $dir;
}

function ip_klien(): string
{
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
}

function jalur_file_rl(string $kunci): string
{
    return direktori_rate_limit() . DIRECTORY_SEPARATOR . hash('sha256', $kunci) . '.json';
}

function baca_dan_ubah_rl(string $kunci, callable $mutator)
{
    $path = jalur_file_rl($kunci);
    $fp = @fopen($path, 'c+');
    if ($fp === false) {
        return $mutator(['attempts' => [], 'locked_until' => 0]);
    }

    try {
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $state = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
        if (!is_array($state)) {
            $state = ['attempts' => [], 'locked_until' => 0];
        }

        $result = $mutator($state);

        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($state));
        fflush($fp);
        return $result;
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

/**
 * Memeriksa apakah percobaan login untuk IP + username sedang dikunci.
 * Mengembalikan sisa detik tunggu jika terkunci, atau null jika diizinkan.
 */
function cek_batas_login(string $username): ?int
{
    $now = time();
    $ip  = ip_klien();
    $kunciDaftar = [
        'akun|' . $ip . '|' . strtolower(trim($username)),
        'ip|' . $ip,
    ];

    $sisaTerlama = 0;
    foreach ($kunciDaftar as $kunci) {
        $sisa = baca_dan_ubah_rl($kunci, static function (array &$state) use ($now): int {
            $lockedUntil = (int) ($state['locked_until'] ?? 0);
            if ($lockedUntil > $now) {
                return $lockedUntil - $now;
            }
            return 0;
        });
        if ($sisa > $sisaTerlama) {
            $sisaTerlama = $sisa;
        }
    }

    return $sisaTerlama > 0 ? $sisaTerlama : null;
}

/**
 * Mencatat kegagalan login dan mengunci bila melewati batas percobaan.
 */
function catat_gagal_login(string $username): array
{
    $now = time();
    $ip  = ip_klien();

    $hasilAkun = baca_dan_ubah_rl(
        'akun|' . $ip . '|' . strtolower(trim($username)),
        static function (array &$state) use ($now): array {
            $attempts = array_values(array_filter(
                (array) ($state['attempts'] ?? []),
                static fn($ts): bool => is_int($ts) && ($now - $ts) <= LOGIN_JENDELA_DETIK
            ));
            $attempts[] = $now;
            $state['attempts'] = $attempts;

            if (count($attempts) >= LOGIN_MAX_PERCOBAAN_AKUN) {
                $state['locked_until'] = $now + LOGIN_KUNCI_DETIK;
                $state['attempts'] = [];
                return ['terkunci' => true, 'sisa_detik' => LOGIN_KUNCI_DETIK];
            }

            return [
                'terkunci'       => false,
                'sisa_detik'     => 0,
                'sisa_percobaan' => LOGIN_MAX_PERCOBAAN_AKUN - count($attempts),
            ];
        }
    );

    $hasilIp = baca_dan_ubah_rl(
        'ip|' . $ip,
        static function (array &$state) use ($now): array {
            $attempts = array_values(array_filter(
                (array) ($state['attempts'] ?? []),
                static fn($ts): bool => is_int($ts) && ($now - $ts) <= LOGIN_JENDELA_DETIK
            ));
            $attempts[] = $now;
            $state['attempts'] = $attempts;

            if (count($attempts) >= LOGIN_MAX_PERCOBAAN_IP) {
                $state['locked_until'] = $now + LOGIN_KUNCI_DETIK;
                $state['attempts'] = [];
                return ['terkunci' => true, 'sisa_detik' => LOGIN_KUNCI_DETIK];
            }

            return ['terkunci' => false, 'sisa_detik' => 0];
        }
    );

    if (!empty($hasilAkun['terkunci']) || !empty($hasilIp['terkunci'])) {
        return [
            'terkunci'   => true,
            'sisa_detik' => max((int) $hasilAkun['sisa_detik'], (int) $hasilIp['sisa_detik']),
        ];
    }

    return $hasilAkun;
}

/**
 * Mereset catatan percobaan gagal untuk kombinasi IP + username setelah login berhasil.
 */
function reset_batas_login(string $username): void
{
    $kunci = 'akun|' . ip_klien() . '|' . strtolower(trim($username));
    $path = jalur_file_rl($kunci);
    if (is_file($path)) {
        @unlink($path);
    }
}

/**
 * Memformat durasi detik menjadi teks Bahasa Indonesia yang mudah dibaca.
 */
function format_durasi_tunggu(int $detik): string
{
    $menit = intdiv($detik, 60);
    $sisa  = $detik % 60;
    if ($menit > 0 && $sisa > 0) {
        return "{$menit} menit {$sisa} detik";
    }
    if ($menit > 0) {
        return "{$menit} menit";
    }
    return "{$sisa} detik";
}
