<?php

declare(strict_types=1);

// Small host-native endpoint for the shared PHP hosting deployment.
// The env file lives outside the public webroot and is never returned.
$envPath = getenv('PAPERGRAM_ENV_FILE') ?: '/var/www/u3683324/data/.papergram.env';
$env = is_file($envPath) ? (parse_ini_file($envPath, false, INI_SCANNER_RAW) ?: []) : [];
$token = (string)($env['TELEGRAM_BOT_TOKEN'] ?? getenv('TELEGRAM_BOT_TOKEN') ?: '');
$origin = rtrim((string)($env['PAPERGRAM_PUBLIC_ORIGIN'] ?? getenv('PAPERGRAM_PUBLIC_ORIGIN') ?: 'https://tg.it-crew.online'), '/');
$apiBase = rtrim((string)($env['TELEGRAM_API_BASE'] ?? getenv('TELEGRAM_API_BASE') ?: 'https://api.telegram.org'), '/');
$maxAge = max(60, (int)($env['TELEGRAM_INIT_DATA_MAX_AGE'] ?? 86400));

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($requestOrigin === $origin) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Headers: Content-Type, X-Telegram-Init-Data');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Vary: Origin');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') { http_response_code(204); exit; }

$json = static function (array $body, int $status = 200): never {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
};
if ($token === '') $json(['ok' => false, 'error' => 'telegram_not_configured'], 503);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') $json(['ok' => false, 'error' => 'method_not_allowed'], 405);

$rawInitData = (string)($_SERVER['HTTP_X_TELEGRAM_INIT_DATA'] ?? '');
parse_str($rawInitData, $init);
$hash = (string)($init['hash'] ?? '');
if ($rawInitData === '' || !preg_match('/^[a-f0-9]{64}$/', $hash)) $json(['ok' => false, 'error' => 'init_data_required'], 401);
unset($init['hash']);
ksort($init, SORT_STRING);
$pairs = [];
foreach ($init as $key => $value) if (is_scalar($value)) $pairs[] = $key . '=' . (string)$value;
$secret = hash_hmac('sha256', $token, 'WebAppData', true);
if (!hash_equals(hash_hmac('sha256', implode("\n", $pairs), $secret), $hash)) $json(['ok' => false, 'error' => 'init_data_invalid'], 401);
$authDate = (int)($init['auth_date'] ?? 0);
if ($authDate <= 0 || time() - $authDate > $maxAge || $authDate > time() + 60) $json(['ok' => false, 'error' => 'init_data_expired'], 401);
$user = json_decode((string)($init['user'] ?? '{}'), true);
$userId = is_array($user) ? (int)($user['id'] ?? 0) : 0;
if ($userId <= 0) $json(['ok' => false, 'error' => 'telegram_user_required'], 401);

$body = json_decode((string)file_get_contents('php://input'), true);
$paperId = is_array($body) ? trim((string)($body['paper_id'] ?? '')) : '';
$paperUrl = is_array($body) ? trim((string)($body['paper_url'] ?? '')) : '';
if (!preg_match('/^[A-Za-z0-9._:-]{1,120}$/', $paperId) || !filter_var($paperUrl, FILTER_VALIDATE_URL) || !str_starts_with($paperUrl, $origin . '/')) {
    $json(['ok' => false, 'error' => 'paper_reference_invalid'], 422);
}

$payload = http_build_query([
    'user_id' => $userId,
    'result' => json_encode([
        'type' => 'article',
        'id' => 'papergram-' . $paperId,
        'title' => 'Бумажка из papergram',
        'description' => 'Открой, чтобы добавить её в свой бумажный мир',
        'input_message_content' => ['message_text' => "Бумажка из papergram\n{$paperUrl}"],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
    'allow_user_chats' => 'true',
    'allow_group_chats' => 'true',
]);
$ch = curl_init($apiBase . '/bot' . $token . '/savePreparedInlineMessage');
if ($ch === false) $json(['ok' => false, 'error' => 'telegram_transport_unavailable'], 503);
curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15]);
$raw = curl_exec($ch);
$status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);
$response = is_string($raw) ? json_decode($raw, true) : null;
if ($status < 200 || $status >= 300 || !is_array($response) || ($response['ok'] ?? false) !== true || !is_array($response['result'] ?? null)) {
    $json(['ok' => false, 'error' => 'telegram_prepared_message_failed'], 502);
}
$result = $response['result'];
$json(['ok' => true, 'id' => (string)($result['id'] ?? ''), 'expiration_date' => (int)($result['expiration_date'] ?? 0)]);
