<?php
/**
 * Endpoint REST Pengaturan Sistem (/api/pengaturan.php).
 * Khusus peran 'pemilik'. Mengelola ambang stok menipis global & identitas usaha cetak.
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

$metode = wajib_metode(['GET', 'PUT']);
wajib_peran(['pemilik']);
$pdo = get_db();

if ($metode === 'GET') {
    $stmt = $pdo->query('SELECT kunci, nilai, keterangan, updated_at FROM pengaturan ORDER BY kunci ASC');
    $rows = $stmt->fetchAll();

    $map = [];
    foreach ($rows as $r) {
        $map[$r['kunci']] = $r['nilai'];
    }

    json_success('Pengaturan sistem berhasil diambil.', [
        'pengaturan' => [
            'ambang_stok_menipis' => (int) ($map['ambang_stok_menipis'] ?? 3),
            'nama_usaha'          => (string) ($map['nama_usaha'] ?? ''),
            'alamat_usaha'        => (string) ($map['alamat_usaha'] ?? ''),
            'telepon_usaha'       => (string) ($map['telepon_usaha'] ?? ''),
        ],
        'items' => $rows,
    ]);
}

$body = baca_json_body();

$ambang       = $body['ambang_stok_menipis'] ?? null;
$namaUsaha    = bersihkan_teks($body['nama_usaha'] ?? '');
$alamatUsaha  = bersihkan_teks($body['alamat_usaha'] ?? '');
$teleponUsaha = bersihkan_teks($body['telepon_usaha'] ?? '');

$errors = validasi_wajib([
    'ambang_stok_menipis' => $ambang,
    'nama_usaha'          => $namaUsaha,
    'alamat_usaha'        => $alamatUsaha,
    'telepon_usaha'       => $teleponUsaha,
], [
    'ambang_stok_menipis' => 'Ambang stok menipis global',
    'nama_usaha'          => 'Nama usaha',
    'alamat_usaha'        => 'Alamat usaha',
    'telepon_usaha'       => 'Telepon usaha',
]);

if (!isset($errors['ambang_stok_menipis']) && ($err = validasi_angka($ambang, 'Ambang stok menipis global', 0, 1000, true))) {
    $errors['ambang_stok_menipis'] = $err;
}
if (!isset($errors['nama_usaha']) && ($err = validasi_panjang($namaUsaha, 2, 120, 'Nama usaha'))) {
    $errors['nama_usaha'] = $err;
}
if (!isset($errors['alamat_usaha']) && ($err = validasi_panjang($alamatUsaha, 5, 255, 'Alamat usaha'))) {
    $errors['alamat_usaha'] = $err;
}
if (!isset($errors['telepon_usaha']) && ($err = validasi_panjang($teleponUsaha, 5, 50, 'Telepon usaha'))) {
    $errors['telepon_usaha'] = $err;
}

if ($errors) {
    kirim_error_validasi($errors);
}

$daftarSimpan = [
    'ambang_stok_menipis' => [(string) ((int) $ambang), 'Ambang batas global stok tersedia minimal per ras (ekor) jika ras tidak mengatur nilai khusus'],
    'nama_usaha'          => [$namaUsaha, 'Nama usaha yang dicetak pada nota, faktur, kwitansi, dan surat jalan'],
    'alamat_usaha'        => [$alamatUsaha, 'Alamat usaha pada dokumen cetak'],
    'telepon_usaha'       => [$teleponUsaha, 'Nomor kontak usaha pada dokumen cetak'],
];

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('
        INSERT INTO pengaturan (kunci, nilai, keterangan)
        VALUES (:kunci, :nilai, :keterangan)
        ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)
    ');

    foreach ($daftarSimpan as $kunci => [$nilai, $keterangan]) {
        $stmt->execute([
            ':kunci'      => $kunci,
            ':nilai'      => $nilai,
            ':keterangan' => $keterangan,
        ]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_success('Pengaturan sistem berhasil disimpan.', [
    'ambang_stok_menipis' => (int) $ambang,
    'nama_usaha'          => $namaUsaha,
    'alamat_usaha'        => $alamatUsaha,
    'telepon_usaha'       => $teleponUsaha,
]);
