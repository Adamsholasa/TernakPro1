<?php
/**
 * Endpoint REST Modul Laporan & Analitik Pemilik (/api/laporan.php).
 *
 * Hak Akses: KHUSUS Pemilik (pemilik). Admin/Kasir ditolak HTTP 403.
 * Jenis laporan (?jenis=):
 *   - stok        : Stok ternak aktif per individu + rekap per status & ras (nilai perolehan vs estimasi pasar)
 *   - pembelian   : Rekap pengadaan/pembelian ternak masuk
 *   - penjualan   : Rekap transaksi penjualan, booking, uang masuk & sisa tagihan
 *   - pengeluaran : Rekap pengeluaran operasional peternakan & rincian per kategori
 *   - keuangan    : Arus kas & ringkasan laba operasional periode (kas masuk - pembelian - pengeluaran)
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

wajib_metode(['GET']);
wajib_peran(['pemilik']);
$pdo = get_db();

$jenis = strtolower(bersihkan_teks($_GET['jenis'] ?? 'stok'));

$stmtUsaha = $pdo->query("SELECT kunci, nilai FROM pengaturan WHERE kunci IN ('nama_usaha', 'alamat_usaha', 'telepon_usaha')");
$usahaMap  = [];
foreach ($stmtUsaha->fetchAll() as $u) {
    $usahaMap[$u['kunci']] = $u['nilai'];
}
$usaha = [
    'nama_usaha'    => (string) ($usahaMap['nama_usaha'] ?? 'Peternakan Lembu Harahap Simataniari'),
    'alamat_usaha'  => (string) ($usahaMap['alamat_usaha'] ?? ''),
    'telepon_usaha' => (string) ($usahaMap['telepon_usaha'] ?? ''),
];

switch ($jenis) {
    case 'stok':
        laporan_stok($pdo, $usaha);
        break;
    case 'pembelian':
        laporan_pembelian($pdo, $usaha);
        break;
    case 'penjualan':
        laporan_penjualan($pdo, $usaha);
        break;
    case 'pengeluaran':
        laporan_pengeluaran($pdo, $usaha);
        break;
    case 'keuangan':
        laporan_keuangan($pdo, $usaha);
        break;
    default:
        json_error('Jenis laporan tidak valid.', 400);
}

/**
 * 1. Laporan Stok & Nilai Aset (Nilai Perolehan vs Estimasi Nilai Pasar).
 */
function laporan_stok(PDO $pdo, array $usaha): void
{
    $status      = bersihkan_teks($_GET['status'] ?? '');
    $rasId       = (int) ($_GET['ras_id'] ?? 0);
    $kandangId   = (int) ($_GET['kandang_id'] ?? 0);
    $untukKurban = isset($_GET['untuk_kurban']) ? trim((string) $_GET['untuk_kurban']) : '';

    $statusValidKandang = ['tersedia', 'booking', 'sakit_karantina'];
    $where              = ["l.status <> 'terjual'"];
    $params             = [];

    if ($status !== '' && in_array($status, $statusValidKandang, true)) {
        $where[]           = 'l.status = :status';
        $params[':status'] = $status;
    }
    if ($rasId > 0) {
        $where[]           = 'l.ras_id = :ras_id';
        $params[':ras_id'] = $rasId;
    }
    if ($kandangId > 0) {
        $where[]               = 'l.kandang_id = :kandang_id';
        $params[':kandang_id'] = $kandangId;
    }
    if ($untukKurban === '1' || $untukKurban === '0') {
        $where[]                 = 'l.untuk_kurban = :untuk_kurban';
        $params[':untuk_kurban'] = (int) $untukKurban;
    }

    $whereSql = 'WHERE ' . implode(' AND ', $where);

    $stmtItems = $pdo->prepare("
        SELECT
            l.id,
            l.ear_tag,
            l.jenis_kelamin,
            l.umur_bulan,
            l.bobot_terkini_kg,
            l.harga_beli,
            r.kode_ras,
            r.nama_ras,
            r.harga_per_kg_acuan,
            ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) AS estimasi_nilai_pasar,
            k.kode_kandang,
            k.nama_kandang,
            l.status,
            l.untuk_kurban
        FROM lembu l
        JOIN ras_lembu r ON r.id = l.ras_id
        JOIN kandang k ON k.id = l.kandang_id
        {$whereSql}
        ORDER BY FIELD(l.status, 'tersedia', 'booking', 'sakit_karantina'), r.nama_ras ASC, l.ear_tag ASC
    ");
    $stmtItems->execute($params);
    $items = $stmtItems->fetchAll();

    $rekapStatusMap = [
        'tersedia'        => ['status' => 'tersedia', 'label' => 'Tersedia', 'jumlah_ekor' => 0, 'nilai_perolehan' => 0.0, 'estimasi_pasar' => 0.0],
        'booking'         => ['status' => 'booking', 'label' => 'Booking', 'jumlah_ekor' => 0, 'nilai_perolehan' => 0.0, 'estimasi_pasar' => 0.0],
        'sakit_karantina' => ['status' => 'sakit_karantina', 'label' => 'Sakit / Karantina', 'jumlah_ekor' => 0, 'nilai_perolehan' => 0.0, 'estimasi_pasar' => 0.0],
    ];
    $totalEkor       = 0;
    $totalKurban     = 0;
    $totalPerolehan  = 0.0;
    $totalPasar      = 0.0;

    foreach ($items as &$it) {
        $it['id']                   = (int) $it['id'];
        $it['umur_bulan']           = (int) $it['umur_bulan'];
        $it['bobot_terkini_kg']     = (float) $it['bobot_terkini_kg'];
        $it['harga_beli']           = (float) $it['harga_beli'];
        $it['harga_per_kg_acuan']   = (float) $it['harga_per_kg_acuan'];
        $it['estimasi_nilai_pasar'] = (float) $it['estimasi_nilai_pasar'];
        $it['untuk_kurban']         = (int) ($it['untuk_kurban'] ?? 0);

        $totalEkor++;
        if ($it['untuk_kurban'] === 1) {
            $totalKurban++;
        }
        $totalPerolehan += $it['harga_beli'];
        $totalPasar     += $it['estimasi_nilai_pasar'];

        if (isset($rekapStatusMap[$it['status']])) {
            $rekapStatusMap[$it['status']]['jumlah_ekor']++;
            $rekapStatusMap[$it['status']]['nilai_perolehan'] += $it['harga_beli'];
            $rekapStatusMap[$it['status']]['estimasi_pasar']  += $it['estimasi_nilai_pasar'];
        }
    }
    unset($it);

    // Rekap stok & ambang minimal per ras (keseluruhan kandang)
    $rekapRas = $pdo->query("
        SELECT
            r.id,
            r.kode_ras,
            r.nama_ras,
            r.ambang_stok_minimal,
            r.harga_per_kg_acuan,
            SUM(CASE WHEN l.status = 'tersedia' THEN 1 ELSE 0 END) AS jml_tersedia,
            SUM(CASE WHEN l.id IS NOT NULL AND l.status <> 'terjual' THEN 1 ELSE 0 END) AS jml_kandang,
            COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN l.harga_beli ELSE 0 END), 0) AS nilai_perolehan,
            COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) ELSE 0 END), 0) AS estimasi_pasar
        FROM ras_lembu r
        LEFT JOIN lembu l ON l.ras_id = r.id
        WHERE r.status_aktif = 1
        GROUP BY r.id, r.kode_ras, r.nama_ras, r.ambang_stok_minimal, r.harga_per_kg_acuan
        ORDER BY r.nama_ras ASC
    ")->fetchAll();
    foreach ($rekapRas as &$rr) {
        $rr['id']                  = (int) $rr['id'];
        $rr['ambang_stok_minimal'] = (int) $rr['ambang_stok_minimal'];
        $rr['harga_per_kg_acuan']  = (float) $rr['harga_per_kg_acuan'];
        $rr['jml_tersedia']        = (int) $rr['jml_tersedia'];
        $rr['jml_kandang']         = (int) $rr['jml_kandang'];
        $rr['nilai_perolehan']     = (float) $rr['nilai_perolehan'];
        $rr['estimasi_pasar']      = (float) $rr['estimasi_pasar'];
        $rr['is_menipis']          = $rr['jml_tersedia'] < $rr['ambang_stok_minimal'];
    }
    unset($rr);

    $rasList     = $pdo->query('SELECT id, nama_ras FROM ras_lembu WHERE status_aktif = 1 ORDER BY nama_ras ASC')->fetchAll();
    $kandangList = $pdo->query('SELECT id, kode_kandang, nama_kandang FROM kandang WHERE status_aktif = 1 ORDER BY kode_kandang ASC')->fetchAll();

    json_success('Laporan stok berhasil dimuat.', [
        'usaha'        => $usaha,
        'ringkasan'    => [
            'total_ekor'      => $totalEkor,
            'total_kurban'    => $totalKurban,
            'nilai_perolehan' => round($totalPerolehan, 2),
            'estimasi_pasar'  => round($totalPasar, 2),
            'potensi_selisih' => round($totalPasar - $totalPerolehan, 2),
        ],
        'rekap_status' => array_values($rekapStatusMap),
        'rekap_ras'    => $rekapRas,
        'items'        => $items,
        'opsi_filter'  => [
            'ras_list'     => $rasList,
            'kandang_list' => $kandangList,
        ],
    ]);
}

/**
 * 2. Laporan Pembelian Ternak.
 */
function laporan_pembelian(PDO $pdo, array $usaha): void
{
    $tglMulai         = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai       = bersihkan_teks($_GET['tanggal_selesai'] ?? '');
    $pemasokId        = (int) ($_GET['pemasok_id'] ?? 0);
    $metodePembayaran = strtolower(bersihkan_teks($_GET['metode_pembayaran'] ?? ''));

    $where  = [];
    $params = [];

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pb.tanggal_pembelian >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }
    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pb.tanggal_pembelian <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }
    if ($pemasokId > 0) {
        $where[]               = 'pb.pemasok_id = :pemasok_id';
        $params[':pemasok_id'] = $pemasokId;
    }
    if (in_array($metodePembayaran, ['tunai', 'transfer'], true)) {
        $where[]                      = 'pb.metode_pembayaran = :metode_pembayaran';
        $params[':metode_pembayaran'] = $metodePembayaran;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $pdo->prepare("
        SELECT
            pb.id,
            pb.no_nota,
            pb.tanggal_pembelian,
            pm.nama_pemasok,
            pb.total_ekor,
            pb.total_harga,
            pb.metode_pembayaran,
            u.nama_lengkap AS nama_petugas,
            pb.catatan
        FROM pembelian pb
        JOIN pemasok pm ON pm.id = pb.pemasok_id
        JOIN pengguna u ON u.id = pb.petugas_id
        {$whereSql}
        ORDER BY pb.tanggal_pembelian DESC, pb.id DESC
    ");
    $stmt->execute($params);
    $items = $stmt->fetchAll();

    $totalEkor     = 0;
    $totalNilai    = 0.0;
    $totalTunai    = 0.0;
    $totalTransfer = 0.0;
    foreach ($items as &$it) {
        $it['id']                = (int) $it['id'];
        $it['total_ekor']        = (int) $it['total_ekor'];
        $it['total_harga']       = (float) $it['total_harga'];
        $it['metode_pembayaran'] = (string) ($it['metode_pembayaran'] ?? 'tunai');
        $totalEkor              += $it['total_ekor'];
        $totalNilai             += $it['total_harga'];
        if ($it['metode_pembayaran'] === 'transfer') {
            $totalTransfer += $it['total_harga'];
        } else {
            $totalTunai += $it['total_harga'];
        }
    }
    unset($it);

    $pemasokList = $pdo->query('SELECT id, nama_pemasok FROM pemasok ORDER BY nama_pemasok ASC')->fetchAll();

    json_success('Laporan pembelian berhasil dimuat.', [
        'usaha'     => $usaha,
        'ringkasan' => [
            'jml_transaksi'  => count($items),
            'total_ekor'     => $totalEkor,
            'total_nilai'    => round($totalNilai, 2),
            'total_tunai'    => round($totalTunai, 2),
            'total_transfer' => round($totalTransfer, 2),
        ],
        'items'       => $items,
        'opsi_filter' => [
            'pemasok_list' => $pemasokList,
        ],
    ]);
}

/**
 * 3. Laporan Penjualan & Booking.
 */
function laporan_penjualan(PDO $pdo, array $usaha): void
{
    $tglMulai   = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai = bersihkan_teks($_GET['tanggal_selesai'] ?? '');
    $status     = bersihkan_teks($_GET['status_transaksi'] ?? '');
    $pelangganId = (int) ($_GET['pelanggan_id'] ?? 0);

    $statusValid = ['booking', 'lunas_menunggu_ambil', 'selesai', 'dibatalkan'];
    $where       = [];
    $params      = [];

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pj.tanggal_penjualan >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }
    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pj.tanggal_penjualan <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }
    if ($status !== '' && in_array($status, $statusValid, true)) {
        $where[]           = 'pj.status_transaksi = :status';
        $params[':status'] = $status;
    }
    if ($pelangganId > 0) {
        $where[]                 = 'pj.pelanggan_id = :pelanggan_id';
        $params[':pelanggan_id'] = $pelangganId;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $pdo->prepare("
        SELECT
            pj.id,
            pj.no_faktur,
            pj.no_surat_jalan,
            pj.tanggal_penjualan,
            c.nama_pelanggan,
            pj.skema_pembayaran,
            pj.status_transaksi,
            pj.total_ekor,
            pj.total_harga,
            pj.total_dibayar,
            pj.sisa_pembayaran,
            u.nama_lengkap AS nama_petugas
        FROM penjualan pj
        JOIN pelanggan c ON c.id = pj.pelanggan_id
        JOIN pengguna u ON u.id = pj.petugas_id
        {$whereSql}
        ORDER BY pj.tanggal_penjualan DESC, pj.id DESC
    ");
    $stmt->execute($params);
    $items = $stmt->fetchAll();

    $totalEkor     = 0;
    $omzetSelesai  = 0.0;
    $totalDibayar  = 0.0;
    $totalPiutang  = 0.0;

    foreach ($items as &$it) {
        $it['id']              = (int) $it['id'];
        $it['total_ekor']      = (int) $it['total_ekor'];
        $it['total_harga']     = (float) $it['total_harga'];
        $it['total_dibayar']   = (float) $it['total_dibayar'];
        $it['sisa_pembayaran'] = (float) $it['sisa_pembayaran'];

        if ($it['status_transaksi'] !== 'dibatalkan') {
            $totalEkor    += $it['total_ekor'];
            $totalDibayar += $it['total_dibayar'];
            $totalPiutang += $it['sisa_pembayaran'];
        }
        if ($it['status_transaksi'] === 'selesai') {
            $omzetSelesai += $it['total_harga'];
        }
    }
    unset($it);

    $pelangganList = $pdo->query('SELECT id, nama_pelanggan FROM pelanggan ORDER BY nama_pelanggan ASC')->fetchAll();

    json_success('Laporan penjualan berhasil dimuat.', [
        'usaha'     => $usaha,
        'ringkasan' => [
            'jml_transaksi'    => count($items),
            'total_ekor'       => $totalEkor,
            'omzet_selesai'    => round($omzetSelesai, 2),
            'total_uang_masuk' => round($totalDibayar, 2),
            'total_piutang'    => round($totalPiutang, 2),
        ],
        'items'       => $items,
        'opsi_filter' => [
            'pelanggan_list' => $pelangganList,
        ],
    ]);
}

/**
 * 4. Laporan Pengeluaran Operasional.
 */
function laporan_pengeluaran(PDO $pdo, array $usaha): void
{
    $tglMulai   = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai = bersihkan_teks($_GET['tanggal_selesai'] ?? '');
    $kategoriId = (int) ($_GET['kategori_id'] ?? 0);
    $status     = bersihkan_teks($_GET['status'] ?? '');

    $where  = [];
    $params = [];

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pg.tanggal_pengeluaran >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }
    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pg.tanggal_pengeluaran <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }
    if ($kategoriId > 0) {
        $where[]           = 'pg.kategori_id = :kat_id';
        $params[':kat_id'] = $kategoriId;
    }
    if ($status !== '' && in_array($status, ['aktif', 'dibatalkan'], true)) {
        $where[]           = 'pg.status = :status';
        $params[':status'] = $status;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $stmt = $pdo->prepare("
        SELECT
            pg.id,
            pg.no_bukti,
            pg.tanggal_pengeluaran,
            kp.kode_kategori,
            kp.nama_kategori,
            pg.uraian,
            pg.metode_pembayaran,
            pg.nominal,
            pg.status,
            k.nama_kandang,
            l.ear_tag,
            u.nama_lengkap AS nama_petugas
        FROM pengeluaran pg
        JOIN kategori_pengeluaran kp ON kp.id = pg.kategori_id
        LEFT JOIN kandang k ON k.id = pg.kandang_id
        LEFT JOIN lembu l ON l.id = pg.lembu_id
        JOIN pengguna u ON u.id = pg.petugas_id
        {$whereSql}
        ORDER BY pg.tanggal_pengeluaran DESC, pg.id DESC
    ");
    $stmt->execute($params);
    $items = $stmt->fetchAll();

    $jmlAktif      = 0;
    $jmlDibatalkan = 0;
    $totalAktif    = 0.0;
    $rekapKatMap   = [];

    foreach ($items as &$it) {
        $it['id']      = (int) $it['id'];
        $it['nominal'] = (float) $it['nominal'];

        if ($it['status'] === 'aktif') {
            $jmlAktif++;
            $totalAktif += $it['nominal'];
            $kKey = $it['kode_kategori'];
            if (!isset($rekapKatMap[$kKey])) {
                $rekapKatMap[$kKey] = [
                    'kode_kategori' => $it['kode_kategori'],
                    'nama_kategori' => $it['nama_kategori'],
                    'jumlah_trx'    => 0,
                    'total_nominal' => 0.0,
                ];
            }
            $rekapKatMap[$kKey]['jumlah_trx']++;
            $rekapKatMap[$kKey]['total_nominal'] += $it['nominal'];
        } else {
            $jmlDibatalkan++;
        }
    }
    unset($it);

    $katList = $pdo->query('SELECT id, nama_kategori FROM kategori_pengeluaran ORDER BY id ASC')->fetchAll();

    json_success('Laporan pengeluaran berhasil dimuat.', [
        'usaha'     => $usaha,
        'ringkasan' => [
            'jml_aktif'      => $jmlAktif,
            'jml_dibatalkan' => $jmlDibatalkan,
            'total_aktif'    => round($totalAktif, 2),
        ],
        'rekap_kategori' => array_values($rekapKatMap),
        'items'          => $items,
        'opsi_filter'    => [
            'kategori_list' => $katList,
        ],
    ]);
}

/**
 * 5. Laporan Keuangan & Arus Kas Periode.
 */
function laporan_keuangan(PDO $pdo, array $usaha): void
{
    $tglMulai   = bersihkan_teks($_GET['tanggal_mulai'] ?? date('Y-m-01'));
    $tglSelesai = bersihkan_teks($_GET['tanggal_selesai'] ?? date('Y-m-d'));

    if (validasi_tanggal($tglMulai, 'Tanggal mulai') !== null) {
        $tglMulai = date('Y-m-01');
    }
    if (validasi_tanggal($tglSelesai, 'Tanggal selesai') !== null) {
        $tglSelesai = date('Y-m-d');
    }

    // Pemasukan kas dari pembayaran_penjualan (hanya penjualan non-dibatalkan)
    $stmtKas = $pdo->prepare("
        SELECT
            COALESCE(SUM(pp.jumlah_bayar), 0) AS total_kas_masuk,
            COALESCE(SUM(CASE WHEN pp.metode_pembayaran = 'tunai' THEN pp.jumlah_bayar ELSE 0 END), 0) AS masuk_tunai,
            COALESCE(SUM(CASE WHEN pp.metode_pembayaran = 'transfer' THEN pp.jumlah_bayar ELSE 0 END), 0) AS masuk_transfer,
            COALESCE(SUM(CASE WHEN pp.jenis_pembayaran = 'dp' THEN pp.jumlah_bayar ELSE 0 END), 0) AS masuk_dp,
            COALESCE(SUM(CASE WHEN pp.jenis_pembayaran IN ('cicilan', 'pelunasan', 'lunas') THEN pp.jumlah_bayar ELSE 0 END), 0) AS masuk_pelunasan
        FROM pembayaran_penjualan pp
        JOIN penjualan pj ON pj.id = pp.penjualan_id
        WHERE pj.status_transaksi <> 'dibatalkan'
          AND DATE(pp.tanggal_bayar) BETWEEN :m AND :s
    ");
    $stmtKas->execute([':m' => $tglMulai, ':s' => $tglSelesai]);
    $kas = $stmtKas->fetch() ?: [];

    // Pengeluaran pembelian ternak
    $stmtPb = $pdo->prepare("
        SELECT COALESCE(SUM(total_harga), 0) AS total_pembelian,
               COALESCE(SUM(CASE WHEN metode_pembayaran = 'tunai' THEN total_harga ELSE 0 END), 0) AS pembelian_tunai,
               COALESCE(SUM(CASE WHEN metode_pembayaran = 'transfer' THEN total_harga ELSE 0 END), 0) AS pembelian_transfer,
               COALESCE(SUM(total_ekor), 0) AS ekor_beli
        FROM pembelian
        WHERE tanggal_pembelian BETWEEN :m AND :s
    ");
    $stmtPb->execute([':m' => $tglMulai, ':s' => $tglSelesai]);
    $pb = $stmtPb->fetch() ?: [];

    // Pengeluaran operasional aktif + rincian per kategori
    $stmtPg = $pdo->prepare("
        SELECT kp.kode_kategori, kp.nama_kategori,
               COUNT(pg.id) AS jml_trx,
               COALESCE(SUM(pg.nominal), 0) AS total_nominal
        FROM pengeluaran pg
        JOIN kategori_pengeluaran kp ON kp.id = pg.kategori_id
        WHERE pg.status = 'aktif'
          AND pg.tanggal_pengeluaran BETWEEN :m AND :s
        GROUP BY kp.id, kp.kode_kategori, kp.nama_kategori
        ORDER BY total_nominal DESC
    ");
    $stmtPg->execute([':m' => $tglMulai, ':s' => $tglSelesai]);
    $pgPerKat = $stmtPg->fetchAll();

    $totalPengeluaranOp = 0.0;
    foreach ($pgPerKat as &$rk) {
        $rk['jml_trx']       = (int) $rk['jml_trx'];
        $rk['total_nominal'] = (float) $rk['total_nominal'];
        $totalPengeluaranOp += $rk['total_nominal'];
    }
    unset($rk);

    // Omzet selesai & HPP aset terjual (margin penjualan ternak selesai pada periode)
    $stmtMargin = $pdo->prepare("
        SELECT
            COALESCE(SUM(pd.harga_jual), 0) AS omzet_selesai,
            COALESCE(SUM(l.harga_beli), 0) AS hpp_terjual,
            COUNT(pd.id) AS ekor_selesai
        FROM penjualan_detail pd
        JOIN penjualan pj ON pj.id = pd.penjualan_id
        JOIN lembu l ON l.id = pd.lembu_id
        WHERE pj.status_transaksi = 'selesai'
          AND pj.tanggal_penjualan BETWEEN :m AND :s
    ");
    $stmtMargin->execute([':m' => $tglMulai, ':s' => $tglSelesai]);
    $margin = $stmtMargin->fetch() ?: [];

    $kasMasuk       = (float) ($kas['total_kas_masuk'] ?? 0);
    $totalPembelian = (float) ($pb['total_pembelian'] ?? 0);
    $arusKasBersih  = round($kasMasuk - $totalPembelian - $totalPengeluaranOp, 2);

    $omzetSelesai   = (float) ($margin['omzet_selesai'] ?? 0);
    $hppTerjual     = (float) ($margin['hpp_terjual'] ?? 0);
    $marginKotor    = round($omzetSelesai - $hppTerjual, 2);
    $labaBersihEst  = round($marginKotor - $totalPengeluaranOp, 2);

    json_success('Laporan keuangan berhasil dimuat.', [
        'usaha'   => $usaha,
        'periode' => ['tanggal_mulai' => $tglMulai, 'tanggal_selesai' => $tglSelesai],
        'ringkasan' => [
            'kas_masuk'               => $kasMasuk,
            'masuk_tunai'             => (float) ($kas['masuk_tunai'] ?? 0),
            'masuk_transfer'          => (float) ($kas['masuk_transfer'] ?? 0),
            'masuk_dp'                => (float) ($kas['masuk_dp'] ?? 0),
            'masuk_pelunasan'         => (float) ($kas['masuk_pelunasan'] ?? 0),
            'total_pembelian'         => $totalPembelian,
            'pembelian_tunai'         => (float) ($pb['pembelian_tunai'] ?? 0),
            'pembelian_transfer'      => (float) ($pb['pembelian_transfer'] ?? 0),
            'ekor_beli'               => (int) ($pb['ekor_beli'] ?? 0),
            'pengeluaran_operasional' => round($totalPengeluaranOp, 2),
            'arus_kas_bersih'         => $arusKasBersih,
            'omzet_selesai'           => $omzetSelesai,
            'hpp_terjual'             => $hppTerjual,
            'ekor_selesai'            => (int) ($margin['ekor_selesai'] ?? 0),
            'margin_kotor'            => $marginKotor,
            'laba_operasional_est'    => $labaBersihEst,
        ],
        'pengeluaran_per_kategori' => $pgPerKat,
    ]);
}
