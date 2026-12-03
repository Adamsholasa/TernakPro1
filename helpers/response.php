<?php
/**
 * Helper respons JSON seragam dan penanganan error global.
 * Format respons selalu: { status, message, data }.
 */

if (!defined('TERNAKPOS_APP')) {
    http_response_code(403);
    exit;
}

/**
 * Mengirim respons JSON dengan kode HTTP dan header keamanan standar, lalu berhenti.
 */
function json_response(string $status, string $message, $data = null, int $httpCode = 200): void
{
    if (!headers_sent()) {
        http_response_code($httpCode);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store, no-cache, must-revalidate');
    }

    echo json_encode([
        'status'  => $status,
        'message' => $message,
        'data'    => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_success(string $message, $data = null, int $httpCode = 200): void
{
    json_response('success', $message, $data, $httpCode);
}

function json_error(string $message, int $httpCode = 400, $data = null): void
{
    json_response('error', $message, $data, $httpCode);
}

/**
 * Membaca dan mem-parsing body JSON dari request klien.
 */
function baca_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
        json_error('Format data permintaan harus berupa JSON yang valid.', 400);
    }

    return $decoded;
}

/**
 * Memastikan metode HTTP permintaan termasuk yang diizinkan.
 */
function wajib_metode(array $metodeDiizinkan): string
{
    $metode = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (!in_array($metode, $metodeDiizinkan, true)) {
        if (!headers_sent()) {
            header('Allow: ' . implode(', ', $metodeDiizinkan));
        }
        json_error('Metode permintaan tidak diizinkan.', 405);
    }

    return $metode;
}

/**
 * Mendaftarkan error & exception handler global agar error PHP/SQL tidak
 * pernah membocorkan detail internal (struktur tabel, query, path) ke klien.
 */
function pasang_error_handler(): void
{
    ini_set('display_errors', '0');
    error_reporting(E_ALL);

    set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
        if (!(error_reporting() & $severity)) {
            return false;
        }
        throw new ErrorException($message, 0, $severity, $file, $line);
    });

    set_exception_handler(static function (Throwable $e): void {
        error_log(sprintf(
            '[TernakPOS Error] %s: %s di %s:%d',
            get_class($e),
            $e->getMessage(),
            $e->getFile(),
            $e->getLine()
        ));

        json_error('Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.', 500);
    });
}
