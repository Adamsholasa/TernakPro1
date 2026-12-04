<?php
/**
 * Endpoint REST Modul Penjualan & Booking Ternak (/api/penjualan.php).
 *
 * Hak Akses:
 *   - GET  : admin_kasir & pemilik (daftar penjualan, detail transaksi, data cetak faktur/kwitansi/SJ)
 *   - POST : khusus admin_kasir, berdasarkan ?action= atau body.action:
 *       * buat     -> Buat penjualan langsung lunas atau DP/booking (anti double-selling FOR UPDATE)
 *       * bayar    -> Catat cicilan/pelunasan DP & terbitkan kwitansi baru
 *       * serahkan -> Konfirmasi penyerahan ternak (lunas_menunggu_ambil -> selesai + Surat Jalan + mutasi keluar)
 *       * batalkan -> Batalkan booking (kembalikan lembu -> tersedia, is_aktif = NULL, mutasi ubah_status)
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/nomor.php';

pasang_error_handler();

const STATUS_PENJUALAN_VALID = ['booking', 'lunas_menunggu_ambil', 'selesai', 'dibatalkan'];
const SKEMA_PEMBAYARAN_VALID = ['langsung_lunas', 'dp_booking'];
const METODE_BAYAR_VALID     = ['tunai', 'transfer'];

$metode = wajib_metode(['GET', 'POST']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);

    if (isset($_GET['pembayaran_id']) && $_GET['pembayaran_id'] !== '') {
        ambil_detail_kwitansi($pdo, (int) $_GET['pembayaran_id']);
    }

    if (isset($_GET['id']) && $_GET['id'] !== '') {
        ambil_detail_penjualan($pdo, ambil_id_wajib());
    }

    ambil_daftar_penjualan($pdo);
}

$aktor = wajib_peran(['admin_kasir']);
$body  = baca_json_body();
$aksi  = strtolower(bersihkan_teks($_GET['action'] ?? ($body['action'] ?? 'buat')));

switch ($aksi) {
    case 'buat':
        simpan_penjualan_baru($pdo, $body, $aktor['id']);
        break;
    case 'bayar':
        simpan_pembayaran_lanjutan($pdo, $body, $aktor['id']);
        break;
    case 'serahkan':
        serahkan_ternak($pdo, $body, $aktor['id']);
        break;
    case 'batalkan':
        batalkan_booking($pdo, $body, $aktor['id']);
        break;
    default:
        json_error('Aksi penjualan tidak dikenal.', 404);
}

/**
 * Mengambil identitas usaha dari pengaturan untuk header dokumen cetak.
 */
function ambil_info_usaha(PDO $pdo): array
{
    $stmt = $pdo->query("SELECT kunci, nilai FROM pengaturan WHERE kunci IN ('nama_usaha', 'alamat_usaha', 'telepon_usaha')");
    $map  = [];
    foreach ($stmt->fetchAll() as $row) {
        $map[$row['kunci']] = $row['nilai'];
    }
    return [
        'nama_usaha'    => (string) ($map['nama_usaha'] ?? 'Peternakan Lembu Harahap Simataniari'),
        'alamat_usaha'  => (string) ($map['alamat_usaha'] ?? ''),
        'telepon_usaha' => (string) ($map['telepon_usaha'] ?? ''),
    ];
}

/**
 * Menangani DomainException terstruktur dari dalam transaksi penjualan.
 */
function tangani_error_penjualan(DomainException $e): void
{
    $msg = $e->getMessage();
    if (strpos($msg, 'NOT_FOUND:') === 0) {
        json_error(substr($msg, 10), 404);
    }
    if (strpos($msg, 'CONFLICT:') === 0) {
        json_error(substr($msg, 9), 409);
    }
    if (strpos($msg, 'VALIDATION:') === 0) {
        json_error(substr($msg, 11), 422);
    }
    json_error($msg, 422);
}

/**
 * Mengambil daftar transaksi penjualan & booking beserta ringkasan.
 */
function ambil_daftar_penjualan(PDO $pdo): void
{
    $q          = bersihkan_teks($_GET['q'] ?? '');
    $status     = bersihkan_teks($_GET['status'] ?? '');
    $skema      = bersihkan_teks($_GET['skema_pembayaran'] ?? '');
    $tglMulai   = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai = bersihkan_teks($_GET['tanggal_selesai'] ?? '');

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(pj.no_faktur LIKE :q1 OR pj.no_surat_jalan LIKE :q2 OR c.nama_pelanggan LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($status !== '' && in_array($status, STATUS_PENJUALAN_VALID, true)) {
        $where[]           = 'pj.status_transaksi = :status';
        $params[':status'] = $status;
    }

    if ($skema !== '' && in_array($skema, SKEMA_PEMBAYARAN_VALID, true)) {
        $where[]          = 'pj.skema_pembayaran = :skema';
        $params[':skema'] = $skema;
    }

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pj.tanggal_penjualan >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }

    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pj.tanggal_penjualan <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            pj.id,
            pj.no_faktur,
            pj.no_surat_jalan,
            pj.tanggal_penjualan,
            pj.pelanggan_id,
            c.nama_pelanggan,
            c.tipe_pelanggan,
            c.kontak AS kontak_pelanggan,
            pj.skema_pembayaran,
            pj.status_transaksi,
            pj.total_ekor,
            pj.total_harga,
            pj.total_dibayar,
            pj.sisa_pembayaran,
            pj.tanggal_rencana_ambil,
            pj.tanggal_diambil,
            pj.catatan,
            pj.alasan_batal,
            u.nama_lengkap AS nama_petugas,
            (SELECT pp.id FROM pembayaran_penjualan pp WHERE pp.penjualan_id = pj.id ORDER BY pp.id DESC LIMIT 1) AS kwitansi_terakhir_id
        FROM penjualan pj
        JOIN pelanggan c ON c.id = pj.pelanggan_id
        JOIN pengguna u ON u.id = pj.petugas_id
        {$whereSql}
        ORDER BY FIELD(pj.status_transaksi, 'booking', 'lunas_menunggu_ambil', 'selesai', 'dibatalkan'), pj.tanggal_penjualan DESC, pj.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']                   = (int) $row['id'];
        $row['pelanggan_id']         = (int) $row['pelanggan_id'];
        $row['total_ekor']           = (int) $row['total_ekor'];
        $row['total_harga']          = (float) $row['total_harga'];
        $row['total_dibayar']        = (float) $row['total_dibayar'];
        $row['sisa_pembayaran']      = (float) $row['sisa_pembayaran'];
        $row['kwitansi_terakhir_id'] = $row['kwitansi_terakhir_id'] !== null ? (int) $row['kwitansi_terakhir_id'] : null;
    }
    unset($row);

    // Ringkasan aktual lintas transaksi
    $stmtSum = $pdo->query("
        SELECT
            SUM(CASE WHEN status_transaksi = 'booking' THEN 1 ELSE 0 END) AS jml_booking,
            SUM(CASE WHEN status_transaksi = 'lunas_menunggu_ambil' THEN 1 ELSE 0 END) AS jml_siap_ambil,
            SUM(CASE WHEN status_transaksi = 'selesai' THEN 1 ELSE 0 END) AS jml_selesai,
            SUM(CASE WHEN status_transaksi = 'dibatalkan' THEN 1 ELSE 0 END) AS jml_dibatalkan,
            COALESCE(SUM(CASE WHEN status_transaksi IN ('booking', 'lunas_menunggu_ambil') THEN sisa_pembayaran ELSE 0 END), 0) AS total_piutang_booking,
            COALESCE(SUM(CASE WHEN status_transaksi <> 'dibatalkan' THEN total_dibayar ELSE 0 END), 0) AS total_uang_masuk
        FROM penjualan
    ");
    $sum = $stmtSum->fetch() ?: [];

    json_success('Daftar penjualan berhasil diambil.', [
        'items'     => $rows,
        'ringkasan' => [
            'jml_booking'           => (int) ($sum['jml_booking'] ?? 0),
            'jml_siap_ambil'        => (int) ($sum['jml_siap_ambil'] ?? 0),
            'jml_selesai'           => (int) ($sum['jml_selesai'] ?? 0),
            'jml_dibatalkan'        => (int) ($sum['jml_dibatalkan'] ?? 0),
            'total_piutang_booking' => (float) ($sum['total_piutang_booking'] ?? 0),
            'total_uang_masuk'      => (float) ($sum['total_uang_masuk'] ?? 0),
        ],
    ]);
}

/**
 * Mengambil detail lengkap satu faktur penjualan beserta daftar ekor & riwayat pembayaran.
 */
function ambil_detail_penjualan(PDO $pdo, int $id): void
{
    $stmt = $pdo->prepare("
        SELECT
            pj.*,
            c.nama_pelanggan,
            c.tipe_pelanggan,
            c.kontak AS kontak_pelanggan,
            c.alamat AS alamat_pelanggan,
            u.nama_lengkap AS nama_petugas
        FROM penjualan pj
        JOIN pelanggan c ON c.id = pj.pelanggan_id
        JOIN pengguna u ON u.id = pj.petugas_id
        WHERE pj.id = :id
        LIMIT 1
    ");
    $stmt->execute([':id' => $id]);
    $header = $stmt->fetch();

    if (!$header) {
        json_error('Transaksi penjualan tidak ditemukan.', 404);
    }

    $header['id']              = (int) $header['id'];
    $header['pelanggan_id']    = (int) $header['pelanggan_id'];
    $header['total_ekor']      = (int) $header['total_ekor'];
    $header['total_harga']     = (float) $header['total_harga'];
    $header['total_dibayar']   = (float) $header['total_dibayar'];
    $header['sisa_pembayaran'] = (float) $header['sisa_pembayaran'];

    $stmtDetail = $pdo->prepare("
        SELECT
            pd.id,
            pd.lembu_id,
            l.ear_tag,
            l.jenis_kelamin,
            l.umur_bulan,
            l.status AS status_lembu_saat_ini,
            r.kode_ras,
            r.nama_ras,
            k.kode_kandang,
            k.nama_kandang,
            pd.bobot_saat_jual_kg,
            pd.harga_jual,
            pd.is_aktif
        FROM penjualan_detail pd
        JOIN lembu l ON l.id = pd.lembu_id
        JOIN ras_lembu r ON r.id = l.ras_id
        JOIN kandang k ON k.id = l.kandang_id
        WHERE pd.penjualan_id = :id
        ORDER BY pd.id ASC
    ");
    $stmtDetail->execute([':id' => $id]);
    $items = $stmtDetail->fetchAll();

    foreach ($items as &$it) {
        $it['id']                 = (int) $it['id'];
        $it['lembu_id']           = (int) $it['lembu_id'];
        $it['umur_bulan']         = (int) $it['umur_bulan'];
        $it['bobot_saat_jual_kg'] = (float) $it['bobot_saat_jual_kg'];
        $it['harga_jual']         = (float) $it['harga_jual'];
        $it['is_aktif']           = $it['is_aktif'] !== null ? (int) $it['is_aktif'] : null;
    }
    unset($it);

    $stmtBayar = $pdo->prepare("
        SELECT
            pp.id,
            pp.no_kwitansi,
            pp.tanggal_bayar,
            pp.jenis_pembayaran,
            pp.metode_pembayaran,
            pp.jumlah_bayar,
            pp.catatan,
            u.nama_lengkap AS nama_petugas
        FROM pembayaran_penjualan pp
        JOIN pengguna u ON u.id = pp.petugas_id
        WHERE pp.penjualan_id = :id
        ORDER BY pp.tanggal_bayar ASC, pp.id ASC
    ");
    $stmtBayar->execute([':id' => $id]);
    $pembayaran = $stmtBayar->fetchAll();

    foreach ($pembayaran as &$pb) {
        $pb['id']           = (int) $pb['id'];
        $pb['jumlah_bayar'] = (float) $pb['jumlah_bayar'];
    }
    unset($pb);

    json_success('Detail penjualan berhasil diambil.', [
        'penjualan'  => $header,
        'items'      => $items,
        'pembayaran' => $pembayaran,
        'usaha'      => ambil_info_usaha($pdo),
    ]);
}

/**
 * Mengambil detail satu kwitansi pembayaran untuk cetak kwitansi.
 */
function ambil_detail_kwitansi(PDO $pdo, int $pembayaranId): void
{
    if ($pembayaranId <= 0) {
        json_error('ID kwitansi tidak valid.', 400);
    }

    $stmt = $pdo->prepare("
        SELECT
            pp.*,
            pj.no_faktur,
            pj.tanggal_penjualan,
            pj.total_harga,
            pj.total_dibayar,
            pj.sisa_pembayaran,
            pj.status_transaksi,
            c.nama_pelanggan,
            c.kontak AS kontak_pelanggan,
            c.alamat AS alamat_pelanggan,
            u.nama_lengkap AS nama_petugas
        FROM pembayaran_penjualan pp
        JOIN penjualan pj ON pj.id = pp.penjualan_id
        JOIN pelanggan c ON c.id = pj.pelanggan_id
        JOIN pengguna u ON u.id = pp.petugas_id
        WHERE pp.id = :id
        LIMIT 1
    ");
    $stmt->execute([':id' => $pembayaranId]);
    $kw = $stmt->fetch();

    if (!$kw) {
        json_error('Data kwitansi pembayaran tidak ditemukan.', 404);
    }

    $kw['id']              = (int) $kw['id'];
    $kw['penjualan_id']    = (int) $kw['penjualan_id'];
    $kw['jumlah_bayar']    = (float) $kw['jumlah_bayar'];
    $kw['total_harga']     = (float) $kw['total_harga'];
    $kw['total_dibayar']   = (float) $kw['total_dibayar'];
    $kw['sisa_pembayaran'] = (float) $kw['sisa_pembayaran'];

    $stmtTags = $pdo->prepare("
        SELECT l.ear_tag, r.nama_ras
        FROM penjualan_detail pd
        JOIN lembu l ON l.id = pd.lembu_id
        JOIN ras_lembu r ON r.id = l.ras_id
        WHERE pd.penjualan_id = :penjualan_id
        ORDER BY pd.id ASC
    ");
    $stmtTags->execute([':penjualan_id' => $kw['penjualan_id']]);

    json_success('Detail kwitansi berhasil diambil.', [
        'kwitansi' => $kw,
        'ternak'   => $stmtTags->fetchAll(),
        'usaha'    => ambil_info_usaha($pdo),
    ]);
}

/**
 * Menyimpan transaksi penjualan baru (Langsung Lunas atau DP/Booking).
 * Anti double-selling ditegakkan dengan SELECT ... FOR UPDATE + UNIQUE (lembu_id, is_aktif).
 */
function simpan_penjualan_baru(PDO $pdo, array $body, int $petugasId): void
{
    $tanggalPenjualan    = bersihkan_teks($body['tanggal_penjualan'] ?? date('Y-m-d'));
    $pelangganId         = $body['pelanggan_id'] ?? null;
    $skemaPembayaran     = bersihkan_teks($body['skema_pembayaran'] ?? 'langsung_lunas');
    $sudahDiambil        = array_key_exists('sudah_diambil', $body) ? (bool) $body['sudah_diambil'] : true;
    $tanggalRencanaAmbil = bersihkan_teks($body['tanggal_rencana_ambil'] ?? '');
    $metodePembayaran    = bersihkan_teks($body['metode_pembayaran'] ?? 'tunai');
    $jumlahDp            = $body['jumlah_dp'] ?? null;
    $catatan             = bersihkan_teks($body['catatan'] ?? '');
    $itemsRaw            = $body['items'] ?? null;

    $errors = validasi_wajib([
        'tanggal_penjualan' => $tanggalPenjualan,
        'pelanggan_id'      => $pelangganId,
        'skema_pembayaran'  => $skemaPembayaran,
        'metode_pembayaran' => $metodePembayaran,
    ], [
        'tanggal_penjualan' => 'Tanggal penjualan',
        'pelanggan_id'      => 'Pelanggan',
        'skema_pembayaran'  => 'Skema pembayaran',
        'metode_pembayaran' => 'Metode pembayaran',
    ]);

    if (!isset($errors['tanggal_penjualan']) && ($err = validasi_tanggal($tanggalPenjualan, 'Tanggal penjualan'))) {
        $errors['tanggal_penjualan'] = $err;
    }
    if (!isset($errors['pelanggan_id']) && ($err = validasi_angka($pelangganId, 'Pelanggan', 1, null, true))) {
        $errors['pelanggan_id'] = $err;
    }
    if (!isset($errors['skema_pembayaran']) && ($err = validasi_enum($skemaPembayaran, SKEMA_PEMBAYARAN_VALID, 'Skema pembayaran'))) {
        $errors['skema_pembayaran'] = $err;
    }
    if (!isset($errors['metode_pembayaran']) && ($err = validasi_enum($metodePembayaran, METODE_BAYAR_VALID, 'Metode pembayaran'))) {
        $errors['metode_pembayaran'] = $err;
    }

    $butuhRencanaAmbil = ($skemaPembayaran === 'dp_booking') || ($skemaPembayaran === 'langsung_lunas' && !$sudahDiambil);
    if ($butuhRencanaAmbil && $tanggalRencanaAmbil === '') {
        $errors['tanggal_rencana_ambil'] = 'Tanggal rencana pengambilan wajib diisi untuk transaksi booking atau titip kandang.';
    } elseif ($tanggalRencanaAmbil !== '' && ($err = validasi_tanggal($tanggalRencanaAmbil, 'Tanggal rencana pengambilan'))) {
        $errors['tanggal_rencana_ambil'] = $err;
    }

    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 1000, 'Catatan'))) {
        $errors['catatan'] = $err;
    }

    if (!is_array($itemsRaw) || count($itemsRaw) === 0) {
        $errors['items'] = 'Pilih minimal 1 ekor lembu untuk dijual atau dibooking.';
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $hargaPerLembu = [];
    foreach ($itemsRaw as $idx => $item) {
        $no = $idx + 1;
        if (!is_array($item)) {
            json_error("Format item lembu ke-{$no} tidak valid.", 422);
        }
        $lembuId   = $item['lembu_id'] ?? null;
        $hargaJual = $item['harga_jual'] ?? null;

        if ($e = validasi_angka($lembuId, "Lembu baris ke-{$no}", 1, null, true)) {
            json_error($e, 422);
        }
        if ($e = validasi_angka($hargaJual, "Harga jual baris ke-{$no}", 1)) {
            json_error($e, 422);
        }

        $lIdInt = (int) $lembuId;
        if (isset($hargaPerLembu[$lIdInt])) {
            json_error('Satu ekor lembu tidak boleh dipilih lebih dari sekali dalam transaksi yang sama.', 422);
        }
        $hargaPerLembu[$lIdInt] = round((float) $hargaJual, 2);
    }

    $totalHarga = round(array_sum($hargaPerLembu), 2);
    $totalEkor  = count($hargaPerLembu);

    if ($skemaPembayaran === 'dp_booking') {
        if ($e = validasi_angka($jumlahDp, 'Nominal DP', 1)) {
            json_error($e, 422);
        }
        $dpFloat = round((float) $jumlahDp, 2);
        if ($dpFloat >= $totalHarga) {
            json_error('Nominal DP harus lebih kecil dari total harga. Jika langsung bayar penuh, pilih skema Langsung Lunas.', 422);
        }
    }

    // Urutkan ID lembu untuk mencegah deadlock bila dua transaksi berjalan bersamaan
    $lembuIds = array_keys($hargaPerLembu);
    sort($lembuIds, SORT_NUMERIC);

    $pdo->beginTransaction();
    try {
        $stmtPel = $pdo->prepare('SELECT id, nama_pelanggan, status_aktif FROM pelanggan WHERE id = :id LIMIT 1');
        $stmtPel->execute([':id' => (int) $pelangganId]);
        $pelanggan = $stmtPel->fetch();
        if (!$pelanggan || (int) $pelanggan['status_aktif'] !== 1) {
            throw new DomainException('VALIDATION:Pelanggan tidak ditemukan atau berstatus nonaktif.');
        }

        // Kunci seluruh baris lembu yang dipilih sebelum memeriksa statusnya
        $placeholders = implode(',', array_fill(0, count($lembuIds), '?'));
        $stmtLock = $pdo->prepare("
            SELECT id, ear_tag, status, bobot_terkini_kg, kandang_id
            FROM lembu
            WHERE id IN ({$placeholders})
            ORDER BY id ASC
            FOR UPDATE
        ");
        $stmtLock->execute($lembuIds);
        $lockedRows = $stmtLock->fetchAll();

        if (count($lockedRows) !== count($lembuIds)) {
            throw new DomainException('NOT_FOUND:Sebagian data lembu yang dipilih tidak ditemukan.');
        }

        $lembuMap = [];
        foreach ($lockedRows as $lr) {
            if ($lr['status'] !== 'tersedia') {
                throw new DomainException(
                    "CONFLICT:Lembu {$lr['ear_tag']} tidak dapat dijual atau dibooking karena berstatus '{$lr['status']}'."
                );
            }
            $lembuMap[(int) $lr['id']] = $lr;
        }

        $noFaktur     = buat_nomor_otomatis($pdo, 'PJ', $tanggalPenjualan);
        $noKwitansi   = buat_nomor_otomatis($pdo, 'KW', $tanggalPenjualan);
        $noSuratJalan = null;

        if ($skemaPembayaran === 'langsung_lunas') {
            $totalDibayar    = $totalHarga;
            $sisaPembayaran  = 0.00;
            $jenisPembayaran = 'lunas';
            if ($sudahDiambil) {
                $statusTransaksi = 'selesai';
                $statusLembuBaru = 'terjual';
                $noSuratJalan    = buat_nomor_otomatis($pdo, 'SJ', $tanggalPenjualan);
                $tglDiambil      = date('Y-m-d H:i:s');
            } else {
                $statusTransaksi = 'lunas_menunggu_ambil';
                $statusLembuBaru = 'booking';
                $tglDiambil      = null;
            }
        } else {
            $totalDibayar    = round((float) $jumlahDp, 2);
            $sisaPembayaran  = round($totalHarga - $totalDibayar, 2);
            $jenisPembayaran = 'dp';
            $statusTransaksi = 'booking';
            $statusLembuBaru = 'booking';
            $tglDiambil      = null;
        }

        $rencanaAmbilSql = $tanggalRencanaAmbil !== ''
            ? $tanggalRencanaAmbil
            : ($statusTransaksi === 'selesai' ? $tanggalPenjualan : null);

        if ($catatan === '') {
            $tagList = [];
            foreach ($lembuIds as $lId) {
                $tagList[] = $lembuMap[$lId]['ear_tag'];
            }
            $metodeLbl = $metodePembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai';
            $namaPel   = (string) ($pelanggan['nama_pelanggan'] ?? 'Pelanggan');
            $totalFmt  = 'Rp' . number_format($totalHarga, 0, ',', '.');
            $tagText   = implode(', ', $tagList);

            if ($skemaPembayaran === 'dp_booking') {
                $dpFmt   = 'Rp' . number_format($totalDibayar, 0, ',', '.');
                $sisaFmt = 'Rp' . number_format($sisaPembayaran, 0, ',', '.');
                $catatan = "Booking DP {$dpFmt} ({$metodeLbl}) dari total {$totalFmt}, sisa {$sisaFmt} untuk {$totalEkor} ekor ({$tagText}) a.n. {$namaPel}. Rencana ambil: {$rencanaAmbilSql}.";
            } elseif ($sudahDiambil) {
                $catatan = "Beli langsung lunas {$totalFmt} ({$metodeLbl}) untuk {$totalEkor} ekor ({$tagText}) a.n. {$namaPel}, langsung diambil pada {$tanggalPenjualan}.";
            } else {
                $catatan = "Lunas titip kandang {$totalFmt} ({$metodeLbl}) untuk {$totalEkor} ekor ({$tagText}) a.n. {$namaPel}. Rencana ambil: {$rencanaAmbilSql}.";
            }
            if (mb_strlen($catatan) > 1000) {
                $catatan = mb_substr($catatan, 0, 997) . '...';
            }
        }

        $stmtHeader = $pdo->prepare('
            INSERT INTO penjualan (
                no_faktur, no_surat_jalan, tanggal_penjualan, pelanggan_id,
                skema_pembayaran, status_transaksi, total_ekor, total_harga,
                total_dibayar, sisa_pembayaran, tanggal_rencana_ambil,
                tanggal_diambil, catatan, petugas_id
            ) VALUES (
                :no_faktur, :no_surat_jalan, :tanggal_penjualan, :pelanggan_id,
                :skema_pembayaran, :status_transaksi, :total_ekor, :total_harga,
                :total_dibayar, :sisa_pembayaran, :tanggal_rencana_ambil,
                :tanggal_diambil, :catatan, :petugas_id
            )
        ');
        $stmtHeader->execute([
            ':no_faktur'             => $noFaktur,
            ':no_surat_jalan'        => $noSuratJalan,
            ':tanggal_penjualan'     => $tanggalPenjualan,
            ':pelanggan_id'          => (int) $pelangganId,
            ':skema_pembayaran'      => $skemaPembayaran,
            ':status_transaksi'      => $statusTransaksi,
            ':total_ekor'            => $totalEkor,
            ':total_harga'           => number_format($totalHarga, 2, '.', ''),
            ':total_dibayar'         => number_format($totalDibayar, 2, '.', ''),
            ':sisa_pembayaran'       => number_format($sisaPembayaran, 2, '.', ''),
            ':tanggal_rencana_ambil' => $rencanaAmbilSql,
            ':tanggal_diambil'       => $tglDiambil,
            ':catatan'               => $catatan !== '' ? $catatan : null,
            ':petugas_id'            => $petugasId,
        ]);
        $penjualanId = (int) $pdo->lastInsertId();

        $stmtDetail = $pdo->prepare('
            INSERT INTO penjualan_detail (penjualan_id, lembu_id, bobot_saat_jual_kg, harga_jual, is_aktif)
            VALUES (:penjualan_id, :lembu_id, :bobot_saat_jual_kg, :harga_jual, 1)
        ');
        $stmtUpdLembu = $pdo->prepare('UPDATE lembu SET status = :status WHERE id = :id');
        $stmtMutasi   = $pdo->prepare("
            INSERT INTO mutasi_lembu (
                lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                keterangan, petugas_id, waktu_mutasi
            ) VALUES (
                :lembu_id, :jenis_mutasi, 'tersedia', :status_sesudah,
                :kandang_asal_id, :kandang_tujuan_id, 'penjualan', :referensi_id,
                :keterangan, :petugas_id, NOW()
            )
        ");

        foreach ($lembuIds as $lId) {
            $lr = $lembuMap[$lId];
            $stmtDetail->execute([
                ':penjualan_id'       => $penjualanId,
                ':lembu_id'           => $lId,
                ':bobot_saat_jual_kg' => $lr['bobot_terkini_kg'],
                ':harga_jual'         => number_format($hargaPerLembu[$lId], 2, '.', ''),
            ]);

            $stmtUpdLembu->execute([':status' => $statusLembuBaru, ':id' => $lId]);

            $kdgId       = (int) $lr['kandang_id'];
            $isKeluar    = $statusTransaksi === 'selesai';
            $ketMutasi   = $isKeluar
                ? "Terjual lunas dan diambil via {$noFaktur} / {$noSuratJalan}"
                : ($statusTransaksi === 'lunas_menunggu_ambil'
                    ? "Lunas menunggu pengambilan via {$noFaktur}"
                    : "Dibooking melalui {$noFaktur} (DP diterima)");

            $stmtMutasi->execute([
                ':lembu_id'          => $lId,
                ':jenis_mutasi'      => $isKeluar ? 'keluar' : 'ubah_status',
                ':status_sesudah'    => $statusLembuBaru,
                ':kandang_asal_id'   => $kdgId,
                ':kandang_tujuan_id' => $isKeluar ? null : $kdgId,
                ':referensi_id'      => $penjualanId,
                ':keterangan'        => $ketMutasi,
                ':petugas_id'        => $petugasId,
            ]);
        }

        $stmtBayar = $pdo->prepare('
            INSERT INTO pembayaran_penjualan (
                no_kwitansi, penjualan_id, tanggal_bayar, jenis_pembayaran,
                metode_pembayaran, jumlah_bayar, catatan, petugas_id
            ) VALUES (
                :no_kwitansi, :penjualan_id, NOW(), :jenis_pembayaran,
                :metode_pembayaran, :jumlah_bayar, :catatan, :petugas_id
            )
        ');
        $stmtBayar->execute([
            ':no_kwitansi'       => $noKwitansi,
            ':penjualan_id'      => $penjualanId,
            ':jenis_pembayaran'  => $jenisPembayaran,
            ':metode_pembayaran' => $metodePembayaran,
            ':jumlah_bayar'      => number_format($totalDibayar, 2, '.', ''),
            ':catatan'           => $jenisPembayaran === 'dp'
                ? "Pembayaran DP untuk faktur {$noFaktur}"
                : "Pembayaran lunas untuk faktur {$noFaktur}",
            ':petugas_id'        => $petugasId,
        ]);
        $pembayaranId = (int) $pdo->lastInsertId();

        $pdo->commit();
        json_success("Transaksi {$noFaktur} berhasil disimpan.", [
            'id'               => $penjualanId,
            'no_faktur'        => $noFaktur,
            'no_surat_jalan'   => $noSuratJalan,
            'no_kwitansi'      => $noKwitansi,
            'pembayaran_id'    => $pembayaranId,
            'status_transaksi' => $statusTransaksi,
        ], 201);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_error_penjualan($e);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ((string) $e->getCode() === '23000') {
            json_error('Salah satu lembu baru saja dibooking atau dijual oleh transaksi lain.', 409);
        }
        throw $e;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Mencatat pembayaran cicilan atau pelunasan untuk transaksi berstatus 'booking'.
 */
function simpan_pembayaran_lanjutan(PDO $pdo, array $body, int $petugasId): void
{
    $penjualanId      = ambil_id_wajib($body);
    $jumlahBayar      = $body['jumlah_bayar'] ?? null;
    $metodePembayaran = bersihkan_teks($body['metode_pembayaran'] ?? 'tunai');
    $langsungAmbil    = !empty($body['langsung_ambil']);
    $catatan          = bersihkan_teks($body['catatan'] ?? '');

    $errors = validasi_wajib([
        'jumlah_bayar'      => $jumlahBayar,
        'metode_pembayaran' => $metodePembayaran,
    ], [
        'jumlah_bayar'      => 'Jumlah pembayaran',
        'metode_pembayaran' => 'Metode pembayaran',
    ]);

    if (!isset($errors['jumlah_bayar']) && ($err = validasi_angka($jumlahBayar, 'Jumlah pembayaran', 1))) {
        $errors['jumlah_bayar'] = $err;
    }
    if (!isset($errors['metode_pembayaran']) && ($err = validasi_enum($metodePembayaran, METODE_BAYAR_VALID, 'Metode pembayaran'))) {
        $errors['metode_pembayaran'] = $err;
    }
    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 255, 'Catatan'))) {
        $errors['catatan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $bayarFloat = round((float) $jumlahBayar, 2);

    $pdo->beginTransaction();
    try {
        $stmtLock = $pdo->prepare('SELECT * FROM penjualan WHERE id = :id LIMIT 1 FOR UPDATE');
        $stmtLock->execute([':id' => $penjualanId]);
        $pj = $stmtLock->fetch();

        if (!$pj) {
            throw new DomainException('NOT_FOUND:Transaksi penjualan tidak ditemukan.');
        }
        if ($pj['status_transaksi'] !== 'booking') {
            throw new DomainException('VALIDATION:Pembayaran lanjutan hanya dapat dilakukan untuk transaksi berstatus Booking.');
        }

        $sisaSaatIni = round((float) $pj['sisa_pembayaran'], 2);
        if ($bayarFloat > $sisaSaatIni) {
            throw new DomainException('VALIDATION:Jumlah bayar melebihi sisa tagihan sebesar Rp' . number_format($sisaSaatIni, 0, ',', '.') . '.');
        }

        $totalDibayarBaru = round((float) $pj['total_dibayar'] + $bayarFloat, 2);
        $sisaBaru         = round((float) $pj['total_harga'] - $totalDibayarBaru, 2);
        if ($sisaBaru <= 0.01) {
            $sisaBaru     = 0.00;
            $totalDibayarBaru = round((float) $pj['total_harga'], 2);
        }

        $jenisBayar  = $sisaBaru === 0.00 ? 'pelunasan' : 'cicilan';
        $noKwitansi  = buat_nomor_otomatis($pdo, 'KW', date('Y-m-d'));
        $noSuratJalan = $pj['no_surat_jalan'];
        $statusBaru  = 'booking';
        $tglDiambil  = null;

        if ($sisaBaru === 0.00) {
            if ($langsungAmbil) {
                $statusBaru   = 'selesai';
                $noSuratJalan = buat_nomor_otomatis($pdo, 'SJ', date('Y-m-d'));
                $tglDiambil   = date('Y-m-d H:i:s');
            } else {
                $statusBaru = 'lunas_menunggu_ambil';
            }
        }

        $stmtUpd = $pdo->prepare('
            UPDATE penjualan
            SET total_dibayar = :total_dibayar,
                sisa_pembayaran = :sisa_pembayaran,
                status_transaksi = :status_transaksi,
                no_surat_jalan = :no_surat_jalan,
                tanggal_diambil = :tanggal_diambil
            WHERE id = :id
        ');
        $stmtUpd->execute([
            ':total_dibayar'    => number_format($totalDibayarBaru, 2, '.', ''),
            ':sisa_pembayaran'  => number_format($sisaBaru, 2, '.', ''),
            ':status_transaksi' => $statusBaru,
            ':no_surat_jalan'   => $noSuratJalan,
            ':tanggal_diambil'  => $tglDiambil,
            ':id'               => $penjualanId,
        ]);

        $stmtPay = $pdo->prepare('
            INSERT INTO pembayaran_penjualan (
                no_kwitansi, penjualan_id, tanggal_bayar, jenis_pembayaran,
                metode_pembayaran, jumlah_bayar, catatan, petugas_id
            ) VALUES (
                :no_kwitansi, :penjualan_id, NOW(), :jenis_pembayaran,
                :metode_pembayaran, :jumlah_bayar, :catatan, :petugas_id
            )
        ');
        $metodeBayarLbl = $metodePembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai';
        $bayarFmt       = 'Rp' . number_format($bayarFloat, 0, ',', '.');
        $sisaFmt        = 'Rp' . number_format($sisaBaru, 0, ',', '.');
        $catatanAutoBayar = $sisaBaru === 0.00
            ? ($statusBaru === 'selesai'
                ? "Pelunasan faktur {$pj['no_faktur']} sebesar {$bayarFmt} ({$metodeBayarLbl}), ternak langsung diambil."
                : "Pelunasan faktur {$pj['no_faktur']} sebesar {$bayarFmt} ({$metodeBayarLbl}), menunggu pengambilan.")
            : "Cicilan faktur {$pj['no_faktur']} sebesar {$bayarFmt} ({$metodeBayarLbl}), sisa tagihan {$sisaFmt}.";

        $stmtPay->execute([
            ':no_kwitansi'       => $noKwitansi,
            ':penjualan_id'      => $penjualanId,
            ':jenis_pembayaran'  => $jenisBayar,
            ':metode_pembayaran' => $metodePembayaran,
            ':jumlah_bayar'      => number_format($bayarFloat, 2, '.', ''),
            ':catatan'           => $catatan !== '' ? $catatan : $catatanAutoBayar,
            ':petugas_id'        => $petugasId,
        ]);
        $pembayaranId = (int) $pdo->lastInsertId();

        // Jika langsung diambil saat pelunasan, keluarkan ternak dari stok & catat mutasi keluar
        if ($statusBaru === 'selesai') {
            keluarkan_ternak_penjualan($pdo, $penjualanId, $pj['no_faktur'], (string) $noSuratJalan, $petugasId);
        }

        $pdo->commit();
        json_success("Pembayaran {$noKwitansi} berhasil dicatat.", [
            'penjualan_id'     => $penjualanId,
            'pembayaran_id'    => $pembayaranId,
            'no_kwitansi'      => $noKwitansi,
            'status_transaksi' => $statusBaru,
            'sisa_pembayaran'  => $sisaBaru,
            'no_surat_jalan'   => $noSuratJalan,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_error_penjualan($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Mengonfirmasi pengambilan ternak untuk transaksi berstatus 'lunas_menunggu_ambil'.
 */
function serahkan_ternak(PDO $pdo, array $body, int $petugasId): void
{
    $penjualanId = ambil_id_wajib($body);

    $pdo->beginTransaction();
    try {
        $stmtLock = $pdo->prepare('SELECT * FROM penjualan WHERE id = :id LIMIT 1 FOR UPDATE');
        $stmtLock->execute([':id' => $penjualanId]);
        $pj = $stmtLock->fetch();

        if (!$pj) {
            throw new DomainException('NOT_FOUND:Transaksi penjualan tidak ditemukan.');
        }
        if ($pj['status_transaksi'] !== 'lunas_menunggu_ambil') {
            throw new DomainException('VALIDATION:Penyerahan ternak hanya berlaku untuk transaksi yang sudah lunas dan menunggu diambil.');
        }

        $noSuratJalan = buat_nomor_otomatis($pdo, 'SJ', date('Y-m-d'));

        $stmtUpd = $pdo->prepare("
            UPDATE penjualan
            SET status_transaksi = 'selesai',
                no_surat_jalan = :no_surat_jalan,
                tanggal_diambil = NOW()
            WHERE id = :id
        ");
        $stmtUpd->execute([
            ':no_surat_jalan' => $noSuratJalan,
            ':id'             => $penjualanId,
        ]);

        keluarkan_ternak_penjualan($pdo, $penjualanId, $pj['no_faktur'], $noSuratJalan, $petugasId);

        $pdo->commit();
        json_success("Ternak untuk {$pj['no_faktur']} diserahkan. Surat Jalan {$noSuratJalan} diterbitkan.", [
            'penjualan_id'   => $penjualanId,
            'no_surat_jalan' => $noSuratJalan,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_error_penjualan($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Helper internal: mengunci seluruh lembu dalam faktur, mengubah status -> 'terjual',
 * dan mencatat mutasi 'keluar'. Wajib dipanggil di dalam transaksi aktif.
 */
function keluarkan_ternak_penjualan(PDO $pdo, int $penjualanId, string $noFaktur, string $noSuratJalan, int $petugasId): void
{
    $stmtDetail = $pdo->prepare('SELECT lembu_id FROM penjualan_detail WHERE penjualan_id = :id ORDER BY lembu_id ASC');
    $stmtDetail->execute([':id' => $penjualanId]);
    $lembuIds = array_map('intval', $stmtDetail->fetchAll(PDO::FETCH_COLUMN));

    if (!$lembuIds) {
        return;
    }

    $placeholders = implode(',', array_fill(0, count($lembuIds), '?'));
    $stmtLock     = $pdo->prepare("SELECT id, status, kandang_id FROM lembu WHERE id IN ({$placeholders}) ORDER BY id ASC FOR UPDATE");
    $stmtLock->execute($lembuIds);
    $lembuRows = $stmtLock->fetchAll();

    $stmtUpdLembu = $pdo->prepare("UPDATE lembu SET status = 'terjual' WHERE id = :id");
    $stmtMutasi   = $pdo->prepare("
        INSERT INTO mutasi_lembu (
            lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
            kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
            keterangan, petugas_id, waktu_mutasi
        ) VALUES (
            :lembu_id, 'keluar', :status_sebelum, 'terjual',
            :kandang_asal_id, NULL, 'penjualan', :referensi_id,
            :keterangan, :petugas_id, NOW()
        )
    ");

    foreach ($lembuRows as $lr) {
        $lId = (int) $lr['id'];
        $stmtUpdLembu->execute([':id' => $lId]);
        $stmtMutasi->execute([
            ':lembu_id'        => $lId,
            ':status_sebelum'  => $lr['status'],
            ':kandang_asal_id' => (int) $lr['kandang_id'],
            ':referensi_id'    => $penjualanId,
            ':keterangan'      => "Lunas dan diambil via {$noFaktur} / {$noSuratJalan}",
            ':petugas_id'      => $petugasId,
        ]);
    }
}

/**
 * Membatalkan transaksi booking / lunas_menunggu_ambil:
 * - Mengembalikan status lembu -> 'tersedia'
 * - Melepas kunci penjualan_detail.is_aktif = NULL
 * - Mencatat mutasi 'ubah_status' (booking -> tersedia)
 * - Jejak pembayaran DP tetap dipertahankan di pembayaran_penjualan
 */
function batalkan_booking(PDO $pdo, array $body, int $petugasId): void
{
    $penjualanId = ambil_id_wajib($body);
    $alasanBatal = bersihkan_teks($body['alasan_batal'] ?? '');

    if ($alasanBatal === '') {
        json_error('Alasan pembatalan wajib diisi.', 422);
    }
    if ($err = validasi_panjang($alasanBatal, 3, 255, 'Alasan pembatalan')) {
        json_error($err, 422);
    }

    $pdo->beginTransaction();
    try {
        $stmtLock = $pdo->prepare('SELECT * FROM penjualan WHERE id = :id LIMIT 1 FOR UPDATE');
        $stmtLock->execute([':id' => $penjualanId]);
        $pj = $stmtLock->fetch();

        if (!$pj) {
            throw new DomainException('NOT_FOUND:Transaksi penjualan tidak ditemukan.');
        }
        if (!in_array($pj['status_transaksi'], ['booking', 'lunas_menunggu_ambil'], true)) {
            throw new DomainException('VALIDATION:Transaksi yang sudah selesai atau sudah dibatalkan tidak dapat dibatalkan.');
        }

        $stmtUpdPj = $pdo->prepare("
            UPDATE penjualan
            SET status_transaksi = 'dibatalkan',
                alasan_batal = :alasan_batal,
                dibatalkan_at = NOW()
            WHERE id = :id
        ");
        $stmtUpdPj->execute([
            ':alasan_batal' => $alasanBatal,
            ':id'           => $penjualanId,
        ]);

        // Lepaskan kunci unik (lembu_id, is_aktif) agar lembu dapat dijual kembali
        $stmtRelease = $pdo->prepare('UPDATE penjualan_detail SET is_aktif = NULL WHERE penjualan_id = :id');
        $stmtRelease->execute([':id' => $penjualanId]);

        $stmtDetail = $pdo->prepare('SELECT lembu_id FROM penjualan_detail WHERE penjualan_id = :id ORDER BY lembu_id ASC');
        $stmtDetail->execute([':id' => $penjualanId]);
        $lembuIds = array_map('intval', $stmtDetail->fetchAll(PDO::FETCH_COLUMN));

        if ($lembuIds) {
            $placeholders = implode(',', array_fill(0, count($lembuIds), '?'));
            $stmtLockLembu = $pdo->prepare("SELECT id, status, kandang_id FROM lembu WHERE id IN ({$placeholders}) ORDER BY id ASC FOR UPDATE");
            $stmtLockLembu->execute($lembuIds);
            $lembuRows = $stmtLockLembu->fetchAll();

            $stmtUpdLembu = $pdo->prepare("UPDATE lembu SET status = 'tersedia' WHERE id = :id");
            $stmtMutasi   = $pdo->prepare("
                INSERT INTO mutasi_lembu (
                    lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                    kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                    keterangan, petugas_id, waktu_mutasi
                ) VALUES (
                    :lembu_id, 'ubah_status', :status_sebelum, 'tersedia',
                    :kandang_asal_id, :kandang_tujuan_id, 'penjualan', :referensi_id,
                    :keterangan, :petugas_id, NOW()
                )
            ");

            foreach ($lembuRows as $lr) {
                $lId   = (int) $lr['id'];
                $kdgId = (int) $lr['kandang_id'];
                $stmtUpdLembu->execute([':id' => $lId]);
                $stmtMutasi->execute([
                    ':lembu_id'          => $lId,
                    ':status_sebelum'    => $lr['status'],
                    ':kandang_asal_id'   => $kdgId,
                    ':kandang_tujuan_id' => $kdgId,
                    ':referensi_id'      => $penjualanId,
                    ':keterangan'        => "Booking {$pj['no_faktur']} dibatalkan: {$alasanBatal}",
                    ':petugas_id'        => $petugasId,
                ]);
            }
        }

        $pdo->commit();
        json_success("Booking {$pj['no_faktur']} berhasil dibatalkan. Lembu dikembalikan ke stok Tersedia.", [
            'penjualan_id' => $penjualanId,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_error_penjualan($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
