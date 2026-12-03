-- ============================================================================
-- Data Awal (Seed Data) untuk Pengembangan & Pengujian
-- Sistem Informasi Pengelolaan Stok, Pembelian, dan Penjualan Ternak Lembu
--
-- PERINGATAN KEAMANAN:
-- Akun dan password di bawah ini HANYA untuk kebutuhan pengembangan / demo.
-- WAJIB mengganti password atau menonaktifkan akun bawaan sebelum aplikasi
-- digunakan di lingkungan produksi / operasional nyata.
--
-- Kredensial uji pengembangan:
--   - Pemilik     : username = pemilik  | password = Pemilik123!
--   - Admin/Kasir : username = kasir    | password = Kasir123!
-- ============================================================================

USE ternak_pos;

-- ----------------------------------------------------------------------------
-- 1. PENGGUNA (Password menggunakan hash bcrypt $2y$10$ kompatibel password_verify)
-- ----------------------------------------------------------------------------
INSERT INTO pengguna (id, username, password_hash, nama_lengkap, peran, status_aktif) VALUES
(1, 'pemilik', '$2y$10$EPG8mQtJ.4tcyIViR4Zjv.zaO8Q3iaFLweSdu0s1HwhF.hEV3jB06', 'H. Budi Santoso', 'pemilik', 1),
(2, 'kasir',   '$2y$10$Fds.FX57TAD/x1i2oI/8Fuxb8nLNs.eVPURr1DBYjLXVaQFSmujX2', 'Rina Lestari',    'admin_kasir', 1);

-- ----------------------------------------------------------------------------
-- 2. PENGATURAN SISTEM
-- ----------------------------------------------------------------------------
INSERT INTO pengaturan (kunci, nilai, keterangan) VALUES
('ambang_stok_menipis', '3', 'Ambang batas global stok tersedia minimal per ras (ekor) jika ras tidak mengatur nilai khusus'),
('nama_usaha', 'CV Ternak Lembu Makmur Jaya', 'Nama usaha yang dicetak pada nota, faktur, kwitansi, dan surat jalan'),
('alamat_usaha', 'Jl. Raya Peternakan No. 45, Kec. Ngemplak, Kab. Boyolali, Jawa Tengah', 'Alamat usaha pada dokumen cetak'),
('telepon_usaha', '0812-3456-7890', 'Nomor kontak usaha pada dokumen cetak');

-- ----------------------------------------------------------------------------
-- 3. MASTER RAS LEMBU
-- harga_min & harga_max = Rp/ekor | harga_per_kg_acuan = Rp/kg bobot hidup
-- ambang_stok_minimal NULL berarti otomatis mengikuti pengaturan.ambang_stok_menipis
-- ----------------------------------------------------------------------------
INSERT INTO ras_lembu (id, kode_ras, nama_ras, harga_min, harga_max, harga_per_kg_acuan, ambang_stok_minimal, karakteristik, status_aktif) VALUES
(1, 'LIM', 'Limousin',              22000000.00, 36000000.00, 58000.00, 2,    'Postur besar, otot padat, bulu merah kecokelatan; favorit kurban kelas super.', 1),
(2, 'SIM', 'Simental',              21000000.00, 34000000.00, 57000.00, 2,    'Pertumbuhan bobot cepat, bulu cokelat-putih pada wajah; banyak diminati panitia kurban.', 1),
(3, 'BRH', 'Brahman',               18000000.00, 28000000.00, 54000.00, NULL, 'Tahan cuaca tropis, punuk menonjol; cocok untuk penggemukan dan pedagang daging.', 1),
(4, 'BAL', 'Sapi Bali',             14000000.00, 21000000.00, 52000.00, NULL, 'Persentase karkas tinggi, adaptif, warna merah bata hingga kehitaman pada jantan dewasa.', 1),
(5, 'PO',  'Peranakan Ongole (PO)', 16000000.00, 25000000.00, 50000.00, NULL, 'Bulu putih keabu-abuan, jinak, favorit pedagang daging dan kurban ekonomis.', 1);

-- ----------------------------------------------------------------------------
-- 4. MASTER KANDANG / BLOK
-- ----------------------------------------------------------------------------
INSERT INTO kandang (id, kode_kandang, nama_kandang, lokasi, kapasitas, keterangan, status_aktif) VALUES
(1, 'KDG-A', 'Kandang Blok A',    'Sisi Utara - Penggemukan Utama',  15, 'Untuk ras besar (Limousin, Simental, Brahman)', 1),
(2, 'KDG-B', 'Kandang Blok B',    'Sisi Timur - Siap Jual & Kurban', 15, 'Etalase ternak siap jual dan pesanan booking', 1),
(3, 'KDG-C', 'Kandang Blok C',    'Sisi Selatan - Sapi Lokal',       12, 'Untuk Sapi Bali dan Peranakan Ongole (PO)', 1),
(4, 'KDG-K', 'Kandang Karantina', 'Sisi Barat - Isolasi Kesehatan',   5, 'Khusus observasi dan perawatan ternak sakit', 1);

-- ----------------------------------------------------------------------------
-- 5. MASTER PEMASOK / PETERNAK MITRA
-- ----------------------------------------------------------------------------
INSERT INTO pemasok (id, nama_pemasok, kontak, alamat, keterangan, status_aktif) VALUES
(1, 'Koperasi Peternak Merapi Sejahtera', '0813-2201-4411', 'Ds. Cepogo, Kec. Cepogo, Kab. Boyolali', 'Mitra rutin ras Limousin dan Simental', 1),
(2, 'UD Sumber Ternak Madura',            '0815-7740-8822', 'Jl. Raya Kamal No. 12, Kab. Bangkalan',  'Pemasok Sapi Bali dan PO', 1),
(3, 'Kelompok Tani Ternak Wonogiri',      '0821-9901-3344', 'Ds. Pracimantoro, Kab. Wonogiri',        'Peternak mitra lokal', 1);

-- ----------------------------------------------------------------------------
-- 6. MASTER PELANGGAN
-- ----------------------------------------------------------------------------
INSERT INTO pelanggan (id, nama_pelanggan, tipe_pelanggan, kontak, alamat, status_aktif) VALUES
(1, 'Panitia Kurban Masjid Al-Ikhlas',    'panitia_kurban',  '0812-8877-1001', 'Jl. Slamet Riyadi No. 110, Surakarta', 1),
(2, 'PD Daging Segar Berkah',             'pedagang_daging', '0819-4455-2002', 'Pasar Legi Blok C No. 8, Surakarta',   1),
(3, 'Bapak Hendra Wijaya',                'perorangan',      '0857-3311-3003', 'Perum Griya Indah Blok D-7, Kartasura', 1),
(4, 'Panitia Kurban Yayasan Nurul Huda',  'panitia_kurban',  '0811-6622-4004', 'Jl. Adi Sucipto No. 25, Karanganyar',  1);

-- ----------------------------------------------------------------------------
-- 7. HEADER PEMBELIAN CONTOH
-- ----------------------------------------------------------------------------
INSERT INTO pembelian (id, no_nota, tanggal_pembelian, pemasok_id, total_ekor, total_harga, catatan, petugas_id) VALUES
(1, 'PB-202611-0001', '2026-11-15', 1, 4, 92440000.00, 'Pengadaan stok penggemukan bulan November', 2),
(2, 'PB-202612-0001', '2026-12-01', 2, 3, 55380000.00, 'Penambahan stok awal Desember', 2);

-- ----------------------------------------------------------------------------
-- 8. STOK LEMBU INDIVIDU (PER EKOR)
-- 7 ekor berasal dari pembelian (id 1..7), 1 ekor stok awal sebelum sistem (id 8, pembelian_id = NULL)
-- ----------------------------------------------------------------------------
INSERT INTO lembu (id, ear_tag, ras_id, jenis_kelamin, umur_bulan, bobot_awal_kg, bobot_terkini_kg, kandang_id, harga_beli, pemasok_id, pembelian_id, tanggal_masuk, status, catatan) VALUES
(1, 'ET-LIM-001', 1, 'jantan', 24, 450.00, 472.50, 1, 25000000.00, 1, 1,    '2026-11-15', 'tersedia',        'Sehat, nafsu makan baik'),
(2, 'ET-LIM-002', 1, 'jantan', 26, 480.00, 495.00, 2, 25440000.00, 1, 1,    '2026-11-15', 'booking',         'Sudah dibooking Panitia Kurban Masjid Al-Ikhlas'),
(3, 'ET-SIM-001', 2, 'jantan', 22, 430.00, 445.00, 1, 23500000.00, 1, 1,    '2026-11-15', 'terjual',         'Terjual lunas dan sudah diambil pembeli'),
(4, 'ET-BRH-001', 3, 'jantan', 20, 370.00, 378.00, 1, 18500000.00, 1, 1,    '2026-11-15', 'tersedia',        'Kondisi prima'),
(5, 'ET-SIM-002', 2, 'jantan', 24, 440.00, 440.00, 2, 24000000.00, 2, 2,    '2026-12-01', 'tersedia',        'Siap ditawarkan untuk kurban/hajatan'),
(6, 'ET-BAL-001', 4, 'jantan', 20, 310.00, 310.00, 3, 14880000.00, 2, 2,    '2026-12-01', 'tersedia',        'Karkas bagus, siap jual'),
(7, 'ET-PO-001',  5, 'betina', 22, 340.00, 340.00, 4, 16500000.00, 2, 2,    '2026-12-01', 'sakit_karantina', 'Observasi demam ringan di kandang karantina'),
(8, 'ET-BAL-002', 4, 'jantan', 24, 330.00, 342.00, 3, 15800000.00, 3, NULL, '2026-10-20', 'tersedia',        'Stok awal kandang sebelum pencatatan sistem dimulai');

-- ----------------------------------------------------------------------------
-- 9. DETAIL PEMBELIAN CONTOH
-- ----------------------------------------------------------------------------
INSERT INTO pembelian_detail (pembelian_id, lembu_id, ear_tag, ras_id, jenis_kelamin, umur_bulan, bobot_beli_kg, metode_harga, harga_satuan, subtotal, kandang_tujuan_id) VALUES
(1, 1, 'ET-LIM-001', 1, 'jantan', 24, 450.00, 'per_ekor', 25000000.00, 25000000.00, 1),
(1, 2, 'ET-LIM-002', 1, 'jantan', 26, 480.00, 'per_kg',      53000.00, 25440000.00, 2),
(1, 3, 'ET-SIM-001', 2, 'jantan', 22, 430.00, 'per_ekor', 23500000.00, 23500000.00, 1),
(1, 4, 'ET-BRH-001', 3, 'jantan', 20, 370.00, 'per_kg',      50000.00, 18500000.00, 1),
(2, 5, 'ET-SIM-002', 2, 'jantan', 24, 440.00, 'per_ekor', 24000000.00, 24000000.00, 2),
(2, 6, 'ET-BAL-001', 4, 'jantan', 20, 310.00, 'per_kg',      48000.00, 14880000.00, 3),
(2, 7, 'ET-PO-001',  5, 'betina', 22, 340.00, 'per_ekor', 16500000.00, 16500000.00, 3);

-- ----------------------------------------------------------------------------
-- 10. RIWAYAT PENGUKURAN BOBOT BERKALA
-- ----------------------------------------------------------------------------
INSERT INTO riwayat_bobot (lembu_id, tanggal_ukur, bobot_kg, catatan, petugas_id) VALUES
(1, '2026-11-15', 450.00, 'Bobot awal saat pembelian PB-202611-0001', 2),
(1, '2026-12-01', 472.50, 'Penimbangan berkala (+22,5 kg)', 2),
(2, '2026-11-15', 480.00, 'Bobot awal saat pembelian PB-202611-0001', 2),
(2, '2026-12-01', 495.00, 'Penimbangan berkala sebelum booking (+15 kg)', 2),
(3, '2026-11-15', 430.00, 'Bobot awal saat pembelian PB-202611-0001', 2),
(3, '2026-12-01', 445.00, 'Penimbangan sebelum penjualan (+15 kg)', 2),
(4, '2026-11-15', 370.00, 'Bobot awal saat pembelian PB-202611-0001', 2),
(4, '2026-12-01', 378.00, 'Penimbangan berkala (+8 kg)', 2),
(5, '2026-12-01', 440.00, 'Bobot awal saat pembelian PB-202612-0001', 2),
(6, '2026-12-01', 310.00, 'Bobot awal saat pembelian PB-202612-0001', 2),
(7, '2026-12-01', 340.00, 'Bobot awal saat pembelian PB-202612-0001', 2),
(8, '2026-10-20', 330.00, 'Bobot awal inventarisasi stok awal', 2),
(8, '2026-11-30', 342.00, 'Penimbangan berkala (+12 kg)', 2);

-- ----------------------------------------------------------------------------
-- 11. PENJUALAN, DETAIL PENJUALAN & PEMBAYARAN CONTOH
-- ----------------------------------------------------------------------------
INSERT INTO penjualan (id, no_faktur, no_surat_jalan, tanggal_penjualan, pelanggan_id, skema_pembayaran, status_transaksi, total_ekor, total_harga, total_dibayar, sisa_pembayaran, tanggal_rencana_ambil, tanggal_diambil, catatan, petugas_id) VALUES
(1, 'PJ-202612-0001', 'SJ-202612-0001', '2026-12-01', 2, 'langsung_lunas', 'selesai', 1, 26800000.00, 26800000.00,        0.00, '2026-12-01', '2026-12-01 14:30:00', 'Pembelian langsung lunas dan diambil hari yang sama', 2),
(2, 'PJ-202612-0002', NULL,             '2026-12-02', 1, 'dp_booking',     'booking', 1, 29500000.00, 10000000.00, 19500000.00, '2026-12-20', NULL,                  'Booking dengan DP, pelunasan sebelum pengambilan', 2);

INSERT INTO penjualan_detail (penjualan_id, lembu_id, bobot_saat_jual_kg, harga_jual, is_aktif) VALUES
(1, 3, 445.00, 26800000.00, 1),
(2, 2, 495.00, 29500000.00, 1);

INSERT INTO pembayaran_penjualan (no_kwitansi, penjualan_id, tanggal_bayar, jenis_pembayaran, metode_pembayaran, jumlah_bayar, catatan, petugas_id) VALUES
('KW-202612-0001', 1, '2026-12-01 13:15:00', 'lunas', 'transfer', 26800000.00, 'Pelunasan penuh via transfer bank', 2),
('KW-202612-0002', 2, '2026-12-02 10:05:00', 'dp',    'transfer', 10000000.00, 'DP booking 1 ekor Limousin ET-LIM-002', 2);

-- ----------------------------------------------------------------------------
-- 12. KARTU STOK / MUTASI LEMBU CONTOH
-- ----------------------------------------------------------------------------
INSERT INTO mutasi_lembu (lembu_id, jenis_mutasi, status_sebelum, status_sesudah, kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id, keterangan, petugas_id, waktu_mutasi) VALUES
(8, 'masuk',          NULL,       'tersedia',        NULL, 3, 'manual',    NULL, 'Pencatatan stok awal sebelum sistem berjalan', 2, '2026-10-20 08:00:00'),
(1, 'masuk',          NULL,       'tersedia',        NULL, 1, 'pembelian', 1,    'Masuk dari pembelian PB-202611-0001', 2, '2026-11-15 09:00:00'),
(2, 'masuk',          NULL,       'tersedia',        NULL, 2, 'pembelian', 1,    'Masuk dari pembelian PB-202611-0001', 2, '2026-11-15 09:00:00'),
(3, 'masuk',          NULL,       'tersedia',        NULL, 1, 'pembelian', 1,    'Masuk dari pembelian PB-202611-0001', 2, '2026-11-15 09:00:00'),
(4, 'masuk',          NULL,       'tersedia',        NULL, 1, 'pembelian', 1,    'Masuk dari pembelian PB-202611-0001', 2, '2026-11-15 09:00:00'),
(5, 'masuk',          NULL,       'tersedia',        NULL, 2, 'pembelian', 2,    'Masuk dari pembelian PB-202612-0001', 2, '2026-12-01 08:30:00'),
(6, 'masuk',          NULL,       'tersedia',        NULL, 3, 'pembelian', 2,    'Masuk dari pembelian PB-202612-0001', 2, '2026-12-01 08:30:00'),
(7, 'masuk',          NULL,       'tersedia',        NULL, 3, 'pembelian', 2,    'Masuk dari pembelian PB-202612-0001', 2, '2026-12-01 08:30:00'),
(3, 'keluar',         'tersedia', 'terjual',         1,    NULL, 'penjualan', 1, 'Terjual lunas dan diambil via PJ-202612-0001 / SJ-202612-0001', 2, '2026-12-01 14:30:00'),
(7, 'pindah_kandang', 'tersedia', 'tersedia',        3,    4,    'manual',    NULL, 'Dipindah ke kandang karantina untuk observasi kesehatan', 2, '2026-12-01 16:00:00'),
(7, 'ubah_status',    'tersedia', 'sakit_karantina', 4,    4,    'manual',    NULL, 'Status diubah ke sakit/karantina karena demam ringan', 2, '2026-12-01 16:05:00'),
(2, 'ubah_status',    'tersedia', 'booking',         2,    2,    'penjualan', 2, 'Dibooking melalui PJ-202612-0002 (DP diterima)', 2, '2026-12-02 10:05:00');

-- ----------------------------------------------------------------------------
-- 13. SINKRONISASI PENGHITUNG NOMOR OTOMATIS
-- Menyesuaikan counter agar transaksi baru melanjutkan nomor tanpa duplikat
-- ----------------------------------------------------------------------------
INSERT INTO nomor_urut (prefix, periode, nomor_terakhir) VALUES
('PB', '202611', 1),
('PB', '202612', 1),
('PJ', '202612', 2),
('SJ', '202612', 1),
('KW', '202612', 2);
