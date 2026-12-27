# Harahap Simataniari — Livestock Management System

![PHP](https://img.shields.io/badge/PHP-8%2B%20Native-777BB4?logo=php&logoColor=white)
![Database](https://img.shields.io/badge/Database-MySQL%20%2F%20MariaDB-4479A1?logo=mysql&logoColor=white)
![Frontend](https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3%20%7C%20Vanilla%20JS-F7DF1E?logo=javascript&logoColor=black)
![Architecture](https://img.shields.io/badge/API-RESTful%20JSON-blue)
![Status](https://img.shields.io/badge/Status-Public%20Repository-green)

Sistem Informasi pengelolaan stok, pembelian, penjualan, *booking* (DP), serta pengeluaran operasional ternak lembu berbasis web untuk **Peternakan Lembu Harahap Simataniari**. Dirancang responsif untuk desktop, tablet, dan ponsel, lengkap dengan dokumen cetak siap pakai (nota, faktur, kwitansi, dan surat jalan).

---

## Ringkasan Fitur & Teknologi

| Lapisan | Teknologi & Implementasi |
| :--- | :--- |
| **Frontend** | HTML5, CSS3 (*3-layer design tokens*), Vanilla JavaScript (`fetch` API), serta pustaka CDN opsional: **Chart.js**, **jsPDF + autoTable**, dan **SheetJS (`xlsx`)**. |
| **Backend** | PHP 8 native dengan **PDO** (`ERRMODE_EXCEPTION`, `EMULATE_PREPARES = false`, `utf8mb4`). |
| **Database** | MySQL / MariaDB (`InnoDB`, kompatibel dengan **Laragon** & **XAMPP**). |
| **Keamanan** | Autentikasi berbasis sesi & peran (*Pemilik* / *Admin-Kasir*), proteksi **CSRF**, *rate-limiting*, validasi server-side, serta penomoran transaksi atomik anti-duplikat. |
| **Dokumen Cetak** | Template cetak A4 di `public/cetak/` untuk **Nota Pembelian**, **Faktur Penjualan**, **Kwitansi**, dan **Surat Jalan**. |

---

## Struktur Direktori Utama

```text
TernakPOS/
├── api/                          # 13 endpoint REST JSON
│   ├── auth.php                  # Autentikasi & manajemen sesi
│   ├── dashboard.php             # Metrik & ringkasan operasional
│   ├── kandang.php               # Master data kandang
│   ├── laporan.php               # Rekapitulasi & ekspor laporan
│   ├── lembu.php                 # Inventaris ternak per ekor
│   ├── pelanggan.php             # Master data pelanggan
│   ├── pemasok.php               # Master data pemasok
│   ├── pembelian.php             # Transaksi pembelian ternak
│   ├── pengaturan.php            # Konfigurasi sistem & profil usaha
│   ├── pengguna.php              # Manajemen pengguna & peran
│   ├── pengeluaran.php           # Pencatatan pengeluaran operasional
│   ├── penjualan.php             # Transaksi penjualan & booking (DP)
│   └── ras.php                   # Master data ras ternak
├── config/
│   ├── config.example.php        # Template konfigurasi database
│   ├── config.local.php          # Konfigurasi lokal (diabaikan oleh Git)
│   └── database.php              # Koneksi PDO terpusat
├── database/
│   ├── schema.sql                # 15 tabel inti, relasi, & nomor_urut atomik
│   ├── seed.sql                  # Data contoh awal (8 ekor lembu, master data, & transaksi)
│   └── migrations/
│       ├── 001_modul_pengeluaran.sql              # Modul kategori & transaksi pengeluaran
│       └── 002_kurban_dan_metode_pembelian.sql    # Flag untuk_kurban & metode_pembayaran
├── helpers/
│   ├── auth.php                  # Auth, CSRF, rate-limit, & cek peran
│   ├── nomor.php                 # Generator nomor transaksi atomik
│   ├── response.php              # Standarisasi respons JSON
│   └── validator.php             # Validasi input server-side
├── public/                       # Halaman antarmuka responsif (Desktop, Tablet, HP)
│   └── cetak/                    # Template cetak A4 (Nota, Faktur, Kwitansi, Surat Jalan)
└── README.md
