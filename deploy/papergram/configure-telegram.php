<?php

declare(strict_types=1);

$envPath = $argv[1] ?? __DIR__ . '/../../.env';
$env = is_file($envPath) ? (parse_ini_file($envPath, false, INI_SCANNER_RAW) ?: []) : [];
$token = (string)($env['TELEGRAM_BOT_TOKEN'] ?? '');
$api = rtrim((string)($env['TELEGRAM_API_BASE'] ?? 'https://api.telegram.org'), '/');
$url = (string)($env['TELEGRAM_MINI_APP_URL'] ?? '');
if ($token === '' || !filter_var($url, FILTER_VALIDATE_URL)) { fwrite(STDERR, "TELEGRAM_BOT_TOKEN and TELEGRAM_MINI_APP_URL are required\n"); exit(1); }

function telegram(string $api, string $token, string $method, array $payload): array
{
    $ch = curl_init($api . '/bot' . $token . '/' . $method);
    if ($ch === false) throw new RuntimeException('curl_init_failed');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query($payload), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15]);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    if ($status < 200 || $status >= 300 || !is_array($decoded) || ($decoded['ok'] ?? false) !== true) throw new RuntimeException($method . '_failed');
    return $decoded;
}

$menu = json_encode(['type' => 'web_app', 'text' => 'papergram', 'web_app' => ['url' => $url]], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
telegram($api, $token, 'setChatMenuButton', ['menu_button' => $menu]);
telegram($api, $token, 'setMyShortDescription', ['short_description' => (string)($env['TELEGRAM_WEBAPP_DESCRIPTION'] ?? 'Your paper internet')]);
telegram($api, $token, 'setMyDescription', ['description' => 'papergram — a paper internet for moments, drawings and gifts.']);
echo "Telegram menu button and bot descriptions configured.\n";
