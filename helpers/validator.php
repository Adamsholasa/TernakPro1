<?php
/**
 * Helper validasi input dasar untuk seluruh endpoint API TernakPOS.
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

/**
 * Membersihkan spasi berlebih pada teks input (tanpa merusak karakter asli).
 * Escaping HTML dilakukan pada lapisan output frontend untuk mencegah XSS.
 */
function bersihkan_teks($nilai): string
{
    if ($nilai === null || is_array($nilai) || is_object($nilai)) {
        return '';
    }
    return trim((string) $nilai);
}

/**
 * Menghitung panjang string secara aman (mendukung UTF-8 bila mbstring tersedia).
 */
function panjang_teks(string $teks): int
{
    return function_exists('mb_strlen') ? mb_strlen($teks, 'UTF-8') : strlen($teks);
}

/**
 * Memeriksa field wajib isi.
 * Parameter $fieldLabels berbentuk ['nama_field' => 'Label Bahasa Indonesia'].
 */
function validasi_wajib(array $data, array $fieldLabels): array
{
    $errors = [];
    foreach ($fieldLabels as $field => $label) {
        $nilai = $data[$field] ?? null;
        if ($nilai === null || (is_string($nilai) && trim($nilai) === '') || (is_array($nilai) && count($nilai) === 0)) {
            $errors[$field] = "{$label} wajib diisi.";
        }
    }
    return $errors;
}

/**
 * Memeriksa panjang karakter string dalam rentang [$min, $max].
 */
function validasi_panjang(string $nilai, int $min, int $max, string $label): ?string
{
    $len = panjang_teks($nilai);
    if ($len < $min) {
        return "{$label} minimal {$min} karakter.";
    }
    if ($len > $max) {
        return "{$label} maksimal {$max} karakter.";
    }
    return null;
}

/**
 * Memeriksa angka valid, opsional bilangan bulat serta batas minimum/maksimum.
 */
function validasi_angka($nilai, string $label, ?float $min = null, ?float $max = null, bool $harusBulat = false): ?string
{
    if ($nilai === '' || $nilai === null || !is_numeric($nilai)) {
        return "{$label} harus berupa angka yang valid.";
    }

    if ($harusBulat && filter_var($nilai, FILTER_VALIDATE_INT) === false) {
        return "{$label} harus berupa bilangan bulat.";
    }

    $angka = (float) $nilai;
    if ($min !== null && $angka < $min) {
        return "{$label} tidak boleh kurang dari {$min}.";
    }
    if ($max !== null && $angka > $max) {
        return "{$label} tidak boleh lebih dari {$max}.";
    }

    return null;
}

/**
 * Memeriksa tanggal berformat YYYY-MM-DD yang benar-benar ada di kalender.
 */
function validasi_tanggal(string $nilai, string $label): ?string
{
    $dt = DateTime::createFromFormat('Y-m-d', $nilai);
    if (!$dt || $dt->format('Y-m-d') !== $nilai) {
        return "{$label} harus berformat tanggal YYYY-MM-DD yang valid.";
    }
    return null;
}

/**
 * Memeriksa apakah nilai termasuk dalam daftar enum yang diizinkan.
 */
function validasi_enum($nilai, array $daftarValid, string $label): ?string
{
    if (!in_array($nilai, $daftarValid, true)) {
        return "{$label} tidak valid.";
    }
    return null;
}

/**
 * Mengirim respons 422 dengan rincian error per field dan pesan pertama yang jelas.
 */
function kirim_error_validasi(array $errors, string $awal = 'Validasi gagal'): void
{
    $pesanPertama = reset($errors);
    $pesan = is_string($pesanPertama) ? "{$awal}: {$pesanPertama}" : "{$awal}.";
    json_error($pesan, 422, ['errors' => $errors]);
}

/**
 * Mengambil ID bilangan bulat positif dari query string atau body JSON.
 */
function ambil_id_wajib(array $body = []): int
{
    $raw = $_GET['id'] ?? ($body['id'] ?? null);
    if ($raw === null || filter_var($raw, FILTER_VALIDATE_INT) === false || (int) $raw <= 0) {
        json_error('ID data tidak valid.', 400);
    }
    return (int) $raw;
}

/**
 * Memeriksa keunikan nilai kolom pada tabel yang terdaftar di allowlist.
 */
function cek_nilai_unik(PDO $pdo, string $tabel, string $kolom, string $nilai, ?int $kecualiId = null): bool
{
    $allowlist = [
        'ras_lembu' => ['kode_ras', 'nama_ras'],
        'kandang'   => ['kode_kandang'],
        'pengguna'  => ['username'],
        'lembu'     => ['ear_tag'],
    ];

    if (!isset($allowlist[$tabel]) || !in_array($kolom, $allowlist[$tabel], true)) {
        throw new InvalidArgumentException('Tabel atau kolom pemeriksaan unik tidak terdaftar.');
    }

    $sql = "SELECT id FROM {$tabel} WHERE {$kolom} = :nilai";
    $params = [':nilai' => $nilai];
    if ($kecualiId !== null) {
        $sql .= ' AND id <> :kecuali_id';
        $params[':kecuali_id'] = $kecualiId;
    }
    $sql .= ' LIMIT 1';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return (bool) $stmt->fetchColumn();
}

/**
 * Mengurai parameter filter status aktif ('1'/'0'/'aktif'/'nonaktif').
 */
function urai_filter_status(?string $raw): ?int
{
    if ($raw === null || $raw === '' || $raw === 'semua') {
        return null;
    }
    if ($raw === '1' || $raw === 'aktif') {
        return 1;
    }
    if ($raw === '0' || $raw === 'nonaktif') {
        return 0;
    }
    return null;
}
