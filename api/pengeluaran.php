<?php
/**
 * Endpoint REST Modul Pengeluaran Operasional Peternakan (/api/pengeluaran.php).
 *
 * Hak Akses:
 *   - GET  : admin_kasir & pemilik (daftar transaksi pengeluaran, kategori, dan ringkasan)
 *   - POST : khusus admin_kasir, berdasarkan action:
 *       * buat     -> Catat biaya operasional baru dengan no_bukti PG-YYYYMM-XXXX
 *       * ubah     -> Perbarui pengeluaran berstatus aktif
 *       * batalkan -> Batalkan pengeluaran tanpa menghapus baris (status = 'dibatalkan')
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/nomor.php';

pasang_error_handler();

const STATUS_PENGELUARAN_VALID = ['aktif', 'dibatalkan'];
const METODE_PG_VALID          = ['tunai', 'transfer'];

$metode = wajib_metode(['GET', 'POST']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);
    ambil_daftar_pengeluaran($pdo);
}

$aktor = wajib_peran(['admin_kasir']);
$body  = baca_json_body();
$aksi  = strtolower(bersihkan_teks($_GET['action'] ?? ($body['action'] ?? 'buat')));

switch ($aksi) {
    case 'buat':
        simpan_pengeluaran_baru($pdo, $body, $aktor['id']);
        break;
    case 'ubah':
        ubah_pengeluaran($pdo, $body);
        break;
    case 'batalkan':
        batalkan_pengeluaran($pdo, $body);
        break;
    default:
        json_error('Aksi pengeluaran tidak dikenal.', 404);
}

/**
 * Mengambil daftar pengeluaran, kategori aktif, dan ringkasan.
 */
function ambil_daftar_pengeluaran(PDO $pdo): void
{
    $q          = bersihkan_teks($_GET['q'] ?? '');
    $kategoriId = (int) ($_GET['kategori_id'] ?? 0);
    $status     = bersihkan_teks($_GET['status'] ?? '');
    $tglMulai   = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai = bersihkan_teks($_GET['tanggal_selesai'] ?? '');

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(pg.no_bukti LIKE :q1 OR pg.uraian LIKE :q2 OR kp.nama_kategori LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($kategoriId > 0) {
        $where[]          = 'pg.kategori_id = :kat_id';
        $params[':kat_id'] = $kategoriId;
    }

    if ($status !== '' && in_array($status, STATUS_PENGELUARAN_VALID, true)) {
        $where[]           = 'pg.status = :status';
        $params[':status'] = $status;
    }

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pg.tanggal_pengeluaran >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }

    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pg.tanggal_pengeluaran <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            pg.id,
            pg.no_bukti,
            pg.tanggal_pengeluaran,
            pg.kategori_id,
            kp.kode_kategori,
            kp.nama_kategori,
            pg.uraian,
            pg.nominal,
            pg.metode_pembayaran,
            pg.kandang_id,
            k.kode_kandang,
            k.nama_kandang,
            pg.lembu_id,
            l.ear_tag,
            pg.catatan,
            pg.status,
            pg.alasan_batal,
            pg.dibatalkan_at,
            u.nama_lengkap AS nama_petugas
        FROM pengeluaran pg
        JOIN kategori_pengeluaran kp ON kp.id = pg.kategori_id
        LEFT JOIN kandang k ON k.id = pg.kandang_id
        LEFT JOIN lembu l ON l.id = pg.lembu_id
        JOIN pengguna u ON u.id = pg.petugas_id
        {$whereSql}
        ORDER BY pg.tanggal_pengeluaran DESC, pg.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['id']          = (int) $row['id'];
        $row['kategori_id'] = (int) $row['kategori_id'];
        $row['nominal']     = (float) $row['nominal'];
        $row['kandang_id']  = $row['kandang_id'] !== null ? (int) $row['kandang_id'] : null;
        $row['lembu_id']    = $row['lembu_id'] !== null ? (int) $row['lembu_id'] : null;
    }
    unset($row);

    $kategoriList = $pdo->query("
        SELECT id, kode_kategori, nama_kategori, keterangan
        FROM kategori_pengeluaran
        WHERE status_aktif = 1
        ORDER BY id ASC
    ")->fetchAll();
    foreach ($kategoriList as &$k) {
        $k['id'] = (int) $k['id'];
    }
    unset($k);

    $awalBulan = date('Y-m-01');
    $stmtSum   = $pdo->prepare("
        SELECT
            COALESCE(SUM(CASE WHEN status = 'aktif' THEN nominal ELSE 0 END), 0) AS total_aktif,
            COALESCE(SUM(CASE WHEN status = 'aktif' AND tanggal_pengeluaran >= :awal_bulan THEN nominal ELSE 0 END), 0) AS total_bulan_ini,
            SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END) AS jml_aktif,
            SUM(CASE WHEN status = 'dibatalkan' THEN 1 ELSE 0 END) AS jml_dibatalkan
        FROM pengeluaran
    ");
    $stmtSum->execute([':awal_bulan' => $awalBulan]);
    $sum = $stmtSum->fetch() ?: [];

    json_success('Daftar pengeluaran berhasil diambil.', [
        'items'         => $rows,
        'kategori_list' => $kategoriList,
        'ringkasan'     => [
            'total_aktif'     => (float) ($sum['total_aktif'] ?? 0),
            'total_bulan_ini' => (float) ($sum['total_bulan_ini'] ?? 0),
            'jml_aktif'       => (int) ($sum['jml_aktif'] ?? 0),
            'jml_dibatalkan'  => (int) ($sum['jml_dibatalkan'] ?? 0),
        ],
    ]);
}

/**
 * Validasi payload bersama untuk buat/ubah pengeluaran.
 */
function validasi_payload_pengeluaran(PDO $pdo, array $body): array
{
    $tanggal    = bersihkan_teks($body['tanggal_pengeluaran'] ?? date('Y-m-d'));
    $kategoriId = $body['kategori_id'] ?? null;
    $uraian     = bersihkan_teks($body['uraian'] ?? '');
    $nominal    = $body['nominal'] ?? null;
    $metodeBayar = bersihkan_teks($body['metode_pembayaran'] ?? 'tunai');
    $kandangId  = ($body['kandang_id'] ?? '') !== '' && $body['kandang_id'] !== null ? (int) $body['kandang_id'] : null;
    $lembuId    = ($body['lembu_id'] ?? '') !== '' && $body['lembu_id'] !== null ? (int) $body['lembu_id'] : null;
    $catatan    = bersihkan_teks($body['catatan'] ?? '');

    $errors = validasi_wajib([
        'tanggal_pengeluaran' => $tanggal,
        'kategori_id'         => $kategoriId,
        'uraian'              => $uraian,
        'nominal'             => $nominal,
        'metode_pembayaran'   => $metodeBayar,
    ], [
        'tanggal_pengeluaran' => 'Tanggal pengeluaran',
        'kategori_id'         => 'Kategori pengeluaran',
        'uraian'              => 'Uraian biaya',
        'nominal'             => 'Nominal biaya',
        'metode_pembayaran'   => 'Metode pembayaran',
    ]);

    if (!isset($errors['tanggal_pengeluaran']) && ($err = validasi_tanggal($tanggal, 'Tanggal pengeluaran'))) {
        $errors['tanggal_pengeluaran'] = $err;
    }
    if (!isset($errors['kategori_id']) && ($err = validasi_angka($kategoriId, 'Kategori pengeluaran', 1, null, true))) {
        $errors['kategori_id'] = $err;
    }
    if (!isset($errors['uraian']) && ($err = validasi_panjang($uraian, 3, 255, 'Uraian biaya'))) {
        $errors['uraian'] = $err;
    }
    if (!isset($errors['nominal']) && ($err = validasi_angka($nominal, 'Nominal biaya', 1))) {
        $errors['nominal'] = $err;
    }
    if (!isset($errors['metode_pembayaran']) && ($err = validasi_enum($metodeBayar, METODE_PG_VALID, 'Metode pembayaran'))) {
        $errors['metode_pembayaran'] = $err;
    }
    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 1000, 'Catatan'))) {
        $errors['catatan'] = $err;
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $stmtKat = $pdo->prepare('SELECT id FROM kategori_pengeluaran WHERE id = :id AND status_aktif = 1 LIMIT 1');
    $stmtKat->execute([':id' => (int) $kategoriId]);
    if (!$stmtKat->fetch()) {
        json_error('Kategori pengeluaran tidak ditemukan atau berstatus nonaktif.', 422);
    }

    if ($kandangId !== null) {
        $stmtKdg = $pdo->prepare('SELECT id FROM kandang WHERE id = :id LIMIT 1');
        $stmtKdg->execute([':id' => $kandangId]);
        if (!$stmtKdg->fetch()) {
            json_error('Kandang terkait tidak ditemukan.', 422);
        }
    }

    if ($lembuId !== null) {
        $stmtLmb = $pdo->prepare('SELECT id FROM lembu WHERE id = :id LIMIT 1');
        $stmtLmb->execute([':id' => $lembuId]);
        if (!$stmtLmb->fetch()) {
            json_error('Individu lembu terkait tidak ditemukan.', 422);
        }
    }

    return [
        'tanggal_pengeluaran' => $tanggal,
        'kategori_id'         => (int) $kategoriId,
        'uraian'              => $uraian,
        'nominal'             => number_format(round((float) $nominal, 2), 2, '.', ''),
        'metode_pembayaran'   => $metodeBayar,
        'kandang_id'          => $kandangId,
        'lembu_id'            => $lembuId,
        'catatan'             => $catatan !== '' ? $catatan : null,
    ];
}

/**
 * Menyimpan transaksi pengeluaran baru.
 */
function simpan_pengeluaran_baru(PDO $pdo, array $body, int $petugasId): void
{
    $data = validasi_payload_pengeluaran($pdo, $body);

    $pdo->beginTransaction();
    try {
        $noBukti = buat_nomor_otomatis($pdo, 'PG', $data['tanggal_pengeluaran']);

        $stmt = $pdo->prepare("
            INSERT INTO pengeluaran (
                no_bukti, tanggal_pengeluaran, kategori_id, uraian,
                nominal, metode_pembayaran, kandang_id, lembu_id,
                catatan, status, petugas_id
            ) VALUES (
                :no_bukti, :tanggal_pengeluaran, :kategori_id, :uraian,
                :nominal, :metode_pembayaran, :kandang_id, :lembu_id,
                :catatan, 'aktif', :petugas_id
            )
        ");
        $stmt->execute([
            ':no_bukti'            => $noBukti,
            ':tanggal_pengeluaran' => $data['tanggal_pengeluaran'],
            ':kategori_id'         => $data['kategori_id'],
            ':uraian'              => $data['uraian'],
            ':nominal'             => $data['nominal'],
            ':metode_pembayaran'   => $data['metode_pembayaran'],
            ':kandang_id'          => $data['kandang_id'],
            ':lembu_id'            => $data['lembu_id'],
            ':catatan'             => $data['catatan'],
            ':petugas_id'          => $petugasId,
        ]);

        $idBaru = (int) $pdo->lastInsertId();
        $pdo->commit();

        json_success("Pengeluaran {$noBukti} berhasil dicatat.", [
            'id'       => $idBaru,
            'no_bukti' => $noBukti,
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Memperbarui pengeluaran berstatus aktif.
 */
function ubah_pengeluaran(PDO $pdo, array $body): void
{
    $id   = ambil_id_wajib($body);
    $data = validasi_payload_pengeluaran($pdo, $body);

    $stmtCek = $pdo->prepare('SELECT id, no_bukti, status FROM pengeluaran WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $existing = $stmtCek->fetch();

    if (!$existing) {
        json_error('Data pengeluaran tidak ditemukan.', 404);
    }
    if ($existing['status'] !== 'aktif') {
        json_error('Pengeluaran yang sudah dibatalkan tidak dapat diubah.', 422);
    }

    $stmtUpd = $pdo->prepare('
        UPDATE pengeluaran
        SET tanggal_pengeluaran = :tanggal_pengeluaran,
            kategori_id = :kategori_id,
            uraian = :uraian,
            nominal = :nominal,
            metode_pembayaran = :metode_pembayaran,
            kandang_id = :kandang_id,
            lembu_id = :lembu_id,
            catatan = :catatan
        WHERE id = :id
    ');
    $stmtUpd->execute([
        ':tanggal_pengeluaran' => $data['tanggal_pengeluaran'],
        ':kategori_id'         => $data['kategori_id'],
        ':uraian'              => $data['uraian'],
        ':nominal'             => $data['nominal'],
        ':metode_pembayaran'   => $data['metode_pembayaran'],
        ':kandang_id'          => $data['kandang_id'],
        ':lembu_id'            => $data['lembu_id'],
        ':catatan'             => $data['catatan'],
        ':id'                  => $id,
    ]);

    json_success("Pengeluaran {$existing['no_bukti']} berhasil diperbarui.", ['id' => $id]);
}

/**
 * Membatalkan pengeluaran secara audit-safe tanpa menghapus baris.
 */
function batalkan_pengeluaran(PDO $pdo, array $body): void
{
    $id          = ambil_id_wajib($body);
    $alasanBatal = bersihkan_teks($body['alasan_batal'] ?? '');

    if ($alasanBatal === '') {
        json_error('Alasan pembatalan wajib diisi.', 422);
    }
    if ($err = validasi_panjang($alasanBatal, 3, 255, 'Alasan pembatalan')) {
        json_error($err, 422);
    }

    $stmtCek = $pdo->prepare('SELECT id, no_bukti, status FROM pengeluaran WHERE id = :id LIMIT 1');
    $stmtCek->execute([':id' => $id]);
    $existing = $stmtCek->fetch();

    if (!$existing) {
        json_error('Data pengeluaran tidak ditemukan.', 404);
    }
    if ($existing['status'] === 'dibatalkan') {
        json_error('Pengeluaran ini sudah berstatus dibatalkan.', 422);
    }

    $stmtUpd = $pdo->prepare("
        UPDATE pengeluaran
        SET status = 'dibatalkan',
            alasan_batal = :alasan_batal,
            dibatalkan_at = NOW()
        WHERE id = :id
    ");
    $stmtUpd->execute([
        ':alasan_batal' => $alasanBatal,
        ':id'           => $id,
    ]);

    json_success("Pengeluaran {$existing['no_bukti']} berhasil dibatalkan.", ['id' => $id]);
}
