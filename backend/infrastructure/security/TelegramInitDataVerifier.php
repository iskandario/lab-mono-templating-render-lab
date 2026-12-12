<?php

declare(strict_types=1);

namespace infrastructure\security;

use InvalidArgumentException;

/**
 * Verifies Telegram Mini App initData at the server trust boundary.
 * The raw query string must come from Telegram.WebApp.initData.
 */
final readonly class TelegramInitDataVerifier
{
    public function __construct(
        private string $botToken,
        private int $maxAgeSeconds = 86400
    ) {
        if ($this->botToken === '') {
            throw new InvalidArgumentException('Telegram bot token is required.');
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function verify(string $rawInitData, ?int $now = null): array
    {
        parse_str($rawInitData, $values);
        $hash = $values['hash'] ?? null;
        if (!is_string($hash) || !preg_match('/^[a-f0-9]{64}$/', $hash)) {
            throw new InvalidArgumentException('telegram.init_data.hash_missing');
        }

        unset($values['hash']);
        ksort($values, SORT_STRING);
        $pairs = [];
        foreach ($values as $key => $value) {
            if (is_scalar($value)) {
                $pairs[] = $key . '=' . (string)$value;
            }
        }

        $dataCheckString = implode("\n", $pairs);
        $secretKey = hash_hmac('sha256', $this->botToken, 'WebAppData', true);
        $calculated = hash_hmac('sha256', $dataCheckString, $secretKey);
        if (!hash_equals($calculated, $hash)) {
            throw new InvalidArgumentException('telegram.init_data.hash_invalid');
        }

        $authDate = isset($values['auth_date']) && is_scalar($values['auth_date'])
            ? (int)$values['auth_date']
            : 0;
        $clock = $now ?? time();
        if ($authDate <= 0 || $authDate > $clock + 60 || $clock - $authDate > $this->maxAgeSeconds) {
            throw new InvalidArgumentException('telegram.init_data.expired');
        }

        if (isset($values['user']) && is_string($values['user'])) {
            $user = json_decode($values['user'], true);
            if (is_array($user)) {
                $values['user'] = $user;
            }
        }

        return $values;
    }
}
