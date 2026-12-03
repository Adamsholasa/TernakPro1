<?php
/**
 * Endpoint REST Master Pelanggan (/api/pelanggan.php).
 * GET           : admin_kasir & pemilik
 * POST/PUT/PATCH: khusus admin_kasir
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

const TIPE_PELANGGAN_VALID = ['pedagang_daging', 'panitia_kurban', 'perorangan'];

$metode = wajib_metode(['GET', 'POST', 'PUT', 'PATCH']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);

    $q      = bersihkan_teks($_GET['q'] ?? '');
    $tipe   = bersihkan_teks($_GET['tipe_pelanggan'] ?? '');
    $status = urai_filter_status(isset($_GET['status']) ? (string) $_GET['status'] : null);

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(c.nama_pelanggan LIKE :q1 OR c.kontak LIKE :q2 OR c.alamat LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($tipe !== '' && in_array($tipe, TIPE_PELANGGAN_VALID, true)) {
        $where[]         = 'c.tipe_pelanggan = :tipe';
        $params[':tipe'] = $tipe;
    }

    if ($status !== null) {
        $where[]           = 'c.status_aktif = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            c.id,
            c.nama_pelanggan,
            c.tipe_pelanggan,
            c.kontak,
            c.alamat,
            c.status_aktif,
            COUNT(DISTINCT pj.id) AS jumlah_penjualan,
            c.created_at,
            c.updated_at
        FROM pelanggan c
        LEFT JOIN penjualan pj ON pj.pelanggan_id = c.id
        {$whereSql}
        GROUP BY c.id
        ORDER BY c.status_aktif DESC, c.nama_pelanggan ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']               = (int) $row['id'];
        $row['status_aktif']     = (int) $row['status_aktif'];
        $row['jumlah_penjualan'] = (int) $row['jumlah_penjualan'];
    }
    unset($row);

    json_success('Daftar pelanggan berhasil diambil.', ['items' => $rows]);
}

wajib_peran(['admin_kasir']);
$body = baca_json_body();

if ($metode === 'PATCH') {
    $id         = ambil_id_wajib($body);
    $statusBaru = isset($body['status_aktif']) ? (int) $body['status_aktif'] : null;
    if (!in_array($statusBaru, [0, 1], true)) {
        json_error('Nilai status_aktif harus 0 atau 1.', 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, nama_pelanggan FROM pelanggan WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $pelanggan = $stmtCek->fetch();
    if (!$pelanggan) {
        json_error('Data pelanggan tidak ditemukan.', 404);
    }

    $stmt = $pdo->prepare('UPDATE pelanggan SET status_aktif = :status WHERE id = :id');
    $stmt->execute([':status' => $statusBaru, ':id' => $id]);

    $labelStatus = $statusBaru === 1 ? 'diaktifkan' : 'dinonaktifkan';
    json_success("Pelanggan {$pelanggan['nama_pelanggan']} berhasil {$labelStatus}.", ['id' => $id, 'status_aktif' => $statusBaru]);
}

$namaPelanggan = bersihkan_teks($body['nama_pelanggan'] ?? '');
$tipePelanggan = bersihkan_teks($body['tipe_pelanggan'] ?? '');
$kontak        = bersihkan_teks($body['kontak'] ?? '');
$alamat        = bersihkan_teks($body['alamat'] ?? '');

$errors = validasi_wajib([
    'nama_pelanggan' => $namaPelanggan,
    'tipe_pelanggan' => $tipePelanggan,
    'kontak'         => $kontak,
    'alamat'         => $alamat,
], [
    'nama_pelanggan' => 'Nama pelanggan',
    'tipe_pelanggan' => 'Tipe pelanggan',
    'kontak'         => 'Kontak',
    'alamat'         => 'Alamat',
]);

if (!isset($errors['nama_pelanggan']) && ($err = validasi_panjang($namaPelanggan, 2, 120, 'Nama pelanggan'))) {
    $errors['nama_pelanggan'] = $err;
}
if (!isset($errors['tipe_pelanggan']) && ($err = validasi_enum($tipePelanggan, TIPE_PELANGGAN_VALID, 'Tipe pelanggan'))) {
    $errors['tipe_pelanggan'] = $err;
}
if (!isset($errors['kontak']) && ($err = validasi_panjang($kontak, 5, 50, 'Kontak'))) {
    $errors['kontak'] = $err;
}
if (!isset($errors['alamat']) && ($err = validasi_panjang($alamat, 5, 500, 'Alamat'))) {
    $errors['alamat'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$paramsSimpan = [
    ':nama_pelanggan' => $namaPelanggan,
    ':tipe_pelanggan' => $tipePelanggan,
    ':kontak'         => $kontak,
    ':alamat'         => $alamat,
];

if ($metode === 'POST') {
    $stmt = $pdo->prepare('
        INSERT INTO pelanggan (nama_pelanggan, tipe_pelanggan, kontak, alamat, status_aktif)
        VALUES (:nama_pelanggan, :tipe_pelanggan, :kontak, :alamat, 1)
    ');
    $stmt->execute($paramsSimpan);
    json_success("Pelanggan {$namaPelanggan} berhasil ditambahkan.", ['id' => (int) $pdo->lastInsertId()], 201);
}

$id     = ambil_id_wajib($body);
$cekAda = $pdo->prepare('SELECT id FROM pelanggan WHERE id = :id LIMIT 1');
$cekAda->execute([':id' => $id]);
if (!$cekAda->fetchColumn()) {
    json_error('Data pelanggan tidak ditemukan.', 404);
}

$paramsSimpan[':id'] = $id;
$stmt = $pdo->prepare('
    UPDATE pelanggan
    SET nama_pelanggan = :nama_pelanggan,
        tipe_pelanggan = :tipe_pelanggan,
        kontak = :kontak,
        alamat = :alamat
    WHERE id = :id
');
$stmt->execute($paramsSimpan);

json_success("Perubahan pelanggan {$namaPelanggan} berhasil disimpan.", ['id' => $id]);
