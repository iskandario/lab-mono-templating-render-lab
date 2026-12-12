CREATE TABLE IF NOT EXISTS papergram_board_memberships (
    world_id TEXT NOT NULL REFERENCES papergram_worlds (world_id) ON DELETE CASCADE,
    telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (world_id, telegram_user_id)
);

CREATE TABLE IF NOT EXISTS papergram_invitations (
    invitation_id TEXT PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES papergram_worlds (world_id) ON DELETE CASCADE,
    inviter_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    invitee_telegram_user_id BIGINT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    token_hash TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'viewer')),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NULL,
    accepted_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS papergram_invitations_world_idx
    ON papergram_invitations (world_id, created_at DESC);

CREATE TABLE IF NOT EXISTS papergram_paper_assets (
    asset_id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL REFERENCES papergram_papers (paper_id) ON DELETE CASCADE,
    variant TEXT NOT NULL CHECK (variant IN ('original', 'full', 'preview', 'thumb')),
    storage_key TEXT NOT NULL UNIQUE,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    byte_size BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (paper_id, variant)
);

CREATE TABLE IF NOT EXISTS papergram_paper_transfers (
    transfer_id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL REFERENCES papergram_papers (paper_id) ON DELETE CASCADE,
    sender_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    recipient_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'sent', 'opened', 'saved', 'expired')),
    prepared_message_id TEXT NULL,
    prepared_expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS papergram_transfers_recipient_idx
    ON papergram_paper_transfers (recipient_telegram_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS papergram_activity (
    activity_id BIGSERIAL PRIMARY KEY,
    world_id TEXT NOT NULL REFERENCES papergram_worlds (world_id) ON DELETE CASCADE,
    actor_telegram_user_id BIGINT NOT NULL REFERENCES papergram_telegram_users (telegram_user_id),
    kind TEXT NOT NULL,
    entity_id TEXT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS papergram_activity_world_idx
    ON papergram_activity (world_id, created_at DESC);
