CREATE TABLE IF NOT EXISTS papergram_telegram_users (
    telegram_user_id BIGINT PRIMARY KEY,
    username TEXT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NULL,
    photo_url TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS papergram_worlds (
    world_id TEXT PRIMARY KEY,
    owner_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    title TEXT NOT NULL DEFAULT 'paper internet',
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'link')),
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS papergram_worlds_owner_updated_idx
    ON papergram_worlds (owner_telegram_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS papergram_papers (
    paper_id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES papergram_worlds (world_id) ON DELETE CASCADE,
    owner_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    media_key TEXT NOT NULL,
    caption TEXT NULL,
    position_x DOUBLE PRECISION NOT NULL DEFAULT 0,
    position_y DOUBLE PRECISION NOT NULL DEFAULT 0,
    paper_size DOUBLE PRECISION NOT NULL DEFAULT 190,
    rotation DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS papergram_papers_world_updated_idx
    ON papergram_papers (world_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS papergram_share_references (
    share_id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL REFERENCES papergram_papers (paper_id) ON DELETE CASCADE,
    sender_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    recipient_telegram_user_id BIGINT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    opened_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS papergram_share_recipient_idx
    ON papergram_share_references (recipient_telegram_user_id, created_at DESC);
