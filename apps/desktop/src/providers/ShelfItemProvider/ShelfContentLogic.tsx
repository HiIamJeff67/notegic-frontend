import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import {
  useCreateBlockPack,
  useDeleteMyBlockPackById,
  useUpdateMyBlockPackById,
} from "@packages/api/hooks/blockPack.hook";
import {
  useCreateMyMaterial,
  useDeleteMyMaterialById,
  useUpdateMyMaterialById,
} from "@packages/api/hooks/material.hook";
import type { CreateBlockPackRequest } from "@packages/api/interfaces/blockPack.interface";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type { CreateMyMaterialRequest } from "@packages/api/interfaces/material.interface";
import type { Client } from "@packages/api/local/client";
import { useState } from "react";

interface UseShelfContentLogicProps {
  client: Client;
  ownerPublicId: string;
}

export const useShelfContentLogic = ({
  client,
  ownerPublicId,
}: UseShelfContentLogicProps) => {
  const createBlockPackMutation = useCreateBlockPack(client, ownerPublicId);
  const updateBlockPackMutation = useUpdateMyBlockPackById(
    client,
    ownerPublicId
  );
  const deleteBlockPackMutation = useDeleteMyBlockPackById(
    client,
    ownerPublicId
  );
  const createMaterialMutation = useCreateMyMaterial(client, ownerPublicId);
  const updateMaterialMutation = useUpdateMyMaterialById(client, ownerPublicId);
  const deleteMaterialMutation = useDeleteMyMaterialById(client, ownerPublicId);
  const [revision, setRevision] = useState(0);

  const createItem = async (
    rootShelfId: string,
    parentSubShelfId: string,
    name: string,
    type: ItemType
  ) => {
    const trimmed = name.trim();
    if (trimmed === "") return;

    if (type === ItemType.BlockPack) {
      const request: CreateBlockPackRequest = {
        body: {
          name: trimmed,
          parentSubShelfId,
          icon: null,
          headerBackgroundURL: null,
        },
        affected: { rootShelfId, parentSubShelfId },
      };
      const { local } = await createBlockPackMutation
        .mutateAsync(request)
        .catch(error => {
          if (error instanceof NotegicFetchError) {
            setRevision(current => current + 1);
          }

          throw error;
        });

      return local
        ? { id: local.id, name: trimmed, type: ItemType.BlockPack }
        : undefined;
    }

    const request: CreateMyMaterialRequest = {
      body: { name: trimmed, parentSubShelfId },
      affected: { rootShelfId, parentSubShelfId },
    };
    const { local } = await createMaterialMutation
      .mutateAsync(request)
      .catch(error => {
        if (error instanceof NotegicFetchError) {
          setRevision(current => current + 1);
        }

        throw error;
      });

    return local
      ? { id: local.id, name: trimmed, type: ItemType.Material }
      : undefined;
  };

  const updateItemName = (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string,
    name: string,
    type: ItemType
  ) => {
    if (type === ItemType.BlockPack) {
      return updateBlockPackMutation.mutateAsync({
        body: { blockPackId: id, values: { name } },
        affected: { rootShelfId, parentSubShelfId },
      });
    }

    return updateMaterialMutation.mutateAsync({
      body: { materialId: id, values: { name } },
      affected: { rootShelfId, parentSubShelfId },
    });
  };

  const deleteItem = (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string,
    type: ItemType
  ) => {
    if (type === ItemType.BlockPack) {
      return deleteBlockPackMutation.mutateAsync({
        body: { blockPackId: id },
        affected: { rootShelfId, parentSubShelfId },
      });
    }

    return deleteMaterialMutation.mutateAsync({
      body: { materialId: id },
      affected: { rootShelfId, parentSubShelfId },
    });
  };

  return { revision, createItem, updateItemName, deleteItem };
};
