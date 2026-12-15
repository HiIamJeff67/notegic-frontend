import { useGetMyBlockPackById } from "@packages/api/hooks/blockPack.hook";
import {
  BlockPack,
  Item,
  SubShelf,
  UsersToShelves,
} from "@packages/api/local/schemas";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { useTranslation } from "@packages/hooks/useTranslation";
import { getDefaultBlockPackMeta } from "@packages/reducers/blockPackMeta.reducer";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { UUID } from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { useEffect, useRef } from "react";
import BlockPackEditor from "@/components/core/BlockPackEditor/BlockPackEditor";
import ItemPath from "@/components/core/ItemPath";
import { useSession } from "@/hooks/useSession";
import { useTabTitle } from "@/hooks/useTabs";

export default function BlockPackEditorPage() {
  const { blockPackId } = useParams({
    from: "/app/block-pack-editor/$blockPackId",
  });
  const session = useSession();
  const { shelfRevision, refreshBlockPack } = useTransactionSynchronizer();
  const client = session.client!;
  const ownerPublicId = session.account!.publicId;
  const authorName = session.account!.displayName || session.account!.name;
  const { t } = useTranslation();
  const refreshKey = `${ownerPublicId}:${blockPackId}:${shelfRevision}`;
  const requestedRefreshKey = useRef<string | null>(null);
  const blockPack = useGetMyBlockPackById(client, ownerPublicId, {
    param: { blockPackId, isDeleted: false },
  });

  useEffect(() => {
    if (requestedRefreshKey.current === refreshKey) return;

    requestedRefreshKey.current = refreshKey;
    refreshBlockPack.mutate({ param: { blockPackId } });
  }, [refreshKey, blockPackId, refreshBlockPack.mutate]);

  const metadata = useQuery({
    queryKey: [
      "desktop-pack-meta",
      ownerPublicId,
      blockPackId,
      blockPack.dataUpdatedAt,
    ],
    queryFn: async () => {
      const [row] = await client
        .select({
          pack: BlockPack,
          item: Item,
          parent: SubShelf,
          permission: UsersToShelves.permission,
        })
        .from(BlockPack)
        .innerJoin(Item, eq(Item.id, BlockPack.id))
        .innerJoin(SubShelf, eq(SubShelf.id, Item.parentSubShelfId))
        .innerJoin(
          UsersToShelves,
          and(
            eq(UsersToShelves.rootShelfId, Item.rootShelfId),
            eq(UsersToShelves.userPublicId, ownerPublicId)
          )
        )
        .where(
          and(
            eq(BlockPack.id, blockPackId),
            isNull(Item.deletedAt),
            isNull(SubShelf.deletedAt)
          )
        )
        .limit(1);

      if (!row) return undefined;

      return {
        ...getDefaultBlockPackMeta(
          blockPackId as UUID,
          row.parent.id as UUID,
          row.item.rootShelfId as UUID
        ),
        ...row.pack,
        id: blockPackId as UUID,
        parentId: row.parent.id as UUID,
        rootId: row.item.rootShelfId as UUID,
        permission: row.permission,
        path: row.parent.path,
      };
    },
    retry: false,
  });

  useTabTitle(metadata.data?.name ?? blockPack.data?.name);

  if (metadata.isPending || (!metadata.data && refreshBlockPack.isPending))
    return <LoadingCover />;

  if (!metadata.data)
    return (
      <main className="flex h-full items-center justify-center p-6">
        <p role="alert">{t("workspace.pages.blockPackNotFound")}</p>
      </main>
    );

  return (
    <main className="flex h-full min-h-0 min-w-0 flex-col">
      <BlockPackEditor
        meta={metadata.data}
        path={
          metadata.data && (
            <ItemPath
              rootShelfId={metadata.data.rootId}
              parentSubShelfId={metadata.data.parentId}
              itemId={metadata.data.id}
              itemType="BlockPack"
              itemName={metadata.data.name}
            />
          )
        }
        client={client}
        ownerPublicId={ownerPublicId}
        blockPackId={blockPackId}
        authorName={authorName}
        name={blockPack.data?.name || t("workspace.navigation.shelves")}
        updatedAt={blockPack.data?.updatedAt}
        createdAt={blockPack.data?.createdAt}
      />
    </main>
  );
}
