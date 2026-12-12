<?php

declare(strict_types=1);

namespace infrastructure\presentation\http\controller;

use infrastructure\presentation\http\attribute\OpenApi;
use infrastructure\presentation\http\attribute\Route;
use infrastructure\presentation\http\exception\NotFoundHttpException;
use infrastructure\presentation\http\HttpRequest;
use infrastructure\presentation\http\HttpResponse;
use infrastructure\presentation\http\JsonResponse;
use infrastructure\repository\postgres\PostgresEvaConnectRepository;
use infrastructure\support\SystemClock;
use infrastructure\support\UuidV4Generator;

abstract class EvaConnectController extends AbstractJsonController
{
    public function __construct(private readonly PostgresEvaConnectRepository $repository, private readonly UuidV4Generator $ids, private readonly SystemClock $clock) { parent::__construct(); }
    protected function repo(): PostgresEvaConnectRepository { return $this->repository; }
    protected function ids(): UuidV4Generator { return $this->ids; }
    protected function now(): \DateTimeImmutable { return $this->clock->now(); }
    protected function event(string $id, ?string $taskId, string $projectId, string $ownerId, string $type, array $payload): void { $this->repository->event($this->ids->generate(), $taskId, $projectId, $ownerId, $type, $payload, $id, $this->clock->now()); }
}

#[Route('POST', '/eva/messages')]
#[OpenApi('Send a message to EVA and create a queued task', ['EVA Connect'], requestBody: 'EvaMessageRequest', response: 'EvaTask', responseStatus: 202)]
final class SendEvaMessageController extends EvaConnectController
{
    public function __invoke(HttpRequest $request): HttpResponse
    {
        $body = $this->body($request); $owner = $this->requireActorId($request);
        $project = $this->requireString($body, 'projectId'); $message = $this->requireString($body, 'message');
        $this->repo()->upsertContext($project, $owner, is_array($body['context'] ?? null) ? $body['context'] : [], $this->now());
        $taskId = $this->ids()->generate();
        $this->repo()->createTask($taskId, $owner, ['project_id' => $project, 'source' => 'eva.message', 'objective' => $message, 'relevant_context' => is_array($body['context'] ?? null) ? $body['context'] : [], 'assigned_agent' => is_string($body['assignedAgent'] ?? null) ? trim($body['assignedAgent']) : null], is_array($body['acceptanceCriteria'] ?? null) ? array_values(array_filter($body['acceptanceCriteria'], 'is_string')) : [], [], [], $this->now());
        $this->event($taskId, $taskId, $project, $owner, 'task.created', ['source' => 'eva.message']);
        return JsonResponse::accepted(['taskId' => $taskId, 'status' => 'queued']);
    }
}

#[Route('POST', '/eva/tasks')]
#[OpenApi('Create a structured EVA task', ['EVA Connect'], requestBody: 'EvaTaskRequest', response: 'EvaTask', responseStatus: 202)]
final class CreateEvaTaskController extends EvaConnectController
{
    public function __invoke(HttpRequest $request): HttpResponse
    {
        $body = $this->body($request); $owner = $this->requireActorId($request); $project = $this->requireString($body, 'projectId');
        $taskId = $this->ids()->generate(); $context = is_array($body['relevantContext'] ?? null) ? $body['relevantContext'] : [];
        $this->repo()->upsertContext($project, $owner, $context, $this->now());
        $this->repo()->createTask($taskId, $owner, ['project_id' => $project, 'source' => $this->optionalString($body, 'source') ?? 'api', 'objective' => $this->requireString($body, 'objective'), 'relevant_context' => $context, 'assigned_agent' => $this->optionalString($body, 'assignedAgent')], is_array($body['acceptanceCriteria'] ?? null) ? array_values(array_filter($body['acceptanceCriteria'], 'is_string')) : [], is_array($body['dependencies'] ?? null) ? array_values(array_filter($body['dependencies'], 'is_string')) : [], is_array($body['resourceBudget'] ?? null) ? $body['resourceBudget'] : [], $this->now());
        $this->event($taskId, $taskId, $project, $owner, 'task.created', ['source' => 'api']);
        return JsonResponse::accepted(['taskId' => $taskId, 'status' => 'queued']);
    }
}

#[Route('GET', '/eva/tasks/{taskId}')]
#[OpenApi('Get EVA task status and result', ['EVA Connect'], response: 'EvaTask')]
final class GetEvaTaskController extends EvaConnectController
{
    public function __invoke(HttpRequest $request): HttpResponse { $task = $this->repo()->task($this->requireRouteParam($request, 'taskId'), $this->requireActorId($request)); if ($task === null) throw new NotFoundHttpException('eva.task.not_found'); return JsonResponse::ok($task); }
}

#[Route('GET', '/eva/projects/{projectId}/context')]
#[OpenApi('Get the bounded context summary for a project', ['EVA Connect'], response: 'EvaContext')]
final class GetEvaContextController extends EvaConnectController
{
    public function __invoke(HttpRequest $request): HttpResponse { $context = $this->repo()->context($this->requireRouteParam($request, 'projectId'), $this->requireActorId($request)); if ($context === null) throw new NotFoundHttpException('eva.context.not_found'); return JsonResponse::ok($context); }
}

#[Route('POST', '/eva/tasks/{taskId}/result')]
#[OpenApi('Record an agent result for an EVA task', ['EVA Connect'], requestBody: 'EvaResultRequest', response: 'EvaTask')]
final class RecordEvaResultController extends EvaConnectController
{
    public function __invoke(HttpRequest $request): HttpResponse { $owner = $this->requireActorId($request); $id = $this->requireRouteParam($request, 'taskId'); $task = $this->repo()->task($id, $owner); if ($task === null) throw new NotFoundHttpException('eva.task.not_found'); $body = $this->body($request); $result = $this->requireArray($body, 'result'); $status = $this->optionalString($body, 'status') ?? 'completed'; $review = $this->optionalString($body, 'reviewStatus') ?? 'pending'; $this->repo()->recordResult($id, $owner, $result, $status, $review, $this->now()); $this->event($id . ':result', $id, (string)$task['project_id'], $owner, 'task.result.recorded', ['status' => $status, 'reviewStatus' => $review]); return JsonResponse::ok(['taskId' => $id, 'status' => $status, 'reviewStatus' => $review]); }
}
