import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import {
  useCreateBlockPack,
  useCreateMyMaterial,
  useDeleteMyBlockPackById,
  useDeleteMyMaterialById,
  useUpdateMyBlockPackById,
  useUpdateMyMaterialById,
} from "@packages/api/hooks/item.hook";
import {
  useCreateRootShelf,
  useDeleteMyRootShelfById,
  useUpdateMyRootShelfById,
} from "@packages/api/hooks/rootShelf.hook";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useUpdateMySubShelfById,
} from "@packages/api/hooks/subShelf.hook";
import type {
  CreateBlockPackRequest,
  CreateBlockPackResponse,
  DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdResponse,
  UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdResponse,
} from "@packages/api/interfaces/blockPack.interface";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  CreateMyMaterialResponse,
  DeleteMyMaterialByIdRequest,
  DeleteMyMaterialByIdResponse,
  UpdateMyMaterialByIdRequest,
  UpdateMyMaterialByIdResponse,
} from "@packages/api/interfaces/material.interface";
import type {
  CreateRootShelfRequest,
  CreateRootShelfResponse,
  DeleteMyRootShelfByIdRequest,
  DeleteMyRootShelfByIdResponse,
  UpdateMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdResponse,
} from "@packages/api/interfaces/rootShelf.interface";
import type {
  CreateSubShelfByRootShelfIdRequest,
  CreateSubShelfByRootShelfIdResponse,
  DeleteMySubShelfByIdRequest,
  DeleteMySubShelfByIdResponse,
  UpdateMySubShelfByIdRequest,
  UpdateMySubShelfByIdResponse,
} from "@packages/api/interfaces/subShelf.interface";
import { queryFnGetMyBlockPacksByRootShelfId } from "@packages/api/invokers/blockPack.invoker";
import { queryFnGetMyMaterialsByRootShelfId } from "@packages/api/invokers/material.invoker";
import { queryFnGetMySubShelvesByRootShelfId } from "@packages/api/invokers/subShelf.invoker";
import type { Client } from "@packages/api/local/client";
import { ItemRepository } from "@packages/api/local/repositories/item.repository";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@packages/api/local/repositories/subShelf.repository";
import { useStateTrigger } from "@packages/hooks/useStateTrigger";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useEffect,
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
  createRootShelf: createRootShelfFunc,
  updateRootShelf,
  deleteRootShelf: deleteRootShelfFunc,
  createSubShelf: createSubShelfFunc,
  updateSubShelf,
  deleteSubShelf: deleteSubShelfFunc,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  createBlockPack,
  updateBlockPack,
  deleteBlockPack,
  online,
  searchRootShelves,
  getSubShelves,
  getMaterials,
  getBlockPacks,
  children,
}: {
  ownerPublicId: string;
  client: Client;
  createRootShelf: (
    request: CreateRootShelfRequest
  ) => Promise<CreateRootShelfResponse>;
  updateRootShelf: (
    request: UpdateMyRootShelfByIdRequest
  ) => Promise<UpdateMyRootShelfByIdResponse>;
  deleteRootShelf: (
    request: DeleteMyRootShelfByIdRequest
  ) => Promise<DeleteMyRootShelfByIdResponse>;
  createSubShelf: (
    request: CreateSubShelfByRootShelfIdRequest
  ) => Promise<CreateSubShelfByRootShelfIdResponse>;
  updateSubShelf: (
    request: UpdateMySubShelfByIdRequest
  ) => Promise<UpdateMySubShelfByIdResponse>;
  deleteSubShelf: (
    request: DeleteMySubShelfByIdRequest
  ) => Promise<DeleteMySubShelfByIdResponse>;
  createMaterial: (
    request: CreateMyMaterialRequest
  ) => Promise<CreateMyMaterialResponse>;
  updateMaterial: (
    request: UpdateMyMaterialByIdRequest
  ) => Promise<UpdateMyMaterialByIdResponse>;
  deleteMaterial: (
    request: DeleteMyMaterialByIdRequest
  ) => Promise<DeleteMyMaterialByIdResponse>;
  createBlockPack: (
    request: CreateBlockPackRequest
  ) => Promise<CreateBlockPackResponse>;
  updateBlockPack: (
    request: UpdateMyBlockPackByIdRequest
  ) => Promise<UpdateMyBlockPackByIdResponse>;
  deleteBlockPack: (
    request: DeleteMyBlockPackByIdRequest
  ) => Promise<DeleteMyBlockPackByIdResponse>;
  online?: () => Promise<boolean>;
  searchRootShelves?: () => Promise<
    Array<{
      id: string;
      name: string;
      permission: AccessControlPermission;
      subShelfCount: number;
      itemCount: number;
      updatedAt: Date;
      deletedAt: Date | null;
    }>
  >;
  getSubShelves?: Parameters<typeof queryFnGetMySubShelvesByRootShelfId>[1];
  getMaterials?: Parameters<typeof queryFnGetMyMaterialsByRootShelfId>[1];
  getBlockPacks?: Parameters<typeof queryFnGetMyBlockPacksByRootShelfId>[1];
  children: ReactNode;
}) => {
  const createRootShelfManager = useCreateRootShelf(
    client,
    ownerPublicId,
    createRootShelfFunc,
    (id, request) => {
      publish([
        ...shelvesRef.current,
        { id: id, name: request.body.name, open: true, subShelves: [] },
      ]);
    }
  );

  const updateMyRootShelfById = useUpdateMyRootShelfById(
    client,
    ownerPublicId,
    updateRootShelf,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    }
  );

  const deleteMyRootShelfById = useDeleteMyRootShelfById(
    client,
    ownerPublicId,
    deleteRootShelfFunc,
    id => publish(shelvesRef.current.filter(shelf => shelf.id !== id))
  );

  const createSubShelfByRootShelfId = useCreateSubShelfByRootShelfId(
    client,
    ownerPublicId,
    createSubShelfFunc,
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
    }
  );

  const updateMySubShelfById = useUpdateMySubShelfById(
    client,
    ownerPublicId,
    updateSubShelf,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    }
  );

  const deleteMySubShelfById = useDeleteMySubShelfById(
    client,
    ownerPublicId,
    deleteSubShelfFunc,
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
      )
  );

  const createMyMaterial = useCreateMyMaterial(
    client,
    ownerPublicId,
    createMaterial,
    (id, request) => applyItem(id, request, ItemType.Material)
  );

  const updateMyMaterialById = useUpdateMyMaterialById(
    client,
    ownerPublicId,
    updateMaterial,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    }
  );

  const deleteMyMaterialById = useDeleteMyMaterialById(
    client,
    ownerPublicId,
    deleteMaterial,
    removeItem
  );

  const createBlockPackManager = useCreateBlockPack(
    client,
    ownerPublicId,
    createBlockPack,
    (id, request) => applyItem(id, request, ItemType.BlockPack)
  );

  const shelvesRef = useRef<RootShelfTree[]>([]);

  const updateMyBlockPackById = useUpdateMyBlockPackById(
    client,
    ownerPublicId,
    updateBlockPack,
    (id, request) => {
      const name = request.body.values.name;

      if (name !== undefined) applyName(id, name);
    }
  );

  const deleteMyBlockPackById = useDeleteMyBlockPackById(
    client,
    ownerPublicId,
    deleteBlockPack,
    removeItem
  );
  const forceUpdate = useStateTrigger();
  const [observedRevision, setObservedRevision] = useState(0);
  const [remoteRevision, setRemoteRevision] = useState(0);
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
  }, [client, observedRevision, ownerPublicId, remoteRevision]);

  useEffect(() => {
    if (
      !online ||
      !searchRootShelves ||
      !getSubShelves ||
      !getMaterials ||
      !getBlockPacks
    )
      return;

    let cancelled = false;
    void (async () => {
      let changed = false;

      try {
        if (!(await online())) return;

        const roots = await searchRootShelves();

        for (const shelf of roots) {
          if (cancelled) return;

          if (shelf.deletedAt) continue;

          changed =
            (await RootShelfRepository.UpsertObserved(client, {
              id: shelf.id,
              name: shelf.name,
              ownerPublicId,
              permission: shelf.permission,
              subShelfCount: shelf.subShelfCount,
              itemCount: shelf.itemCount,
              at: shelf.updatedAt,
            })) || changed;
        }

        if (!cancelled && changed) {
          setObservedRevision(revision => revision + 1);

          changed = false;
        }

        for (const shelf of roots) {
          if (cancelled) return;

          if (shelf.deletedAt) continue;

          const subs = await queryFnGetMySubShelvesByRootShelfId(
            { param: { rootShelfId: shelf.id, areDeleted: false } },
            getSubShelves
          );
          changed =
            (await SubShelfRepository.UpsertObservedMany(client, {
              shelves: subs.data
                .filter(sub => sub.deletedAt === null)
                .map(sub => ({
                  id: sub.id,
                  name: sub.name,
                  rootShelfId: sub.rootShelfId,
                  prevSubShelfId: sub.prevSubShelfId,
                  path: sub.path,
                  at: sub.updatedAt,
                })),
            })) || changed;
          const materials = await queryFnGetMyMaterialsByRootShelfId(
            { param: { rootShelfId: shelf.id, areDeleted: false } },
            getMaterials
          );
          const packs = await queryFnGetMyBlockPacksByRootShelfId(
            { param: { rootShelfId: shelf.id, areDeleted: false } },
            getBlockPacks
          );
          changed =
            (await ItemRepository.UpsertObservedMany(client, {
              items: [
                ...materials.data
                  .filter(item => item.deletedAt === null)
                  .map(item => ({
                    id: item.id,
                    name: item.name,
                    rootShelfId: shelf.id,
                    parentSubShelfId: item.parentSubShelfId,
                    type: ItemType.Material,
                    at: item.updatedAt,
                  })),
                ...packs.data
                  .filter(item => item.deletedAt === null)
                  .map(item => ({
                    id: item.id,
                    name: item.name,
                    rootShelfId: shelf.id,
                    parentSubShelfId: item.parentSubShelfId,
                    type: ItemType.BlockPack,
                    at: item.updatedAt,
                  })),
              ],
            })) || changed;
        }
      } catch {
        return;
      } finally {
        if (!cancelled && changed)
          setObservedRevision(revision => revision + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    client,
    getBlockPacks,
    getMaterials,
    getSubShelves,
    online,
    ownerPublicId,
    searchRootShelves,
    remoteRevision,
  ]);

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

          setRemoteRevision(revision => revision + 1);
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
