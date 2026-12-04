<?php
/**
 * Endpoint REST Modul Pembelian Ternak Masuk (/api/pembelian.php).
 *
 * Hak Akses:
 *   - GET  : admin_kasir & pemilik (daftar pembelian, detail nota pembelian beserta info usaha)
 *   - POST : khusus admin_kasir (simpan pembelian baru + otomatis buat data lembu,
 *            riwayat_bobot awal, dan mutasi 'masuk' dalam satu transaksi database)
 */

define('TERNAKPOS_APP', true);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/nomor.php';

pasang_error_handler();

const METODE_PEMBAYARAN_PEMBELIAN_VALID = ['tunai', 'transfer'];

$metode = wajib_metode(['GET', 'POST']);
$pdo    = get_db();

if ($metode === 'GET') {
    wajib_peran(['admin_kasir', 'pemilik'], false);

    if (isset($_GET['id']) && $_GET['id'] !== '') {
        ambil_detail_pembelian($pdo, ambil_id_wajib());
    }

    ambil_daftar_pembelian($pdo);
}

$aktor = wajib_peran(['admin_kasir']);
$body  = baca_json_body();
simpan_pembelian($pdo, $body, $aktor['id']);

/**
 * Mengambil daftar pembelian dengan filter tanggal, pemasok, dan pencarian no. nota.
 */
function ambil_daftar_pembelian(PDO $pdo): void
{
    $q                = bersihkan_teks($_GET['q'] ?? '');
    $pemasokId        = isset($_GET['pemasok_id']) && $_GET['pemasok_id'] !== '' ? (int) $_GET['pemasok_id'] : null;
    $metodePembayaran = strtolower(bersihkan_teks($_GET['metode_pembayaran'] ?? ''));
    $tglMulai         = bersihkan_teks($_GET['tanggal_mulai'] ?? '');
    $tglSelesai       = bersihkan_teks($_GET['tanggal_selesai'] ?? '');

    $where  = [];
    $params = [];

    if ($q !== '') {
        $where[]       = '(pb.no_nota LIKE :q1 OR p.nama_pemasok LIKE :q2 OR pb.catatan LIKE :q3)';
        $like          = '%' . $q . '%';
        $params[':q1'] = $like;
        $params[':q2'] = $like;
        $params[':q3'] = $like;
    }

    if ($pemasokId !== null && $pemasokId > 0) {
        $where[]               = 'pb.pemasok_id = :pemasok_id';
        $params[':pemasok_id'] = $pemasokId;
    }

    if ($metodePembayaran !== '' && in_array($metodePembayaran, METODE_PEMBAYARAN_PEMBELIAN_VALID, true)) {
        $where[]                      = 'pb.metode_pembayaran = :metode_pembayaran';
        $params[':metode_pembayaran'] = $metodePembayaran;
    }

    if ($tglMulai !== '' && validasi_tanggal($tglMulai, 'Tanggal mulai') === null) {
        $where[]              = 'pb.tanggal_pembelian >= :tgl_mulai';
        $params[':tgl_mulai'] = $tglMulai;
    }

    if ($tglSelesai !== '' && validasi_tanggal($tglSelesai, 'Tanggal selesai') === null) {
        $where[]                = 'pb.tanggal_pembelian <= :tgl_selesai';
        $params[':tgl_selesai'] = $tglSelesai;
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            pb.id,
            pb.no_nota,
            pb.tanggal_pembelian,
            pb.pemasok_id,
            p.nama_pemasok,
            p.kontak AS kontak_pemasok,
            pb.total_ekor,
            pb.total_harga,
            pb.metode_pembayaran,
            pb.catatan,
            u.nama_lengkap AS nama_petugas,
            pb.created_at
        FROM pembelian pb
        JOIN pemasok p ON p.id = pb.pemasok_id
        JOIN pengguna u ON u.id = pb.petugas_id
        {$whereSql}
        ORDER BY pb.tanggal_pembelian DESC, pb.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $totalEkor  = 0;
    $totalNilai = 0.0;
    foreach ($rows as &$row) {
        $row['id']          = (int) $row['id'];
        $row['pemasok_id']  = (int) $row['pemasok_id'];
        $row['total_ekor']        = (int) $row['total_ekor'];
        $row['total_harga']       = (float) $row['total_harga'];
        $row['metode_pembayaran'] = (string) ($row['metode_pembayaran'] ?? 'tunai');
        $totalEkor  += $row['total_ekor'];
        $totalNilai += $row['total_harga'];
    }
    unset($row);

    json_success('Daftar pembelian berhasil diambil.', [
        'items'     => $rows,
        'ringkasan' => [
            'jumlah_transaksi' => count($rows),
            'total_ekor'       => $totalEkor,
            'total_nilai'      => round($totalNilai, 2),
        ],
    ]);
}

/**
 * Mengambil detail 1 nota pembelian lengkap dengan daftar ekor dan identitas usaha untuk cetak.
 */
function ambil_detail_pembelian(PDO $pdo, int $id): void
{
    $stmt = $pdo->prepare("
        SELECT
            pb.*,
            p.nama_pemasok,
            p.kontak AS kontak_pemasok,
            p.alamat AS alamat_pemasok,
            u.nama_lengkap AS nama_petugas
        FROM pembelian pb
        JOIN pemasok p ON p.id = pb.pemasok_id
        JOIN pengguna u ON u.id = pb.petugas_id
        WHERE pb.id = :id
        LIMIT 1
    ");
    $stmt->execute([':id' => $id]);
    $header = $stmt->fetch();

    if (!$header) {
        json_error('Nota pembelian tidak ditemukan.', 404);
    }

    $header['id']                = (int) $header['id'];
    $header['pemasok_id']        = (int) $header['pemasok_id'];
    $header['total_ekor']        = (int) $header['total_ekor'];
    $header['total_harga']       = (float) $header['total_harga'];
    $header['metode_pembayaran'] = (string) ($header['metode_pembayaran'] ?? 'tunai');

    $stmtDetail = $pdo->prepare("
        SELECT
            pd.id,
            pd.lembu_id,
            pd.ear_tag,
            pd.ras_id,
            r.kode_ras,
            r.nama_ras,
            pd.jenis_kelamin,
            pd.umur_bulan,
            pd.bobot_beli_kg,
            pd.metode_harga,
            pd.harga_satuan,
            pd.subtotal,
            pd.kandang_tujuan_id,
            k.kode_kandang,
            k.nama_kandang,
            l.untuk_kurban
        FROM pembelian_detail pd
        JOIN lembu l ON l.id = pd.lembu_id
        JOIN ras_lembu r ON r.id = pd.ras_id
        JOIN kandang k ON k.id = pd.kandang_tujuan_id
        WHERE pd.pembelian_id = :id
        ORDER BY pd.id ASC
    ");
    $stmtDetail->execute([':id' => $id]);
    $items = $stmtDetail->fetchAll();

    foreach ($items as &$it) {
        $it['id']                = (int) $it['id'];
        $it['lembu_id']          = (int) $it['lembu_id'];
        $it['ras_id']            = (int) $it['ras_id'];
        $it['umur_bulan']        = (int) $it['umur_bulan'];
        $it['bobot_beli_kg']     = (float) $it['bobot_beli_kg'];
        $it['harga_satuan']      = (float) $it['harga_satuan'];
        $it['subtotal']          = (float) $it['subtotal'];
        $it['kandang_tujuan_id'] = (int) $it['kandang_tujuan_id'];
        $it['untuk_kurban']      = (int) ($it['untuk_kurban'] ?? 0);
    }
    unset($it);

    $stmtUsaha = $pdo->query("SELECT kunci, nilai FROM pengaturan WHERE kunci IN ('nama_usaha', 'alamat_usaha', 'telepon_usaha')");
    $usahaMap  = [];
    foreach ($stmtUsaha->fetchAll() as $row) {
        $usahaMap[$row['kunci']] = $row['nilai'];
    }

    json_success('Detail pembelian berhasil diambil.', [
        'pembelian' => $header,
        'items'     => $items,
        'usaha'     => [
            'nama_usaha'    => (string) ($usahaMap['nama_usaha'] ?? 'Peternakan Lembu Harahap Simataniari'),
            'alamat_usaha'  => (string) ($usahaMap['alamat_usaha'] ?? ''),
            'telepon_usaha' => (string) ($usahaMap['telepon_usaha'] ?? ''),
        ],
    ]);
}

/**
 * Menyimpan transaksi pembelian baru sekaligus membuat individu lembu berstatus 'tersedia',
 * riwayat bobot awal, dan catatan mutasi 'masuk' di dalam satu transaksi database.
 */
function simpan_pembelian(PDO $pdo, array $body, int $petugasId): void
{
    $tanggalPembelian = bersihkan_teks($body['tanggal_pembelian'] ?? date('Y-m-d'));
    $pemasokId        = $body['pemasok_id'] ?? null;
    $metodePembayaran = strtolower(bersihkan_teks($body['metode_pembayaran'] ?? 'tunai'));
    $catatan          = bersihkan_teks($body['catatan'] ?? '');
    $itemsRaw         = $body['items'] ?? null;

    $errors = validasi_wajib([
        'tanggal_pembelian' => $tanggalPembelian,
        'pemasok_id'        => $pemasokId,
        'metode_pembayaran' => $metodePembayaran,
    ], [
        'tanggal_pembelian' => 'Tanggal pembelian',
        'pemasok_id'        => 'Pemasok',
        'metode_pembayaran' => 'Metode pembayaran',
    ]);

    if (!isset($errors['tanggal_pembelian']) && ($err = validasi_tanggal($tanggalPembelian, 'Tanggal pembelian'))) {
        $errors['tanggal_pembelian'] = $err;
    }
    if (!isset($errors['pemasok_id']) && ($err = validasi_angka($pemasokId, 'Pemasok', 1, null, true))) {
        $errors['pemasok_id'] = $err;
    }
    if (!isset($errors['metode_pembayaran']) && ($err = validasi_enum($metodePembayaran, METODE_PEMBAYARAN_PEMBELIAN_VALID, 'Metode pembayaran'))) {
        $errors['metode_pembayaran'] = $err;
    }
    if ($catatan !== '' && ($err = validasi_panjang($catatan, 1, 1000, 'Catatan'))) {
        $errors['catatan'] = $err;
    }
    if (!is_array($itemsRaw) || count($itemsRaw) === 0) {
        $errors['items'] = 'Minimal harus terdapat 1 ekor lembu dalam transaksi pembelian.';
    }

    if ($errors) {
        kirim_error_validasi($errors);
    }

    $itemsSiap       = [];
    $earTagUnikLokal = [];
    $tambahanKandang = [];
    $totalHarga      = 0.0;

    foreach ($itemsRaw as $idx => $item) {
        $noBaris = $idx + 1;
        if (!is_array($item)) {
            json_error("Format data ekor ke-{$noBaris} tidak valid.", 422);
        }

        $earTag       = strtoupper(bersihkan_teks($item['ear_tag'] ?? ''));
        $rasId        = $item['ras_id'] ?? null;
        $jenisKelamin = bersihkan_teks($item['jenis_kelamin'] ?? '');
        $umurBulan    = $item['umur_bulan'] ?? null;
        $bobotBeli    = $item['bobot_beli_kg'] ?? null;
        $metodeHarga  = bersihkan_teks($item['metode_harga'] ?? 'per_ekor');
        $hargaSatuan  = $item['harga_satuan'] ?? null;
        $kandangId    = $item['kandang_tujuan_id'] ?? null;
        $untukKurban  = !empty($item['untuk_kurban']) && (string) $item['untuk_kurban'] !== '0' ? 1 : 0;

        $errBaris = validasi_wajib([
            'ear_tag'           => $earTag,
            'ras_id'            => $rasId,
            'jenis_kelamin'     => $jenisKelamin,
            'umur_bulan'        => $umurBulan,
            'bobot_beli_kg'     => $bobotBeli,
            'metode_harga'      => $metodeHarga,
            'harga_satuan'      => $hargaSatuan,
            'kandang_tujuan_id' => $kandangId,
        ], [
            'ear_tag'           => "Ear tag baris ke-{$noBaris}",
            'ras_id'            => "Ras baris ke-{$noBaris}",
            'jenis_kelamin'     => "Jenis kelamin baris ke-{$noBaris}",
            'umur_bulan'        => "Umur baris ke-{$noBaris}",
            'bobot_beli_kg'     => "Bobot beli baris ke-{$noBaris}",
            'metode_harga'      => "Metode harga baris ke-{$noBaris}",
            'harga_satuan'      => "Harga satuan baris ke-{$noBaris}",
            'kandang_tujuan_id' => "Kandang tujuan baris ke-{$noBaris}",
        ]);

        if (!isset($errBaris['ear_tag'])) {
            if ($e = validasi_panjang($earTag, 3, 50, "Ear tag baris ke-{$noBaris}")) {
                $errBaris['ear_tag'] = $e;
            } elseif (!preg_match('/^[A-Z0-9_-]+$/', $earTag)) {
                $errBaris['ear_tag'] = "Ear tag baris ke-{$noBaris} hanya boleh huruf, angka, tanda hubung, atau garis bawah.";
            } elseif (isset($earTagUnikLokal[$earTag])) {
                $errBaris['ear_tag'] = "Ear tag '{$earTag}' duplikat di dalam daftar pembelian yang sama.";
            }
        }
        if (!isset($errBaris['ras_id']) && ($e = validasi_angka($rasId, "Ras baris ke-{$noBaris}", 1, null, true))) {
            $errBaris['ras_id'] = $e;
        }
        if (!isset($errBaris['jenis_kelamin']) && ($e = validasi_enum($jenisKelamin, ['jantan', 'betina'], "Jenis kelamin baris ke-{$noBaris}"))) {
            $errBaris['jenis_kelamin'] = $e;
        }
        if (!isset($errBaris['umur_bulan']) && ($e = validasi_angka($umurBulan, "Umur baris ke-{$noBaris}", 1, 240, true))) {
            $errBaris['umur_bulan'] = $e;
        }
        if (!isset($errBaris['bobot_beli_kg']) && ($e = validasi_angka($bobotBeli, "Bobot beli baris ke-{$noBaris}", 20, 2000))) {
            $errBaris['bobot_beli_kg'] = $e;
        }
        if (!isset($errBaris['metode_harga']) && ($e = validasi_enum($metodeHarga, ['per_ekor', 'per_kg'], "Metode harga baris ke-{$noBaris}"))) {
            $errBaris['metode_harga'] = $e;
        }
        if (!isset($errBaris['harga_satuan']) && ($e = validasi_angka($hargaSatuan, "Harga satuan baris ke-{$noBaris}", 1))) {
            $errBaris['harga_satuan'] = $e;
        }
        if (!isset($errBaris['kandang_tujuan_id']) && ($e = validasi_angka($kandangId, "Kandang tujuan baris ke-{$noBaris}", 1, null, true))) {
            $errBaris['kandang_tujuan_id'] = $e;
        }

        if ($errBaris) {
            kirim_error_validasi($errBaris);
        }

        $earTagUnikLokal[$earTag] = true;
        $bobotFloat  = (float) $bobotBeli;
        $hargaFloat  = (float) $hargaSatuan;
        $subtotal    = $metodeHarga === 'per_kg'
            ? round($bobotFloat * $hargaFloat, 2)
            : round($hargaFloat, 2);

        $totalHarga += $subtotal;
        $kIdInt      = (int) $kandangId;
        $tambahanKandang[$kIdInt] = ($tambahanKandang[$kIdInt] ?? 0) + 1;

        $itemsSiap[] = [
            'ear_tag'           => $earTag,
            'ras_id'            => (int) $rasId,
            'jenis_kelamin'     => $jenisKelamin,
            'umur_bulan'        => (int) $umurBulan,
            'bobot_beli_kg'     => number_format($bobotFloat, 2, '.', ''),
            'metode_harga'      => $metodeHarga,
            'harga_satuan'      => number_format($hargaFloat, 2, '.', ''),
            'subtotal'          => number_format($subtotal, 2, '.', ''),
            'kandang_tujuan_id' => $kIdInt,
            'untuk_kurban'      => $untukKurban,
        ];
    }

    $pdo->beginTransaction();
    try {
        $stmtPem = $pdo->prepare('SELECT id, nama_pemasok, status_aktif FROM pemasok WHERE id = :id LIMIT 1');
        $stmtPem->execute([':id' => (int) $pemasokId]);
        $pemasok = $stmtPem->fetch();
        if (!$pemasok || (int) $pemasok['status_aktif'] !== 1) {
            throw new DomainException('VALIDATION:Pemasok tidak ditemukan atau sedang berstatus nonaktif.');
        }

        // Validasi ras aktif dan pastikan kapasitas seluruh kandang tujuan mencukupi
        $rasIdsUnik = array_values(array_unique(array_column($itemsSiap, 'ras_id')));
        $stmtRas    = $pdo->prepare('SELECT id, nama_ras, status_aktif FROM ras_lembu WHERE id = :id LIMIT 1');
        foreach ($rasIdsUnik as $rId) {
            $stmtRas->execute([':id' => $rId]);
            $rasRow = $stmtRas->fetch();
            if (!$rasRow || (int) $rasRow['status_aktif'] !== 1) {
                throw new DomainException('VALIDATION:Salah satu ras lembu tidak ditemukan atau berstatus nonaktif.');
            }
        }

        $stmtKdg = $pdo->prepare('SELECT id, nama_kandang, kapasitas, status_aktif FROM kandang WHERE id = :id LIMIT 1 FOR UPDATE');
        $stmtIsi = $pdo->prepare("SELECT COUNT(*) FROM lembu WHERE kandang_id = :id AND status <> 'terjual'");
        foreach ($tambahanKandang as $kId => $jumlahMasuk) {
            $stmtKdg->execute([':id' => $kId]);
            $kRow = $stmtKdg->fetch();
            if (!$kRow || (int) $kRow['status_aktif'] !== 1) {
                throw new DomainException('VALIDATION:Salah satu kandang tujuan tidak ditemukan atau berstatus nonaktif.');
            }
            $stmtIsi->execute([':id' => $kId]);
            $terisiSaatIni = (int) $stmtIsi->fetchColumn();
            $kapasitas     = (int) $kRow['kapasitas'];
            if (($terisiSaatIni + $jumlahMasuk) > $kapasitas) {
                $sisa = max(0, $kapasitas - $terisiSaatIni);
                throw new DomainException("VALIDATION:Kapasitas {$kRow['nama_kandang']} tidak mencukupi (tersisa {$sisa} slot, dibutuhkan {$jumlahMasuk} ekor).");
            }
        }

        // Pastikan tidak ada ear_tag yang sudah terdaftar di database
        $stmtCekTag = $pdo->prepare('SELECT id FROM lembu WHERE ear_tag = :ear_tag LIMIT 1 FOR UPDATE');
        foreach ($itemsSiap as $it) {
            $stmtCekTag->execute([':ear_tag' => $it['ear_tag']]);
            if ($stmtCekTag->fetchColumn()) {
                throw new DomainException("CONFLICT:Ear tag '{$it['ear_tag']}' sudah terdaftar pada ternak lain.");
            }
        }

        $noNota = buat_nomor_otomatis($pdo, 'PB', $tanggalPembelian);

        if ($catatan === '') {
            $tagList   = array_column($itemsSiap, 'ear_tag');
            $metodeLbl = $metodePembayaran === 'transfer' ? 'Transfer Bank' : 'Tunai';
            $totalFmt  = 'Rp' . number_format($totalHarga, 0, ',', '.');
            $jmlEkor   = count($itemsSiap);
            $catatan   = "Pembelian masuk ({$metodeLbl}) dari {$pemasok['nama_pemasok']}: {$jmlEkor} ekor (" . implode(', ', $tagList) . "), total {$totalFmt}.";
            if (mb_strlen($catatan) > 1000) {
                $catatan = mb_substr($catatan, 0, 997) . '...';
            }
        }

        $stmtHeader = $pdo->prepare('
            INSERT INTO pembelian (no_nota, tanggal_pembelian, pemasok_id, total_ekor, total_harga, metode_pembayaran, catatan, petugas_id)
            VALUES (:no_nota, :tanggal_pembelian, :pemasok_id, :total_ekor, :total_harga, :metode_pembayaran, :catatan, :petugas_id)
        ');
        $stmtHeader->execute([
            ':no_nota'           => $noNota,
            ':tanggal_pembelian' => $tanggalPembelian,
            ':pemasok_id'        => (int) $pemasokId,
            ':total_ekor'        => count($itemsSiap),
            ':total_harga'       => number_format($totalHarga, 2, '.', ''),
            ':metode_pembayaran' => $metodePembayaran,
            ':catatan'           => $catatan !== '' ? $catatan : null,
            ':petugas_id'        => $petugasId,
        ]);
        $pembelianId = (int) $pdo->lastInsertId();

        $stmtLembu = $pdo->prepare("
            INSERT INTO lembu (
                ear_tag, ras_id, jenis_kelamin, umur_bulan, bobot_awal_kg, bobot_terkini_kg,
                kandang_id, harga_beli, pemasok_id, pembelian_id, tanggal_masuk, status, untuk_kurban, catatan
            ) VALUES (
                :ear_tag, :ras_id, :jenis_kelamin, :umur_bulan, :bobot_awal, :bobot_terkini,
                :kandang_id, :harga_beli, :pemasok_id, :pembelian_id, :tanggal_masuk, 'tersedia', :untuk_kurban, :catatan
            )
        ");
        $stmtDetail = $pdo->prepare('
            INSERT INTO pembelian_detail (
                pembelian_id, lembu_id, ear_tag, ras_id, jenis_kelamin, umur_bulan,
                bobot_beli_kg, metode_harga, harga_satuan, subtotal, kandang_tujuan_id
            ) VALUES (
                :pembelian_id, :lembu_id, :ear_tag, :ras_id, :jenis_kelamin, :umur_bulan,
                :bobot_beli_kg, :metode_harga, :harga_satuan, :subtotal, :kandang_tujuan_id
            )
        ');
        $stmtBobot = $pdo->prepare('
            INSERT INTO riwayat_bobot (lembu_id, tanggal_ukur, bobot_kg, catatan, petugas_id)
            VALUES (:lembu_id, :tanggal_ukur, :bobot_kg, :catatan, :petugas_id)
        ');
        $stmtMutasi = $pdo->prepare("
            INSERT INTO mutasi_lembu (
                lembu_id, jenis_mutasi, status_sebelum, status_sesudah,
                kandang_asal_id, kandang_tujuan_id, referensi_tipe, referensi_id,
                keterangan, petugas_id, waktu_mutasi
            ) VALUES (
                :lembu_id, 'masuk', NULL, 'tersedia',
                NULL, :kandang_tujuan_id, 'pembelian', :referensi_id,
                :keterangan, :petugas_id, NOW()
            )
        ");

        foreach ($itemsSiap as $it) {
            $stmtLembu->execute([
                ':ear_tag'       => $it['ear_tag'],
                ':ras_id'        => $it['ras_id'],
                ':jenis_kelamin' => $it['jenis_kelamin'],
                ':umur_bulan'    => $it['umur_bulan'],
                ':bobot_awal'    => $it['bobot_beli_kg'],
                ':bobot_terkini' => $it['bobot_beli_kg'],
                ':kandang_id'    => $it['kandang_tujuan_id'],
                ':harga_beli'    => $it['subtotal'],
                ':pemasok_id'    => (int) $pemasokId,
                ':pembelian_id'  => $pembelianId,
                ':tanggal_masuk' => $tanggalPembelian,
                ':untuk_kurban'  => $it['untuk_kurban'],
                ':catatan'       => "Masuk dari pembelian {$noNota}",
            ]);
            $lembuId = (int) $pdo->lastInsertId();

            $stmtDetail->execute([
                ':pembelian_id'      => $pembelianId,
                ':lembu_id'          => $lembuId,
                ':ear_tag'           => $it['ear_tag'],
                ':ras_id'            => $it['ras_id'],
                ':jenis_kelamin'     => $it['jenis_kelamin'],
                ':umur_bulan'        => $it['umur_bulan'],
                ':bobot_beli_kg'     => $it['bobot_beli_kg'],
                ':metode_harga'      => $it['metode_harga'],
                ':harga_satuan'      => $it['harga_satuan'],
                ':subtotal'          => $it['subtotal'],
                ':kandang_tujuan_id' => $it['kandang_tujuan_id'],
            ]);

            $stmtBobot->execute([
                ':lembu_id'     => $lembuId,
                ':tanggal_ukur' => $tanggalPembelian,
                ':bobot_kg'     => $it['bobot_beli_kg'],
                ':catatan'      => "Bobot awal saat pembelian {$noNota}",
                ':petugas_id'   => $petugasId,
            ]);

            $stmtMutasi->execute([
                ':lembu_id'          => $lembuId,
                ':kandang_tujuan_id' => $it['kandang_tujuan_id'],
                ':referensi_id'      => $pembelianId,
                ':keterangan'        => "Masuk dari pembelian {$noNota}",
                ':petugas_id'        => $petugasId,
            ]);
        }

        $pdo->commit();
        json_success("Pembelian {$noNota} berhasil disimpan. Stok bertambah " . count($itemsSiap) . ' ekor.', [
            'id'                => $pembelianId,
            'no_nota'           => $noNota,
            'total_ekor'        => count($itemsSiap),
            'total_harga'       => round($totalHarga, 2),
            'metode_pembayaran' => $metodePembayaran,
        ], 201);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $msg = $e->getMessage();
        if (strpos($msg, 'CONFLICT:') === 0) {
            json_error(substr($msg, 9), 409);
        }
        if (strpos($msg, 'VALIDATION:') === 0) {
            json_error(substr($msg, 11), 422);
        }
        json_error($msg, 422);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ((string) $e->getCode() === '23000') {
            json_error('Terdapat ear tag atau nomor nota yang sudah terdaftar. Periksa kembali lalu coba lagi.', 409);
        }
        throw $e;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
