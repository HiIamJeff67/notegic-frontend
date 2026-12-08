import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import {
  useCreateRootShelf,
  useDeleteMyRootShelfById,
  useUpdateMyRootShelfById,
} from "@packages/api/hooks/rootShelf.hook";
import type { Client } from "@packages/api/local/client";
import { useState } from "react";

interface UseRootShelfLogicProps {
  client: Client;
  ownerPublicId: string;
}

export const useRootShelfLogic = ({
  client,
  ownerPublicId,
}: UseRootShelfLogicProps) => {
  const createRootShelfMutation = useCreateRootShelf(client, ownerPublicId);
  const updateRootShelfMutation = useUpdateMyRootShelfById(
    client,
    ownerPublicId
  );
  const deleteRootShelfMutation = useDeleteMyRootShelfById(
    client,
    ownerPublicId
  );
  const [revision, setRevision] = useState(0);

  const createRootShelf = async (name: string) => {
    const trimmed = name.trim();
    if (trimmed === "") return;

    const { local } = await createRootShelfMutation
      .mutateAsync({ body: { name: trimmed } })
      .catch(error => {
        if (error instanceof NotegicFetchError) {
          setRevision(current => current + 1);
        }

        throw error;
      });

    return local ? { id: local.id, name: trimmed } : undefined;
  };

  const updateRootShelfName = (id: string, name: string) =>
    updateRootShelfMutation.mutateAsync({
      body: { rootShelfId: id, values: { name } },
    });

  const deleteRootShelf = (id: string) =>
    deleteRootShelfMutation.mutateAsync({
      body: { rootShelfId: id },
      affected: { subShelfIds: [], materialIds: [] },
    });

  return {
    revision,
    createRootShelf,
    updateRootShelfName,
    deleteRootShelf,
  };
};
