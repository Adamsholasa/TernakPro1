<?php
/**
 * Endpoint REST Autentikasi TernakPOS.
 *
 * Rute:
 *   GET  /api/auth.php?action=me     -> Mengembalikan profil sesi aktif & token CSRF
 *   POST /api/auth.php?action=login  -> Verifikasi kredensial, rate limit, buat sesi
 *   POST /api/auth.php?action=logout -> Hapus sesi (wajib token CSRF bila sesi aktif)
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

$metode = wajib_metode(['GET', 'POST']);
$action = strtolower(trim((string) ($_GET['action'] ?? ($metode === 'GET' ? 'me' : ''))));

if ($metode === 'GET' && $action === 'me') {
    $user = wajib_login(false);
    json_success('Sesi aktif.', $user, 200);
}

if ($metode === 'POST' && $action === 'login') {
    $body     = baca_json_body();
    $username = bersihkan_teks($body['username'] ?? '');
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';

    $errors = validasi_wajib([
        'username' => $username,
        'password' => $password,
    ], [
        'username' => 'Username',
        'password' => 'Password',
    ]);

    if (!empty($errors)) {
        json_error('Username dan password wajib diisi.', 422, ['errors' => $errors]);
    }

    // Periksa batas percobaan login (5 kali gagal -> tunggu 5 menit)
    $sisaTunggu = cek_batas_login($username);
    if ($sisaTunggu !== null) {
        $durasi = format_durasi_tunggu($sisaTunggu);
        json_error(
            "Terlalu banyak percobaan masuk yang gagal. Silakan tunggu {$durasi} sebelum mencoba lagi.",
            429,
            ['retry_after' => $sisaTunggu]
        );
    }

    $pdo  = get_db();
    $stmt = $pdo->prepare(
        'SELECT id, username, password_hash, nama_lengkap, peran, status_aktif
         FROM pengguna
         WHERE username = :username
         LIMIT 1'
    );
    $stmt->execute([':username' => $username]);
    $user = $stmt->fetch();

    // Verifikasi dummy bila username tidak ditemukan untuk menyamakan waktu respons
    $dummyHash = '$2y$10$EPG8mQtJ.4tcyIViR4Zjv.zaO8Q3iaFLweSdu0s1HwhF.hEV3jB06';
    $passwordCocok = $user
        ? password_verify($password, (string) $user['password_hash'])
        : password_verify($password, $dummyHash) && false;

    // Pesan gagal login sengaja dibuat seragam agar tidak membocorkan keberadaan username
    if (!$user || !$passwordCocok) {
        $hasilRl = catat_gagal_login($username);
        if (!empty($hasilRl['terkunci'])) {
            $durasi = format_durasi_tunggu((int) $hasilRl['sisa_detik']);
            json_error(
                "Percobaan masuk melebihi batas. Akun dikunci sementara selama {$durasi}.",
                429,
                ['retry_after' => (int) $hasilRl['sisa_detik']]
            );
        }

        json_error('Username atau password salah.', 401);
    }

    if ((int) $user['status_aktif'] !== 1) {
        json_error('Akun Anda sedang nonaktif. Hubungi Pemilik untuk mengaktifkan kembali.', 403);
    }

    reset_batas_login($username);
    $csrfToken = buat_sesi_login($user);

    json_success('Berhasil masuk ke sistem.', [
        'id'           => (int) $user['id'],
        'username'     => (string) $user['username'],
        'nama_lengkap' => (string) $user['nama_lengkap'],
        'peran'        => (string) $user['peran'],
        'csrf_token'   => $csrfToken,
    ], 200);
}

if ($metode === 'POST' && $action === 'logout') {
    mulai_sesi();
    if (!empty($_SESSION['user_id'])) {
        wajib_csrf();
    }
    hapus_sesi_login();
    json_success('Berhasil keluar dari sistem.', null, 200);
}

json_error('Aksi autentikasi tidak dikenal.', 404);
