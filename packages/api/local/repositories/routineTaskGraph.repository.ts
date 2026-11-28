import type { Client } from "@packages/api/local/client";
import { NotegicAPIError, NotegicException } from "@packages/api/exceptions";
import type {
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@packages/api/interfaces/routineTaskDependency.interface";
import {
  Routine,
  RoutinesToTasks,
  RoutineTask,
  RoutineTaskDependency,
  RoutineTaskDependencyGraphDraft,
  Transaction,
} from "@packages/api/local/schemas";
import { eq, inArray, or, sql } from "drizzle-orm";

export class RoutineTaskGraphRepository {
  static ApplyConfirmed = async (
    client: {
      transaction: <T>(
        operation: (
          tx: Pick<Client, "select" | "insert" | "update" | "delete">
        ) => Promise<T>
      ) => Promise<T>;
    },
    request: UpdateRoutineTaskGraphByRoutineIdRequest,
    graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"]
  ): Promise<void> => {
    await client.transaction(async tx => {
      const pending = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          sql`json_extract(${Transaction.body}, '$.routineId') = ${request.param.routineId} OR json_extract(${Transaction.affected}, '$.routineId') = ${request.param.routineId}`
        )
        .limit(1);

      if (pending.length)
        throw new NotegicAPIError(
          new NotegicException(
            {
              reason: "DefinitionConflict",
              domain: "Routine",
              operation: "UpdateGraphCache",
              message:
                "Pending local mutations must be synchronized before updating the graph cache",
              retryable: false,
            },
            409
          )
        ).setPresentation("workspace.fields.pendingSync");

      const cached = await tx
        .select({ id: RoutineTask.id })
        .from(RoutineTask)
        .where(eq(RoutineTask.routineId, request.param.routineId));

      const currentIds = cached.map(task => task.id);

      const confirmedIds = new Set(graph.tasks.map(task => task.id));

      const removedIds = currentIds.filter(id => !confirmedIds.has(id));

      if (currentIds.length)
        await tx
          .delete(RoutineTaskDependency)
          .where(
            or(
              inArray(RoutineTaskDependency.routineTaskId, currentIds),
              inArray(RoutineTaskDependency.previousRoutineTaskId, currentIds)
            )
          );

      if (removedIds.length) {
        await tx
          .delete(RoutinesToTasks)
          .where(inArray(RoutinesToTasks.taskId, removedIds));
        await tx.delete(RoutineTask).where(inArray(RoutineTask.id, removedIds));
      }

      if (graph.tasks.length)
        await tx
          .insert(RoutineTask)
          .values(graph.tasks)
          .onConflictDoUpdate({
            target: RoutineTask.id,
            set: {
              kind: sql`excluded.kind`,
              title: sql`excluded.title`,
              payload: sql`excluded.payload`,
              priority: sql`excluded.priority`,
              maxAttempts: sql`excluded.max_attempts`,
              x: sql`excluded.x`,
              y: sql`excluded.y`,
              previousRoutineTaskIds: sql`excluded.previous_routine_task_ids`,
              updatedAt: sql`excluded.updated_at`,
              createdAt: sql`excluded.created_at`,
            },
          });

      if (graph.dependencies.length)
        await tx.insert(RoutineTaskDependency).values(graph.dependencies);

      await tx
        .delete(RoutinesToTasks)
        .where(eq(RoutinesToTasks.routineId, request.param.routineId));

      const actionLinks = graph.tasks
        .filter(task => task.kind === "Action")
        .map(task => ({
          routineId: request.param.routineId,
          taskId: task.id,
          createdAt: task.createdAt,
        }));

      if (actionLinks.length)
        await tx.insert(RoutinesToTasks).values(actionLinks);

      await tx
        .update(Routine)
        .set({
          definitionVersion: graph.definitionVersion,
          updatedAt: graph.updatedAt,
        })
        .where(eq(Routine.id, request.param.routineId));
      await tx
        .delete(RoutineTaskDependencyGraphDraft)
        .where(
          eq(RoutineTaskDependencyGraphDraft.routineId, request.param.routineId)
        );
    });
  };
}
