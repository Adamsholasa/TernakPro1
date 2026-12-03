# Harahap Simataniari — Livestock Management System

Sistem Informasi Pengelolaan Stok, Pembelian, Penjualan, Booking, dan Pengeluaran Operasional Ternak Lembu Berbasis Web untuk **Peternakan Lembu Harahap Simataniari**.

## Ringkasan Teknologi
- **Frontend:** HTML5, CSS3 (design tokens 3 lapis), JavaScript vanilla (`fetch`), serta pustaka CDN opsional `Chart.js`, `jsPDF + autoTable`, dan `SheetJS (xlsx)`.
- **Backend:** PHP 8 native + PDO (`ERRMODE_EXCEPTION`, `EMULATE_PREPARES = false`, `utf8mb4`).
- **Database:** MySQL / MariaDB (`InnoDB`, kompatibel XAMPP & Laragon).

## Struktur Direktori Utama
- `database/schema.sql`: 15 tabel inti inventaris per ekor, transaksi, mutasi, dan penomoran atomik (`nomor_urut`).
- `database/seed.sql`: Data contoh awal (pengguna, pengaturan, ras, kandang, pemasok, pelanggan, 8 ekor lembu, pembelian, penjualan, dan booking).
- `database/migrations/001_modul_pengeluaran.sql`: Migrasi aditif untuk tabel `kategori_pengeluaran` dan `pengeluaran`.
- `database/migrations/002_kurban_dan_metode_pembelian.sql`: Migrasi aditif untuk penanda `untuk_kurban` pada `lembu` dan `metode_pembayaran` pada `pembelian`.
- `config/`: Koneksi PDO (`database.php`), contoh konfigurasi (`config.example.php`), dan konfigurasi lokal (`config.local.php`, diabaikan Git).
- `helpers/`: Respons JSON seragam (`response.php`), autentikasi/CSRF/rate-limit/peran (`auth.php`), validator (`validator.php`), dan penomoran transaksi anti-duplikat (`nomor.php`).
- `api/`: 13 endpoint REST (`auth.php`, `ras.php`, `kandang.php`, `pemasok.php`, `pelanggan.php`, `pengguna.php`, `pengaturan.php`, `lembu.php`, `pembelian.php`, `penjualan.php`, `pengeluaran.php`, `dashboard.php`, `laporan.php`).
- `public/`: Halaman antarmuka responsif (Desktop, Tablet, HP) dan folder `public/cetak/` untuk Nota Pembelian, Faktur Penjualan, Kwitansi, serta Surat Jalan A4.

## Cara Instalasi Lokal (XAMPP / Laragon)
1. Pastikan Apache / PHP 8+ dan MySQL / MariaDB aktif.
2. Impor database secara berurutan (lewat phpMyAdmin atau CLI MySQL):
   - `database/schema.sql`
   - `database/seed.sql`
   - `database/migrations/001_modul_pengeluaran.sql`
   - `database/migrations/002_kurban_dan_metode_pembelian.sql`
3. Salin `config/config.example.php` menjadi `config/config.local.php`, lalu sesuaikan `db_host`, `db_port`, `db_name`, `db_user`, dan `db_pass`.
4. Jalankan server lokal, misalnya:
   - Lewat Apache (`http://localhost/TernakPOS/public/login.html`), atau
   - Lewat PHP built-in server: `php -S 127.0.0.1:8080` pada folder proyek, lalu buka `http://127.0.0.1:8080/public/login.html`.

## Akun Contoh Pengembangan (Ganti di Lingkungan Produksi)
- **Pemilik:** username `pemilik` / password `Pemilik123!`
- **Admin / Kasir:** username `kasir` / password `Kasir123!`

> **Peringatan Keamanan:** Segera ganti seluruh password akun bawaan melalui menu **Manajemen Pengguna** dan perbarui informasi usaha di **Pengaturan Sistem** sebelum digunakan pada operasional nyata.
