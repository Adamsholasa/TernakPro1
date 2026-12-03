<?php
/**
 * Endpoint REST Modul Stok Ternak per Ekor (/api/lembu.php).
 *
 * Hak Akses:
 *   - GET  : admin_kasir & pemilik (daftar stok, detail individu, riwayat bobot, kartu mutasi)
 *   - POST : khusus admin_kasir, berdasarkan ?action= atau body.action:
 *       * stok_awal      -> Input stok awal sebelum sistem berjalan (pembelian_id = NULL)
 *       * update_bobot   -> Tambah pengukuran bobot baru (append-only ke riwayat_bobot)
 *       * pindah_kandang -> Pindah kandang dengan cek kapasitas & catat mutasi
 *       * ubah_status    -> Ubah status antara 'tersedia' <-> 'sakit_karantina' & catat mutasi
 *       * ubah_kurban    -> Tandai / hapus penanda tersedia untuk kurban pada lembu non-terjual
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';

pasang_error_handler();

const STATUS_LEMBU_VALID = ['tersedia', 'booking', 'terjual', 'sakit_karantina'];
const KELAMIN_VALID      = ['jantan', 'betina'];

$metode = wajib_metode(['GET', 'POST']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);

    if (isset($_GET['id']) && $_GET['id'] !== '') {
        ambil_detail_lembu($pdo, ambil_id_wajib());
    }

    ambil_daftar_lembu($pdo);
}

$aktor = wajib_peran(['admin_kasir']);
$body  = baca_json_body();
$aksi  = strtolower(bersihkan_teks($_GET['action'] ?? ($body['action'] ?? '')));

switch ($aksi) {
    case 'stok_awal':
        simpan_stok_awal($pdo, $body, $aktor['id']);
        break;
    case 'update_bobot':
        simpan_update_bobot($pdo, $body, $aktor['id']);
        break;
    case 'pindah_kandang':
        simpan_pindah_kandang($pdo, $body, $aktor['id']);
        break;
    case 'ubah_status':
        simpan_ubah_status($pdo, $body, $aktor['id']);
        break;
    case 'ubah_kurban':
        simpan_ubah_kurban($pdo, $body, $aktor['id']);
        break;
    default:
        json_error('Aksi stok ternak tidak dikenal.', 404);
}

/**
 * Mengambil daftar stok ternak beserta filter dan ringkasan nilai aset di kandang.
 */
function ambil_daftar_lembu(PDO $pdo): void
{
    $q           = bersihkan_teks($_GET['q'] ?? '');
    $status      = bersihkan_teks($_GET['status'] ?? '');
    $rasId       = isset($_GET['ras_id']) && $_GET['ras_id'] !== '' ? (int) $_GET['ras_id'] : null;
    $kandangId   = isset($_GET['kandang_id']) && $_GET['kandang_id'] !== '' ? (int) $_GET['kandang_id'] : null;
    $untukKurban = isset($_GET['untuk_kurban']) ? trim((string) $_GET['untuk_kurban']) : '';

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(l.ear_tag LIKE :q1 OR r.nama_ras LIKE :q2 OR k.nama_kandang LIKE :q3 OR p.nama_pemasok LIKE :q4)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
        $params[':q4'] = $like;
    }

    if ($status === 'di_kandang') {
        $where[] = "l.status <> 'terjual'";
    } elseif ($status !== '' && in_array($status, STATUS_LEMBU_VALID, true)) {
        $where[]           = 'l.status = :status';
        $params[':status'] = $status;
    }

    if ($rasId !== null && $rasId > 0) {
        $where[]           = 'l.ras_id = :ras_id';
        $params[':ras_id'] = $rasId;
    }

    if ($kandangId !== null && $kandangId > 0) {
        $where[]               = 'l.kandang_id = :kandang_id';
        $params[':kandang_id'] = $kandangId;
    }

    if ($untukKurban === '1' || $untukKurban === '0') {
        $where[]                 = 'l.untuk_kurban = :untuk_kurban';
        $params[':untuk_kurban'] = (int) $untukKurban;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            l.id,
            l.ear_tag,
            l.ras_id,
            r.kode_ras,
            r.nama_ras,
            r.harga_per_kg_acuan,
            l.jenis_kelamin,
            l.umur_bulan,
            l.bobot_awal_kg,
            l.bobot_terkini_kg,
            ROUND(l.bobot_terkini_kg - l.bobot_awal_kg, 2) AS selisih_bobot_kg,
            l.kandang_id,
            k.kode_kandang,
            k.nama_kandang,
            l.harga_beli,
            ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) AS estimasi_nilai_pasar,
            l.pemasok_id,
            p.nama_pemasok,
            l.pembelian_id,
            pb.no_nota AS no_nota_pembelian,
            l.tanggal_masuk,
            l.status,
            l.untuk_kurban,
            l.catatan,
            l.updated_at
        FROM lembu l
        JOIN ras_lembu r ON r.id = l.ras_id
        JOIN kandang k ON k.id = l.kandang_id
        JOIN pemasok p ON p.id = l.pemasok_id
        LEFT JOIN pembelian pb ON pb.id = l.pembelian_id
        {$whereSql}
        ORDER BY FIELD(l.status, 'tersedia', 'booking', 'sakit_karantina', 'terjual'), l.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']                   = (int) $row['id'];
        $row['ras_id']               = (int) $row['ras_id'];
        $row['kandang_id']           = (int) $row['kandang_id'];
        $row['pemasok_id']           = (int) $row['pemasok_id'];
        $row['pembelian_id']         = $row['pembelian_id'] !== null ? (int) $row['pembelian_id'] : null;
        $row['umur_bulan']           = (int) $row['umur_bulan'];
        $row['bobot_awal_kg']        = (float) $row['bobot_awal_kg'];
        $row['bobot_terkini_kg']     = (float) $row['bobot_terkini_kg'];
        $row['selisih_bobot_kg']     = (float) $row['selisih_bobot_kg'];
        $row['harga_beli']           = (float) $row['harga_beli'];
        $row['harga_per_kg_acuan']   = (float) $row['harga_per_kg_acuan'];
        $row['estimasi_nilai_pasar'] = (float) $row['estimasi_nilai_pasar'];
        $row['untuk_kurban']         = (int) ($row['untuk_kurban'] ?? 0);
    }
    unset($row);

    // Ringkasan keseluruhan di kandang (selalu akurat dari database)
    $stmtRingkasan = $pdo->query("
        SELECT
            SUM(CASE WHEN l.status = 'tersedia' THEN 1 ELSE 0 END) AS tersedia,
            SUM(CASE WHEN l.status = 'booking' THEN 1 ELSE 0 END) AS booking,
            SUM(CASE WHEN l.status = 'sakit_karantina' THEN 1 ELSE 0 END) AS sakit_karantina,
            SUM(CASE WHEN l.status = 'terjual' THEN 1 ELSE 0 END) AS terjual,
            SUM(CASE WHEN l.status <> 'terjual' THEN 1 ELSE 0 END) AS total_di_kandang,
            SUM(CASE WHEN l.status = 'tersedia' AND l.untuk_kurban = 1 THEN 1 ELSE 0 END) AS kurban_tersedia,
            SUM(CASE WHEN l.status <> 'terjual' AND l.untuk_kurban = 1 THEN 1 ELSE 0 END) AS kurban_di_kandang,
            COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN l.harga_beli ELSE 0 END), 0) AS nilai_perolehan_kandang,
            COALESCE(SUM(CASE WHEN l.status <> 'terjual' THEN ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) ELSE 0 END), 0) AS estimasi_pasar_kandang
        FROM lembu l
        JOIN ras_lembu r ON r.id = l.ras_id
    ");
    $ringkasan = $stmtRingkasan->fetch() ?: [];

    json_success('Daftar stok ternak berhasil diambil.', [
        'items'     => $rows,
        'ringkasan' => [
            'tersedia'                => (int) ($ringkasan['tersedia'] ?? 0),
            'booking'                 => (int) ($ringkasan['booking'] ?? 0),
            'sakit_karantina'         => (int) ($ringkasan['sakit_karantina'] ?? 0),
            'terjual'                 => (int) ($ringkasan['terjual'] ?? 0),
            'total_di_kandang'        => (int) ($ringkasan['total_di_kandang'] ?? 0),
            'kurban_tersedia'         => (int) ($ringkasan['kurban_tersedia'] ?? 0),
            'kurban_di_kandang'       => (int) ($ringkasan['kurban_di_kandang'] ?? 0),
            'nilai_perolehan_kandang' => (float) ($ringkasan['nilai_perolehan_kandang'] ?? 0),
            'estimasi_pasar_kandang'  => (float) ($ringkasan['estimasi_pasar_kandang'] ?? 0),
        ],
    ]);
}

/**
 * Mengambil profil lengkap 1 ekor lembu beserta riwayat bobot dan kartu mutasi.
 */
function ambil_detail_lembu(PDO $pdo, int $id): void
{
    $stmt = $pdo->prepare("
        SELECT
            l.*,
            r.kode_ras,
            r.nama_ras,
            r.harga_per_kg_acuan,
            k.kode_kandang,
            k.nama_kandang,
            k.lokasi AS lokasi_kandang,
            p.nama_pemasok,
            pb.no_nota AS no_nota_pembelian,
            ROUND(l.bobot_terkini_kg - l.bobot_awal_kg, 2) AS selisih_bobot_kg,
            ROUND(l.bobot_terkini_kg * r.harga_per_kg_acuan, 2) AS estimasi_nilai_pasar
        FROM lembu l
        JOIN ras_lembu r ON r.id = l.ras_id
        JOIN kandang k ON k.id = l.kandang_id
        JOIN pemasok p ON p.id = l.pemasok_id
        LEFT JOIN pembelian pb ON pb.id = l.pembelian_id
        WHERE l.id = :id
        LIMIT 1
    ");
    $stmt->execute([':id' => $id]);
    $lembu = $stmt->fetch();

    if (!$lembu) {
        json_error('Data lembu tidak ditemukan.', 404);
    }

    $lembu['id']                   = (int) $lembu['id'];
    $lembu['ras_id']               = (int) $lembu['ras_id'];
    $lembu['kandang_id']           = (int) $lembu['kandang_id'];
    $lembu['pemasok_id']           = (int) $lembu['pemasok_id'];
    $lembu['pembelian_id']         = $lembu['pembelian_id'] !== null ? (int) $lembu['pembelian_id'] : null;
    $lembu['umur_bulan']           = (int) $lembu['umur_bulan'];
    $lembu['bobot_awal_kg']        = (float) $lembu['bobot_awal_kg'];
    $lembu['bobot_terkini_kg']     = (float) $lembu['bobot_terkini_kg'];
    $lembu['selisih_bobot_kg']     = (float) $lembu['selisih_bobot_kg'];
    $lembu['harga_beli']           = (float) $lembu['harga_beli'];
    $lembu['harga_per_kg_acuan']   = (float) $lembu['harga_per_kg_acuan'];
    $lembu['estimasi_nilai_pasar'] = (float) $lembu['estimasi_nilai_pasar'];
    $lembu['untuk_kurban']         = (int) ($lembu['untuk_kurban'] ?? 0);

    $stmtBobot = $pdo->prepare("
        SELECT
            rb.id,
            rb.tanggal_ukur,
            rb.bobot_kg,
            rb.catatan,
            rb.created_at,
            u.nama_lengkap AS nama_petugas
        FROM riwayat_bobot rb
        JOIN pengguna u ON u.id = rb.petugas_id
        WHERE rb.lembu_id = :id
        ORDER BY rb.tanggal_ukur DESC, rb.id DESC
    ");
    $stmtBobot->execute([':id' => $id]);
    $riwayatBobot = $stmtBobot->fetchAll();
    foreach ($riwayatBobot as &$rb) {
        $rb['id']       = (int) $rb['id'];
        $rb['bobot_kg'] = (float) $rb['bobot_kg'];
    }
    unset($rb);

    $stmtMutasi = $pdo->prepare("
        SELECT
            m.id,
            m.jenis_mutasi,
            m.status_sebelum,
            m.status_sesudah,
            m.kandang_asal_id,
            ka.kode_kandang AS kode_kandang_asal,
            ka.nama_kandang AS nama_kandang_asal,
            m.kandang_tujuan_id,
            kt.kode_kandang AS kode_kandang_tujuan,
            kt.nama_kandang AS nama_kandang_tujuan,
            m.referensi_tipe,
            m.referensi_id,
            m.keterangan,
            m.waktu_mutasi,
            u.nama_lengkap AS nama_petugas
        FROM mutasi_lembu m
        LEFT JOIN kandang ka ON ka.id = m.kandang_asal_id
        LEFT JOIN kandang kt ON kt.id = m.kandang_tujuan_id
        JOIN pengguna u ON u.id = m.petugas_id
        WHERE m.lembu_id = :id
        ORDER BY m.waktu_mutasi DESC, m.id DESC
    ");
    $stmtMutasi->execute([':id' => $id]);
    $mutasi = $stmtMutasi->fetchAll();
    foreach ($mutasi as &$m) {
        $m['id']                = (int) $m['id'];
        $m['kandang_asal_id']   = $m['kandang_asal_id'] !== null ? (int) $m['kandang_asal_id'] : null;
        $m['kandang_tujuan_id'] = $m['kandang_tujuan_id'] !== null ? (int) $m['kandang_tujuan_id'] : null;
        $m['referensi_id']      = $m['referensi_id'] !== null ? (int) $m['referensi_id'] : null;
    }
    unset($m);

    json_success('Detail individu lembu berhasil diambil.', [
        'lembu'         => $lembu,
        'riwayat_bobot' => $riwayatBobot,
        'mutasi'        => $mutasi,
    ]);
}

/**
 * Mengunci baris lembu dengan SELECT ... FOR UPDATE di dalam transaksi aktif.
 */
function kunci_lembu(PDO $pdo, int $lembuId): array
{
    $stmt = $pdo->prepare('SELECT * FROM lembu WHERE id = :id LIMIT 1 FOR UPDATE');
    $stmt->execute([':id' => $lembuId]);
    $lembu = $stmt->fetch();
    if (!$lembu) {
        throw new DomainException('NOT_FOUND:Data lembu tidak ditemukan.');
    }
    return $lembu;
}

/**
 * Memastikan kandang aktif dan masih memiliki slot kosong (wajib dipanggil dalam transaksi).
 */
function pastikan_kandang_tersedia(PDO $pdo, int $kandangId): array
{
    $stmt = $pdo->prepare('SELECT id, nama_kandang, kapasitas, status_aktif FROM kandang WHERE id = :id LIMIT 1 FOR UPDATE');
    $stmt->execute([':id' => $kandangId]);
    $kandang = $stmt->fetch();

    if (!$kandang) {
        throw new DomainException('NOT_FOUND:Data kandang tujuan tidak ditemukan.');
    }
    if ((int) $kandang['status_aktif'] !== 1) {
        throw new DomainException('VALIDATION:Kandang tujuan sedang berstatus nonaktif.');
    }

    $stmtIsi = $pdo->prepare("SELECT COUNT(*) FROM lembu WHERE kandang_id = :id AND status <> 'terjual'");
    $stmtIsi->execute([':id' => $kandangId]);
    $terisi = (int) $stmtIsi->fetchColumn();

    if ($terisi >= (int) $kandang['kapasitas']) {
        throw new DomainException("VALIDATION:Kapasitas {$kandang['nama_kandang']} sudah penuh ({$terisi}/{$kandang['kapasitas']} ekor).");
    }

    return $kandang;
}

/**
 * Menangani DomainException terstruktur dari dalam blok transaksi.
 */
function tangani_domain_error(DomainException $e): void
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
 * Menambahkan data stok awal yang sudah berada di kandang sebelum sistem berjalan (pembelian_id = NULL).
 */
function simpan_stok_awal(PDO $pdo, array $body, int $petugasId): void
{
    $earTag       = strtoupper(bersihkan_teks($body['ear_tag'] ?? ''));
    $rasId        = $body['ras_id'] ?? null;
    $jenisKelamin = bersihkan_teks($body['jenis_kelamin'] ?? '');
    $umurBulan    = $body['umur_bulan'] ?? null;
    $bobotAwal    = $body['bobot_awal_kg'] ?? null;
    $kandangId    = $body['kandang_id'] ?? null;
    $hargaBeli    = $body['harga_beli'] ?? null;
    $pemasokId    = $body['pemasok_id'] ?? null;
    $tanggalMasuk = bersihkan_teks($body['tanggal_masuk'] ?? date('Y-m-d'));
    $untukKurban  = !empty($body['untuk_kurban']) && (string) $body['untuk_kurban'] !== '0' ? 1 : 0;
    $catatan      = bersihkan_teks($body['catatan'] ?? '');

    $errors = validasi_wajib([
        'ear_tag'       => $earTag,
        'ras_id'        => $rasId,
        'jenis_kelamin' => $jenisKelamin,
        'umur_bulan'    => $umurBulan,
        'bobot_awal_kg' => $bobotAwal,
        'kandang_id'    => $kandangId,
        'harga_beli'    => $hargaBeli,
        'pemasok_id'    => $pemasokId,
        'tanggal_masuk' => $tanggalMasuk,
    ], [
        'ear_tag'       => 'Ear tag',
        'ras_id'        => 'Ras lembu',
        'jenis_kelamin' => 'Jenis kelamin',
        'umur_bulan'    => 'Perkiraan umur',
        'bobot_awal_kg' => 'Bobot awal (kg)',
        'kandang_id'    => 'Kandang',
        'harga_beli'    => 'Nilai perolehan / harga beli',
        'pemasok_id'    => 'Pemasok asal',
        'tanggal_masuk' => 'Tanggal masuk',
    ]);

    if (!isset($errors['ear_tag'])) {
        if ($err = validasi_panjang($earTag, 3, 50, 'Ear tag')) {
            $errors['ear_tag'] = $err;
        } elseif (!preg_match('/^[A-Z0-9_-]+$/', $earTag)) {
            $errors['ear_tag'] = 'Ear tag hanya boleh huruf, angka, tanda hubung, atau garis bawah.';
        }
    }
    if (!isset($errors['ras_id']) && ($err = validasi_angka($rasId, 'Ras lembu', 1, null, true))) {
        $errors['ras_id'] = $err;
    }
    if (!isset($errors['jenis_kelamin']) && ($err = validasi_enum($jenisKelamin, KELAMIN_VALID, 'Jenis kelamin'))) {
        $errors['jenis_kelamin'] = $err;
    }
    if (!isset($errors['umur_bulan']) && ($err = validasi_angka($umurBulan, 'Perkiraan umur', 1, 240, true))) {
        $errors['umur_bulan'] = $err;
    }
    if (!isset($errors['bobot_awal_kg']) && ($err = validasi_angka($bobotAwal, 'Bobot awal (kg)', 20, 2000))) {
        $errors['bobot_awal_kg'] = $err;
    }
    if (!isset($errors['kandang_id']) && ($err = validasi_angka($kandangId, 'Kandang', 1, null, true))) {
        $errors['kandang_id'] = $err;
    }
    if (!isset($errors['harga_beli']) && ($err = validasi_angka($hargaBeli, 'Nilai perolehan / harga beli', 0))) {
        $errors['harga_beli'] = $err;
    }
    if (!isset($errors['pemasok_id']) && ($err = validasi_angka($pemasokId, 'Pemasok asal', 1, null, true))) {
        $errors['pemasok_id'] = $err;
    }
    if (!isset($errors['tanggal_masuk']) && ($err = validasi_tanggal($tanggalMasuk, 'Tanggal masuk'))) {
        $errors['tanggal_masuk'] = $err;
    }
    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 500, 'Catatan'))) {
        $errors['catatan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    if (cek_nilai_unik($pdo, 'lembu', 'ear_tag', $earTag)) {
        json_error("Ear tag '{$earTag}' sudah terdaftar pada lembu lain.", 409);
    }

    $pdo->beginTransaction();
    try {
        $stmtRas = $pdo->prepare('SELECT id, status_aktif FROM ras_lembu WHERE id = :id LIMIT 1');
        $stmtRas->execute([':id' => (int) $rasId]);
        $ras = $stmtRas->fetch();
        if (!$ras || (int) $ras['status_aktif'] !== 1) {
            throw new DomainException('VALIDATION:Ras lembu tidak ditemukan atau sedang nonaktif.');
        }

        $stmtPem = $pdo->prepare('SELECT id, status_aktif FROM pemasok WHERE id = :id LIMIT 1');
        $stmtPem->execute([':id' => (int) $pemasokId]);
        $pemasok = $stmtPem->fetch();
        if (!$pemasok || (int) $pemasok['status_aktif'] !== 1) {
            throw new DomainException('VALIDATION:Pemasok asal tidak ditemukan atau sedang nonaktif.');
        }

        pastikan_kandang_tersedia($pdo, (int) $kandangId);

        $bobotStr = number_format((float) $bobotAwal, 2, '.', '');
        $hargaStr = number_format((float) $hargaBeli, 2, '.', '');

        $stmtInsert = $pdo->prepare("
            INSERT INTO lembu (
                ear_tag, ras_id, jenis_kelamin, umur_bulan, bobot_awal_kg, bobot_terkini_kg,
                kandang_id, harga_beli, pemasok_id, pembelian_id, tanggal_masuk, status, untuk_kurban, catatan
            ) VALUES (
                :ear_tag, :ras_id, :jenis_kelamin, :umur_bulan, :bobot_awal, :bobot_terkini,
                :kandang_id, :harga_beli, :pemasok_id, NULL, :tanggal_masuk, 'tersedia', :untuk_kurban, :catatan
            )
        ");
        $stmtInsert->execute([
            ':ear_tag'       => $earTag,
            ':ras_id'        => (int) $rasId,
            ':jenis_kelamin' => $jenisKelamin,
            ':umur_bulan'    => (int) $umurBulan,
            ':bobot_awal'    => $bobotStr,
            ':bobot_terkini' => $bobotStr,
            ':kandang_id'    => (int) $kandangId,
            ':harga_beli'    => $hargaStr,
            ':pemasok_id'    => (int) $pemasokId,
            ':tanggal_masuk' => $tanggalMasuk,
            ':untuk_kurban'  => $untukKurban,
            ':catatan'       => $catatan !== '' ? $catatan : null,
        ]);

        $lembuId = (int) $pdo->lastInsertId();

        // Catat bobot awal di riwayat_bobot
        $stmtBobot = $pdo->prepare('
            INSERT INTO riwayat_bobot (lembu_id, tanggal_ukur, bobot_kg, catatan, petugas_id)
            VALUES (:lembu_id, :tanggal_ukur, :bobot_kg, :catatan, :petugas_id)
        ');
        $stmtBobot->execute([
            ':lembu_id'     => $lembuId,
            ':tanggal_ukur' => $tanggalMasuk,
            ':bobot_kg'     => $bobotStr,
            ':catatan'      => 'Bobot awal pencatatan stok awal kandang',
            ':petugas_id'   => $petugasId,
        ]);

        // Catat mutasi masuk awal di kartu stok
        $stmtMutasi = $pdo->prepare("
            INSERT INTO mutasi_lembu (
                lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                keterangan, petugas_id, waktu_mutasi
            ) VALUES (
                :lembu_id, 'masuk', NULL, 'tersedia',
                NULL, :kandang_tujuan_id, 'manual', NULL,
                :keterangan, :petugas_id, NOW()
            )
        ");
        $stmtMutasi->execute([
            ':lembu_id'          => $lembuId,
            ':kandang_tujuan_id' => (int) $kandangId,
            ':keterangan'        => 'Pencatatan stok awal kandang sebelum pembelian sistem',
            ':petugas_id'        => $petugasId,
        ]);

        $pdo->commit();
        json_success("Stok awal lembu {$earTag} berhasil ditambahkan.", ['id' => $lembuId], 201);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_domain_error($e);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ((string) $e->getCode() === '23000') {
            json_error("Ear tag '{$earTag}' sudah terdaftar pada lembu lain.", 409);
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
 * Menambahkan baris pengukuran bobot baru (append-only) dan menyinkronkan bobot_terkini_kg.
 */
function simpan_update_bobot(PDO $pdo, array $body, int $petugasId): void
{
    $lembuId     = ambil_id_wajib($body);
    $tanggalUkur = bersihkan_teks($body['tanggal_ukur'] ?? date('Y-m-d'));
    $bobotKg     = $body['bobot_kg'] ?? null;
    $catatan     = bersihkan_teks($body['catatan'] ?? '');

    $errors = validasi_wajib([
        'tanggal_ukur' => $tanggalUkur,
        'bobot_kg'     => $bobotKg,
    ], [
        'tanggal_ukur' => 'Tanggal pengukuran',
        'bobot_kg'     => 'Bobot hasil timbang (kg)',
    ]);

    if (!isset($errors['tanggal_ukur']) && ($err = validasi_tanggal($tanggalUkur, 'Tanggal pengukuran'))) {
        $errors['tanggal_ukur'] = $err;
    }
    if (!isset($errors['bobot_kg']) && ($err = validasi_angka($bobotKg, 'Bobot hasil timbang (kg)', 20, 2000))) {
        $errors['bobot_kg'] = $err;
    }
    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 255, 'Catatan'))) {
        $errors['catatan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $bobotStr = number_format((float) $bobotKg, 2, '.', '');

    $pdo->beginTransaction();
    try {
        $lembu = kunci_lembu($pdo, $lembuId);
        if ($lembu['status'] === 'terjual') {
            throw new DomainException('VALIDATION:Lembu yang sudah terjual tidak dapat diperbarui bobotnya.');
        }

        $stmtInsert = $pdo->prepare('
            INSERT INTO riwayat_bobot (lembu_id, tanggal_ukur, bobot_kg, catatan, petugas_id)
            VALUES (:lembu_id, :tanggal_ukur, :bobot_kg, :catatan, :petugas_id)
        ');
        $stmtInsert->execute([
            ':lembu_id'     => $lembuId,
            ':tanggal_ukur' => $tanggalUkur,
            ':bobot_kg'     => $bobotStr,
            ':catatan'      => $catatan !== '' ? $catatan : null,
            ':petugas_id'   => $petugasId,
        ]);

        // Sinkronkan bobot_terkini_kg berdasarkan pengukuran tanggal paling baru
        $stmtTerbaru = $pdo->prepare('
            SELECT bobot_kg
            FROM riwayat_bobot
            WHERE lembu_id = :lembu_id
            ORDER BY tanggal_ukur DESC, id DESC
            LIMIT 1
        ');
        $stmtTerbaru->execute([':lembu_id' => $lembuId]);
        $bobotTerbaru = $stmtTerbaru->fetchColumn();

        $stmtUpdate = $pdo->prepare('UPDATE lembu SET bobot_terkini_kg = :bobot WHERE id = :id');
        $stmtUpdate->execute([
            ':bobot' => $bobotTerbaru !== false ? $bobotTerbaru : $bobotStr,
            ':id'    => $lembuId,
        ]);

        $pdo->commit();
        json_success("Riwayat bobot lembu {$lembu['ear_tag']} berhasil dicatat.", [
            'lembu_id'         => $lembuId,
            'bobot_terkini_kg' => (float) ($bobotTerbaru !== false ? $bobotTerbaru : $bobotStr),
        ], 201);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_domain_error($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Memindahkan lembu ke kandang lain dengan validasi kapasitas dan pencatatan mutasi.
 */
function simpan_pindah_kandang(PDO $pdo, array $body, int $petugasId): void
{
    $lembuId         = ambil_id_wajib($body);
    $kandangTujuanId = $body['kandang_tujuan_id'] ?? null;
    $keterangan      = bersihkan_teks($body['keterangan'] ?? '');

    $errors = validasi_wajib([
        'kandang_tujuan_id' => $kandangTujuanId,
    ], [
        'kandang_tujuan_id' => 'Kandang tujuan',
    ]);

    if (!isset($errors['kandang_tujuan_id']) && ($err = validasi_angka($kandangTujuanId, 'Kandang tujuan', 1, null, true))) {
        $errors['kandang_tujuan_id'] = $err;
    }
    if ($keterangan !== '' && ($err = validasi_panjang($keterangan, 1, 255, 'Keterangan'))) {
        $errors['keterangan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $tujuanIdInt = (int) $kandangTujuanId;

    $pdo->beginTransaction();
    try {
        $lembu = kunci_lembu($pdo, $lembuId);
        if ($lembu['status'] === 'terjual') {
            throw new DomainException('VALIDATION:Lembu yang sudah terjual tidak dapat dipindah kandang.');
        }

        $kandangAsalId = (int) $lembu['kandang_id'];
        if ($kandangAsalId === $tujuanIdInt) {
            throw new DomainException('VALIDATION:Kandang tujuan harus berbeda dari kandang saat ini.');
        }

        $kandangTujuan = pastikan_kandang_tersedia($pdo, $tujuanIdInt);

        $stmtAsal = $pdo->prepare('SELECT nama_kandang FROM kandang WHERE id = :id LIMIT 1');
        $stmtAsal->execute([':id' => $kandangAsalId]);
        $namaAsal = (string) ($stmtAsal->fetchColumn() ?: 'Kandang sebelumnya');

        $stmtUpdate = $pdo->prepare('UPDATE lembu SET kandang_id = :kandang_id WHERE id = :id');
        $stmtUpdate->execute([':kandang_id' => $tujuanIdInt, ':id' => $lembuId]);

        $ketFinal = $keterangan !== ''
            ? $keterangan
            : "Dipindah dari {$namaAsal} ke {$kandangTujuan['nama_kandang']}";

        $stmtMutasi = $pdo->prepare("
            INSERT INTO mutasi_lembu (
                lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                keterangan, petugas_id, waktu_mutasi
            ) VALUES (
                :lembu_id, 'pindah_kandang', :status_sebelum, :status_sesudah,
                :kandang_asal_id, :kandang_tujuan_id, 'manual', NULL,
                :keterangan, :petugas_id, NOW()
            )
        ");
        $stmtMutasi->execute([
            ':lembu_id'          => $lembuId,
            ':status_sebelum'    => $lembu['status'],
            ':status_sesudah'    => $lembu['status'],
            ':kandang_asal_id'   => $kandangAsalId,
            ':kandang_tujuan_id' => $tujuanIdInt,
            ':keterangan'        => $ketFinal,
            ':petugas_id'        => $petugasId,
        ]);

        $pdo->commit();
        json_success("Lembu {$lembu['ear_tag']} berhasil dipindah ke {$kandangTujuan['nama_kandang']}.", [
            'lembu_id'          => $lembuId,
            'kandang_tujuan_id' => $tujuanIdInt,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_domain_error($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Mengubah status kesehatan lembu secara manual hanya antara 'tersedia' <-> 'sakit_karantina'.
 * Status 'booking' dan 'terjual' tidak boleh diubah dari modul stok agar integritas penjualan terjaga.
 */
function simpan_ubah_status(PDO $pdo, array $body, int $petugasId): void
{
    $lembuId    = ambil_id_wajib($body);
    $statusBaru = bersihkan_teks($body['status_baru'] ?? '');
    $keterangan = bersihkan_teks($body['keterangan'] ?? '');

    $errors = validasi_wajib([
        'status_baru' => $statusBaru,
        'keterangan'  => $keterangan,
    ], [
        'status_baru' => 'Status tujuan',
        'keterangan'  => 'Alasan perubahan status',
    ]);

    if (!isset($errors['status_baru']) && ($err = validasi_enum($statusBaru, ['tersedia', 'sakit_karantina'], 'Status tujuan'))) {
        $errors['status_baru'] = 'Perubahan manual hanya diizinkan ke status Tersedia atau Sakit / Karantina.';
    }
    if (!isset($errors['keterangan']) && ($err = validasi_panjang($keterangan, 3, 255, 'Alasan perubahan status'))) {
        $errors['keterangan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $pdo->beginTransaction();
    try {
        $lembu        = kunci_lembu($pdo, $lembuId);
        $statusLama   = (string) $lembu['status'];
        $kandangSaatIni = (int) $lembu['kandang_id'];

        if (in_array($statusLama, ['booking', 'terjual'], true)) {
            throw new DomainException("VALIDATION:Lembu berstatus '{$statusLama}' hanya dapat diubah statusnya melalui modul Penjualan & Booking.");
        }
        if ($statusLama === $statusBaru) {
            throw new DomainException('VALIDATION:Status tujuan harus berbeda dari status saat ini.');
        }

        $stmtUpdate = $pdo->prepare('UPDATE lembu SET status = :status WHERE id = :id');
        $stmtUpdate->execute([':status' => $statusBaru, ':id' => $lembuId]);

        $stmtMutasi = $pdo->prepare("
            INSERT INTO mutasi_lembu (
                lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                keterangan, petugas_id, waktu_mutasi
            ) VALUES (
                :lembu_id, 'ubah_status', :status_sebelum, :status_sesudah,
                :kandang_asal_id, :kandang_tujuan_id, 'manual', NULL,
                :keterangan, :petugas_id, NOW()
            )
        ");
        $stmtMutasi->execute([
            ':lembu_id'          => $lembuId,
            ':status_sebelum'    => $statusLama,
            ':status_sesudah'    => $statusBaru,
            ':kandang_asal_id'   => $kandangSaatIni,
            ':kandang_tujuan_id' => $kandangSaatIni,
            ':keterangan'        => $keterangan,
            ':petugas_id'        => $petugasId,
        ]);

        $pdo->commit();
        $labelStatus = $statusBaru === 'sakit_karantina' ? 'Sakit / Karantina' : 'Tersedia';
        json_success("Status lembu {$lembu['ear_tag']} diubah menjadi {$labelStatus}.", [
            'lembu_id' => $lembuId,
            'status'   => $statusBaru,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_domain_error($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Mengubah penanda tersedia untuk kurban pada individu lembu yang belum terjual.
 */
function simpan_ubah_kurban(PDO $pdo, array $body, int $petugasId): void
{
    $lembuId = ambil_id_wajib($body);
    if (!array_key_exists('untuk_kurban', $body)) {
        kirim_error_validasi(['untuk_kurban' => 'Status ketersediaan kurban wajib ditentukan.']);
    }

    $rawVal = $body['untuk_kurban'];
    if (!in_array($rawVal, [0, 1, '0', '1', true, false], true)) {
        kirim_error_validasi(['untuk_kurban' => 'Nilai ketersediaan kurban tidak valid.']);
    }
    $untukKurban = ($rawVal === 1 || $rawVal === '1' || $rawVal === true) ? 1 : 0;

    $pdo->beginTransaction();
    try {
        $lembu = kunci_lembu($pdo, $lembuId);
        if ($lembu['status'] === 'terjual') {
            throw new DomainException('VALIDATION:Lembu yang sudah terjual tidak dapat diubah status kurbannya.');
        }

        $stmtUpdate = $pdo->prepare('UPDATE lembu SET untuk_kurban = :untuk_kurban WHERE id = :id');
        $stmtUpdate->execute([
            ':untuk_kurban' => $untukKurban,
            ':id'           => $lembuId,
        ]);

        $pdo->commit();
        $pesan = $untukKurban === 1
            ? "Lembu {$lembu['ear_tag']} ditandai tersedia untuk kurban."
            : "Tanda kurban pada lembu {$lembu['ear_tag']} berhasil dilepas.";

        json_success($pesan, [
            'lembu_id'     => $lembuId,
            'untuk_kurban' => $untukKurban,
            'petugas_id'   => $petugasId,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        tangani_domain_error($e);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
