<?php
/**
 * Endpoint REST Master Jenis & Ras Lembu (/api/ras.php).
 * GET           : admin_kasir & pemilik (baca daftar ras & stok tersedia per ras)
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

    $stmtGlobal = $pdo->prepare("SELECT nilai FROM pengaturan WHERE kunci = 'ambang_stok_menipis' LIMIT 1");
    $stmtGlobal->execute();
    $ambangGlobal = (int) ($stmtGlobal->fetchColumn() ?: 3);

    $where  = [];
    $params = [':ambang_global' => $ambangGlobal];

    if ($q !== '') {
        $where[]     = '(r.kode_ras LIKE :q1 OR r.nama_ras LIKE :q2 OR r.karakteristik LIKE :q3)';
        $like        = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($status !== null) {
        $where[]           = 'r.status_aktif = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            r.id,
            r.kode_ras,
            r.nama_ras,
            r.harga_min,
            r.harga_max,
            r.harga_per_kg_acuan,
            r.ambang_stok_minimal,
            COALESCE(r.ambang_stok_minimal, :ambang_global) AS ambang_efektif,
            r.karakteristik,
            r.status_aktif,
            SUM(CASE WHEN l.status = 'tersedia' THEN 1 ELSE 0 END) AS stok_tersedia,
            SUM(CASE WHEN l.status <> 'terjual' AND l.id IS NOT NULL THEN 1 ELSE 0 END) AS total_di_kandang,
            r.created_at,
            r.updated_at
        FROM ras_lembu r
        LEFT JOIN lembu l ON l.ras_id = r.id
        {$whereSql}
        GROUP BY r.id
        ORDER BY r.status_aktif DESC, r.nama_ras ASC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']                  = (int) $row['id'];
        $row['harga_min']           = (float) $row['harga_min'];
        $row['harga_max']           = (float) $row['harga_max'];
        $row['harga_per_kg_acuan']  = (float) $row['harga_per_kg_acuan'];
        $row['ambang_stok_minimal'] = $row['ambang_stok_minimal'] !== null ? (int) $row['ambang_stok_minimal'] : null;
        $row['ambang_efektif']      = (int) $row['ambang_efektif'];
        $row['status_aktif']        = (int) $row['status_aktif'];
        $row['stok_tersedia']       = (int) $row['stok_tersedia'];
        $row['total_di_kandang']    = (int) $row['total_di_kandang'];
    }
    unset($row);

    json_success('Daftar jenis & ras lembu berhasil diambil.', [
        'items'         => $rows,
        'ambang_global' => $ambangGlobal,
    ]);
}

wajib_peran(['admin_kasir']);
$body = baca_json_body();

if ($metode === 'PATCH') {
    $id = ambil_id_wajib($body);
    $statusBaru = isset($body['status_aktif']) ? (int) $body['status_aktif'] : null;
    if (!in_array($statusBaru, [0, 1], true)) {
        json_error('Nilai status_aktif harus 0 atau 1.', 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, nama_ras FROM ras_lembu WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $ras = $stmtCek->fetch();
    if (!$ras) {
        json_error('Data ras lembu tidak ditemukan.', 404);
    }

    $stmt = $pdo->prepare('UPDATE ras_lembu SET status_aktif = :status WHERE id = :id');
    $stmt->execute([':status' => $statusBaru, ':id' => $id]);

    $labelStatus = $statusBaru === 1 ? 'diaktifkan' : 'dinonaktifkan';
    json_success("Ras {$ras['nama_ras']} berhasil {$labelStatus}.", ['id' => $id, 'status_aktif' => $statusBaru]);
}

// Validasi input untuk POST (tambah) dan PUT (ubah)
$kodeRas          = strtoupper(bersihkan_teks($body['kode_ras'] ?? ''));
$namaRas          = bersihkan_teks($body['nama_ras'] ?? '');
$hargaMin         = $body['harga_min'] ?? null;
$hargaMax         = $body['harga_max'] ?? null;
$hargaPerKgAcuan  = $body['harga_per_kg_acuan'] ?? null;
$ambangRaw        = $body['ambang_stok_minimal'] ?? null;
$karakteristik    = bersihkan_teks($body['karakteristik'] ?? '');

$errors = validasi_wajib([
    'kode_ras'           => $kodeRas,
    'nama_ras'           => $namaRas,
    'harga_min'          => $hargaMin,
    'harga_max'          => $hargaMax,
    'harga_per_kg_acuan' => $hargaPerKgAcuan,
], [
    'kode_ras'           => 'Kode ras',
    'nama_ras'           => 'Nama ras',
    'harga_min'          => 'Harga minimum per ekor',
    'harga_max'          => 'Harga maksimum per ekor',
    'harga_per_kg_acuan' => 'Harga acuan per kg',
]);

if (!isset($errors['kode_ras'])) {
    if ($err = validasi_panjang($kodeRas, 2, 20, 'Kode ras')) {
        $errors['kode_ras'] = $err;
    } elseif (!preg_match('/^[A-Z0-9_-]+$/', $kodeRas)) {
        $errors['kode_ras'] = 'Kode ras hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.';
    }
}
if (!isset($errors['nama_ras']) && ($err = validasi_panjang($namaRas, 2, 100, 'Nama ras'))) {
    $errors['nama_ras'] = $err;
}
if (!isset($errors['harga_min']) && ($err = validasi_angka($hargaMin, 'Harga minimum per ekor', 0))) {
    $errors['harga_min'] = $err;
}
if (!isset($errors['harga_max']) && ($err = validasi_angka($hargaMax, 'Harga maksimum per ekor', 0))) {
    $errors['harga_max'] = $err;
}
if (!isset($errors['harga_min']) && !isset($errors['harga_max']) && (float) $hargaMax < (float) $hargaMin) {
    $errors['harga_max'] = 'Harga maksimum tidak boleh lebih kecil dari harga minimum.';
}
if (!isset($errors['harga_per_kg_acuan']) && ($err = validasi_angka($hargaPerKgAcuan, 'Harga acuan per kg', 1))) {
    $errors['harga_per_kg_acuan'] = $err;
}

$ambangVal = null;
if ($ambangRaw !== null && $ambangRaw !== '') {
    if ($err = validasi_angka($ambangRaw, 'Ambang stok minimal', 0, 1000, true)) {
        $errors['ambang_stok_minimal'] = $err;
    } else {
        $ambangVal = (int) $ambangRaw;
    }
}

if ($karakteristik !== '' && ($err = validasi_panjang($karakteristik, 1, 1000, 'Karakteristik'))) {
    $errors['karakteristik'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$kecualiId = null;
if ($metode === 'PUT') {
    $kecualiId = ambil_id_wajib($body);
    $cekAda = $pdo->prepare('SELECT id FROM ras_lembu WHERE id = :id LIMIT 1');
    $cekAda->execute([':id' => $kecualiId]);
    if (!$cekAda->fetchColumn()) {
        json_error('Data ras lembu tidak ditemukan.', 404);
    }
}

if (cek_nilai_unik($pdo, 'ras_lembu', 'kode_ras', $kodeRas, $kecualiId)) {
    json_error("Kode ras '{$kodeRas}' sudah digunakan.", 409);
}
if (cek_nilai_unik($pdo, 'ras_lembu', 'nama_ras', $namaRas, $kecualiId)) {
    json_error("Nama ras '{$namaRas}' sudah terdaftar.", 409);
}

$paramsSimpan = [
    ':kode_ras'            => $kodeRas,
    ':nama_ras'            => $namaRas,
    ':harga_min'           => number_format((float) $hargaMin, 2, '.', ''),
    ':harga_max'           => number_format((float) $hargaMax, 2, '.', ''),
    ':harga_per_kg_acuan'  => number_format((float) $hargaPerKgAcuan, 2, '.', ''),
    ':ambang_stok_minimal' => $ambangVal,
    ':karakteristik'       => $karakteristik !== '' ? $karakteristik : null,
];

if ($metode === 'POST') {
    $stmt = $pdo->prepare('
        INSERT INTO ras_lembu (kode_ras, nama_ras, harga_min, harga_max, harga_per_kg_acuan, ambang_stok_minimal, karakteristik, status_aktif)
        VALUES (:kode_ras, :nama_ras, :harga_min, :harga_max, :harga_per_kg_acuan, :ambang_stok_minimal, :karakteristik, 1)
    ');
    $stmt->execute($paramsSimpan);
    $newId = (int) $pdo->lastInsertId();
    json_success("Ras {$namaRas} berhasil ditambahkan.", ['id' => $newId], 201);
}

$paramsSimpan[':id'] = $kecualiId;
$stmt = $pdo->prepare('
    UPDATE ras_lembu
    SET kode_ras = :kode_ras,
        nama_ras = :nama_ras,
        harga_min = :harga_min,
        harga_max = :harga_max,
        harga_per_kg_acuan = :harga_per_kg_acuan,
        ambang_stok_minimal = :ambang_stok_minimal,
        karakteristik = :karakteristik
    WHERE id = :id
');
$stmt->execute($paramsSimpan);

json_success("Perubahan ras {$namaRas} berhasil disimpan.", ['id' => $kecualiId]);
