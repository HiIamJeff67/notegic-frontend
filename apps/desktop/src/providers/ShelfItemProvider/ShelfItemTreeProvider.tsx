import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type { Client } from "@packages/api/local/client";
import { ItemRepository } from "@packages/api/local/repositories/item.repository";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@packages/api/local/repositories/subShelf.repository";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { useRootShelfLogic } from "@/providers/ShelfItemProvider/RootShelfLogic";
import { useShelfContentLogic } from "@/providers/ShelfItemProvider/ShelfContentLogic";
import { useSubShelfLogic } from "@/providers/ShelfItemProvider/SubShelfLogic";

export type ShelfItemNode = {
  id: string;
  name: string;
  type: ItemType;
};

export type SubShelfTree = {
  id: string;
  name: string;
  open?: boolean;
  items: ShelfItemNode[];
};

export type RootShelfTree = {
  id: string;
  name: string;
  open: boolean;
  subShelves: SubShelfTree[];
};

export type ShelfExpansion = {
  rootShelfIds?: readonly string[];
  subShelfIds?: readonly string[];
};

export type ShelfItemContextValue = {
  shelvesRef: RefObject<RootShelfTree[]>;
  editingId: string | undefined;
  editName: string;
  setEditName: (name: string) => void;
  refresh: (expansion?: ShelfExpansion) => void;
  startRenaming: (id: string, name: string) => void;
  cancelRenaming: () => void;
  toggleRootShelf: (id: string) => void;
  toggleSubShelf: (rootShelfId: string, id: string) => void;
  createRootShelf: (name: string) => Promise<void>;
  renameEditing: () => Promise<void>;
  deleteRootShelf: (id: string) => Promise<void>;
  createSubShelf: (rootShelfId: string, name: string) => Promise<void>;
  deleteSubShelf: (rootShelfId: string, id: string) => Promise<void>;
  createItem: (
    rootShelfId: string,
    parentSubShelfId: string,
    name: string,
    type: ItemType
  ) => Promise<void>;
  deleteItem: (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string
  ) => Promise<void>;
};

export const ShelfItemContext = createContext<
  ShelfItemContextValue | undefined
>(undefined);

export const ShelfItemTreeProvider = ({
  ownerPublicId,
  client,
  shelfRevision,
  synchronizeShelfTree,
  children,
}: {
  ownerPublicId: string;
  client: Client;
  shelfRevision?: number;
  synchronizeShelfTree?: () => Promise<boolean>;
  children: ReactNode;
}) => {
  const rootShelfLogic = useRootShelfLogic({ client, ownerPublicId });
  const subShelfLogic = useSubShelfLogic({ client, ownerPublicId });
  const shelfContentLogic = useShelfContentLogic({ client, ownerPublicId });
  const shelvesRef = useRef<RootShelfTree[]>([]);
  const [, forceUpdate] = useReducer((revision: number) => revision + 1, 0);
  const [treeRevision, setTreeRevision] = useState(0);
  const expansion = useRef<ShelfExpansion>({});
  const [editingId, setEditingId] = useState<string | undefined>();
  const [editName, setEditName] = useState("");

  const publish = (shelves: RootShelfTree[]) => {
    shelvesRef.current = shelves;
    forceUpdate();
  };

  const applyName = (id: string, name: string) => {
    publish(
      shelvesRef.current.map(shelf => ({
        ...shelf,
        name: shelf.id === id ? name : shelf.name,
        subShelves: shelf.subShelves.map(entry => ({
          ...entry,
          name: entry.id === id ? name : entry.name,
          items: entry.items.map(itemNode =>
            itemNode.id === id ? { ...itemNode, name } : itemNode
          ),
        })),
      }))
    );
    setEditingId(undefined);
    setEditName("");
  };

  const applyItem = (
    rootShelfId: string,
    parentSubShelfId: string,
    item: ShelfItemNode
  ) => {
    publish(
      shelvesRef.current.map(shelf =>
        shelf.id === rootShelfId
          ? {
              ...shelf,
              subShelves: shelf.subShelves.map(entry =>
                entry.id === parentSubShelfId
                  ? {
                      ...entry,
                      items: [...entry.items, item],
                    }
                  : entry
              ),
            }
          : shelf
      )
    );
  };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const roots = await RootShelfRepository.GetMany(client, {
        ownerPublicId,
      });
      const subs = await SubShelfRepository.GetManyByRootShelfIds(client, {
        rootShelfIds: roots.shelves.map(shelf => shelf.id),
      });
      const items = await ItemRepository.GetManyByParentSubShelfIds(client, {
        parentSubShelfIds: subs.shelves.map(shelf => shelf.id),
      });

      if (cancelled) return;

      publish(
        roots.shelves.map(shelf => ({
          id: shelf.id,
          name: shelf.name,
          open:
            expansion.current.rootShelfIds?.includes(shelf.id) ||
            (shelvesRef.current.find(current => current.id === shelf.id)
              ?.open ??
              false),
          subShelves: subs.shelves
            .filter(sub => sub.rootShelfId === shelf.id)
            .map(sub => ({
              id: sub.id,
              name: sub.name,
              open:
                expansion.current.subShelfIds?.includes(sub.id) ||
                (shelvesRef.current
                  .find(current => current.id === shelf.id)
                  ?.subShelves.find(current => current.id === sub.id)?.open ??
                  false),
              items: items.items
                .filter(entry => entry.parentSubShelfId === sub.id)
                .map(entry => ({
                  id: entry.id,
                  name: entry.name,
                  type: entry.type,
                })),
            })),
        }))
      );
      expansion.current = {};
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    client,
    ownerPublicId,
    rootShelfLogic.revision,
    shelfContentLogic.revision,
    shelfRevision,
    subShelfLogic.revision,
    treeRevision,
  ]);

  const createRootShelf = async (name: string) => {
    const rootShelf = await rootShelfLogic.createRootShelf(name);

    if (rootShelf)
      publish([
        ...shelvesRef.current,
        { ...rootShelf, open: true, subShelves: [] },
      ]);
  };

  const renameEditing = async () => {
    const id = editingId;
    const name = editName.trim();

    if (id === undefined || name === "") {
      setEditingId(undefined);

      return;
    }

    const root = shelvesRef.current.find(shelf => shelf.id === id);

    const sub = shelvesRef.current
      .flatMap(shelf => shelf.subShelves.map(entry => ({ shelf, entry })))
      .find(entry => entry.entry.id === id);

    const foundItem = shelvesRef.current
      .flatMap(shelf =>
        shelf.subShelves.flatMap(entry =>
          entry.items.map(itemNode => ({ shelf, entry, itemNode }))
        )
      )
      .find(entry => entry.itemNode.id === id);

    if (root !== undefined) {
      await rootShelfLogic.updateRootShelfName(id, name);
      applyName(id, name);
    } else if (sub !== undefined) {
      await subShelfLogic.updateSubShelfName(sub.shelf.id, id, name);
      applyName(id, name);
    } else if (
      foundItem !== undefined &&
      foundItem.itemNode.type === ItemType.Material
    ) {
      await shelfContentLogic.updateItemName(
        foundItem.shelf.id,
        foundItem.entry.id,
        id,
        name,
        ItemType.Material
      );
      applyName(id, name);
    } else if (
      foundItem !== undefined &&
      foundItem.itemNode.type === ItemType.BlockPack
    ) {
      await shelfContentLogic.updateItemName(
        foundItem.shelf.id,
        foundItem.entry.id,
        id,
        name,
        ItemType.BlockPack
      );
      applyName(id, name);
    }
  };

  const deleteRootShelf = async (id: string) => {
    await rootShelfLogic.deleteRootShelf(id);
    publish(shelvesRef.current.filter(shelf => shelf.id !== id));
  };

  const createSubShelf = async (rootShelfId: string, name: string) => {
    const subShelf = await subShelfLogic.createSubShelf(rootShelfId, name);

    if (subShelf)
      publish(
        shelvesRef.current.map(shelf =>
          shelf.id === rootShelfId
            ? {
                ...shelf,
                open: true,
                subShelves: [...shelf.subShelves, { ...subShelf, items: [] }],
              }
            : shelf
        )
      );
  };

  const deleteSubShelf = async (rootShelfId: string, id: string) => {
    await subShelfLogic.deleteSubShelf(rootShelfId, id);
    publish(
      shelvesRef.current.map(shelf =>
        shelf.id === rootShelfId
          ? {
              ...shelf,
              subShelves: shelf.subShelves.filter(entry => entry.id !== id),
            }
          : shelf
      )
    );
  };

  const createItem = async (
    rootShelfId: string,
    parentSubShelfId: string,
    name: string,
    type: ItemType
  ) => {
    const item = await shelfContentLogic.createItem(
      rootShelfId,
      parentSubShelfId,
      name,
      type
    );

    if (item) applyItem(rootShelfId, parentSubShelfId, item);
  };

  const removeItem = (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string
  ) => {
    publish(
      shelvesRef.current.map(shelf =>
        shelf.id === rootShelfId
          ? {
              ...shelf,
              subShelves: shelf.subShelves.map(entry =>
                entry.id === parentSubShelfId
                  ? {
                      ...entry,
                      items: entry.items.filter(itemNode => itemNode.id !== id),
                    }
                  : entry
              ),
            }
          : shelf
      )
    );
  };

  const deleteItem = async (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string
  ) => {
    const item = shelvesRef.current
      .find(shelf => shelf.id === rootShelfId)
      ?.subShelves.find(shelf => shelf.id === parentSubShelfId)
      ?.items.find(item => item.id === id);

    if (!item) return;

    await shelfContentLogic.deleteItem(
      rootShelfId,
      parentSubShelfId,
      id,
      item.type
    );
    removeItem(rootShelfId, parentSubShelfId, id);
  };

  return (
    <ShelfItemContext.Provider
      value={{
        shelvesRef,
        editingId,
        editName,
        setEditName,
        startRenaming: (id, name) => {
          setEditingId(id);
          setEditName(name);
        },
        cancelRenaming: () => {
          setEditingId(undefined);
          setEditName("");
        },
        toggleRootShelf: id => {
          publish(
            shelvesRef.current.map(shelf =>
              shelf.id === id ? { ...shelf, open: !shelf.open } : shelf
            )
          );
        },
        createRootShelf,
        toggleSubShelf: (rootShelfId, id) => {
          publish(
            shelvesRef.current.map(shelf =>
              shelf.id === rootShelfId
                ? {
                    ...shelf,
                    subShelves: shelf.subShelves.map(sub =>
                      sub.id === id ? { ...sub, open: !sub.open } : sub
                    ),
                  }
                : shelf
            )
          );
        },
        refresh: (target = {}) => {
          expansion.current = target;

          void synchronizeShelfTree?.().then(changed => {
            if (changed) setTreeRevision(revision => revision + 1);
          });
        },
        renameEditing,
        deleteRootShelf,
        createSubShelf,
        deleteSubShelf,
        createItem,
        deleteItem,
      }}
    >
      {children}
    </ShelfItemContext.Provider>
  );
};
