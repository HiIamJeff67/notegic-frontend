import type {
  GetMyRoutineByIdRequest,
  LinkRoutineItemByIdRequest,
  LinkRoutineTagByIdRequest,
} from "@api/interfaces/routine.interface";
import {
  mutationFnLinkRoutineItemById,
  mutationFnLinkRoutineTagById,
  queryFnGetMyRoutineById,
} from "@api/invokers/routine.invoker";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import type {
  TransactionSyncContext,
  TransactionSyncResult,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";

export const synchronize = async (
  context: TransactionSyncContext
): Promise<TransactionSyncResult | undefined> => {
  const {
    assertRemoteSuccess,
    client,
    functions,
    ownerPublicId,
    stopIfAccountChanged,
  } = context;
  let { body, transaction } = context;

  if (
    !(
      transaction.entityType === TransactionEntityType.RoutinesToTags ||
      transaction.entityType === TransactionEntityType.RoutinesToItems
    )
  )
    return;

  if (
    (transaction.entityType === TransactionEntityType.RoutinesToTags ||
      transaction.entityType === TransactionEntityType.RoutinesToItems) &&
    (transaction.actionType === TransactionActionType.CREATE ||
      transaction.actionType === TransactionActionType.DELETE)
  ) {
    const isTag =
      transaction.entityType === TransactionEntityType.RoutinesToTags;
    const request = {
      body: isTag
        ? {
            routineId: body.routineId as string,
            routineTagId: body.routineTagId as string,
            isUnlink: transaction.actionType === TransactionActionType.DELETE,
          }
        : {
            routineId: body.routineId as string,
            itemId: body.itemId as string,
            itemType:
              body.itemType as LinkRoutineItemByIdRequest["body"]["itemType"],
            isUnlink: transaction.actionType === TransactionActionType.DELETE,
          },
    };
    const routineId = request.body.routineId;
    const relationId = isTag ? body.routineTagId : body.itemId;
    if (!routineId || typeof relationId !== "string") {
      throw Object.assign(
        new Error("A pending Routine relation has incomplete IDs."),
        { retryable: false }
      );
    }
    const link = isTag ? functions.linkRoutineTag : functions.linkRoutineItem;
    if (!link)
      throw new Error("Routine relation synchronization is not configured.");

    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getRoutine)
        throw new Error("Routine reads are not configured.");
      const existing = await queryFnGetMyRoutineById(
        { param: { routineId } } satisfies GetMyRoutineByIdRequest,
        functions.getRoutine
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(existing);
      if (
        existing.embedded?.publicId !== ownerPublicId ||
        existing.data.id !== routineId
      )
        throw new Error("The remote response belongs to another account.");

      const isLinked = isTag
        ? existing.data.tagIds.includes(relationId)
        : existing.data.itemIds.includes(relationId);
      if (isLinked === !request.body.isUnlink) {
        await RoutineRepository.AcknowledgeMany(client, {
          routines: [
            {
              id: routineId,
              sequence: transaction.sequence,
              updatedAt: existing.data.updatedAt,
            },
          ],
        });
        return "continue";
      }
    }

    const response = isTag
      ? await mutationFnLinkRoutineTagById(
          request as LinkRoutineTagByIdRequest,
          link as Parameters<typeof mutationFnLinkRoutineTagById>[1]
        )
      : await mutationFnLinkRoutineItemById(
          request as LinkRoutineItemByIdRequest,
          link as Parameters<typeof mutationFnLinkRoutineItemById>[1]
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (
      response.embedded?.publicId !== undefined &&
      response.embedded.publicId !== ownerPublicId
    )
      throw new Error("The remote response belongs to another account.");
    await RoutineRepository.AcknowledgeMany(client, {
      routines: [
        {
          id: routineId,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
        },
      ],
    });
    return "complete";
  }

  return;
};
