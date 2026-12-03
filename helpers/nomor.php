<?php
/**
 * Helper pembangkit nomor dokumen otomatis yang aman terhadap transaksi bersamaan.
 * Mengunci baris (prefix, periode) pada tabel `nomor_urut` menggunakan SELECT ... FOR UPDATE
 * di dalam transaksi database yang sama dengan penyimpanan transaksi.
 *
 * Prefix resmi: PB (Pembelian), PJ (Faktur Penjualan), SJ (Surat Jalan),
 *               KW (Kwitansi Pembayaran), PG (Pengeluaran Operasional).
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

const PREFIX_NOMOR_VALID = ['PB', 'PJ', 'SJ', 'KW', 'PG'];

/**
 * Menghasilkan nomor dokumen unik berformat PREFIX-YYYYMM-XXXX di dalam transaksi aktif.
 */
function buat_nomor_otomatis(PDO $pdo, string $prefix, ?string $tanggal = null): string
{
    $prefix = strtoupper(trim($prefix));
    if (!in_array($prefix, PREFIX_NOMOR_VALID, true)) {
        throw new InvalidArgumentException("Prefix nomor dokumen '{$prefix}' tidak valid.");
    }

    if (!$pdo->inTransaction()) {
        throw new RuntimeException('Pembuatan nomor dokumen otomatis wajib dijalankan di dalam transaksi database.');
    }

    $timestamp = $tanggal ? strtotime($tanggal) : time();
    if ($timestamp === false) {
        $timestamp = time();
    }
    $periode = date('Ym', $timestamp);

    // Pastikan baris counter untuk (prefix, periode) tersedia tanpa error bila bersamaan
    $stmtInit = $pdo->prepare('
        INSERT IGNORE INTO nomor_urut (prefix, periode, nomor_terakhir)
        VALUES (:prefix, :periode, 0)
    ');
    $stmtInit->execute([
        ':prefix'  => $prefix,
        ':periode' => $periode,
    ]);

    // Kunci baris counter secara eksklusif hingga transaksi commit/rollback
    $stmtLock = $pdo->prepare('
        SELECT nomor_terakhir
        FROM nomor_urut
        WHERE prefix = :prefix AND periode = :periode
        LIMIT 1
        FOR UPDATE
    ');
    $stmtLock->execute([
        ':prefix'  => $prefix,
        ':periode' => $periode,
    ]);
    $terakhir = (int) $stmtLock->fetchColumn();
    $berikutnya = $terakhir + 1;

    $stmtUpdate = $pdo->prepare('
        UPDATE nomor_urut
        SET nomor_terakhir = :nomor
        WHERE prefix = :prefix AND periode = :periode
    ');
    $stmtUpdate->execute([
        ':nomor'   => $berikutnya,
        ':prefix'  => $prefix,
        ':periode' => $periode,
    ]);

    return sprintf('%s-%s-%04d', $prefix, $periode, $berikutnya);
}
