<?php
/**
 * Endpoint REST Dashboard Bento Grid (/api/dashboard.php).
 *
 * Hak Akses:
 *   - GET : admin_kasir & pemilik (ringkasan KPI, tren 6 bulan, distribusi ras,
 *           transaksi terbaru, dan pengingat operasional termasuk ambang stok per ras)
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

wajib_metode(['GET']);
$aktor = wajib_peran(['admin_kasir', 'pemilik'], false);
$pdo   = get_db();

$periodeKode = bersihkan_teks($_GET['periode'] ?? 'bulan_ini');
$hariIni     = date('Y-m-d');

switch ($periodeKode) {
    case '30_hari':
        $tglMulai  = date('Y-m-d', strtotime('-29 days'));
        $tglSelesai = $hariIni;
        $labelPeriode = '30 Hari Terakhir';
        break;
    case '3_bulan':
        $tglMulai  = date('Y-m-01', strtotime('-2 months'));
        $tglSelesai = $hariIni;
        $labelPeriode = '3 Bulan Terakhir';
        break;
    case 'tahun_ini':
        $tglMulai  = date('Y-01-01');
        $tglSelesai = $hariIni;
        $labelPeriode = 'Tahun ' . date('Y');
        break;
    case 'bulan_ini':
    default:
        $periodeKode  = 'bulan_ini';
        $tglMulai     = date('Y-m-01');
        $tglSelesai   = $hariIni;
        $labelPeriode = 'Bulan Ini (' . date('M Y') . ')';
        break;
}

// 1. Ringkasan Stok & Nilai Aset di Kandang
$stokRow = $pdo->query("
    SELECT
        SUM(CASE WHEN l.status <> 'terjual' THEN 1 ELSE 0 END) AS total_kandang,
        SUM(CASE WHEN l.status = 'tersedia' THEN 1 ELSE 0 END) AS tersedia,
        SUM(CASE WHEN l.status = 'booking' THEN 1 ELSE 0 END) AS booking,
        SUM(CASE WHEN l.status = 'sakit_karantina' THEN 1 ELSE 0 END) AS karantina,
        SUM(CASE WHEN l.status = 'terjual' THEN 1 ELSE 0 END) AS terjual_total,
        COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN l.harga_beli ELSE 0 END), 0) AS nilai_perolehan,
        COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) ELSE 0 END), 0) AS estimasi_pasar
    FROM lembu l
    JOIN ras_lembu r ON r.id = l.ras_id
")->fetch() ?: [];

// 2. Pembelian dalam periode
$stmtPb = $pdo->prepare("
    SELECT COALESCE(SUM(total_ekor), 0) AS ekor, COALESCE(SUM(total_harga), 0) AS nilai
    FROM pembelian
    WHERE tanggal_pembelian BETWEEN :m1 AND :s1
");
$stmtPb->execute([':m1' => $tglMulai, ':s1' => $tglSelesai]);
$pbRow = $stmtPb->fetch() ?: [];

// 3. Penjualan & Kas Masuk dalam periode
$stmtPj = $pdo->prepare("
    SELECT
        COALESCE(SUM(CASE WHEN status_transaksi <> 'dibatalkan' THEN total_ekor ELSE 0 END), 0) AS ekor_transaksi,
        COALESCE(SUM(CASE WHEN status_transaksi = 'selesai' THEN total_harga ELSE 0 END), 0) AS omzet_selesai,
        COALESCE(SUM(CASE WHEN status_transaksi <> 'dibatalkan' THEN total_harga ELSE 0 END), 0) AS nilai_transaksi
    FROM penjualan
    WHERE tanggal_penjualan BETWEEN :m1 AND :s1
");
$stmtPj->execute([':m1' => $tglMulai, ':s1' => $tglSelesai]);
$pjRow = $stmtPj->fetch() ?: [];

$stmtKas = $pdo->prepare("
    SELECT COALESCE(SUM(pp.jumlah_bayar), 0) AS uang_masuk
    FROM pembayaran_penjualan pp
    JOIN penjualan pj ON pj.id = pp.penjualan_id
    WHERE pj.status_transaksi <> 'dibatalkan'
      AND DATE(pp.tanggal_bayar) BETWEEN :m1 AND :s1
");
$stmtKas->execute([':m1' => $tglMulai, ':s1' => $tglSelesai]);
$kasRow = $stmtKas->fetch() ?: [];

$piutangRow = $pdo->query("
    SELECT
        SUM(CASE WHEN status_transaksi = 'booking' THEN 1 ELSE 0 END) AS jml_booking_aktif,
        SUM(CASE WHEN status_transaksi = 'lunas_menunggu_ambil' THEN 1 ELSE 0 END) AS jml_siap_ambil,
        COALESCE(SUM(sisa_pembayaran), 0) AS piutang
    FROM penjualan
    WHERE status_transaksi IN ('booking', 'lunas_menunggu_ambil')
")->fetch() ?: [];

// 4. Pengeluaran aktif dalam periode
$stmtPg = $pdo->prepare("
    SELECT COALESCE(SUM(nominal), 0) AS total_pengeluaran
    FROM pengeluaran
    WHERE status = 'aktif'
      AND tanggal_pengeluaran BETWEEN :m1 AND :s1
");
$stmtPg->execute([':m1' => $tglMulai, ':s1' => $tglSelesai]);
$pgRow = $stmtPg->fetch() ?: [];

// 5. Tren 6 Bulan Terakhir (Bulan ini mundur 5 bulan)
$namaBulanId = [
    '01' => 'Jan', '02' => 'Feb', '03' => 'Mar', '04' => 'Apr',
    '05' => 'Mei', '06' => 'Jun', '07' => 'Jul', '08' => 'Ags',
    '09' => 'Sep', '10' => 'Okt', '11' => 'Nov', '12' => 'Des',
];

$bulanAwal6 = date('Y-m-01', strtotime('-5 months'));
$trenMap    = [];
for ($i = 5; $i >= 0; $i--) {
    $ts      = strtotime("-{$i} months");
    $ym      = date('Y-m', $ts);
    $blnCode = date('m', $ts);
    $trenMap[$ym] = [
        'periode_ym'        => $ym,
        'label'             => $namaBulanId[$blnCode] . ' ' . date('y', $ts),
        'pembelian_ekor'    => 0,
        'pembelian_nilai'   => 0.0,
        'penjualan_ekor'    => 0,
        'penjualan_nilai'   => 0.0,
        'pengeluaran_nilai' => 0.0,
    ];
}

$stmtTrenPb = $pdo->prepare("
    SELECT DATE_FORMAT(tanggal_pembelian, '%Y-%m') AS ym,
           COALESCE(SUM(total_ekor), 0) AS ekor,
           COALESCE(SUM(total_harga), 0) AS nilai
    FROM pembelian
    WHERE tanggal_pembelian >= :awal
    GROUP BY ym
");
$stmtTrenPb->execute([':awal' => $bulanAwal6]);
foreach ($stmtTrenPb->fetchAll() as $r) {
    if (isset($trenMap[$r['ym']])) {
        $trenMap[$r['ym']]['pembelian_ekor']  = (int) $r['ekor'];
        $trenMap[$r['ym']]['pembelian_nilai'] = (float) $r['nilai'];
    }
}

$stmtTrenPj = $pdo->prepare("
    SELECT DATE_FORMAT(tanggal_penjualan, '%Y-%m') AS ym,
           COALESCE(SUM(total_ekor), 0) AS ekor,
           COALESCE(SUM(total_harga), 0) AS nilai
    FROM penjualan
    WHERE status_transaksi <> 'dibatalkan'
      AND tanggal_penjualan >= :awal
    GROUP BY ym
");
$stmtTrenPj->execute([':awal' => $bulanAwal6]);
foreach ($stmtTrenPj->fetchAll() as $r) {
    if (isset($trenMap[$r['ym']])) {
        $trenMap[$r['ym']]['penjualan_ekor']  = (int) $r['ekor'];
        $trenMap[$r['ym']]['penjualan_nilai'] = (float) $r['nilai'];
    }
}

$stmtTrenPg = $pdo->prepare("
    SELECT DATE_FORMAT(tanggal_pengeluaran, '%Y-%m') AS ym,
           COALESCE(SUM(nominal), 0) AS nilai
    FROM pengeluaran
    WHERE status = 'aktif'
      AND tanggal_pengeluaran >= :awal
    GROUP BY ym
");
$stmtTrenPg->execute([':awal' => $bulanAwal6]);
foreach ($stmtTrenPg->fetchAll() as $r) {
    if (isset($trenMap[$r['ym']])) {
        $trenMap[$r['ym']]['pengeluaran_nilai'] = (float) $r['nilai'];
    }
}

// 6. Distribusi Stok Berdasarkan Ras + Peringatan Ambang Stok Minimal
$rasRows = $pdo->query("
    SELECT
        r.id,
        r.kode_ras,
        r.nama_ras,
        r.ambang_stok_minimal,
        SUM(CASE WHEN l.status = 'tersedia' THEN 1 ELSE 0 END) AS jml_tersedia,
        SUM(CASE WHEN l.status = 'booking' THEN 1 ELSE 0 END) AS jml_booking,
        SUM(CASE WHEN l.status = 'sakit_karantina' THEN 1 ELSE 0 END) AS jml_karantina,
        SUM(CASE WHEN l.id IS NOT NULL AND l.status <> 'terjual' THEN 1 ELSE 0 END) AS jml_total_kandang
    FROM ras_lembu r
    LEFT JOIN lembu l ON l.ras_id = r.id
    WHERE r.status_aktif = 1
    GROUP BY r.id, r.kode_ras, r.nama_ras, r.ambang_stok_minimal
    ORDER BY jml_total_kandang DESC, r.nama_ras ASC
")->fetchAll();

$totalKandangAll = max(1, (int) ($stokRow['total_kandang'] ?? 0));
$stokPerRas      = [];
$stokMenipis     = [];

foreach ($rasRows as $rr) {
    $tersedia   = (int) $rr['jml_tersedia'];
    $ambang     = (int) $rr['ambang_stok_minimal'];
    $totalKdg   = (int) $rr['jml_total_kandang'];
    $isMenipis  = $tersedia < $ambang;

    $item = [
        'id'                  => (int) $rr['id'],
        'kode_ras'            => $rr['kode_ras'],
        'nama_ras'            => $rr['nama_ras'],
        'ambang_stok_minimal' => $ambang,
        'jml_tersedia'        => $tersedia,
        'jml_booking'         => (int) $rr['jml_booking'],
        'jml_karantina'       => (int) $rr['jml_karantina'],
        'jml_total_kandang'   => $totalKdg,
        'persen'              => $totalKandangAll > 0 ? round(($totalKdg / $totalKandangAll) * 100, 1) : 0.0,
        'is_menipis'          => $isMenipis,
    ];
    $stokPerRas[] = $item;
    if ($isMenipis) {
        $stokMenipis[] = $item;
    }
}

// 7. Transaksi Terbaru Gabungan (Penjualan, Pembelian, Pengeluaran)
$trxTerbaru = $pdo->query("
    (
        SELECT
            pj.tanggal_penjualan AS tanggal,
            pj.created_at AS waktu_buat,
            'penjualan' AS jenis,
            pj.no_faktur AS nomor,
            c.nama_pelanggan AS keterangan,
            pj.total_ekor AS jumlah_ekor,
            pj.total_harga AS nilai,
            pj.status_transaksi AS status_kode,
            pj.catatan AS catatan
        FROM penjualan pj
        JOIN pelanggan c ON c.id = pj.pelanggan_id
    )
    UNION ALL
    (
        SELECT
            pb.tanggal_pembelian AS tanggal,
            pb.created_at AS waktu_buat,
            'pembelian' AS jenis,
            pb.no_nota AS nomor,
            pm.nama_pemasok AS keterangan,
            pb.total_ekor AS jumlah_ekor,
            pb.total_harga AS nilai,
            'selesai' AS status_kode,
            pb.catatan AS catatan
        FROM pembelian pb
        JOIN pemasok pm ON pm.id = pb.pemasok_id
    )
    UNION ALL
    (
        SELECT
            pg.tanggal_pengeluaran AS tanggal,
            pg.created_at AS waktu_buat,
            'pengeluaran' AS jenis,
            pg.no_bukti AS nomor,
            pg.uraian AS keterangan,
            0 AS jumlah_ekor,
            pg.nominal AS nilai,
            pg.status AS status_kode,
            pg.catatan AS catatan
        FROM pengeluaran pg
    )
    ORDER BY tanggal DESC, waktu_buat DESC
    LIMIT 8
")->fetchAll();

foreach ($trxTerbaru as &$t) {
    $t['jumlah_ekor'] = (int) $t['jumlah_ekor'];
    $t['nilai']       = (float) $t['nilai'];
}
unset($t);

// 8. Pengingat Booking Mendekati Ambil & Ternak Karantina
$bookingSegera = $pdo->query("
    SELECT
        pj.id,
        pj.no_faktur,
        c.nama_pelanggan,
        pj.total_ekor,
        pj.sisa_pembayaran,
        pj.status_transaksi,
        pj.tanggal_rencana_ambil,
        DATEDIFF(pj.tanggal_rencana_ambil, CURDATE()) AS selisih_hari
    FROM penjualan pj
    JOIN pelanggan c ON c.id = pj.pelanggan_id
    WHERE pj.status_transaksi IN ('booking', 'lunas_menunggu_ambil')
      AND pj.tanggal_rencana_ambil IS NOT NULL
    ORDER BY pj.tanggal_rencana_ambil ASC
    LIMIT 5
")->fetchAll();
foreach ($bookingSegera as &$bs) {
    $bs['id']              = (int) $bs['id'];
    $bs['total_ekor']      = (int) $bs['total_ekor'];
    $bs['sisa_pembayaran'] = (float) $bs['sisa_pembayaran'];
    $bs['selisih_hari']    = (int) $bs['selisih_hari'];
}
unset($bs);

$karantinaRows = $pdo->query("
    SELECT l.id, l.ear_tag, r.nama_ras, k.nama_kandang
    FROM lembu l
    JOIN ras_lembu r ON r.id = l.ras_id
    JOIN kandang k ON k.id = l.kandang_id
    WHERE l.status = 'sakit_karantina'
    ORDER BY l.id DESC
    LIMIT 5
")->fetchAll();

// 9. Contoh Ternak Siap Jual (untuk galeri visual Dashboard)
$unggulanRows = $pdo->query("
    SELECT
        l.id,
        l.ear_tag,
        l.jenis_kelamin,
        l.umur_bulan,
        l.bobot_terkini_kg,
        l.untuk_kurban,
        r.kode_ras,
        r.nama_ras,
        k.nama_kandang,
        ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) AS estimasi_nilai_pasar
    FROM lembu l
    JOIN ras_lembu r ON r.id = l.ras_id
    JOIN kandang k ON k.id = l.kandang_id
    WHERE l.status = 'tersedia'
    ORDER BY l.untuk_kurban DESC, l.bobot_terkini_kg DESC, l.id ASC
    LIMIT 24
")->fetchAll();
foreach ($unggulanRows as &$ur) {
    $ur['id']                   = (int) $ur['id'];
    $ur['umur_bulan']           = (int) $ur['umur_bulan'];
    $ur['bobot_terkini_kg']     = (float) $ur['bobot_terkini_kg'];
    $ur['estimasi_nilai_pasar'] = (float) $ur['estimasi_nilai_pasar'];
    $ur['untuk_kurban']         = (int) ($ur['untuk_kurban'] ?? 0);
}
unset($ur);

json_success('Data dashboard berhasil dimuat.', [
    'peran'         => $aktor['peran'],
    'periode'       => [
        'kode'    => $periodeKode,
        'label'   => $labelPeriode,
        'mulai'   => $tglMulai,
        'selesai' => $tglSelesai,
    ],
    'kpi' => [
        'total_kandang'           => (int) ($stokRow['total_kandang'] ?? 0),
        'tersedia'                => (int) ($stokRow['tersedia'] ?? 0),
        'booking'                 => (int) ($stokRow['booking'] ?? 0),
        'karantina'               => (int) ($stokRow['karantina'] ?? 0),
        'nilai_perolehan_kandang' => (float) ($stokRow['nilai_perolehan'] ?? 0),
        'estimasi_pasar_kandang'  => (float) ($stokRow['estimasi_pasar'] ?? 0),
        'pembelian_ekor'          => (int) ($pbRow['ekor'] ?? 0),
        'pembelian_nilai'         => (float) ($pbRow['nilai'] ?? 0),
        'penjualan_ekor'          => (int) ($pjRow['ekor_transaksi'] ?? 0),
        'penjualan_omzet_selesai' => (float) ($pjRow['omzet_selesai'] ?? 0),
        'uang_masuk'              => (float) ($kasRow['uang_masuk'] ?? 0),
        'piutang_booking'         => (float) ($piutangRow['piutang'] ?? 0),
        'jml_booking_aktif'       => (int) ($piutangRow['jml_booking_aktif'] ?? 0),
        'jml_siap_ambil'          => (int) ($piutangRow['jml_siap_ambil'] ?? 0),
        'pengeluaran_nilai'       => (float) ($pgRow['total_pengeluaran'] ?? 0),
    ],
    'tren_6_bulan'      => array_values($trenMap),
    'stok_per_ras'      => $stokPerRas,
    'ternak_unggulan'   => $unggulanRows,
    'transaksi_terbaru' => $trxTerbaru,
    'pengingat' => [
        'stok_menipis'   => $stokMenipis,
        'booking_segera' => $bookingSegera,
        'karantina'      => $karantinaRows,
    ],
]);
