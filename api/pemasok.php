<?php
/**
 * Endpoint REST Master Pemasok / Peternak Mitra (/api/pemasok.php).
 * GET           : admin_kasir & pemilik
 * POST/PUT/PATCH: khusus admin_kasir
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

$metode = wajib_metode(['GET', 'POST', 'PUT', 'PATCH']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);

    $q      = bersihkan_teks($_GET['q'] ?? '');
    $status = urai_filter_status(isset($_GET['status']) ? (string) $_GET['status'] : null);

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(p.nama_pemasok LIKE :q1 OR p.kontak LIKE :q2 OR p.alamat LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($status !== null) {
        $where[]           = 'p.status_aktif = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            p.id,
            p.nama_pemasok,
            p.kontak,
            p.alamat,
            p.keterangan,
            p.status_aktif,
            COUNT(DISTINCT pb.id) AS jumlah_pembelian,
            p.created_at,
            p.updated_at
        FROM pemasok p
        LEFT JOIN pembelian pb ON pb.pemasok_id = p.id
        {$whereSql}
        GROUP BY p.id
        ORDER BY p.status_aktif DESC, p.nama_pemasok ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']               = (int) $row['id'];
        $row['status_aktif']     = (int) $row['status_aktif'];
        $row['jumlah_pembelian'] = (int) $row['jumlah_pembelian'];
    }
    unset($row);

    json_success('Daftar pemasok berhasil diambil.', ['items' => $rows]);
}

wajib_peran(['admin_kasir']);
$body = baca_json_body();

if ($metode === 'PATCH') {
    $id         = ambil_id_wajib($body);
    $statusBaru = isset($body['status_aktif']) ? (int) $body['status_aktif'] : null;
    if (!in_array($statusBaru, [0, 1], true)) {
        json_error('Nilai status_aktif harus 0 atau 1.', 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, nama_pemasok FROM pemasok WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $pemasok = $stmtCek->fetch();
    if (!$pemasok) {
        json_error('Data pemasok tidak ditemukan.', 404);
    }

    $stmt = $pdo->prepare('UPDATE pemasok SET status_aktif = :status WHERE id = :id');
    $stmt->execute([':status' => $statusBaru, ':id' => $id]);

    $labelStatus = $statusBaru === 1 ? 'diaktifkan' : 'dinonaktifkan';
    json_success("Pemasok {$pemasok['nama_pemasok']} berhasil {$labelStatus}.", ['id' => $id, 'status_aktif' => $statusBaru]);
}

$namaPemasok = bersihkan_teks($body['nama_pemasok'] ?? '');
$kontak      = bersihkan_teks($body['kontak'] ?? '');
$alamat      = bersihkan_teks($body['alamat'] ?? '');
$keterangan  = bersihkan_teks($body['keterangan'] ?? '');

$errors = validasi_wajib([
    'nama_pemasok' => $namaPemasok,
    'kontak'       => $kontak,
    'alamat'       => $alamat,
], [
    'nama_pemasok' => 'Nama pemasok',
    'kontak'       => 'Kontak',
    'alamat'       => 'Alamat',
]);

if (!isset($errors['nama_pemasok']) && ($err = validasi_panjang($namaPemasok, 2, 120, 'Nama pemasok'))) {
    $errors['nama_pemasok'] = $err;
}
if (!isset($errors['kontak']) && ($err = validasi_panjang($kontak, 5, 50, 'Kontak'))) {
    $errors['kontak'] = $err;
}
if (!isset($errors['alamat']) && ($err = validasi_panjang($alamat, 5, 500, 'Alamat'))) {
    $errors['alamat'] = $err;
}
if ($keterangan !== '' && ($err = validasi_panjang($keterangan, 1, 1000, 'Keterangan'))) {
    $errors['keterangan'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$paramsSimpan = [
    ':nama_pemasok' => $namaPemasok,
    ':kontak'       => $kontak,
    ':alamat'       => $alamat,
    ':keterangan'   => $keterangan !== '' ? $keterangan : null,
];

if ($metode === 'POST') {
    $stmt = $pdo->prepare('
        INSERT INTO pemasok (nama_pemasok, kontak, alamat, keterangan, status_aktif)
        VALUES (:nama_pemasok, :kontak, :alamat, :keterangan, 1)
    ');
    $stmt->execute($paramsSimpan);
    json_success("Pemasok {$namaPemasok} berhasil ditambahkan.", ['id' => (int) $pdo->lastInsertId()], 201);
}

$id     = ambil_id_wajib($body);
$cekAda = $pdo->prepare('SELECT id FROM pemasok WHERE id = :id LIMIT 1');
$cekAda->execute([':id' => $id]);
if (!$cekAda->fetchColumn()) {
    json_error('Data pemasok tidak ditemukan.', 404);
}

$paramsSimpan[':id'] = $id;
$stmt = $pdo->prepare('
    UPDATE pemasok
    SET nama_pemasok = :nama_pemasok,
        kontak = :kontak,
        alamat = :alamat,
        keterangan = :keterangan
    WHERE id = :id
');
$stmt->execute($paramsSimpan);

json_success("Perubahan pemasok {$namaPemasok} berhasil disimpan.", ['id' => $id]);
