# Product Requirements Document (PRD) — Harahap Simataniari
**Usaha:** Peternakan Lembu Harahap Simataniari  
**Sistem:** Sistem Informasi Pengelolaan Stok, Pembelian, Penjualan, Booking, dan Pengeluaran Operasional Ternak Lembu Berbasis Web

---

## 1. Ringkasan Produk & Tujuan
Harahap Simataniari adalah aplikasi web operasional untuk mencatat inventaris ternak lembu **per ekor** (berbasis `ear_tag` unik), pembelian ternak masuk, penjualan tunai maupun *DP/booking* (terutama menjelang Idul Adha dan hajatan), pengeluaran biaya operasional peternakan, serta pelaporan keuangan dan aset bagi pemilik usaha.

### Stack Teknologi Wajib
- **Frontend:** HTML5, CSS3 (variabel CSS 3 lapis), JavaScript vanilla (`fetch()`), CDN opsional hanya untuk Chart.js, jsPDF + autoTable, dan SheetJS. Tanpa framework JS atau Tailwind.
- **Backend:** PHP native (8.x) dengan PDO (*prepared statements*, `EMULATE_PREPARES = false`), REST API JSON seragam (`status`, `message`, `data`).
- **Database:** MySQL / MariaDB (`InnoDB`, `utf8mb4_unicode_ci`), kompatibel XAMPP dan Laragon.

---

## 2. Pembagian Hak Akses (Role Matrix)

| Fitur / Modul | Pemilik (`pemilik`) | Admin / Kasir (`admin_kasir`) |
| :--- | :--- | :--- |
| Dashboard Pemantauan | Baca penuh | Ringkasan operasional |
| Master Operasional (Ras, Kandang, Pemasok, Pelanggan) | Baca referensi saja | Kelola penuh (CRUD + nonaktif) |
| Pengelolaan Stok Ternak (bobot, pindah kandang, karantina) | Pantau (baca saja) | Kelola penuh |
| Pembelian Ternak Masuk & Cetak Nota | Tidak ada akses input | Input & cetak nota |
| Penjualan, Booking DP, Pelunasan, Pembatalan & Cetak Dokumen | Tidak ada akses input | Input & cetak faktur/kwitansi/surat jalan |
| **Pengeluaran Operasional Peternakan** | **Pantau di Laporan & Dashboard** | **Input, ubah, dan batalkan pengeluaran** |
| Laporan Stok, Pembelian, Penjualan & Keuangan + Export | Baca & Export PDF/Excel | Tidak ada akses laporan pemilik |
| Manajemen Pengguna & Pengaturan Sistem | Kelola penuh | Tidak ada akses |

---

## 3. Arah Desain & Identitas Visual
- **Identitas:** **Harahap Simataniari** — *Livestock Management System* untuk **Peternakan Lembu Harahap Simataniari** (logo resmi tersimpan di `public/assets/img/logo-harahap.jpg`).
- **Gaya:** *Modern Minimalist ERP* — kombinasi **Minimalism** (utama), **Bento Grid** (khusus Dashboard), **Subtle Glassmorphism** (terbatas pada sticky topbar & backdrop dialog), serta konsistensi interaksi **Material You** (active navigation pill, tonal container, fokus jelas).
- **Palet Warna (Terverifikasi WCAG AA):**
  - *Forest Green:* `#244C3A` (sidebar & aksi utama)
  - *Sage Green:* `#477458` (item aktif & aksen sekunder)
  - *Warm Off-White:* `#F5F3EC` (kanvas utama)
  - *Charcoal:* `#252B28` (teks utama) & `#525B56` (teks sekunder)
  - *Muted Amber:* `#D5A348` dengan pasangan teks aman `#252B28` atau `#7A5410` di atas tint `#FBF4E4` (status booking & peringatan stok menipis)
- **Tipografi:** `Manrope` (heading & metrik) dan `Inter` (teks isi & tabel angka `tabular-nums`).
- **Ikon:** **Phosphor Icons (`ph:*`)** seragam melalui SVG dari `better-icons`.

---

## 4. Evaluasi & Rancangan Modul Pengeluaran (Penambahan Terencana)

### 4.1 Kebutuhan Bisnis
1. **Kategori Pengeluaran (`kategori_pengeluaran`):** mengelompokkan biaya agar mudah dianalisis pemilik, minimal mencakup:
   - Pakan & Hijauan (rumput, konsentrat, ampas tahu, mineral)
   - Kesehatan & Obat-obatan (vitamin, vaksin, dokter hewan, desinfektan)
   - Perawatan & Utilitas Kandang (listrik, air, perbaikan pagar/atap, sekam)
   - Tenaga Kerja / Upah Anak Kandang
   - Transportasi & Pengiriman Ternak
   - Operasional Lainnya
2. **Transaksi Pengeluaran (`pengeluaran`):**
   - Nomor bukti otomatis aman transaksi bersamaan (`PG-YYYYMM-XXXX`) melalui tabel `nomor_urut`.
   - Tanggal pengeluaran, kategori, uraian/keterangan biaya, metode pembayaran (`tunai` | `transfer`), nominal (`DECIMAL(15,2)`), petugas pencatat (`pengguna.id`).
   - Opsional terkait `kandang_id` atau `lembu_id` bila pengeluaran ditujukan khusus untuk satu kandang atau pengobatan satu ekor lembu tertentu (boleh `NULL` untuk biaya umum).
   - **Jejak Audit (Tanpa Hapus Fisik):** pembatalan pengeluaran memakai `status = 'dibatalkan'` + `alasan_batal` (bukan `DELETE`), sehingga riwayat kas tetap dapat diaudit.

### 4.2 Evaluasi Struktur Database Eksisting (15 Tabel)
- Tabel `pengguna`, `pengaturan`, `nomor_urut`, `kandang`, dan `lembu` pada `database/schema.sql` sudah siap dirujuk oleh modul pengeluaran tanpa mengubah kolom yang ada.
- Tidak ada tabel yang perlu di-drop atau diubah struktur kolomnya (*zero-breaking additive migration*).
- Skrip migrasi aman disediakan terpisah pada `database/migrations/001_modul_pengeluaran.sql` menggunakan `CREATE TABLE IF NOT EXISTS` dan `INSERT IGNORE`.

### 4.3 Integrasi ke Laporan Keuangan
Pada Tahap 7 (Dashboard & Laporan):
- **Laporan Pengeluaran:** filter harian, bulanan, atau rentang tanggal + filter kategori, dengan total per kategori dan export PDF/Excel.
- **Ringkasan Keuangan Periode:** menggabungkan arus kas masuk dari `pembayaran_penjualan` (atau nilai penjualan `selesai`) dikurangi pengeluaran pengadaan ternak (`pembelian`) dan pengeluaran operasional (`pengeluaran` berstatus `'aktif'`).

---

## 5. Status Pelaksanaan Tahapan
- **Tahap 1:** Skema 15 tabel & seed data (`database/schema.sql`, `database/seed.sql`) — *Selesai*
- **Tahap 2:** Fondasi backend PDO, autentikasi, CSRF, rate limit, dan layout dasar — *Selesai*
- **Tahap 3 & Prioritas 1:** Design System 3-layer Harahap Simataniari, logo Harahap, Topbar/Sidebar, serta CRUD 6 modul Master & Administrasi (`ras`, `kandang`, `pemasok`, `pelanggan`, `pengguna`, `pengaturan`) — *Selesai*
- **Tahap 4:** Pengelolaan Stok Ternak per individu (`ear_tag`), timbang bobot, pindah kandang, status karantina, dan kartu riwayat mutasi — *Selesai*
- **Tahap 5:** Pembelian Ternak Masuk multi-ekor (harga `/kg` maupun `/ekor`), penomoran atomik `PB-YYYYMM-XXXX`, dan cetak Nota Pembelian A4 — *Selesai*
- **Tahap 6:** Penjualan langsung lunas & DP/Booking, cicilan/pelunasan, penyerahan ternak, pembatalan booking dengan jejak DP + anti *double-selling* (`SELECT ... FOR UPDATE` & `is_aktif`), serta cetak Faktur, Kwitansi, dan Surat Jalan — *Selesai*
- **Modul Pengeluaran:** Migrasi aditif `database/migrations/001_modul_pengeluaran.sql` + pencatatan/edit/pembatalan audit biaya operasional (`PG-YYYYMM-XXXX`) — *Selesai*
- **Tahap 7:** Dashboard Bento Grid (KPI, tren 6 bulan, donat ras + peringatan ambang minimal, transaksi terbaru, pengingat booking/karantina) & Modul Laporan Pemilik 5 tab + Export PDF/Excel — *Selesai*
- **Tahap 8:** Audit keamanan (SAST PHP/JS, CSRF, isolasi peran, perlindungan SQL/XSS), penyempurnaan responsif desktop/tablet/HP, dan uji akhir lintas modul — *Selesai*
