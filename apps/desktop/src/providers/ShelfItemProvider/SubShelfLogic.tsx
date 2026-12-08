import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useUpdateMySubShelfById,
} from "@packages/api/hooks/subShelf.hook";
import type { Client } from "@packages/api/local/client";
import { useState } from "react";

interface UseSubShelfLogicProps {
  client: Client;
  ownerPublicId: string;
}

export const useSubShelfLogic = ({
  client,
  ownerPublicId,
}: UseSubShelfLogicProps) => {
  const createSubShelfMutation = useCreateSubShelfByRootShelfId(
    client,
    ownerPublicId
  );
  const updateSubShelfMutation = useUpdateMySubShelfById(client, ownerPublicId);
  const deleteSubShelfMutation = useDeleteMySubShelfById(client, ownerPublicId);
  const [revision, setRevision] = useState(0);

  const createSubShelf = async (rootShelfId: string, name: string) => {
    const trimmed = name.trim();
    if (trimmed === "") return;

    const { local } = await createSubShelfMutation
      .mutateAsync({
        body: { name: trimmed, rootShelfId, prevSubShelfId: null },
        affected: { rootShelfId, prevSubShelfId: null },
      })
      .catch(error => {
        if (error instanceof NotegicFetchError) {
          setRevision(current => current + 1);
        }

        throw error;
      });

    return local ? { id: local.id, name: trimmed } : undefined;
  };

  const updateSubShelfName = (
    rootShelfId: string,
    subShelfId: string,
    name: string
  ) =>
    updateSubShelfMutation.mutateAsync({
      body: { subShelfId, values: { name } },
      affected: { rootShelfId, prevSubShelfId: null },
    });

  const deleteSubShelf = (rootShelfId: string, subShelfId: string) =>
    deleteSubShelfMutation.mutateAsync({
      body: { subShelfId },
      affected: { rootShelfId, prevSubShelfId: null },
    });

  return {
    revision,
    createSubShelf,
    updateSubShelfName,
    deleteSubShelf,
  };
};
