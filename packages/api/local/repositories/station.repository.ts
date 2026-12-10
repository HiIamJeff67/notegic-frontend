import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import { AccessControlPermission } from "@api/interfaces/enums";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeStationInput,
  CreateStationInput,
  DeleteStationInput,
  DeleteUnlistedStationsInput,
  GetManyInput,
  GetOneInput,
  RestoreManyStationsInput,
  RestoreStationInput,
  UpdateStationInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/station.input";
import type {
  AcknowledgeStationOutput,
  CreateStationOutput,
  DeleteStationOutput,
  DeleteUnlistedStationsOutput,
  GetManyOutput,
  GetOneOutput,
  RestoreManyStationsOutput,
  RestoreStationOutput,
  UpdateStationOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/station.output";
import { Station, Transaction, UsersToStations } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sql,
} from "drizzle-orm";

export class StationRepository {
  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.stations.length === 0) return false;

    return client.transaction(async tx => {
      const stations = await tx
        .insert(Station)
        .values(
          input.stations.map(station => ({
            id: station.id,
            name: station.name,
            icon: station.icon,
            headerBackgroundURL: station.headerBackgroundURL,
            routineCount: station.routineCount,
            deletedAt: station.deletedAt,
            updatedAt: station.updatedAt,
            createdAt: station.createdAt,
          }))
        )
        .onConflictDoUpdate({
          target: Station.id,
          set: {
            name: sql`excluded.name`,
            icon: sql`excluded.icon`,
            headerBackgroundURL: sql`excluded.header_background_url`,
            routineCount: sql`excluded.routine_count`,
            deletedAt: sql`excluded.deleted_at`,
            updatedAt: sql`excluded.updated_at`,
            createdAt: sql`excluded.created_at`,
          },
          // An unsynced change keeps the local row; a rejected one yields to the remote row.
          setWhere: sql`
            case (
              select max(case when ${unsyncedTransaction} then 2 else 1 end)
              from ${Transaction}
              where ${Transaction.ownerPublicId} = ${input.ownerPublicId}
                and ${Transaction.entityType} = ${TransactionEntityType.Station}
                and ${Transaction.status} <> ${OutboxStatus.accepted}
                and coalesce(
                  json_extract(${Transaction.body}, '$.stationId'),
                  json_extract(${Transaction.body}, '$.id')
                ) = excluded.id
            )
            when 2 then 0 when 1 then 1 else excluded.updated_at > updated_at end`,
        })
        .returning({ id: Station.id })
        .all();

      const memberships = await tx
        .insert(UsersToStations)
        .values(
          input.stations.map(station => ({
            userPublicId: input.ownerPublicId,
            stationId: station.id,
            permission: station.permission,
            updatedAt: station.updatedAt,
            createdAt: station.createdAt,
          }))
        )
        .onConflictDoUpdate({
          target: [UsersToStations.userPublicId, UsersToStations.stationId],
          set: {
            permission: sql`excluded.permission`,
            updatedAt: sql`excluded.updated_at`,
          },
          setWhere: sql`excluded.updated_at > updated_at`,
        })
        .returning({ stationId: UsersToStations.stationId })
        .all();

      return stations.length > 0 || memberships.length > 0;
    });
  }

  static async Acknowledge(
    client: Client,
    input: AcknowledgeStationInput
  ): Promise<AcknowledgeStationOutput> {
    await client.transaction(async tx => {
      const values = {
        ...(input.createdAt === undefined
          ? {}
          : { createdAt: input.createdAt }),
        ...(input.updatedAt === undefined
          ? {}
          : { updatedAt: input.updatedAt }),
        ...("deletedAt" in input ? { deletedAt: input.deletedAt } : {}),
      };
      if (Object.keys(values).length > 0) {
        const updated = await tx
          .update(Station)
          .set(values)
          .where(eq(Station.id, input.id))
          .returning({ id: Station.id })
          .all();
        if (updated.length !== 1) StationRepository.throwNotPermitted();
      }

      const settled = await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          dependsOnSequence: null,
          lastError: null,
        })
        .where(eq(Transaction.sequence, input.sequence))
        .returning({ sequence: Transaction.sequence })
        .all();
      if (settled.length !== 1) StationRepository.throwNotPermitted();

      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(eq(Transaction.dependsOnSequence, input.sequence))
        .run();
    });
  }

  static async GetOne(
    client: Client,
    input: GetOneInput
  ): Promise<GetOneOutput> {
    const row = await client
      .select({
        id: Station.id,
        name: Station.name,
        description: Station.description,
        icon: Station.icon,
        headerBackgroundURL: Station.headerBackgroundURL,
        permission: UsersToStations.permission,
        routineCount: Station.routineCount,
        deletedAt: Station.deletedAt,
        updatedAt: Station.updatedAt,
        createdAt: Station.createdAt,
      })
      .from(Station)
      .innerJoin(
        UsersToStations,
        and(
          eq(UsersToStations.stationId, Station.id),
          eq(UsersToStations.userPublicId, input.ownerPublicId)
        )
      )
      .where(
        and(
          eq(Station.id, input.id),
          input.isDeleted
            ? isNotNull(Station.deletedAt)
            : isNull(Station.deletedAt)
        )
      )
      .get();

    return row ? { ...row, deletedAt: row.deletedAt ?? null } : undefined;
  }

  static async GetMany(
    client: Client,
    input: GetManyInput
  ): Promise<GetManyOutput> {
    const rows = await client
      .select({
        id: Station.id,
        name: Station.name,
        icon: Station.icon,
        headerBackgroundURL: Station.headerBackgroundURL,
        permission: UsersToStations.permission,
        routineCount: Station.routineCount,
        deletedAt: Station.deletedAt,
        updatedAt: Station.updatedAt,
        createdAt: Station.createdAt,
      })
      .from(Station)
      .innerJoin(
        UsersToStations,
        and(
          eq(UsersToStations.stationId, Station.id),
          eq(UsersToStations.userPublicId, input.ownerPublicId)
        )
      )
      .where(
        input.areDeleted
          ? isNotNull(Station.deletedAt)
          : isNull(Station.deletedAt)
      )
      .all();

    return rows.map(row => ({ ...row, deletedAt: row.deletedAt ?? null }));
  }

  static async CreateOne(
    client: Client,
    input: CreateStationInput
  ): Promise<CreateStationOutput> {
    const at = input.at ?? new Date();

    return client.transaction(async tx => {
      await tx.insert(Station).values({
        id: input.id,
        name: input.name,
        description: input.description,
        icon: input.icon,
        headerBackgroundURL: input.headerBackgroundURL,
        createdAt: at,
        updatedAt: at,
      });
      await tx.insert(UsersToStations).values({
        userPublicId: input.ownerPublicId,
        stationId: input.id,
        permission: AccessControlPermission.Owner,
        createdAt: at,
        updatedAt: at,
      });
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Station,
          actionType: TransactionActionType.CREATE,
          body: {
            id: input.id,
            name: input.name,
            description: input.description,
            icon: input.icon,
            headerBackgroundURL: input.headerBackgroundURL,
          },
          status: OutboxStatus.pending,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return { id: input.id, sequence: outbox.sequence, createdAt: at };
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateStationInput
  ): Promise<UpdateStationOutput> {
    const at = input.at ?? new Date();
    const values = {
      ...input.values,
      ...(input.setNull?.icon ? { icon: null } : {}),
      ...(input.setNull?.headerBackgroundURL
        ? { headerBackgroundURL: null }
        : {}),
      updatedAt: at,
    };

    return client.transaction(async tx => {
      await StationRepository.requirePermission(tx, {
        id: input.id,
        ownerPublicId: input.ownerPublicId,
        permissions: [
          AccessControlPermission.Owner,
          AccessControlPermission.Admin,
          AccessControlPermission.Write,
        ],
      });
      const updated = await tx
        .update(Station)
        .set(values)
        .where(eq(Station.id, input.id))
        .returning({ id: Station.id })
        .all();
      if (updated.length !== 1) StationRepository.throwNotPermitted();

      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Station,
          actionType: TransactionActionType.UPDATE,
          body: {
            stationId: input.id,
            values: input.values,
            ...(input.setNull === undefined ? {} : { setNull: input.setNull }),
          },
          dependsOnSequence: sql`
            (select max(prior.sequence)
             from "TransactionTable" as prior
             where prior.owner_public_id = ${input.ownerPublicId}
               and prior.entity_type = ${TransactionEntityType.Station}
               and prior.status <> ${OutboxStatus.accepted}
               and coalesce(
                 json_extract(prior.body, '$.stationId'),
                 json_extract(prior.body, '$.id')
               ) = ${input.id}
            )`,
          status: OutboxStatus.pending,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return { id: input.id, sequence: outbox.sequence, updatedAt: at };
    });
  }

  static async RestoreOne(
    client: Client,
    input: RestoreStationInput
  ): Promise<RestoreStationOutput> {
    const at = input.at ?? new Date();

    return client.transaction(async tx => {
      await StationRepository.requirePermission(tx, {
        id: input.id,
        ownerPublicId: input.ownerPublicId,
        permissions: [
          AccessControlPermission.Owner,
          AccessControlPermission.Admin,
          AccessControlPermission.Write,
        ],
      });
      const restored = await tx
        .update(Station)
        .set({ deletedAt: null, updatedAt: at })
        .where(eq(Station.id, input.id))
        .returning({ id: Station.id })
        .all();
      if (restored.length !== 1) StationRepository.throwNotPermitted();

      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Station,
          actionType: TransactionActionType.RESTORE,
          body: { stationId: input.id },
          dependsOnSequence: sql`
            (select max(prior.sequence)
             from "TransactionTable" as prior
             where prior.owner_public_id = ${input.ownerPublicId}
               and prior.entity_type = ${TransactionEntityType.Station}
               and prior.status <> ${OutboxStatus.accepted}
               and coalesce(
                 json_extract(prior.body, '$.stationId'),
                 json_extract(prior.body, '$.id')
               ) = ${input.id}
            )`,
          status: OutboxStatus.pending,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return { id: input.id, sequence: outbox.sequence, updatedAt: at };
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreManyStationsInput
  ): Promise<RestoreManyStationsOutput> {
    if (input.ids.length === 0) return [];

    const at = input.at ?? new Date();

    return client.transaction(async tx => {
      const permissions = await tx
        .select({ stationId: UsersToStations.stationId })
        .from(UsersToStations)
        .where(
          and(
            inArray(UsersToStations.stationId, input.ids),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        );
      if (permissions.length !== input.ids.length)
        StationRepository.throwNotPermitted();

      const restored = await tx
        .update(Station)
        .set({ deletedAt: null, updatedAt: at })
        .where(inArray(Station.id, input.ids))
        .returning({ id: Station.id })
        .all();
      if (restored.length !== input.ids.length)
        StationRepository.throwNotPermitted();

      const outbox = await tx
        .insert(Transaction)
        .values(
          input.ids.map(id => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.Station,
            actionType: TransactionActionType.RESTORE,
            body: { stationId: id },
            dependsOnSequence: sql`
              (select max(prior.sequence)
               from "TransactionTable" as prior
               where prior.owner_public_id = ${input.ownerPublicId}
                 and prior.entity_type = ${TransactionEntityType.Station}
                 and prior.status <> ${OutboxStatus.accepted}
                 and coalesce(
                   json_extract(prior.body, '$.stationId'),
                   json_extract(prior.body, '$.id')
                 ) = ${id}
              )`,
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return input.ids.map((id, index) => ({
        id,
        sequence: outbox[index].sequence,
        updatedAt: at,
      }));
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedStationsInput
  ): Promise<DeleteUnlistedStationsOutput> {
    const deleted = await client
      .update(Station)
      .set({ deletedAt: input.at ?? new Date() })
      .where(
        and(
          isNull(Station.deletedAt),
          notInArray(Station.id, input.exceptIds),
          inArray(
            Station.id,
            client
              .select({ id: UsersToStations.stationId })
              .from(UsersToStations)
              .where(eq(UsersToStations.userPublicId, input.ownerPublicId))
          )
        )
      )
      .returning({ id: Station.id })
      .all();

    return deleted.length > 0;
  }

  static async DeleteOne(
    client: Client,
    input: DeleteStationInput
  ): Promise<DeleteStationOutput> {
    const at = input.at ?? new Date();

    return client.transaction(async tx => {
      await StationRepository.requirePermission(tx, {
        id: input.id,
        ownerPublicId: input.ownerPublicId,
        permissions: [
          AccessControlPermission.Owner,
          AccessControlPermission.Admin,
        ],
      });
      const deleted = await tx
        .update(Station)
        .set({ deletedAt: at, updatedAt: at })
        .where(eq(Station.id, input.id))
        .returning({ id: Station.id })
        .all();
      if (deleted.length !== 1) StationRepository.throwNotPermitted();

      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Station,
          actionType: TransactionActionType.DELETE,
          body: { stationId: input.id },
          dependsOnSequence: sql`
            (select max(prior.sequence)
             from "TransactionTable" as prior
             where prior.owner_public_id = ${input.ownerPublicId}
               and prior.entity_type = ${TransactionEntityType.Station}
               and prior.status <> ${OutboxStatus.accepted}
               and coalesce(
                 json_extract(prior.body, '$.stationId'),
                 json_extract(prior.body, '$.id')
               ) = ${input.id}
            )`,
          status: OutboxStatus.pending,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return { id: input.id, sequence: outbox.sequence, deletedAt: at };
    });
  }

  private static async requirePermission(
    client: Client,
    input: {
      id: string;
      ownerPublicId: string;
      permissions: AccessControlPermission[];
    }
  ) {
    const membership = await client
      .select({ permission: UsersToStations.permission })
      .from(UsersToStations)
      .where(
        and(
          eq(UsersToStations.stationId, input.id),
          eq(UsersToStations.userPublicId, input.ownerPublicId),
          inArray(UsersToStations.permission, input.permissions)
        )
      )
      .get();
    if (!membership) StationRepository.throwNotPermitted();
  }

  private static throwNotPermitted(): never {
    throw new NotegicLocalDatabaseError(
      LocalDatabaseClientExceptions.NotPermitted()
    );
  }
}
