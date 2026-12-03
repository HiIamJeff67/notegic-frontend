import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { refreshLoggedInMe } from "@packages/api/hooks/user.hook";
import { type Client, connectDefaultClient } from "@packages/api/local/client";
import { refreshShelfTree as synchronizeShelfTree } from "@packages/api/local/shelfTreeSynchronizer";
import { synchronizeTransactions as synchronizeLocalTransactions } from "@packages/api/local/transactionSynchronizer";
import { getQueryClient } from "@packages/api/queryClient";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { listen } from "@tauri-apps/api/event";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CreateBlockPack,
  DeleteMyBlockPackById,
  GetMyBlockPackById,
  GetMyBlockPacksByRootShelfId,
  UpdateMyBlockPackById,
} from "@/api/functions/blockPack.function";
import {
  CreateMyMaterial,
  DeleteMyMaterialById,
  GetMyMaterialById,
  GetMyMaterialsByRootShelfId,
  UpdateMyMaterialById,
} from "@/api/functions/material.function";
import {
  CreateRootShelf,
  DeleteMyRootShelfById,
  GetMyRootShelfById,
  RestoreMyRootShelfById,
  UpdateMyRootShelfById,
} from "@/api/functions/rootShelf.function";
import { SearchRootShelves } from "@/api/functions/search.function";
import {
  CreateSubShelfByRootShelfId,
  DeleteMySubShelfById,
  GetMySubShelfById,
  GetMySubShelvesByRootShelfId,
  UpdateMySubShelfById,
} from "@/api/functions/subShelf.function";
import { GetMe } from "@/api/functions/user.function";
import { sidecarDriver } from "@/api/local/driver";
import { setAccessToken } from "@/api/tokens/accessToken";
import { readNativeSession } from "@/invocations/nativeAuth.invocation";
import { readNetworkOnline } from "@/invocations/network.invocation";
import { sidecarSession } from "@/invocations/sidecar.invocation";

export type DesktopAccount = {
  publicId: string;
  name: string;
  displayName: string;
  email: string;
};

type NativeSession = DesktopAccount & {
  signedIn: boolean;
  offline?: boolean;
  accessToken: string;
};

type DesktopSessionValue = {
  client: Client | undefined;
  account: DesktopAccount | null;
  offline: boolean;
  setAccount: (account: DesktopAccount | null) => void;
  synchronizeTransactions: () => void;
  shelfRevision: number;
  refreshShelfTree: (signal?: AbortSignal) => Promise<boolean>;
};

const DesktopSessionContext = createContext<DesktopSessionValue | undefined>(
  undefined
);

export const DesktopSessionProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const [client, setClient] = useState<Client | undefined>();
  const [account, setAccountState] = useState<DesktopAccount | null>(null);
  const [offline, setOffline] = useState(false);
  const [shelfRevision, setShelfRevision] = useState(0);
  const accountId = useRef<string | null>(null);
  const networkOnline = useRef<boolean | undefined>(undefined);
  const shelfTreeSyncController = useRef<AbortController | undefined>(
    undefined
  );

  const setAccount = useCallback((next: DesktopAccount | null) => {
    const publicId = next?.publicId ?? null;

    if (accountId.current !== publicId) {
      shelfTreeSyncController.current?.abort();
      getQueryClient().clear();
    }

    accountId.current = publicId;

    if (next === null) {
      setAccessToken("");
      setOffline(false);
    }

    setAccountState(next);
  }, []);

  const synchronizeTransactions = useCallback(() => {
    if (!client || !account || offline) return;

    void (async () => {
      const online = await readNetworkOnline();
      networkOnline.current = online;
      if (!online) return;

      await synchronizeLocalTransactions(
        client,
        account.publicId,
        {
          create: CreateRootShelf,
          get: GetMyRootShelfById,
          update: UpdateMyRootShelfById,
          delete: DeleteMyRootShelfById,
          restore: RestoreMyRootShelfById,
          createSubShelf: CreateSubShelfByRootShelfId,
          getSubShelf: GetMySubShelfById,
          updateSubShelf: UpdateMySubShelfById,
          deleteSubShelf: DeleteMySubShelfById,
          createMaterial: CreateMyMaterial,
          getMaterial: GetMyMaterialById,
          updateMaterial: UpdateMyMaterialById,
          deleteMaterial: DeleteMyMaterialById,
          createBlockPack: CreateBlockPack,
          getBlockPack: GetMyBlockPackById,
          updateBlockPack: UpdateMyBlockPackById,
          deleteBlockPack: DeleteMyBlockPackById,
        },
        () => accountId.current === account.publicId
      );
    })().catch(error => toast.error(tError(error, t)));
  }, [account, client, offline, t]);

  const refreshShelfTree = useCallback(
    async (signal?: AbortSignal) => {
      if (!client || !account || offline) return false;

      const online = await readNetworkOnline();
      networkOnline.current = online;
      if (!online) return false;

      const changed = await synchronizeShelfTree({
        client,
        ownerPublicId: account.publicId,
        isCurrentAccount: () => accountId.current === account.publicId,
        signal: signal ?? shelfTreeSyncController.current?.signal,
        searchRootShelves: SearchRootShelves,
        getSubShelves: GetMySubShelvesByRootShelfId,
        getMaterials: GetMyMaterialsByRootShelfId,
        getBlockPacks: GetMyBlockPacksByRootShelfId,
      });

      if (changed) setShelfRevision(revision => revision + 1);

      return changed;
    },
    [account, client, offline]
  );

  useEffect(() => {
    const subscription = listen<string>("native-auth-error", event => {
      toast.error(tError(event.payload, t));
    });

    return () => {
      void subscription.then(unlisten => unlisten());
    };
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void sidecarSession()
      .then(session => {
        if (!cancelled) setClient(connectDefaultClient(sidecarDriver(session)));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let revision = 0;
    let restoring = false;

    const apply = (session: NativeSession) => {
      if (cancelled) return;

      if ((!session.signedIn && !session.offline) || !session.publicId) {
        setAccount(null);

        return;
      }

      setAccessToken(session.accessToken);
      setOffline(session.offline === true);
      setAccount({
        publicId: session.publicId,
        name: session.name,
        displayName: session.displayName,
        email: session.email,
      });
    };

    const subscription = listen<NativeSession>("native-session", event => {
      revision++;
      apply(event.payload);
    });

    const restore = async () => {
      if (cancelled || restoring) return;

      restoring = true;
      const requested = ++revision;

      try {
        const session = await readNativeSession();

        if (revision === requested) apply(session);
      } catch {
        // A transient refresh failure retains the current local session.
      } finally {
        restoring = false;
      }
    };

    void subscription.then(restore).catch(() => undefined);
    window.addEventListener("online", restore);
    const recoveryTimer = offline
      ? window.setInterval(restore, 30_000)
      : undefined;

    return () => {
      cancelled = true;
      if (recoveryTimer !== undefined) window.clearInterval(recoveryTimer);
      window.removeEventListener("online", restore);
      void subscription.then(unlisten => unlisten());
    };
  }, [offline, setAccount]);

  useEffect(() => {
    if (!client || !account || offline) return;

    const controller = new AbortController();
    shelfTreeSyncController.current = controller;
    let checkingNetwork = false;
    const synchronize = async () => {
      try {
        const online = await readNetworkOnline();
        networkOnline.current = online;
        if (!online || accountId.current !== account.publicId) return;

        synchronizeTransactions();
        await refreshLoggedInMe(
          client,
          account.publicId,
          GetMe,
          {},
          () => accountId.current === account.publicId
        );
        if (accountId.current !== account.publicId) return;

        await refreshShelfTree(controller.signal);
      } catch (error) {
        console.error("Failed to synchronize the Desktop shelf tree.", error);
      }
    };
    const checkNetwork = async () => {
      if (checkingNetwork) return;
      checkingNetwork = true;

      try {
        const wasOnline = networkOnline.current;
        const online = await readNetworkOnline();
        networkOnline.current = online;
        if (online && wasOnline === false) await synchronize();
      } catch {
        networkOnline.current = false;
      } finally {
        checkingNetwork = false;
      }
    };
    const markOffline = () => {
      networkOnline.current = false;
    };

    void synchronize();
    window.addEventListener("online", synchronize);
    window.addEventListener("offline", markOffline);
    const networkTimer = window.setInterval(() => {
      void checkNetwork();
    }, 5_000);

    return () => {
      controller.abort();
      window.clearInterval(networkTimer);
      if (shelfTreeSyncController.current === controller) {
        shelfTreeSyncController.current = undefined;
      }
      window.removeEventListener("online", synchronize);
      window.removeEventListener("offline", markOffline);
    };
  }, [account, client, offline, refreshShelfTree, synchronizeTransactions]);

  return (
    <DesktopSessionContext.Provider
      value={{
        client,
        account,
        offline,
        setAccount,
        synchronizeTransactions,
        shelfRevision,
        refreshShelfTree,
      }}
    >
      {children}
    </DesktopSessionContext.Provider>
  );
};

export const useDesktopSession = () => {
  const session = useContext(DesktopSessionContext);

  if (session === undefined) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return session;
};
