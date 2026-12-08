import { NotegicAPIError, NotegicException } from "@api/exceptions";
import type {
  CreateRoutineTaskByRoutineIdRequest,
  GetAllMyRoutineTasksRequest,
  GetMyRoutineTaskByIdRequest,
  GetMyRoutineTasksByRoutineIdRequest,
  HardDeleteMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdRequest,
} from "@api/interfaces/routineTask.interface";
import type {
  GetRoutineTaskDependenciesByRoutineIdRequest,
  GetRoutineTaskDependenciesByRoutineIdResponse,
  UpdateRoutineTaskGraphByRoutineIdRequest,
} from "@api/interfaces/routineTaskDependency.interface";
import { parseRoutineTaskDefinition } from "@api/interfaces/types/routineTask.type";
import { queryFnGetMyRoutineById } from "@api/invokers/routine.invoker";
import {
  mutationFnCreateRoutineTaskByRoutineId,
  mutationFnHardDeleteMyRoutineTaskById,
  mutationFnUpdateMyRoutineTaskById,
  queryFnGetAllMyRoutineTasks,
  queryFnGetMyRoutineTaskById,
  queryFnGetMyRoutineTasksByRoutineId,
} from "@api/invokers/routineTask.invoker";
import {
  mutationFnUpdateRoutineTaskGraphByRoutineId,
  queryFnGetRoutineTaskDependenciesByRoutineId,
} from "@api/invokers/routineTaskDependency.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineTaskRepository } from "@api/local/repositories/routineTask.repository";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import type {
  TransactionSyncContext,
  TransactionSyncResult,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import type { UUID } from "crypto";

export const synchronize = async (
  context: TransactionSyncContext
): Promise<TransactionSyncResult | undefined> => {
  const {
    assertRemoteSuccess,
    client,
    functions,
    getRoutineDefinitionVersion,
    ownerPublicId,
    stopIfAccountChanged,
  } = context;
  let { body, transaction } = context;

  if (!(transaction.entityType === TransactionEntityType.RoutineTask)) return;

  if (
    transaction.entityType === TransactionEntityType.RoutineTask &&
    transaction.actionType === TransactionActionType.UPDATE &&
    typeof body.graph === "object" &&
    body.graph !== null
  ) {
    if (!functions.updateRoutineTaskGraph)
      throw new Error("Routine graph synchronization is not configured.");

    const routineId = body.routineId as string;
    if (!routineId)
      throw Object.assign(
        new Error("A pending Routine graph has no Routine ID."),
        { retryable: false }
      );

    const request = {
      param: { routineId },
      body: body.graph as UpdateRoutineTaskGraphByRoutineIdRequest["body"],
    } satisfies UpdateRoutineTaskGraphByRoutineIdRequest;

    if (transaction.status === OutboxStatus.unplaced) {
      if (
        !functions.getRoutine ||
        !functions.getRoutineTasksByRoutineId ||
        !functions.getRoutineTaskDependencies
      )
        throw new Error("Routine graph reads are not configured.");

      const [routine, tasks, dependencies] = await Promise.all([
        queryFnGetMyRoutineById({ param: { routineId } }, functions.getRoutine),
        queryFnGetMyRoutineTasksByRoutineId(
          {
            param: { routineId, areDeleted: false },
          } satisfies GetMyRoutineTasksByRoutineIdRequest,
          functions.getRoutineTasksByRoutineId
        ),
        queryFnGetRoutineTaskDependenciesByRoutineId(
          {
            param: { routineId },
          } satisfies GetRoutineTaskDependenciesByRoutineIdRequest,
          functions.getRoutineTaskDependencies
        ),
      ]);
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(routine);
      assertRemoteSuccess(tasks);
      assertRemoteSuccess(dependencies);
      if (
        routine.embedded?.publicId !== ownerPublicId ||
        tasks.embedded?.publicId !== ownerPublicId ||
        dependencies.embedded?.publicId !== ownerPublicId
      )
        throw Object.assign(
          new Error("The remote graph belongs to another account."),
          { retryable: false }
        );

      const expectedVersion = request.body.expectedDefinitionVersion;
      if (routine.data.definitionVersion === expectedVersion + 1) {
        let matches = true;
        const taskById = new Map(tasks.data.map(task => [task.id, task]));

        for (const create of request.body.tasks.creates) {
          const existing = taskById.get(create.id);
          const expected = parseRoutineTaskDefinition(create);
          if (
            !existing ||
            existing.routineId !== routineId ||
            existing.kind !== expected.kind ||
            existing.title !== expected.title ||
            JSON.stringify(existing.payload) !==
              JSON.stringify(expected.payload) ||
            (expected.priority !== undefined &&
              existing.priority !== expected.priority) ||
            (expected.maxAttempts !== undefined &&
              existing.maxAttempts !== expected.maxAttempts) ||
            existing.x !== expected.x ||
            existing.y !== expected.y
          )
            matches = false;
        }

        for (const update of request.body.tasks.updates) {
          const existing = taskById.get(update.routineTaskId);
          if (!existing) {
            matches = false;
            continue;
          }
          const values = update.values;
          for (const [key, value] of Object.entries(values)) {
            const expected =
              key === "payload"
                ? parseRoutineTaskDefinition({
                    ...existing,
                    payload: value,
                  }).payload
                : value;
            if (
              JSON.stringify(existing[key as keyof typeof existing]) !==
              JSON.stringify(expected)
            )
              matches = false;
          }
        }

        for (const id of request.body.tasks.deletes)
          if (taskById.has(id)) matches = false;

        const dependencyById = new Map(
          dependencies.data.map(dependency => [
            `${dependency.routineTaskId}:${dependency.previousRoutineTaskId}`,
            dependency,
          ])
        );
        for (const create of request.body.dependencies.creates) {
          const existing = dependencyById.get(
            `${create.routineTaskId}:${create.previousRoutineTaskId}`
          );
          if (
            !existing ||
            existing.description !== (create.description ?? "") ||
            existing.progress !== (create.progress ?? 0)
          )
            matches = false;
        }
        for (const update of request.body.dependencies.updates) {
          const existing = dependencyById.get(
            `${update.routineTaskId}:${update.previousRoutineTaskId}`
          );
          if (
            !existing ||
            (update.description !== undefined &&
              existing.description !== (update.description ?? "")) ||
            (update.progress !== undefined &&
              existing.progress !== (update.progress ?? 0))
          )
            matches = false;
        }
        for (const deletion of request.body.dependencies.deletes)
          if (
            dependencyById.has(
              `${deletion.routineTaskId}:${deletion.previousRoutineTaskId}`
            )
          )
            matches = false;

        if (matches) {
          await RoutineTaskGraphRepository.Acknowledge(client, {
            ownerPublicId,
            sequence: transaction.sequence,
            routineId,
            graph: {
              definitionVersion: routine.data.definitionVersion,
              tasks: tasks.data,
              dependencies: dependencies.data,
              updatedAt: routine.data.updatedAt,
            },
          });
          return "continue";
        }
      }

      if (routine.data.definitionVersion !== expectedVersion)
        throw new NotegicAPIError(
          new NotegicException(
            {
              reason: "DefinitionConflict",
              domain: "Routine",
              operation: "UpdateGraph",
              message:
                "The Routine graph changed before this update synchronized.",
              retryable: false,
            },
            409
          )
        );
    }

    const response = await mutationFnUpdateRoutineTaskGraphByRoutineId(
      request,
      functions.updateRoutineTaskGraph
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId)
      throw Object.assign(
        new Error("The remote graph update belongs to another account."),
        { retryable: false }
      );
    await RoutineTaskGraphRepository.Acknowledge(client, {
      ownerPublicId,
      sequence: transaction.sequence,
      routineId,
      graph: response.data,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RoutineTask &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    if (!functions.createRoutineTask)
      throw new Error("Routine Task synchronization is not configured.");
    const request = {
      body: body as CreateRoutineTaskByRoutineIdRequest["body"],
    } satisfies CreateRoutineTaskByRoutineIdRequest;
    const id = request.body.id;
    if (typeof id !== "string")
      throw Object.assign(
        new Error("A pending Routine Task create has no stable ID."),
        { retryable: false }
      );

    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getRoutineTask)
        throw new Error("Routine Task reads are not configured.");
      let existing;
      try {
        existing = await queryFnGetMyRoutineTaskById(
          {
            param: { routineTaskId: id },
          } satisfies GetMyRoutineTaskByIdRequest,
          functions.getRoutineTask
        );
      } catch (error) {
        if (!(error instanceof NotegicAPIError) || error.unWrap.status !== 404)
          throw error;
      }
      if (await stopIfAccountChanged()) return "stop";

      if (existing) {
        assertRemoteSuccess(existing);
        if (
          existing.embedded?.publicId !== ownerPublicId ||
          existing.data.id !== id ||
          existing.data.routineId !== request.body.routineId ||
          existing.data.kind !== (request.body.kind ?? "Action") ||
          existing.data.title !== request.body.title ||
          JSON.stringify(existing.data.payload) !==
            JSON.stringify(request.body.payload)
        )
          throw Object.assign(
            new Error(
              "The Routine Task ID exists remotely with different data."
            ),
            { retryable: false }
          );
        const definitionVersion = await getRoutineDefinitionVersion(
          request.body.routineId
        );
        if (await stopIfAccountChanged()) return "stop";
        await RoutineTaskRepository.Acknowledge(client, {
          ownerPublicId,
          sequence: transaction.sequence,
          routineId: request.body.routineId,
          createdAt: existing.data.createdAt,
          updatedAt: existing.data.updatedAt,
          definitionVersion,
        });
        return "continue";
      }
    }

    const response = await mutationFnCreateRoutineTaskByRoutineId(
      request,
      functions.createRoutineTask
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (
      response.embedded?.publicId !== ownerPublicId ||
      response.data.id !== id
    )
      throw Object.assign(
        new Error("The Routine Task create response did not match."),
        { retryable: false }
      );
    const definitionVersion =
      response.data.definitionVersion ??
      (await getRoutineDefinitionVersion(request.body.routineId));
    if (await stopIfAccountChanged()) return "stop";
    await RoutineTaskRepository.Acknowledge(client, {
      ownerPublicId,
      sequence: transaction.sequence,
      routineId: request.body.routineId,
      createdAt: response.data.createdAt,
      definitionVersion,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RoutineTask &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    if (!functions.updateRoutineTask)
      throw new Error("Routine Task synchronization is not configured.");
    const request = {
      body: body as UpdateMyRoutineTaskByIdRequest["body"],
    } satisfies UpdateMyRoutineTaskByIdRequest;
    const routineId = (transaction.affected as { routineId?: string } | null)
      ?.routineId;
    if (!routineId)
      throw Object.assign(
        new Error("A pending Routine Task update has no Routine ID."),
        { retryable: false }
      );

    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getRoutineTask)
        throw new Error("Routine Task reads are not configured.");
      const existing = await queryFnGetMyRoutineTaskById(
        {
          param: { routineTaskId: request.body.routineTaskId },
        } satisfies GetMyRoutineTaskByIdRequest,
        functions.getRoutineTask
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(existing);
      if (existing.embedded?.publicId !== ownerPublicId)
        throw new Error("The remote response belongs to another account.");
      const matches = Object.entries(request.body.values).every(
        ([key, value]) =>
          JSON.stringify(
            key === "purpose"
              ? (existing.data.payload as Record<string, unknown>).purpose
              : existing.data[key as keyof typeof existing.data]
          ) === JSON.stringify(value)
      );
      if (matches) {
        const definitionVersion = await getRoutineDefinitionVersion(routineId);
        if (await stopIfAccountChanged()) return "stop";
        await RoutineTaskRepository.Acknowledge(client, {
          ownerPublicId,
          sequence: transaction.sequence,
          routineId,
          updatedAt: existing.data.updatedAt,
          definitionVersion,
        });
        return "continue";
      }
    }

    const response = await mutationFnUpdateMyRoutineTaskById(
      request,
      functions.updateRoutineTask
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId)
      throw new Error("The remote response belongs to another account.");
    const definitionVersion =
      response.data.definitionVersion ??
      (await getRoutineDefinitionVersion(routineId));
    if (await stopIfAccountChanged()) return "stop";
    await RoutineTaskRepository.Acknowledge(client, {
      ownerPublicId,
      sequence: transaction.sequence,
      routineId,
      updatedAt: response.data.updatedAt,
      definitionVersion,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RoutineTask &&
    transaction.actionType === TransactionActionType.HARD_DELETE
  ) {
    if (!functions.hardDeleteRoutineTask)
      throw new Error("Routine Task synchronization is not configured.");
    const request = {
      body: body as HardDeleteMyRoutineTaskByIdRequest["body"],
    } satisfies HardDeleteMyRoutineTaskByIdRequest;
    const routineId = (transaction.affected as { routineId?: string } | null)
      ?.routineId;
    if (!routineId)
      throw Object.assign(
        new Error("A pending Routine Task delete has no Routine ID."),
        { retryable: false }
      );

    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getRoutineTask)
        throw new Error("Routine Task reads are not configured.");
      try {
        const existing = await queryFnGetMyRoutineTaskById(
          {
            param: { routineTaskId: request.body.routineTaskId },
          } satisfies GetMyRoutineTaskByIdRequest,
          functions.getRoutineTask
        );
        if (await stopIfAccountChanged()) return "stop";
        assertRemoteSuccess(existing);
        if (existing.embedded?.publicId !== ownerPublicId)
          throw new Error("The remote response belongs to another account.");
      } catch (error) {
        if (!(error instanceof NotegicAPIError) || error.unWrap.status !== 404)
          throw error;
        const definitionVersion = await getRoutineDefinitionVersion(routineId);
        if (await stopIfAccountChanged()) return "stop";
        await RoutineTaskRepository.Acknowledge(client, {
          ownerPublicId,
          sequence: transaction.sequence,
          routineId,
          definitionVersion,
        });
        return "continue";
      }
    }

    const response = await mutationFnHardDeleteMyRoutineTaskById(
      request,
      functions.hardDeleteRoutineTask
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId)
      throw new Error("The remote response belongs to another account.");
    const definitionVersion =
      response.data.definitionVersion ??
      (await getRoutineDefinitionVersion(routineId));
    if (await stopIfAccountChanged()) return "stop";
    await RoutineTaskRepository.Acknowledge(client, {
      ownerPublicId,
      sequence: transaction.sequence,
      routineId,
      definitionVersion,
    });
    return "complete";
  }

  return;
};

export const refreshMyRoutineTaskById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutineTaskById>[1],
  request: GetMyRoutineTaskByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutineTaskById(request, func);
  if (
    !response.success ||
    response.embedded.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineTaskRepository.UpsertMany(client, {
    ownerPublicId,
    tasks: [response.data],
  });
  if (!isCurrentAccount()) return false;

  if (changed)
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routineTask.all(),
    });
  return changed;
};

export const refreshMyRoutineTasksByRoutineId = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutineTasksByRoutineId>[1],
  request: GetMyRoutineTasksByRoutineIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutineTasksByRoutineId(request, func);
  if (
    !response.success ||
    response.embedded.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineTaskRepository.UpsertMany(client, {
    ownerPublicId,
    tasks: response.data,
    routineIds: [request.param.routineId],
  });
  if (!isCurrentAccount()) return false;

  if (changed)
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routineTask.all(),
    });
  return changed;
};

export const refreshAllMyRoutineTasks = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetAllMyRoutineTasks>[1],
  request: GetAllMyRoutineTasksRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetAllMyRoutineTasks(request, func);
  if (
    !response.success ||
    response.embedded.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineTaskRepository.UpsertMany(client, {
    ownerPublicId,
    tasks: response.data,
  });
  if (!isCurrentAccount()) return false;

  if (changed)
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routineTask.all(),
    });
  return changed;
};

export const refreshMyRoutineTaskDependenciesByRoutineId = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetRoutineTaskDependenciesByRoutineId>[1],
  request: GetRoutineTaskDependenciesByRoutineIdRequest,
  isCurrent: () => boolean = () => true
): Promise<GetRoutineTaskDependenciesByRoutineIdResponse> =>
  await getQueryClient().fetchQuery({
    queryKey: queryKeys.routineTaskDependency.refreshByRoutineId(
      request.param.routineId as UUID,
      ownerPublicId
    ),
    queryFn: async () => {
      const response = await queryFnGetRoutineTaskDependenciesByRoutineId(
        request,
        func
      );

      if (!isCurrent())
        throw new DOMException(
          "Routine task sync session changed",
          "AbortError"
        );

      if (!response.success)
        throw new NotegicAPIError(new NotegicException(response.exception));

      if (response.embedded?.publicId !== ownerPublicId)
        throw new DOMException(
          "Routine task sync account changed",
          "AbortError"
        );

      await RoutineTaskGraphRepository.UpsertDependencies(client, {
        ownerPublicId,
        routineId: request.param.routineId,
        dependencies: response.data,
      });

      await getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTaskDependency.byRoutineId(
          request.param.routineId as UUID,
          ownerPublicId
        ),
      });

      return response;
    },
    staleTime: 5_000,
  });
