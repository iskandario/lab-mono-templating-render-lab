<?php

declare(strict_types=1);

namespace infrastructure\repository\postgres;

use DateTimeImmutable;
use PDO;

final class PostgresEvaConnectRepository extends PostgresRepository
{
    public function __construct(PDO $connection) { parent::__construct($connection); }

    /** @return array<string, mixed>|null */
    public function context(string $projectId, string $ownerId): ?array
    {
        $row = $this->fetchOne('SELECT project_id, summary_json, version, updated_at FROM eva_contexts WHERE project_id = :project_id AND owner_id = :owner_id', ['project_id' => $projectId, 'owner_id' => $ownerId]);
        if ($row === null) return null;
        $row['summary'] = JsonValue::decode((string)$row['summary_json']);
        unset($row['summary_json']);
        return $row;
    }

    /** @param array<string,mixed> $summary */
    public function upsertContext(string $projectId, string $ownerId, array $summary, DateTimeImmutable $now): void
    {
        $this->execute('INSERT INTO eva_contexts (project_id, owner_id, summary_json, version, updated_at) VALUES (:project_id, :owner_id, :summary_json, 1, :updated_at) ON CONFLICT (project_id, owner_id) DO UPDATE SET summary_json = EXCLUDED.summary_json, version = eva_contexts.version + 1, updated_at = EXCLUDED.updated_at', ['project_id' => $projectId, 'owner_id' => $ownerId, 'summary_json' => $summary, 'updated_at' => $now]);
    }

    /** @param array<string,mixed> $task @param list<string> $criteria @param list<string> $dependencies @param array<string,mixed> $budget */
    public function createTask(string $taskId, string $ownerId, array $task, array $criteria, array $dependencies, array $budget, DateTimeImmutable $now): void
    {
        $this->execute('INSERT INTO eva_tasks (task_id, project_id, owner_id, source, objective, relevant_context, acceptance_criteria, assigned_agent, dependencies, resource_budget, status, created_at, updated_at) VALUES (:task_id, :project_id, :owner_id, :source, :objective, :relevant_context, :acceptance_criteria, :assigned_agent, :dependencies, :resource_budget, :status, :created_at, :updated_at)', [
            'task_id' => $taskId, 'project_id' => $task['project_id'], 'owner_id' => $ownerId, 'source' => $task['source'], 'objective' => $task['objective'], 'relevant_context' => $task['relevant_context'], 'acceptance_criteria' => $criteria, 'assigned_agent' => $task['assigned_agent'], 'dependencies' => $dependencies, 'resource_budget' => $budget, 'status' => 'queued', 'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    /** @return array<string,mixed>|null */
    public function task(string $taskId, string $ownerId): ?array
    {
        $row = $this->fetchOne('SELECT task_id, project_id, source, objective, relevant_context, acceptance_criteria, assigned_agent, dependencies, resource_budget, status, result, review_status, created_at, updated_at FROM eva_tasks WHERE task_id = :task_id AND owner_id = :owner_id', ['task_id' => $taskId, 'owner_id' => $ownerId]);
        if ($row === null) return null;
        foreach (['relevant_context', 'acceptance_criteria', 'dependencies', 'resource_budget', 'result'] as $field) if ($row[$field] !== null) $row[$field] = JsonValue::decode((string)$row[$field]);
        return $row;
    }

    /** @param array<string,mixed> $result */
    public function recordResult(string $taskId, string $ownerId, array $result, string $status, string $reviewStatus, DateTimeImmutable $now): void
    {
        $this->execute('UPDATE eva_tasks SET result = :result, status = :status, review_status = :review_status, updated_at = :updated_at WHERE task_id = :task_id AND owner_id = :owner_id', ['result' => $result, 'status' => $status, 'review_status' => $reviewStatus, 'updated_at' => $now, 'task_id' => $taskId, 'owner_id' => $ownerId]);
    }

    public function event(string $eventId, ?string $taskId, string $projectId, string $ownerId, string $type, array $payload, string $idempotencyKey, DateTimeImmutable $now): void
    {
        $this->execute('INSERT INTO eva_events (event_id, task_id, project_id, owner_id, event_type, payload_json, idempotency_key, created_at) VALUES (:event_id, :task_id, :project_id, :owner_id, :event_type, :payload_json, :idempotency_key, :created_at) ON CONFLICT (owner_id, idempotency_key) DO NOTHING', ['event_id' => $eventId, 'task_id' => $taskId, 'project_id' => $projectId, 'owner_id' => $ownerId, 'event_type' => $type, 'payload_json' => $payload, 'idempotency_key' => $idempotencyKey, 'created_at' => $now]);
    }
}
