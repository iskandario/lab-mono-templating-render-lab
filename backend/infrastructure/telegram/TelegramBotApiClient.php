<?php

declare(strict_types=1);

namespace infrastructure\telegram;

use RuntimeException;

final readonly class TelegramBotApiClient
{
    public function __construct(
        private string $botToken,
        private string $apiBase = 'https://api.telegram.org'
    ) {
        if ($this->botToken === '') {
            throw new RuntimeException('telegram.bot_token.required');
        }
    }

    /**
     * @param array<string, mixed> $inlineResult
     * @return array{id: string, expiration_date: int}
     */
    public function savePreparedInlineMessage(
        int $userId,
        array $inlineResult,
        bool $allowUserChats = true,
        bool $allowGroupChats = true
    ): array {
        $response = $this->call('savePreparedInlineMessage', [
            'user_id' => $userId,
            'result' => json_encode($inlineResult, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'allow_user_chats' => $allowUserChats,
            'allow_group_chats' => $allowGroupChats,
        ]);

        $result = $response['result'] ?? null;
        if (!is_array($result) || !is_string($result['id'] ?? null) || !is_int($result['expiration_date'] ?? null)) {
            throw new RuntimeException('telegram.prepared_message.invalid_response');
        }

        return ['id' => $result['id'], 'expiration_date' => $result['expiration_date']];
    }

    /**
     * @param array<string, string|int|bool> $payload
     * @return array<string, mixed>
     */
    private function call(string $method, array $payload): array
    {
        $url = rtrim($this->apiBase, '/') . '/bot' . $this->botToken . '/' . $method;
        $encoded = http_build_query($payload);
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            if ($ch === false) throw new RuntimeException('telegram.curl.init_failed');
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $encoded,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 15,
            ]);
            $raw = curl_exec($ch);
            $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            $error = curl_error($ch);
            curl_close($ch);
        } else {
            $context = stream_context_create(['http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
                'content' => $encoded,
                'timeout' => 15,
                'ignore_errors' => true,
            ]]);
            $raw = @file_get_contents($url, false, $context);
            $status = 0;
            foreach ($http_response_header ?? [] as $header) {
                if (preg_match('/^HTTP\/\S+\s+(\d+)/', $header, $match)) { $status = (int)$match[1]; break; }
            }
            $error = '';
        }
        if ($raw === false || $error !== '' || $status < 200 || $status >= 300) {
            throw new RuntimeException('telegram.api.request_failed');
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded) || ($decoded['ok'] ?? false) !== true) {
            throw new RuntimeException('telegram.api.response_failed');
        }

        return $decoded;
    }
}
