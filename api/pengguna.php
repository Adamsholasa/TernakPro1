<?php
/**
 * Endpoint REST Manajemen Pengguna (/api/pengguna.php).
 * Seluruh metode khusus peran 'pemilik'. Admin/Kasir dilarang mengakses endpoint ini.
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

const PERAN_VALID = ['admin_kasir', 'pemilik'];

$metode     = wajib_metode(['GET', 'POST', 'PUT', 'PATCH']);
$aktorLogin = wajib_peran(['pemilik']);
$pdo        = get_db();

if ($metode === 'GET') {
    $q      = bersihkan_teks($_GET['q'] ?? '');
    $peran  = bersihkan_teks($_GET['peran'] ?? '');
    $status = urai_filter_status(isset($_GET['status']) ? (string) $_GET['status'] : null);

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(username LIKE :q1 OR nama_lengkap LIKE :q2)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
    }

    if ($peran !== '' && in_array($peran, PERAN_VALID, true)) {
        $where[]          = 'peran = :peran';
        $params[':peran'] = $peran;
    }

    if ($status !== null) {
        $where[]           = 'status_aktif = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    // Jangan pernah mengambil atau mengembalikan kolom password_hash
    $sql = "
        SELECT id, username, nama_lengkap, peran, status_aktif, created_at, updated_at
        FROM pengguna
        {$whereSql}
        ORDER BY status_aktif DESC, peran DESC, nama_lengkap ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']           = (int) $row['id'];
        $row['status_aktif'] = (int) $row['status_aktif'];
        $row['is_self']      = ($row['id'] === $aktorLogin['id']);
    }
    unset($row);

    json_success('Daftar pengguna berhasil diambil.', ['items' => $rows]);
}

$body = baca_json_body();

if ($metode === 'PATCH') {
    $id         = ambil_id_wajib($body);
    $statusBaru = isset($body['status_aktif']) ? (int) $body['status_aktif'] : null;
    if (!in_array($statusBaru, [0, 1], true)) {
        json_error('Nilai status_aktif harus 0 atau 1.', 422);
    }

    if ($id === $aktorLogin['id'] && $statusBaru === 0) {
        json_error('Anda tidak dapat menonaktifkan akun yang sedang Anda gunakan.', 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, nama_lengkap, peran, status_aktif FROM pengguna WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $target = $stmtCek->fetch();
    if (!$target) {
        json_error('Data pengguna tidak ditemukan.', 404);
    }

    // Pastikan selalu tersisa minimal 1 akun pemilik aktif
    if ($target['peran'] === 'pemilik' && $statusBaru === 0) {
        $stmtPemilik = $pdo->query("SELECT COUNT(*) FROM pengguna WHERE peran = 'pemilik' AND status_aktif = 1");
        if ((int) $stmtPemilik->fetchColumn() <= 1) {
            json_error('Minimal harus terdapat satu akun Pemilik yang aktif.', 422);
        }
    }

    $stmt = $pdo->prepare('UPDATE pengguna SET status_aktif = :status WHERE id = :id');
    $stmt->execute([':status' => $statusBaru, ':id' => $id]);

    $labelStatus = $statusBaru === 1 ? 'diaktifkan' : 'dinonaktifkan';
    json_success("Akun {$target['nama_lengkap']} berhasil {$labelStatus}.", ['id' => $id, 'status_aktif' => $statusBaru]);
}

$username    = strtolower(bersihkan_teks($body['username'] ?? ''));
$namaLengkap = bersihkan_teks($body['nama_lengkap'] ?? '');
$peran       = bersihkan_teks($body['peran'] ?? '');
$password    = is_string($body['password'] ?? null) ? $body['password'] : '';

$wajibFields = [
    'username'     => $username,
    'nama_lengkap' => $namaLengkap,
    'peran'        => $peran,
];
$wajibLabels = [
    'username'     => 'Username',
    'nama_lengkap' => 'Nama lengkap',
    'peran'        => 'Peran',
];

if ($metode === 'POST') {
    $wajibFields['password'] = $password;
    $wajibLabels['password'] = 'Password';
}

$errors = validasi_wajib($wajibFields, $wajibLabels);

if (!isset($errors['username'])) {
    if ($err = validasi_panjang($username, 3, 50, 'Username')) {
        $errors['username'] = $err;
    } elseif (!preg_match('/^[a-z0-9_.-]+$/', $username)) {
        $errors['username'] = 'Username hanya boleh huruf kecil, angka, titik, garis bawah, atau tanda hubung.';
    }
}
if (!isset($errors['nama_lengkap']) && ($err = validasi_panjang($namaLengkap, 2, 100, 'Nama lengkap'))) {
    $errors['nama_lengkap'] = $err;
}
if (!isset($errors['peran']) && ($err = validasi_enum($peran, PERAN_VALID, 'Peran'))) {
    $errors['peran'] = $err;
}
if ($password !== '' && ($err = validasi_panjang($password, 8, 72, 'Password'))) {
    $errors['password'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$kecualiId = null;
if ($metode === 'PUT') {
    $kecualiId = ambil_id_wajib($body);
    $cekAda = $pdo->prepare('SELECT id, peran FROM pengguna WHERE id = :id LIMIT 1');
    $cekAda->execute([':id' => $kecualiId]);
    $target = $cekAda->fetch();
    if (!$target) {
        json_error('Data pengguna tidak ditemukan.', 404);
    }

    if ($kecualiId === $aktorLogin['id'] && $peran !== 'pemilik') {
        json_error('Anda tidak dapat mengubah peran akun sendiri menjadi bukan Pemilik.', 422);
    }
}

if (cek_nilai_unik($pdo, 'pengguna', 'username', $username, $kecualiId)) {
    json_error("Username '{$username}' sudah digunakan oleh pengguna lain.", 409);
}

if ($metode === 'POST') {
    $stmt = $pdo->prepare('
        INSERT INTO pengguna (username, password_hash, nama_lengkap, peran, status_aktif)
        VALUES (:username, :password_hash, :nama_lengkap, :peran, 1)
    ');
    $stmt->execute([
        ':username'      => $username,
        ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ':nama_lengkap'  => $namaLengkap,
        ':peran'         => $peran,
    ]);
    json_success("Pengguna {$namaLengkap} berhasil ditambahkan.", ['id' => (int) $pdo->lastInsertId()], 201);
}

if ($password !== '') {
    $stmt = $pdo->prepare('
        UPDATE pengguna
        SET username = :username,
            nama_lengkap = :nama_lengkap,
            peran = :peran,
            password_hash = :password_hash
        WHERE id = :id
    ');
    $stmt->execute([
        ':username'      => $username,
        ':nama_lengkap'  => $namaLengkap,
        ':peran'         => $peran,
        ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ':id'            => $kecualiId,
    ]);
} else {
    $stmt = $pdo->prepare('
        UPDATE pengguna
        SET username = :username,
            nama_lengkap = :nama_lengkap,
            peran = :peran
        WHERE id = :id
    ');
    $stmt->execute([
        ':username'     => $username,
        ':nama_lengkap' => $namaLengkap,
        ':peran'        => $peran,
        ':id'           => $kecualiId,
    ]);
}

json_success("Perubahan pengguna {$namaLengkap} berhasil disimpan.", ['id' => $kecualiId]);
