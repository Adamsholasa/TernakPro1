<?php
/**
 * Endpoint REST Master Kandang / Blok (/api/kandang.php).
 * GET           : admin_kasir & pemilik (baca daftar kandang & jumlah ternak terisi)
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
        $where[]       = '(k.kode_kandang LIKE :q1 OR k.nama_kandang LIKE :q2 OR k.lokasi LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($status !== null) {
        $where[]           = 'k.status_aktif = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            k.id,
            k.kode_kandang,
            k.nama_kandang,
            k.lokasi,
            k.kapasitas,
            k.keterangan,
            k.status_aktif,
            COUNT(CASE WHEN l.status <> 'terjual' THEN l.id END) AS terisi,
            k.created_at,
            k.updated_at
        FROM kandang k
        LEFT JOIN lembu l ON l.kandang_id = k.id
        {$whereSql}
        GROUP BY k.id
        ORDER BY k.status_aktif DESC, k.kode_kandang ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']             = (int) $row['id'];
        $row['kapasitas']      = (int) $row['kapasitas'];
        $row['terisi']         = (int) $row['terisi'];
        $row['sisa_kapasitas'] = max(0, $row['kapasitas'] - $row['terisi']);
        $row['status_aktif']   = (int) $row['status_aktif'];
    }
    unset($row);

    json_success('Daftar kandang berhasil diambil.', ['items' => $rows]);
}

wajib_peran(['admin_kasir']);
$body = baca_json_body();

if ($metode === 'PATCH') {
    $id         = ambil_id_wajib($body);
    $statusBaru = isset($body['status_aktif']) ? (int) $body['status_aktif'] : null;
    if (!in_array($statusBaru, [0, 1], true)) {
        json_error('Nilai status_aktif harus 0 atau 1.', 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, nama_kandang FROM kandang WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $kandang = $stmtCek->fetch();
    if (!$kandang) {
        json_error('Data kandang tidak ditemukan.', 404);
    }

    // Lindungi integritas fisik: kandang berisi ternak aktif tidak boleh dinonaktifkan
    if ($statusBaru === 0) {
        $stmtIsi = $pdo->prepare("SELECT COUNT(*) FROM lembu WHERE kandang_id = :id AND status <> 'terjual'");
        $stmtIsi->execute([':id' => $id]);
        $jumlahIsi = (int) $stmtIsi->fetchColumn();
        if ($jumlahIsi > 0) {
            json_error(
                "Kandang {$kandang['nama_kandang']} masih menampung {$jumlahIsi} ekor lembu aktif. Pindahkan ternak terlebih dahulu sebelum menonaktifkan.",
                422
            );
        }
    }

    $stmt = $pdo->prepare('UPDATE kandang SET status_aktif = :status WHERE id = :id');
    $stmt->execute([':status' => $statusBaru, ':id' => $id]);

    $labelStatus = $statusBaru === 1 ? 'diaktifkan' : 'dinonaktifkan';
    json_success("{$kandang['nama_kandang']} berhasil {$labelStatus}.", ['id' => $id, 'status_aktif' => $statusBaru]);
}

$kodeKandang = strtoupper(bersihkan_teks($body['kode_kandang'] ?? ''));
$namaKandang = bersihkan_teks($body['nama_kandang'] ?? '');
$lokasi      = bersihkan_teks($body['lokasi'] ?? '');
$kapasitas   = $body['kapasitas'] ?? null;
$keterangan  = bersihkan_teks($body['keterangan'] ?? '');

$errors = validasi_wajib([
    'kode_kandang' => $kodeKandang,
    'nama_kandang' => $namaKandang,
    'lokasi'       => $lokasi,
    'kapasitas'    => $kapasitas,
], [
    'kode_kandang' => 'Kode kandang',
    'nama_kandang' => 'Nama kandang',
    'lokasi'       => 'Lokasi',
    'kapasitas'    => 'Kapasitas',
]);

if (!isset($errors['kode_kandang'])) {
    if ($err = validasi_panjang($kodeKandang, 2, 20, 'Kode kandang')) {
        $errors['kode_kandang'] = $err;
    } elseif (!preg_match('/^[A-Z0-9_-]+$/', $kodeKandang)) {
        $errors['kode_kandang'] = 'Kode kandang hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.';
    }
}
if (!isset($errors['nama_kandang']) && ($err = validasi_panjang($namaKandang, 2, 100, 'Nama kandang'))) {
    $errors['nama_kandang'] = $err;
}
if (!isset($errors['lokasi']) && ($err = validasi_panjang($lokasi, 3, 150, 'Lokasi'))) {
    $errors['lokasi'] = $err;
}
if (!isset($errors['kapasitas']) && ($err = validasi_angka($kapasitas, 'Kapasitas', 1, 10000, true))) {
    $errors['kapasitas'] = $err;
}
if ($keterangan !== '' && ($err = validasi_panjang($keterangan, 1, 1000, 'Keterangan'))) {
    $errors['keterangan'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$kapasitasInt = (int) $kapasitas;
$kecualiId    = null;

if ($metode === 'PUT') {
    $kecualiId = ambil_id_wajib($body);
    $cekAda = $pdo->prepare('SELECT id FROM kandang WHERE id = :id LIMIT 1');
    $cekAda->execute([':id' => $kecualiId]);
    if (!$cekAda->fetchColumn()) {
        json_error('Data kandang tidak ditemukan.', 404);
    }

    // Kapasitas tidak boleh lebih kecil dari jumlah lembu yang sedang menempati kandang
    $stmtIsi = $pdo->prepare("SELECT COUNT(*) FROM lembu WHERE kandang_id = :id AND status <> 'terjual'");
    $stmtIsi->execute([':id' => $kecualiId]);
    $terisi = (int) $stmtIsi->fetchColumn();
    if ($kapasitasInt < $terisi) {
        json_error("Kapasitas tidak boleh kurang dari jumlah lembu yang sedang menempati kandang ({$terisi} ekor).", 422);
    }
}

if (cek_nilai_unik($pdo, 'kandang', 'kode_kandang', $kodeKandang, $kecualiId)) {
    json_error("Kode kandang '{$kodeKandang}' sudah digunakan.", 409);
}

$paramsSimpan = [
    ':kode_kandang' => $kodeKandang,
    ':nama_kandang' => $namaKandang,
    ':lokasi'       => $lokasi,
    ':kapasitas'    => $kapasitasInt,
    ':keterangan'   => $keterangan !== '' ? $keterangan : null,
];

if ($metode === 'POST') {
    $stmt = $pdo->prepare('
        INSERT INTO kandang (kode_kandang, nama_kandang, lokasi, kapasitas, keterangan, status_aktif)
        VALUES (:kode_kandang, :nama_kandang, :lokasi, :kapasitas, :keterangan, 1)
    ');
    $stmt->execute($paramsSimpan);
    json_success("{$namaKandang} berhasil ditambahkan.", ['id' => (int) $pdo->lastInsertId()], 201);
}

$paramsSimpan[':id'] = $kecualiId;
$stmt = $pdo->prepare('
    UPDATE kandang
    SET kode_kandang = :kode_kandang,
        nama_kandang = :nama_kandang,
        lokasi = :lokasi,
        kapasitas = :kapasitas,
        keterangan = :keterangan
    WHERE id = :id
');
$stmt->execute($paramsSimpan);

json_success("Perubahan {$namaKandang} berhasil disimpan.", ['id' => $kecualiId]);
