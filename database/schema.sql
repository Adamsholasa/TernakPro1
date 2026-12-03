-- ============================================================================
-- Sistem Informasi Pengelolaan Stok, Pembelian, dan Penjualan Ternak Lembu
-- Skema Database MySQL / MariaDB (Kompatibel XAMPP & Laragon)
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- ============================================================================
--
-- DOKUMENTASI ALUR STATUS PENJUALAN & STOK LEMBU:
-- 1. Penjualan berstatus 'booking' (DP diterima, masih ada sisa pembayaran)
--    atau 'lunas_menunggu_ambil' (sudah lunas, ternak belum diambil pembeli):
--    -> lembu.status = 'booking'
--    -> penjualan_detail.is_aktif = 1 (mengunci lembu agar tidak terjual ganda)
--    -> mutasi_lembu mencatat 'ubah_status' (tersedia -> booking) saat booking dibuat
-- 2. Penjualan berstatus 'selesai' (sudah lunas DAN ternak sudah diambil/diserahkan):
--    -> lembu.status = 'terjual'
--    -> penjualan_detail.is_aktif = 1
--    -> mutasi_lembu mencatat 'keluar' (booking/tersedia -> terjual)
-- 3. Penjualan berstatus 'dibatalkan' (pembatalan booking sebelum selesai):
--    -> lembu.status kembali ke 'tersedia'
--    -> penjualan_detail.is_aktif diubah menjadi NULL (membuka kunci unik agar
--       lembu dapat dijual lagi di transaksi baru, sambil menyimpan riwayat batal)
--    -> mutasi_lembu mencatat 'ubah_status' (booking -> tersedia)
--    -> riwayat pembayaran DP pada pembayaran_penjualan tetap dipertahankan untuk audit
--
-- DOKUMENTASI PENILAIAN ASET STOK (LAPORAN STOK):
-- - Nilai Perolehan     = lembu.harga_beli
-- - Estimasi Nilai Pasar = ROUND(lembu.bobot_terkini_kg * ras_lembu.harga_per_kg_acuan, 2)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS ternak_pos
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE ternak_pos;

-- ----------------------------------------------------------------------------
-- 1. PENGGUNA & HAK AKSES
-- Peran:
--   - admin_kasir : master data operasional, stok ternak, pembelian, penjualan
--   - pemilik     : manajemen pengguna, pengaturan sistem, dashboard, laporan
-- ----------------------------------------------------------------------------
CREATE TABLE pengguna (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL COMMENT 'Hash bcrypt dari password_hash() PHP',
    nama_lengkap VARCHAR(100) NOT NULL,
    peran ENUM('admin_kasir', 'pemilik') NOT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_pengguna_username UNIQUE (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. PENGATURAN SISTEM
-- Menyimpan ambang stok menipis global dan identitas usaha untuk dokumen cetak
-- ----------------------------------------------------------------------------
CREATE TABLE pengaturan (
    kunci VARCHAR(50) NOT NULL PRIMARY KEY,
    nilai VARCHAR(255) NOT NULL,
    keterangan VARCHAR(255) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. PENGHITUNG NOMOR DOKUMEN OTOMATIS (CONCURRENCY-SAFE)
-- Digunakan di dalam transaksi database yang sama dengan penyimpanan transaksi
-- menggunakan SELECT ... FOR UPDATE pada baris (prefix, periode) sehingga aman
-- dari duplikat saat beberapa transaksi disimpan bersamaan.
-- Prefix: PB (Pembelian), PJ (Faktur Penjualan), SJ (Surat Jalan), KW (Kwitansi)
-- ----------------------------------------------------------------------------
CREATE TABLE nomor_urut (
    prefix VARCHAR(10) NOT NULL COMMENT 'Prefix dokumen: PB, PJ, SJ, KW',
    periode CHAR(6) NOT NULL COMMENT 'Periode YYYYMM, contoh: 202612',
    nomor_terakhir INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (prefix, periode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. MASTER JENIS & RAS LEMBU
-- Satuan harga didefinisikan secara eksplisit:
--   - harga_min & harga_max  : kisaran harga per EKOR (Rp/ekor)
--   - harga_per_kg_acuan     : harga acuan bobot hidup per KG (Rp/kg) untuk
--                              menghitung estimasi nilai pasar di laporan stok
--   - ambang_stok_minimal    : ambang peringatan stok menipis khusus ras ini;
--                              jika NULL, otomatis mengikuti pengaturan global
--                              'ambang_stok_menipis'
-- ----------------------------------------------------------------------------
CREATE TABLE ras_lembu (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kode_ras VARCHAR(20) NOT NULL,
    nama_ras VARCHAR(100) NOT NULL,
    harga_min DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Kisaran harga minimum per ekor (Rp/ekor)',
    harga_max DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Kisaran harga maksimum per ekor (Rp/ekor)',
    harga_per_kg_acuan DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Harga acuan bobot hidup per kg (Rp/kg) untuk estimasi nilai pasar',
    ambang_stok_minimal INT UNSIGNED NULL DEFAULT NULL COMMENT 'Ambang stok minimal per ras; NULL mengikuti pengaturan.ambang_stok_menipis',
    karakteristik TEXT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_ras_kode UNIQUE (kode_ras),
    CONSTRAINT uq_ras_nama UNIQUE (nama_ras)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. MASTER KANDANG / BLOK
-- ----------------------------------------------------------------------------
CREATE TABLE kandang (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kode_kandang VARCHAR(20) NOT NULL,
    nama_kandang VARCHAR(100) NOT NULL,
    lokasi VARCHAR(150) NOT NULL,
    kapasitas INT UNSIGNED NOT NULL,
    keterangan TEXT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_kandang_kode UNIQUE (kode_kandang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. MASTER PEMASOK / PETERNAK MITRA
-- ----------------------------------------------------------------------------
CREATE TABLE pemasok (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nama_pemasok VARCHAR(120) NOT NULL,
    kontak VARCHAR(50) NOT NULL,
    alamat TEXT NOT NULL,
    keterangan TEXT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. MASTER PELANGGAN
-- ----------------------------------------------------------------------------
CREATE TABLE pelanggan (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nama_pelanggan VARCHAR(120) NOT NULL,
    tipe_pelanggan ENUM('pedagang_daging', 'panitia_kurban', 'perorangan') NOT NULL DEFAULT 'perorangan',
    kontak VARCHAR(50) NOT NULL,
    alamat TEXT NOT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = aktif, 0 = nonaktif',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pelanggan_tipe (tipe_pelanggan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. HEADER PEMBELIAN (TERNAK MASUK)
-- ----------------------------------------------------------------------------
CREATE TABLE pembelian (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    no_nota VARCHAR(30) NOT NULL COMMENT 'Nomor otomatis format PB-YYYYMM-XXXX',
    tanggal_pembelian DATE NOT NULL,
    pemasok_id INT UNSIGNED NOT NULL,
    total_ekor INT UNSIGNED NOT NULL DEFAULT 0,
    total_harga DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    catatan TEXT NULL,
    petugas_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pembelian_no_nota UNIQUE (no_nota),
    CONSTRAINT fk_pembelian_pemasok FOREIGN KEY (pemasok_id) REFERENCES pemasok (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pembelian_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_pembelian_tanggal (tanggal_pembelian),
    INDEX idx_pembelian_pemasok (pemasok_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. STOK TERNAK INDIVIDU (PER EKOR)
-- Catatan:
--   - ear_tag wajib unik secara global di seluruh database.
--   - pembelian_id boleh NULL khusus untuk data stok awal yang sudah ada di
--     kandang sebelum sistem mulai digunakan; untuk ternak dari transaksi
--     pembelian, pembelian_id wajib terisi otomatis oleh modul pembelian.
-- ----------------------------------------------------------------------------
CREATE TABLE lembu (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ear_tag VARCHAR(50) NOT NULL COMMENT 'Nomor ear tag unik per ekor lembu',
    ras_id INT UNSIGNED NOT NULL,
    jenis_kelamin ENUM('jantan', 'betina') NOT NULL,
    umur_bulan SMALLINT UNSIGNED NOT NULL COMMENT 'Perkiraan umur dalam satuan bulan',
    bobot_awal_kg DECIMAL(8,2) NOT NULL COMMENT 'Bobot saat pertama kali masuk kandang (kg)',
    bobot_terkini_kg DECIMAL(8,2) NOT NULL COMMENT 'Bobot terbaru (kg), selalu disinkronkan dari riwayat_bobot',
    kandang_id INT UNSIGNED NOT NULL,
    harga_beli DECIMAL(15,2) NOT NULL COMMENT 'Nilai perolehan lembu per ekor (Rp)',
    pemasok_id INT UNSIGNED NOT NULL,
    pembelian_id INT UNSIGNED NULL COMMENT 'NULL hanya untuk data stok awal sebelum sistem dipakai',
    tanggal_masuk DATE NOT NULL,
    status ENUM('tersedia', 'booking', 'terjual', 'sakit_karantina') NOT NULL DEFAULT 'tersedia',
    catatan TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_lembu_ear_tag UNIQUE (ear_tag),
    CONSTRAINT fk_lembu_ras FOREIGN KEY (ras_id) REFERENCES ras_lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_lembu_kandang FOREIGN KEY (kandang_id) REFERENCES kandang (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_lembu_pemasok FOREIGN KEY (pemasok_id) REFERENCES pemasok (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_lembu_pembelian FOREIGN KEY (pembelian_id) REFERENCES pembelian (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_lembu_status (status),
    INDEX idx_lembu_ras_status (ras_id, status),
    INDEX idx_lembu_kandang_status (kandang_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. DETAIL PEMBELIAN (PER EKOR)
-- ----------------------------------------------------------------------------
CREATE TABLE pembelian_detail (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    pembelian_id INT UNSIGNED NOT NULL,
    lembu_id INT UNSIGNED NOT NULL COMMENT '1 baris detail pembelian menghasilkan tepat 1 individu lembu',
    ear_tag VARCHAR(50) NOT NULL COMMENT 'Snapshot ear tag saat transaksi pembelian',
    ras_id INT UNSIGNED NOT NULL,
    jenis_kelamin ENUM('jantan', 'betina') NOT NULL,
    umur_bulan SMALLINT UNSIGNED NOT NULL,
    bobot_beli_kg DECIMAL(8,2) NOT NULL,
    metode_harga ENUM('per_ekor', 'per_kg') NOT NULL DEFAULT 'per_ekor',
    harga_satuan DECIMAL(15,2) NOT NULL COMMENT 'Harga per ekor atau per kg sesuai metode_harga',
    subtotal DECIMAL(15,2) NOT NULL COMMENT 'Total harga beli ekor ini (Rp)',
    kandang_tujuan_id INT UNSIGNED NOT NULL,
    CONSTRAINT uq_pembelian_detail_lembu UNIQUE (lembu_id),
    CONSTRAINT fk_pd_pembelian FOREIGN KEY (pembelian_id) REFERENCES pembelian (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pd_lembu FOREIGN KEY (lembu_id) REFERENCES lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pd_ras FOREIGN KEY (ras_id) REFERENCES ras_lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pd_kandang FOREIGN KEY (kandang_tujuan_id) REFERENCES kandang (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_pd_pembelian (pembelian_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. RIWAYAT PENGUKURAN BOBOT BERKALA (APPEND-ONLY)
-- Setiap penimbangan baru disimpan sebagai baris baru (tidak menimpa data lama)
-- ----------------------------------------------------------------------------
CREATE TABLE riwayat_bobot (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    lembu_id INT UNSIGNED NOT NULL,
    tanggal_ukur DATE NOT NULL,
    bobot_kg DECIMAL(8,2) NOT NULL,
    catatan VARCHAR(255) NULL,
    petugas_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rb_lembu FOREIGN KEY (lembu_id) REFERENCES lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_rb_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_rb_lembu_tanggal (lembu_id, tanggal_ukur)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. KARTU STOK / RIWAYAT MUTASI PER EKOR
-- Mencatat seluruh peristiwa: masuk, pindah_kandang, ubah_status, keluar
-- ----------------------------------------------------------------------------
CREATE TABLE mutasi_lembu (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    lembu_id INT UNSIGNED NOT NULL,
    jenis_mutasi ENUM('masuk', 'pindah_kandang', 'ubah_status', 'keluar') NOT NULL,
    status_sebelum ENUM('tersedia', 'booking', 'terjual', 'sakit_karantina') NULL,
    status_sesudah ENUM('tersedia', 'booking', 'terjual', 'sakit_karantina') NULL,
    kandang_asal_id INT UNSIGNED NULL,
    kandang_tujuan_id INT UNSIGNED NULL,
    referensi_tipe ENUM('pembelian', 'penjualan', 'manual') NOT NULL DEFAULT 'manual',
    referensi_id INT UNSIGNED NULL COMMENT 'ID pembelian atau penjualan bila terkait transaksi',
    keterangan VARCHAR(255) NULL,
    petugas_id INT UNSIGNED NOT NULL,
    waktu_mutasi DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mutasi_lembu FOREIGN KEY (lembu_id) REFERENCES lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_mutasi_kandang_asal FOREIGN KEY (kandang_asal_id) REFERENCES kandang (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_mutasi_kandang_tujuan FOREIGN KEY (kandang_tujuan_id) REFERENCES kandang (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_mutasi_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_mutasi_lembu_waktu (lembu_id, waktu_mutasi),
    INDEX idx_mutasi_ref (referensi_tipe, referensi_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. HEADER PENJUALAN & BOOKING
-- Penamaan kolom dipisah tegas agar tidak membingungkan:
--   - skema_pembayaran : cara transaksi dibuat ('langsung_lunas' vs 'dp_booking')
--   - status_transaksi : tahap siklus saat ini:
--       * booking              -> DP diterima, sisa > 0     (lembu.status = 'booking')
--       * lunas_menunggu_ambil -> lunas (sisa = 0), belum diambil (lembu.status = 'booking')
--       * selesai              -> lunas & ternak diambil    (lembu.status = 'terjual', mutasi 'keluar')
--       * dibatalkan           -> booking dibatalkan        (lembu.status = 'tersedia', is_aktif = NULL)
-- ----------------------------------------------------------------------------
CREATE TABLE penjualan (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    no_faktur VARCHAR(30) NOT NULL COMMENT 'Nomor otomatis format PJ-YYYYMM-XXXX',
    no_surat_jalan VARCHAR(30) NULL COMMENT 'Nomor otomatis format SJ-YYYYMM-XXXX, terbit saat lunas/pengambilan',
    tanggal_penjualan DATE NOT NULL,
    pelanggan_id INT UNSIGNED NOT NULL,
    skema_pembayaran ENUM('langsung_lunas', 'dp_booking') NOT NULL COMMENT 'Skema awal pembayaran saat transaksi dibuat',
    status_transaksi ENUM('booking', 'lunas_menunggu_ambil', 'selesai', 'dibatalkan') NOT NULL,
    total_ekor INT UNSIGNED NOT NULL DEFAULT 0,
    total_harga DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    total_dibayar DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    sisa_pembayaran DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    tanggal_rencana_ambil DATE NULL COMMENT 'Target tanggal pengambilan ternak (penting untuk Idul Adha/hajatan)',
    tanggal_diambil DATETIME NULL COMMENT 'Waktu aktual penyerahan ternak saat status menjadi selesai',
    alasan_batal VARCHAR(255) NULL,
    dibatalkan_at DATETIME NULL,
    catatan TEXT NULL,
    petugas_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_penjualan_no_faktur UNIQUE (no_faktur),
    CONSTRAINT uq_penjualan_no_sj UNIQUE (no_surat_jalan),
    CONSTRAINT fk_penjualan_pelanggan FOREIGN KEY (pelanggan_id) REFERENCES pelanggan (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_penjualan_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_penjualan_tanggal (tanggal_penjualan),
    INDEX idx_penjualan_status (status_transaksi),
    INDEX idx_penjualan_pelanggan (pelanggan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. DETAIL PENJUALAN (PER EKOR) + KUNCI ANTI DOUBLE-SELLING
-- Proteksi anti double-selling berlapis:
--   1. Di backend: transaksi InnoDB + SELECT ... FOR UPDATE pada tabel lembu.
--   2. Di database: UNIQUE (lembu_id, is_aktif). Selama transaksi aktif/selesai,
--      is_aktif = 1 sehingga 1 lembu tidak mungkin masuk 2 penjualan aktif.
--      Jika transaksi dibatalkan, is_aktif di-set NULL agar lembu dapat dijual
--      kembali (MySQL mengizinkan banyak baris bernilai NULL pada UNIQUE key).
-- ----------------------------------------------------------------------------
CREATE TABLE penjualan_detail (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    penjualan_id INT UNSIGNED NOT NULL,
    lembu_id INT UNSIGNED NOT NULL,
    bobot_saat_jual_kg DECIMAL(8,2) NOT NULL,
    harga_jual DECIMAL(15,2) NOT NULL,
    is_aktif TINYINT(1) NULL DEFAULT 1 COMMENT '1 = transaksi aktif/selesai, NULL = transaksi dibatalkan',
    CONSTRAINT uq_penjualan_lembu_aktif UNIQUE (lembu_id, is_aktif),
    CONSTRAINT fk_pjd_penjualan FOREIGN KEY (penjualan_id) REFERENCES penjualan (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_pjd_lembu FOREIGN KEY (lembu_id) REFERENCES lembu (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_pjd_penjualan (penjualan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 15. RIWAYAT PEMBAYARAN PENJUALAN (DP, CICILAN, PELUNASAN, LUNAS)
-- Setiap pembayaran menerbitkan nomor kwitansi unik untuk pencetakan kwitansi
-- ----------------------------------------------------------------------------
CREATE TABLE pembayaran_penjualan (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    no_kwitansi VARCHAR(30) NOT NULL COMMENT 'Nomor otomatis format KW-YYYYMM-XXXX',
    penjualan_id INT UNSIGNED NOT NULL,
    tanggal_bayar DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    jenis_pembayaran ENUM('dp', 'cicilan', 'pelunasan', 'lunas') NOT NULL,
    metode_pembayaran ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai',
    jumlah_bayar DECIMAL(15,2) NOT NULL,
    catatan VARCHAR(255) NULL,
    petugas_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pembayaran_no_kwitansi UNIQUE (no_kwitansi),
    CONSTRAINT fk_bayar_penjualan FOREIGN KEY (penjualan_id) REFERENCES penjualan (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_bayar_petugas FOREIGN KEY (petugas_id) REFERENCES pengguna (id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX idx_bayar_penjualan (penjualan_id),
    INDEX idx_bayar_tanggal (tanggal_bayar)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
