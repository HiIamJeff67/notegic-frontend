import { NotegicFetchError } from "@api/exceptions/errors/fetch.error";
import {
  useCreateBlockPack,
  useCreateMyMaterial,
  useDeleteMyBlockPackById,
  useDeleteMyMaterialById,
  useUpdateMyBlockPackById,
  useUpdateMyMaterialById,
} from "@api/hooks/item.hook";
import {
  useCreateRootShelf,
  useDeleteMyRootShelfById,
  useUpdateMyRootShelfById,
} from "@api/hooks/rootShelf.hook";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useUpdateMySubShelfById,
} from "@api/hooks/subShelf.hook";
import type {
  CreateBlockPackRequest,
  DeleteMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdRequest,
} from "@api/interfaces/blockPack.interface";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  DeleteMyMaterialByIdRequest,
  UpdateMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import type {
  CreateRootShelfRequest,
  DeleteMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdRequest,
} from "@api/interfaces/rootShelf.interface";
import type {
  CreateSubShelfByRootShelfIdRequest,
  DeleteMySubShelfByIdRequest,
  UpdateMySubShelfByIdRequest,
} from "@api/interfaces/subShelf.interface";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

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

export const ShelfItemProvider = ({
  ownerPublicId,
  client,
  synchronizeTransactions,
  shelfRevision,
  refreshShelfTree,
  children,
}: {
  ownerPublicId: string;
  client: Client;
  synchronizeTransactions?: () => void;
  shelfRevision?: number;
  refreshShelfTree?: () => Promise<boolean>;
  children: ReactNode;
}) => {
  const createRootShelfManager = useCreateRootShelf(
    client,
    ownerPublicId,
    (id, request) => {
      publish([
        ...shelvesRef.current,
        { id: id, name: request.body.name, open: true, subShelves: [] },
      ]);
    },
    synchronizeTransactions
  );

  const updateMyRootShelfById = useUpdateMyRootShelfById(
    client,
    ownerPublicId,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    },
    synchronizeTransactions
  );

  const deleteMyRootShelfById = useDeleteMyRootShelfById(
    client,
    ownerPublicId,
    id => publish(shelvesRef.current.filter(shelf => shelf.id !== id)),
    synchronizeTransactions
  );

  const createSubShelfByRootShelfId = useCreateSubShelfByRootShelfId(
    client,
    ownerPublicId,
    (id, request) => {
      publish(
        shelvesRef.current.map(shelf =>
          shelf.id === request.body.rootShelfId
            ? {
                ...shelf,
                open: true,
                subShelves: [
                  ...shelf.subShelves,
                  { id: id, name: request.body.name, items: [] },
                ],
              }
            : shelf
        )
      );
    },
    synchronizeTransactions
  );

  const updateMySubShelfById = useUpdateMySubShelfById(
    client,
    ownerPublicId,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    },
    synchronizeTransactions
  );

  const deleteMySubShelfById = useDeleteMySubShelfById(
    client,
    ownerPublicId,
    (id, request) =>
      publish(
        shelvesRef.current.map(shelf =>
          shelf.id === request.affected?.rootShelfId
            ? {
                ...shelf,
                subShelves: shelf.subShelves.filter(entry => entry.id !== id),
              }
            : shelf
        )
      ),
    synchronizeTransactions
  );

  const createMyMaterial = useCreateMyMaterial(
    client,
    ownerPublicId,
    (id, request) => applyItem(id, request, ItemType.Material),
    synchronizeTransactions
  );

  const updateMyMaterialById = useUpdateMyMaterialById(
    client,
    ownerPublicId,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    },
    synchronizeTransactions
  );

  const deleteMyMaterialById = useDeleteMyMaterialById(
    client,
    ownerPublicId,
    removeItem,
    synchronizeTransactions
  );

  const createBlockPackManager = useCreateBlockPack(
    client,
    ownerPublicId,
    (id, request) => applyItem(id, request, ItemType.BlockPack),
    synchronizeTransactions
  );

  const shelvesRef = useRef<RootShelfTree[]>([]);

  const updateMyBlockPackById = useUpdateMyBlockPackById(
    client,
    ownerPublicId,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    },
    synchronizeTransactions
  );

  const deleteMyBlockPackById = useDeleteMyBlockPackById(
    client,
    ownerPublicId,
    removeItem,
    synchronizeTransactions
  );
  const [, forceUpdate] = useReducer((revision: number) => revision + 1, 0);
  const [observedRevision, setObservedRevision] = useState(0);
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
    id: string,
    request: CreateMyMaterialRequest | CreateBlockPackRequest,
    type: ItemType
  ) => {
    publish(
      shelvesRef.current.map(shelf =>
        shelf.id === request.affected.rootShelfId
          ? {
              ...shelf,
              subShelves: shelf.subShelves.map(entry =>
                entry.id === request.body.parentSubShelfId
                  ? {
                      ...entry,
                      items: [
                        ...entry.items,
                        { id: id, name: request.body.name, type },
                      ],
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
      const subs = await SubShelfRepository.GetMany(client, {
        rootShelfIds: roots.shelves.map(shelf => shelf.id),
      });
      const items = await ItemRepository.GetMany(client, {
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
  }, [client, observedRevision, ownerPublicId, shelfRevision]);

  const onMutationError = (error: unknown) => {
    if (!(error instanceof NotegicFetchError)) throw error;

    setObservedRevision(revision => revision + 1);
  };

  const createRootShelf = async (name: string) => {
    const trimmed = name.trim();

    if (trimmed === "") return;

    await createRootShelfManager
      .mutateAsync({
        body: { name: trimmed },
      })
      .catch(onMutationError);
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
      await updateMyRootShelfById.mutateAsync({
        body: { rootShelfId: id, values: { name } },
      });
    } else if (sub !== undefined) {
      await updateMySubShelfById.mutateAsync({
        body: { subShelfId: id, values: { name } },
        affected: { rootShelfId: sub.shelf.id, prevSubShelfId: null },
      });
    } else if (
      foundItem !== undefined &&
      foundItem.itemNode.type === ItemType.Material
    ) {
      await updateMyMaterialById.mutateAsync({
        body: { materialId: id, values: { name } },
        affected: {
          rootShelfId: foundItem.shelf.id,
          parentSubShelfId: foundItem.entry.id,
        },
      });
    } else if (
      foundItem !== undefined &&
      foundItem.itemNode.type === ItemType.BlockPack
    ) {
      await updateMyBlockPackById.mutateAsync({
        body: { blockPackId: id, values: { name } },
        affected: {
          rootShelfId: foundItem.shelf.id,
          parentSubShelfId: foundItem.entry.id,
        },
      });
    }
  };

  const deleteRootShelf = async (id: string) => {
    await deleteMyRootShelfById.mutateAsync({
      body: { rootShelfId: id },
      affected: { subShelfIds: [], materialIds: [] },
    });
  };

  const createSubShelf = async (rootShelfId: string, name: string) => {
    const trimmed = name.trim();

    if (trimmed === "") return;

    await createSubShelfByRootShelfId
      .mutateAsync({
        body: { name: trimmed, rootShelfId, prevSubShelfId: null },
        affected: { rootShelfId, prevSubShelfId: null },
      })
      .catch(onMutationError);
  };

  const deleteSubShelf = async (rootShelfId: string, id: string) => {
    await deleteMySubShelfById.mutateAsync({
      body: { subShelfId: id },
      affected: { rootShelfId, prevSubShelfId: null },
    });
  };

  const createItem = async (
    rootShelfId: string,
    parentSubShelfId: string,
    name: string,
    type: ItemType
  ) => {
    const trimmed = name.trim();

    if (trimmed === "") return;

    await (type === ItemType.BlockPack
      ? createBlockPackManager.mutateAsync({
          body: {
            name: trimmed,
            parentSubShelfId,
            icon: null,
            headerBackgroundURL: null,
          },
          affected: { rootShelfId, parentSubShelfId },
        })
      : createMyMaterial.mutateAsync({
          body: { name: trimmed, parentSubShelfId },
          affected: { rootShelfId, parentSubShelfId },
        })
    ).catch(onMutationError);
  };

  function removeItem(
    id: string,
    request: DeleteMyMaterialByIdRequest | DeleteMyBlockPackByIdRequest
  ) {
    publish(
      shelvesRef.current.map(shelf =>
        shelf.id === request.affected.rootShelfId
          ? {
              ...shelf,
              subShelves: shelf.subShelves.map(entry =>
                entry.id === request.affected.parentSubShelfId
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
  }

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

    if (item.type === ItemType.BlockPack) {
      await deleteMyBlockPackById.mutateAsync({
        body: { blockPackId: id },
        affected: { rootShelfId, parentSubShelfId },
      });
    } else
      await deleteMyMaterialById.mutateAsync({
        body: { materialId: id },
        affected: { rootShelfId, parentSubShelfId },
      });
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

          void refreshShelfTree?.().then(changed => {
            if (changed) setObservedRevision(revision => revision + 1);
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
