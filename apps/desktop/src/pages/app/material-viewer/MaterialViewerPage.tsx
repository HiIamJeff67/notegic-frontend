import {
  isAuthenticationFailureReason,
  NotegicAPIError,
} from "@packages/api/exceptions";
import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import { useGetMyMaterialAndItsParentById } from "@packages/api/hooks/material.hook";
import {
  AccessControlPermission,
  ItemType,
} from "@packages/api/interfaces/enums";
import {
  SaveMyMaterialByIdRequestSchema,
  SaveMyMaterialByIdResponseSchema,
} from "@packages/api/interfaces/material.interface";
import {
  mutationFnCreateMaterialObjectTicket,
  mutationFnCreateMyMaterial,
  queryFnResolveMaterialObjectTicket,
} from "@packages/api/invokers/material.invoker";
import {
  mutationFnCreateSubShelfByRootShelfId,
  queryFnGetMySubShelfById,
} from "@packages/api/invokers/subShelf.invoker";
import { OutboxStatus } from "@packages/api/local/repositories/inputs/outbox.input";
import { OutboxRepository } from "@packages/api/local/repositories/outbox.repository";
import {
  Item,
  RootShelf,
  SubShelf,
  Transaction,
  UsersToShelves,
} from "@packages/api/local/schemas";
import { TransactionActionType } from "@packages/api/local/schemas/enums/transaction_action_type.enum";
import { queryKeys } from "@packages/api/queryKeys";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { Button } from "@packages/components/shadcn/button";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { UUID } from "crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { useEffect, useRef } from "react";
import {
  CreateMaterialObjectTicket,
  CreateMyMaterial,
  ResolveMaterialObjectTicket,
  SaveMyMaterialById,
} from "@/api/functions/material.function";
import {
  CreateSubShelfByRootShelfId,
  GetMySubShelfById,
} from "@/api/functions/subShelf.function";
import ItemPath from "@/components/core/ItemPath";
import MaterialViewer from "@/components/core/MaterialViewer/MaterialViewer";
import { useSession } from "@/hooks/useSession";
import { useTabTitle } from "@/hooks/useTabs";

export default function MaterialViewerPage() {
  const materialId = useParams({ from: "/app/material-viewer/$materialId" })
    .materialId as UUID;
  const session = useSession();
  const { shelfRevision, refreshMaterial } = useTransactionSynchronizer();
  const database = session.client!;
  const accountId = session.account!.publicId;
  const { t } = useTranslation();
  const active = useRef(true);

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  const client = useQueryClient();
  const materialRequest = { param: { materialId, isDeleted: false } };
  const refreshKey = `${accountId}:${materialId}:${shelfRevision}`;
  const requestedRefreshKey = useRef<string | null>(null);
  const materialQuery = useGetMyMaterialAndItsParentById(
    database,
    accountId,
    materialRequest
  );
  useEffect(() => {
    active.current = true;
    if (requestedRefreshKey.current === refreshKey) return;

    requestedRefreshKey.current = refreshKey;
    refreshMaterial.mutate({ param: { materialId, isDeleted: false } });
  }, [refreshKey, refreshMaterial.mutate, materialId]);

  const missing =
    refreshMaterial.error instanceof NotegicAPIError &&
    refreshMaterial.error.unWrap.status === 404;
  const pendingCreation = useQuery({
    queryKey: ["desktop-material-creation", accountId, materialId],
    enabled: missing,
    retry: false,
    queryFn: async () => {
      const [local] = await database
        .select({ item: Item, parent: SubShelf })
        .from(Item)
        .innerJoin(SubShelf, eq(SubShelf.id, Item.parentSubShelfId))
        .innerJoin(RootShelf, eq(RootShelf.id, Item.rootShelfId))
        .innerJoin(
          UsersToShelves,
          and(
            eq(UsersToShelves.rootShelfId, Item.rootShelfId),
            eq(UsersToShelves.userPublicId, accountId)
          )
        )
        .where(
          and(
            eq(Item.id, materialId),
            eq(Item.type, ItemType.Material),
            eq(SubShelf.rootShelfId, Item.rootShelfId),
            isNull(Item.deletedAt),
            isNull(SubShelf.deletedAt),
            isNull(RootShelf.deletedAt),
            inArray(UsersToShelves.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .limit(1);

      if (!local) return null;

      const attempts = (
        await database
          .select()
          .from(Transaction)
          .where(
            and(
              eq(Transaction.ownerPublicId, accountId),
              eq(Transaction.actionType, TransactionActionType.CREATE),
              sql`json_extract(${Transaction.body}, '$.id') IN (${materialId}, ${local.parent.id})`
            )
          )
      ).filter(
        attempt =>
          attempt.status === OutboxStatus.pending ||
          attempt.status === OutboxStatus.unplaced ||
          (attempt.status === OutboxStatus.rejected &&
            isAuthenticationFailureReason(attempt.lastError ?? ""))
      );

      const materialCreate = attempts.find(
        attempt => attempt.entityType === "Material"
      );

      const parentCreate = attempts.find(
        attempt => attempt.entityType === "SubShelf"
      );

      return materialCreate ? { ...local, materialCreate, parentCreate } : null;
    },
  });
  const recover = useMutation({
    retry: false,
    mutationFn: async () => {
      const pending = (await pendingCreation.refetch({ throwOnError: true }))
        .data;
      let remoteError: unknown;
      try {
        await refreshMaterial.mutateAsync(materialRequest);
      } catch (error) {
        remoteError = error;
      }

      if (!pending) {
        if (remoteError) throw remoteError;

        return;
      }

      if (remoteError) {
        if (
          !(remoteError instanceof NotegicAPIError) ||
          remoteError.unWrap.status !== 404
        )
          throw remoteError;

        if (pending.parentCreate) {
          try {
            const parent = await queryFnGetMySubShelfById(
              { param: { subShelfId: pending.parent.id } },
              GetMySubShelfById
            );

            if (
              parent.data.rootShelfId !== pending.item.rootShelfId ||
              parent.data.deletedAt
            )
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
          } catch (error) {
            if (
              !(error instanceof NotegicAPIError) ||
              error.unWrap.status !== 404
            )
              throw error;

            if (!active.current)
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );

            await mutationFnCreateSubShelfByRootShelfId(
              {
                body: {
                  id: pending.parent.id,
                  rootShelfId: pending.parent.rootShelfId,
                  name: pending.parent.name,
                  prevSubShelfId: pending.parent.prevSubShelfId,
                },
                affected: {
                  rootShelfId: pending.parent.rootShelfId,
                  prevSubShelfId: pending.parent.prevSubShelfId,
                },
              },
              CreateSubShelfByRootShelfId
            );
          }

          await OutboxRepository.Settle(database, {
            sequence: pending.parentCreate.sequence,
            status: OutboxStatus.accepted,
          });
        }

        if (!active.current)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );

        await mutationFnCreateMyMaterial(
          {
            body: {
              id: materialId,
              parentSubShelfId: pending.item.parentSubShelfId,
              name: pending.item.name,
            },
            affected: {
              rootShelfId: pending.item.rootShelfId,
              parentSubShelfId: pending.item.parentSubShelfId,
            },
          },
          CreateMyMaterial
        );
      }

      await OutboxRepository.Settle(database, {
        sequence: pending.materialCreate.sequence,
        status: OutboxStatus.accepted,
      });
    },
    onSuccess: async () => {
      await refreshMaterial.mutateAsync(materialRequest);
      await materialQuery.refetch();
      await pendingCreation.refetch();
    },
  });
  const material = materialQuery.data?.data;
  useTabTitle(material?.name);
  const object = useQuery({
    queryKey: [
      ...queryKeys.material.objectURL(
        materialId,
        material?.objectKey,
        materialQuery.dataUpdatedAt
      ),
      "viewer",
      accountId,
    ],
    enabled: Boolean(
      material?.objectKey && !material.deletedAt && !materialQuery.isError
    ),
    queryFn: async () => {
      const ticket = await mutationFnCreateMaterialObjectTicket(
        { body: { objectKey: material!.objectKey } },
        CreateMaterialObjectTicket
      );

      return (
        await queryFnResolveMaterialObjectTicket(
          { body: { objectTicket: ticket.data.objectTicket } },
          ResolveMaterialObjectTicket
        )
      ).data.objectURL;
    },
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: async (contentFile: File) => {
      const request = SaveMyMaterialByIdRequestSchema.parse({
        header: { userAgent: navigator.userAgent },
        body: { materialId, contentFile },
        affected: { parentSubShelfId: material!.parentSubShelfId },
      });

      return SaveMyMaterialByIdResponseSchema.parse(
        await SaveMyMaterialById(request)
      );
    },
    onSuccess: async () => {
      await refreshMaterial.mutateAsync(materialRequest);
      await materialQuery.refetch();

      if (material)
        await client.invalidateQueries({
          queryKey: queryKeys.material.manyByParentSubShelfId(
            material.parentSubShelfId as UUID
          ),
        });
    },
  });

  if (
    materialQuery.isPending ||
    (!material && refreshMaterial.isPending) ||
    (missing && pendingCreation.isLoading)
  )
    return <LoadingCover />;

  const missingWithoutPendingCreation = missing && !pendingCreation.data;
  const unavailable =
    material?.deletedAt ||
    !material ||
    materialQuery.isError ||
    missingWithoutPendingCreation;

  if (
    unavailable ||
    materialQuery.isError ||
    (missing && Boolean(pendingCreation.data))
  )
    return (
      <main className="flex h-full min-w-0 flex-col items-center justify-center gap-3 p-6">
        <p role="alert">
          {recover.error
            ? tError(recover.error, t)
            : pendingCreation.data
              ? t("workspace.fields.pendingSync")
              : refreshMaterial.error
                ? tError(refreshMaterial.error, t)
                : materialQuery.error
                  ? tError(materialQuery.error, t)
                  : t("workspace.viewer.failedFilePreview")}
        </p>
        {pendingCreation.data && (
          <p className="text-sm text-muted-foreground">
            {pendingCreation.data.item.name}
          </p>
        )}
        <Button
          variant="outline"
          disabled={recover.isPending}
          onClick={() => {
            if (pendingCreation.data) recover.mutate();
            else refreshMaterial.mutate(materialRequest);
          }}
        >
          {t("localDBRecovery.actions.retry")}
        </Button>
      </main>
    );

  return (
    <MaterialViewer
      key={materialId}
      materialMeta={{
        id: material.id as UUID,
        parentId: material.parentSubShelfId as UUID,
        rootId: material.rootShelfId as UUID,
        name: material.name,
        size: material.size,
        contentType: material.contentType,
        parseMediaType: material.parseMediaType,
        objectKey: material.objectKey,
        downloadURL: object.data ?? null,
        path: (material.parentSubShelfPath ?? []) as UUID[],
        deletedAt: material.deletedAt,
        updatedAt: material.updatedAt,
        createdAt: material.createdAt,
      }}
      file={{
        path: (
          <ItemPath
            rootShelfId={material.rootShelfId}
            parentSubShelfId={material.parentSubShelfId}
            itemId={materialId}
            itemType="Material"
            itemName={material.name}
          />
        ),
        isLoading: materialQuery.isFetching || object.isLoading,
        isError: materialQuery.isError || object.isError,
        onRefresh: () => {
          refreshMaterial.mutate(materialRequest, {
            onSuccess: () => {
              void materialQuery.refetch();
            },
          });
        },
        onSave: async file => {
          await save.mutateAsync(file);
        },
      }}
    />
  );
}
