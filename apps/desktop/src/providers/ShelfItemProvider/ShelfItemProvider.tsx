import { useGetMe } from "@packages/api/hooks/user.hook";
import type { Client } from "@packages/api/local/client";
import { UserRepository } from "@packages/api/local/repositories/user.repository";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { type ReactNode, useEffect, useState } from "react";
import { ShelfItemTreeProvider } from "@/providers/ShelfItemProvider/ShelfItemTreeProvider";

export const ShelfItemProvider = ({
  client,
  owner,
  children,
  onObservedUser,
}: {
  client: Client;
  owner: {
    publicId: string;
    name: string;
    displayName: string;
    email: string;
  };
  onObservedUser?: (owner: {
    publicId: string;
    name: string;
    displayName: string;
    email: string;
  }) => void;
  children: ReactNode;
}) => {
  const { shelfRevision, synchronizeShelfTree } = useTransactionSynchronizer();
  const [ready, setReady] = useState(false);
  const account = useGetMe(client, owner.publicId);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      await UserRepository.UpsertLoggedIn(client, owner);
      const loggedInUser = await UserRepository.GetLoggedIn(client);
      if (!loggedInUser) return;

      getQueryClient().setQueryData(
        queryKeys.user.me(false, owner.publicId),
        loggedInUser
      );
      getQueryClient().setQueryData(
        queryKeys.user.data(false, owner.publicId),
        loggedInUser
      );
      if (!cancelled) setReady(true);
    })().catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [client, owner.displayName, owner.email, owner.name, owner.publicId]);

  useEffect(() => {
    const next = account.data;

    if (
      !next ||
      next.publicId !== owner.publicId ||
      (next.name === owner.name &&
        next.displayName === owner.displayName &&
        next.email === owner.email)
    ) {
      return;
    }

    onObservedUser?.(next);
  }, [account.data, onObservedUser, owner]);

  if (!ready) return null;

  return (
    <ShelfItemTreeProvider
      ownerPublicId={owner.publicId}
      client={client}
      shelfRevision={shelfRevision}
      synchronizeShelfTree={synchronizeShelfTree}
    >
      {children}
    </ShelfItemTreeProvider>
  );
};
