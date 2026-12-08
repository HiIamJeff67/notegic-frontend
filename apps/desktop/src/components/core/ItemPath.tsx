import {
  BlockPack,
  Item,
  Material,
  RootShelf,
  SubShelf,
  UsersToShelves,
} from "@packages/api/local/schemas";
import Path from "@packages/components/paths/ItemPath/ItemPath";
import type {
  RootShelfNode,
  SubShelfNode,
} from "@packages/lib/shelf/shelfNodes.type";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { UUID } from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useShelfItem } from "@/hooks/useShelfItem";
export default function ItemPath({
  rootShelfId,
  parentSubShelfId,
  itemId,
  itemType,
  itemName,
}: {
  rootShelfId: string;
  parentSubShelfId: string;
  itemId: UUID;
  itemType: "BlockPack" | "Material";
  itemName: string;
}) {
  const session = useDesktopSession();
  const navigate = useNavigate();
  const shelfItem = useShelfItem();
  const query = useQuery({
    queryKey: [
      "desktop-item-path",
      session.account?.publicId,
      rootShelfId,
      parentSubShelfId,
      itemId,
    ],
    enabled: !!session.client && !!session.account,
    queryFn: async () => {
      const client = session.client!;
      const [root] = await client
        .select({ root: RootShelf, permission: UsersToShelves.permission })
        .from(RootShelf)
        .innerJoin(
          UsersToShelves,
          and(
            eq(UsersToShelves.rootShelfId, RootShelf.id),
            eq(UsersToShelves.userPublicId, session.account!.publicId)
          )
        )
        .where(and(eq(RootShelf.id, rootShelfId), isNull(RootShelf.deletedAt)))
        .limit(1);

      if (!root) return null;

      const subs = await client
        .select()
        .from(SubShelf)
        .where(
          and(eq(SubShelf.rootShelfId, rootShelfId), isNull(SubShelf.deletedAt))
        );
      const items = await client
        .select({ item: Item, pack: BlockPack, material: Material })
        .from(Item)
        .leftJoin(BlockPack, eq(BlockPack.id, Item.id))
        .leftJoin(Material, eq(Material.id, Item.id))
        .where(and(eq(Item.rootShelfId, rootShelfId), isNull(Item.deletedAt)));
      const nodes = new Map<string, SubShelfNode>(
        subs.map(sub => [
          sub.id,
          {
            ...sub,
            id: sub.id as UUID,
            rootShelfId: rootShelfId as UUID,
            prevSubShelfId: sub.prevSubShelfId as UUID | null,
            children: {},
            materialNodes: {},
            blockPackNodes: {},
            isOpen: false,
            isExpanded: true,
            nodeType: "SubShelf",
          },
        ])
      );
      const tree: RootShelfNode = {
        ...root.root,
        id: rootShelfId as UUID,
        permission: root.permission,
        children: {},
        isOpen: true,
        isExpanded: true,
        nodeType: "RootShelf",
      };

      for (const sub of subs) {
        const node = nodes.get(sub.id)!;
        const parent = sub.prevSubShelfId
          ? nodes.get(sub.prevSubShelfId)
          : undefined;

        if (parent) parent.children[node.id] = node;
        else if (!sub.prevSubShelfId) tree.children[node.id] = node;
      }

      for (const { item, pack, material } of items) {
        const parent = nodes.get(item.parentSubShelfId);

        if (!parent) continue;

        const id = item.id as UUID;

        if (item.type === "BlockPack" && pack && !pack.deletedAt)
          parent.blockPackNodes[id] = {
            ...pack,
            id,
            parentSubShelfId: item.parentSubShelfId as UUID,
            isOpen: false,
            nodeType: "BlockPack",
          };
        else if (item.type === "Material" && material && !material.deletedAt)
          parent.materialNodes[id] = {
            ...material,
            id,
            parentSubShelfId: item.parentSubShelfId as UUID,
            isOpen: false,
            nodeType: "Material",
          };
      }

      return { root: tree, parent: nodes.get(parentSubShelfId) };
    },
    retry: false,
  });

  if (!query.data?.parent) return null;

  return (
    <Path
      parentSubShelfId={parentSubShelfId as UUID}
      itemId={itemId}
      itemType={itemType}
      itemName={itemName}
      path={query.data.parent.path}
      summary={{ root: query.data.root }}
      onOpenBlockPack={node => {
        void navigate({
          to: "/app/block-pack-editor/$blockPackId",
          params: { blockPackId: node.id },
        });
      }}
      onOpenMaterial={node => {
        void navigate({
          to: "/app/material-viewer/$materialId",
          params: { materialId: node.id },
        });
      }}
      onOpenSubShelf={async (root, node) => {
        const currentRoot = shelfItem.shelvesRef.current.find(
          shelf => shelf.id === root.id
        );

        if (currentRoot && !currentRoot.open)
          shelfItem.toggleRootShelf(currentRoot.id);

        shelfItem.toggleSubShelf(root.id, node.id);
      }}
    />
  );
}
