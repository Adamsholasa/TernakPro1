-- ============================================================================
-- Migrasi Aman 002: Penanda Tersedia untuk Kurban & Metode Pembayaran Pembelian
-- Sifat: ADDITIVE & IDEMPOTENT (tidak menghapus atau merusak data yang ada)
-- Kompatibel: MySQL 8.0+ (Laragon) & MariaDB 10.4+ (XAMPP / Docker)
-- ============================================================================

USE ternak_pos;

-- ----------------------------------------------------------------------------
-- 1. KOLOM `untuk_kurban` PADA TABEL `lembu`
-- Menandai apakah individu ternak tersedia / disiapkan untuk kebutuhan kurban
-- (terpisah dari status stok: tersedia / booking / sakit_karantina / terjual)
-- ----------------------------------------------------------------------------
SET @col_kurban := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'lembu'
      AND COLUMN_NAME = 'untuk_kurban'
);

SET @sql_kurban := IF(
    @col_kurban = 0,
    "ALTER TABLE lembu ADD COLUMN untuk_kurban TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = tersedia untuk kurban, 0 = reguler' AFTER status",
    'SELECT 1'
);
PREPARE stmt_kurban FROM @sql_kurban;
EXECUTE stmt_kurban;
DEALLOCATE PREPARE stmt_kurban;

SET @idx_kurban := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'lembu'
      AND INDEX_NAME = 'idx_lembu_kurban_status'
);

SET @sql_idx_kurban := IF(
    @idx_kurban = 0,
    'ALTER TABLE lembu ADD INDEX idx_lembu_kurban_status (untuk_kurban, status)',
    'SELECT 1'
);
PREPARE stmt_idx_kurban FROM @sql_idx_kurban;
EXECUTE stmt_idx_kurban;
DEALLOCATE PREPARE stmt_idx_kurban;

-- Tandai data contoh awal yang relevan untuk kurban (hanya saat kolom baru dibuat)
SET @sql_seed_kurban := IF(
    @col_kurban = 0,
    "UPDATE lembu SET untuk_kurban = 1 WHERE ear_tag IN ('ET-LIM-001', 'ET-LIM-002', 'ET-SIM-002')",
    'SELECT 1'
);
PREPARE stmt_seed_kurban FROM @sql_seed_kurban;
EXECUTE stmt_seed_kurban;
DEALLOCATE PREPARE stmt_seed_kurban;

-- ----------------------------------------------------------------------------
-- 2. KOLOM `metode_pembayaran` PADA TABEL `pembelian`
-- Menambahkan pilihan metode pembayaran (tunai / transfer) pada pembelian ternak
-- ----------------------------------------------------------------------------
SET @col_metode_pb := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'pembelian'
      AND COLUMN_NAME = 'metode_pembayaran'
);

SET @sql_metode_pb := IF(
    @col_metode_pb = 0,
    "ALTER TABLE pembelian ADD COLUMN metode_pembayaran ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai' COMMENT 'Metode pembayaran pembelian ternak' AFTER total_harga",
    'SELECT 1'
);
PREPARE stmt_metode_pb FROM @sql_metode_pb;
EXECUTE stmt_metode_pb;
DEALLOCATE PREPARE stmt_metode_pb;

SET @idx_metode_pb := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'pembelian'
      AND INDEX_NAME = 'idx_pembelian_metode'
);

SET @sql_idx_metode_pb := IF(
    @idx_metode_pb = 0,
    'ALTER TABLE pembelian ADD INDEX idx_pembelian_metode (metode_pembayaran)',
    'SELECT 1'
);
PREPARE stmt_idx_metode_pb FROM @sql_idx_metode_pb;
EXECUTE stmt_idx_metode_pb;
DEALLOCATE PREPARE stmt_idx_metode_pb;

-- Contoh data awal metode pembayaran pembelian (hanya saat kolom baru dibuat)
SET @sql_seed_pb := IF(
    @col_metode_pb = 0,
    "UPDATE pembelian SET metode_pembayaran = 'transfer' WHERE no_nota = 'PB-202611-0001'",
    'SELECT 1'
);
PREPARE stmt_seed_pb FROM @sql_seed_pb;
EXECUTE stmt_seed_pb;
DEALLOCATE PREPARE stmt_seed_pb;
