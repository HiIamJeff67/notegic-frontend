import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type {
  AcknowledgeManyRoutineTagsInput,
  CreateManyRoutineTagsInput,
  GetManyInput,
  GetOneInput,
  HardDeleteManyRoutineTagsInput,
  HardDeleteUnlistedRoutineTagsInput,
  UpdateManyRoutineTagsInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/routineTag.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeManyRoutineTagsOutput,
  CreateManyRoutineTagsOutput,
  GetManyOutput,
  GetOneOutput,
  HardDeleteManyRoutineTagsOutput,
  HardDeleteUnlistedRoutineTagsOutput,
  UpdateManyRoutineTagsOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/routineTag.output";
import { RoutinesToTags, RoutineTag, Transaction } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

export class RoutineTagRepository {
  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.routineTags.length === 0) return false;

    return await client.transaction(async tx => {
      const pending = await tx
        .select({ body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTag),
            unsyncedTransaction
          )
        )
        .all();
      const pendingIds = new Set<string>();

      for (const transaction of pending) {
        const body = transaction.body as Record<string, unknown>;
        if (typeof body.routineTagId === "string")
          pendingIds.add(body.routineTagId);
        if (typeof body.id === "string") pendingIds.add(body.id);
        for (const key of ["createdRoutineTags", "updatedRoutineTags"]) {
          const entries = body[key];
          if (!Array.isArray(entries)) continue;
          for (const entry of entries) {
            if (typeof entry !== "object" || entry === null) continue;
            const id =
              (entry as Record<string, unknown>).id ??
              (entry as Record<string, unknown>).routineTagId;
            if (typeof id === "string") pendingIds.add(id);
          }
        }
        if (Array.isArray(body.routineTagIds)) {
          for (const id of body.routineTagIds)
            if (typeof id === "string") pendingIds.add(id);
        }
      }

      const incomingRoutineTags = input.routineTags.filter(
        routineTag => !pendingIds.has(routineTag.id)
      );
      if (incomingRoutineTags.length === 0) return false;

      const updated = await tx
        .insert(RoutineTag)
        .values(
          incomingRoutineTags.map(routineTag => ({
            ...routineTag,
            ownerPublicId: input.ownerPublicId,
          }))
        )
        .onConflictDoUpdate({
          target: RoutineTag.id,
          set: {
            name: sql`excluded.name`,
            color: sql`excluded.color`,
            icon: sql`excluded.icon`,
            updatedAt: sql`excluded.updated_at`,
            createdAt: sql`excluded.created_at`,
          },
          setWhere: sql`excluded.updated_at > updated_at`,
        })
        .returning({ id: RoutineTag.id })
        .all();

      return updated.length > 0;
    });
  }

  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeManyRoutineTagsInput
  ): Promise<AcknowledgeManyRoutineTagsOutput> {
    if (input.tags.length === 0) return;

    await client.transaction(async tx => {
      const createdAt = input.tags.filter(tag => tag.createdAt !== undefined);
      const updatedAt = input.tags.filter(tag => tag.updatedAt !== undefined);
      const values = {
        ...(createdAt.length === 0
          ? {}
          : {
              createdAt: sql`case ${RoutineTag.id} ${sql.join(
                createdAt.map(
                  tag =>
                    sql`when ${tag.id} then ${Math.floor(tag.createdAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${RoutineTag.createdAt} end`,
            }),
        ...(updatedAt.length === 0
          ? {}
          : {
              updatedAt: sql`case ${RoutineTag.id} ${sql.join(
                updatedAt.map(
                  tag =>
                    sql`when ${tag.id} then case
                      when ${RoutineTag.updatedAt} < ${Math.floor(tag.updatedAt!.getTime() / 1000)}
                      then ${Math.floor(tag.updatedAt!.getTime() / 1000)}
                      else ${RoutineTag.updatedAt}
                    end`
                ),
                sql` `
              )} else ${RoutineTag.updatedAt} end`,
            }),
      };
      if (Object.keys(values).length > 0)
        await tx
          .update(RoutineTag)
          .set(values)
          .where(
            inArray(
              RoutineTag.id,
              input.tags.map(tag => tag.id)
            )
          )
          .run();

      const sequences = [...new Set(input.tags.map(tag => tag.sequence))];
      const settled = await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          dependsOnSequence: null,
          lastError: null,
        })
        .where(inArray(Transaction.sequence, sequences))
        .returning({ sequence: Transaction.sequence })
        .all();
      if (settled.length !== sequences.length)
        throw new Error("Routine Tag outbox records could not be settled.");

      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(inArray(Transaction.dependsOnSequence, sequences))
        .run();
    });
  }

  static async GetOne(
    client: Client,
    input: GetOneInput
  ): Promise<GetOneOutput> {
    return await client
      .select({
        id: RoutineTag.id,
        name: RoutineTag.name,
        color: RoutineTag.color,
        icon: RoutineTag.icon,
        updatedAt: RoutineTag.updatedAt,
        createdAt: RoutineTag.createdAt,
      })
      .from(RoutineTag)
      .where(
        and(
          eq(RoutineTag.id, input.id),
          eq(RoutineTag.ownerPublicId, input.ownerPublicId)
        )
      )
      .get();
  }

  static async GetMany(
    client: Client,
    input: GetManyInput
  ): Promise<GetManyOutput> {
    return await client
      .select({
        id: RoutineTag.id,
        name: RoutineTag.name,
        color: RoutineTag.color,
        icon: RoutineTag.icon,
        updatedAt: RoutineTag.updatedAt,
        createdAt: RoutineTag.createdAt,
      })
      .from(RoutineTag)
      .where(eq(RoutineTag.ownerPublicId, input.ownerPublicId))
      .all();
  }

  static async CreateMany(
    client: Client,
    input: CreateManyRoutineTagsInput
  ): Promise<CreateManyRoutineTagsOutput> {
    if (input.routineTags.length === 0) return { routineTags: [] };

    const at = new Date();
    const routineTags = input.routineTags.map(routineTag => ({
      ...routineTag,
      ownerPublicId: input.ownerPublicId,
      createdAt: at,
      updatedAt: at,
    }));

    return await client.transaction(async tx => {
      await tx.insert(RoutineTag).values(routineTags).run();
      const outbox = await tx
        .insert(Transaction)
        .values(
          routineTags.map(({ id, name, color, icon }) => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.RoutineTag,
            actionType: TransactionActionType.CREATE,
            body: { id, name, color, icon },
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        routineTags: routineTags.map((routineTag, index) => ({
          id: routineTag.id,
          sequence: outbox[index].sequence,
          createdAt: at,
        })),
      };
    });
  }

  static async UpdateMany(
    client: Client,
    input: UpdateManyRoutineTagsInput
  ): Promise<UpdateManyRoutineTagsOutput> {
    if (input.routineTags.length === 0) return { updatedAt: new Date() };

    const updatedAt = new Date();
    await client.transaction(async tx => {
      const names = input.routineTags.filter(
        routineTag => routineTag.values.name !== undefined
      );
      const colors = input.routineTags.filter(
        routineTag => routineTag.values.color !== undefined
      );
      const icons = input.routineTags.filter(
        routineTag =>
          routineTag.values.icon !== undefined || routineTag.setNull?.icon
      );
      const updated = await tx
        .update(RoutineTag)
        .set({
          ...(names.length === 0
            ? {}
            : {
                name: sql`case ${RoutineTag.id} ${sql.join(
                  names.map(
                    routineTag =>
                      sql`when ${routineTag.id} then ${routineTag.values.name}`
                  ),
                  sql` `
                )} else ${RoutineTag.name} end`,
              }),
          ...(colors.length === 0
            ? {}
            : {
                color: sql`case ${RoutineTag.id} ${sql.join(
                  colors.map(
                    routineTag =>
                      sql`when ${routineTag.id} then ${routineTag.values.color}`
                  ),
                  sql` `
                )} else ${RoutineTag.color} end`,
              }),
          ...(icons.length === 0
            ? {}
            : {
                icon: sql`case ${RoutineTag.id} ${sql.join(
                  icons.map(
                    routineTag =>
                      sql`when ${routineTag.id} then ${routineTag.setNull?.icon ? null : routineTag.values.icon}`
                  ),
                  sql` `
                )} else ${RoutineTag.icon} end`,
              }),
          updatedAt,
        })
        .where(
          and(
            inArray(
              RoutineTag.id,
              input.routineTags.map(routineTag => routineTag.id)
            ),
            eq(RoutineTag.ownerPublicId, input.ownerPublicId)
          )
        )
        .returning({ id: RoutineTag.id })
        .all();
      if (updated.length !== input.routineTags.length)
        throw new Error("Routine Tag is unavailable in the local database.");

      await tx
        .insert(Transaction)
        .values(
          input.routineTags.map(routineTag => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.RoutineTag,
            actionType: TransactionActionType.UPDATE,
            body: {
              routineTagId: routineTag.id,
              values: routineTag.values,
              setNull: routineTag.setNull,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${TransactionEntityType.RoutineTag}
                and prior.status in (${OutboxStatus.pending}, ${OutboxStatus.unplaced})
                and coalesce(json_extract(prior.body, '$.routineTagId'),
                  json_extract(prior.body, '$.id')) = ${routineTag.id}
            )`,
          }))
        )
        .run();
    });

    return { updatedAt };
  }

  static async HardDeleteUnlisted(
    client: Client,
    input: HardDeleteUnlistedRoutineTagsInput
  ): Promise<HardDeleteUnlistedRoutineTagsOutput> {
    return await client.transaction(async tx => {
      const tags = await tx
        .select({ id: RoutineTag.id })
        .from(RoutineTag)
        .where(
          and(
            eq(RoutineTag.ownerPublicId, input.ownerPublicId),
            notInArray(RoutineTag.id, input.exceptIds)
          )
        )
        .all();
      const ids = tags.map(tag => tag.id);
      if (ids.length === 0) return false;

      await tx
        .delete(RoutinesToTags)
        .where(inArray(RoutinesToTags.tagId, ids))
        .run();
      await tx.delete(RoutineTag).where(inArray(RoutineTag.id, ids)).run();
      return true;
    });
  }

  static async HardDeleteMany(
    client: Client,
    input: HardDeleteManyRoutineTagsInput
  ): Promise<HardDeleteManyRoutineTagsOutput> {
    if (input.ids.length === 0) return { deletedAt: new Date(), ids: [] };

    const deletedAt = new Date();
    return await client.transaction(async tx => {
      const tags = await tx
        .select({ id: RoutineTag.id })
        .from(RoutineTag)
        .where(
          and(
            inArray(RoutineTag.id, input.ids),
            eq(RoutineTag.ownerPublicId, input.ownerPublicId)
          )
        )
        .all();
      const ids = tags.map(tag => tag.id);
      if (ids.length === 0) return { deletedAt, ids };

      await tx
        .delete(RoutinesToTags)
        .where(inArray(RoutinesToTags.tagId, ids))
        .run();
      await tx.delete(RoutineTag).where(inArray(RoutineTag.id, ids)).run();

      await tx
        .insert(Transaction)
        .values(
          ids.map(id => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.RoutineTag,
            actionType: TransactionActionType.HARD_DELETE,
            body: { routineTagId: id },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${TransactionEntityType.RoutineTag}
                and prior.status in (${OutboxStatus.pending}, ${OutboxStatus.unplaced})
                and coalesce(json_extract(prior.body, '$.routineTagId'),
                  json_extract(prior.body, '$.id')) = ${id}
            )`,
          }))
        )
        .run();

      return { deletedAt, ids };
    });
  }
}
