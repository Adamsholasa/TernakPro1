-- ============================================================================
-- Migrasi Aman 001: Penambahan Modul Pengeluaran Operasional Peternakan
-- Sifat: ADDITIVE ONLY (tidak mengubah atau menghapus 15 tabel yang sudah ada)
-- Kompatibel: MySQL 8.0+ (Laragon) & MariaDB 10.4+ (XAMPP)
-- Catatan: Jalankan file ini pada database `ternak_pos` sebelum modul Pengeluaran
--          diimplementasikan pada tahap backend/frontend berikutnya.
-- ============================================================================

USE ternak_pos;

-- ----------------------------------------------------------------------------
-- 1. MASTER KATEGORI PENGELUARAN OPERASIONAL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kategori_pengeluaran (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kode_kategori VARCHAR(20) NOT NULL,
    nama_kategori VARCHAR(100) NOT NULL,
    keterangan VARCHAR(255) NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_kat_pengeluaran_kode UNIQUE (kode_kategori),
    CONSTRAINT uq_kat_pengeluaran_nama UNIQUE (nama_kategori)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. TRANSAKSI PENGELUARAN OPERASIONAL
-- - no_bukti otomatis format PG-YYYYMM-XXXX memakai tabel `nomor_urut`
-- - kandang_id & lembu_id bersifat opsional (NULL untuk biaya operasional umum)
-- - status 'dibatalkan' menjaga jejak audit tanpa menghapus baris transaksi
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pengeluaran (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    no_bukti VARCHAR(30) NOT NULL COMMENT 'Nomor otomatis format PG-YYYYMM-XXXX',
    tanggal_pengeluaran DATE NOT NULL,
    kategori_id INT UNSIGNED NOT NULL,
    uraian VARCHAR(255) NOT NULL,
    nominal DECIMAL(15,2) NOT NULL,
    metode_pembayaran ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai',
    kandang_id INT UNSIGNED NULL COMMENT 'Opsional: jika biaya khusus untuk kandang tertentu',
    lembu_id INT UNSIGNED NULL COMMENT 'Opsional: jika biaya pengobatan/perawatan ekor tertentu',
    catatan TEXT NULL,
    status ENUM('aktif', 'dibatalkan') NOT NULL DEFAULT 'aktif',
    alasan_batal VARCHAR(255) NULL,
    dibatalkan_at DATETIME NULL,
    petugas_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_pengeluaran_no_bukti UNIQUE (no_bukti),
    CONSTRAINT fk_pengeluaran_kategori FOREIGN KEY (kategori_id) REFERENCES kategori_pengeluaran (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pengeluaran_kandang FOREIGN KEY (kandang_id) REFERENCES kandang (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pengeluaran_lembu FOREIGN KEY (lembu_id) REFERENCES lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pengeluaran_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_pengeluaran_tanggal (tanggal_pengeluaran),
    INDEX idx_pengeluaran_kategori (kategori_id),
    INDEX idx_pengeluaran_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. DATA AWAL KATEGORI PENGELUARAN (AMAN DIJALANKAN BERULANG)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO kategori_pengeluaran (kode_kategori, nama_kategori, keterangan, status_aktif) VALUES
('PKN', 'Pakan & Hijauan',       'Pembelian rumput, jerami, konsentrat, ampas, dan suplemen pakan', 1),
('OBT', 'Kesehatan & Obat',      'Vitamin, obat cacing, vaksin, dan jasa dokter hewan', 1),
('KDG', 'Perawatan Kandang',     'Perbaikan kandang, kebersihan, sekam, dan perlengkapan kandang', 1),
('UTL', 'Listrik & Air',         'Biaya utilitas listrik, pompa air, dan penerangan area kandang', 1),
('UPH', 'Upah Tenaga Kerja',     'Upah petugas kandang dan tenaga harian operasional', 1),
('TRP', 'Transportasi & Angkut', 'BBM, sewa armada angkut, dan biaya bongkar muat ternak', 1),
('LLN', 'Operasional Lainnya',   'Biaya administrasi, alat tulis, dan keperluan operasional lain', 1);
