CREATE TABLE IF NOT EXISTS eva_contexts (
    project_id TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users (user_id),
    summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (project_id, owner_id)
);

CREATE TABLE IF NOT EXISTS eva_tasks (
    task_id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users (user_id),
    source TEXT NOT NULL,
    objective TEXT NOT NULL,
    relevant_context JSONB NOT NULL DEFAULT '{}'::jsonb,
    acceptance_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
    assigned_agent TEXT NULL,
    dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
    resource_budget JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'queued',
    result JSONB NULL,
    review_status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (task_id, owner_id),
    FOREIGN KEY (project_id, owner_id) REFERENCES eva_contexts (project_id, owner_id)
);

CREATE INDEX IF NOT EXISTS eva_tasks_owner_updated_idx
    ON eva_tasks (owner_id, updated_at DESC, task_id ASC);

CREATE TABLE IF NOT EXISTS eva_events (
    event_id TEXT PRIMARY KEY,
    task_id TEXT NULL,
    project_id TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users (user_id),
    event_type TEXT NOT NULL,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    idempotency_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    UNIQUE (owner_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS eva_events_task_created_idx
    ON eva_events (owner_id, task_id, created_at ASC);
