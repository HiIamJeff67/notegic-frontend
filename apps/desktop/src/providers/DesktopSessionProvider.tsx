import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import { queryFnGetMe } from "@packages/api/invokers/user.invoker";
import { type Client, connectDefaultClient } from "@packages/api/local/client";
import { UserRepository } from "@packages/api/local/repositories/user.repository";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import toast from "@packages/components/toast/toast";
import type { TransactionFunctions } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import { TransactionSynchronizerProvider } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { useLocalDataCleanup } from "@packages/hooks/useLocalDataCleanup";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { listen } from "@tauri-apps/api/event";
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CreateBlockPack,
  DeleteMyBlockPackById,
  GetMyBlockPackById,
  GetMyBlockPacksByRootShelfId,
  MoveMyBlockPackById,
  RestoreMyBlockPackById,
  UpdateMyBlockPackById,
} from "@/api/functions/blockPack.function";
import {
  CreateMyMaterial,
  DeleteMyMaterialById,
  GetMyMaterialAndItsParentById,
  GetMyMaterialById,
  GetMyMaterialsByRootShelfId,
  MoveMyMaterialById,
  RestoreMyMaterialById,
  UpdateMyMaterialById,
} from "@/api/functions/material.function";
import {
  CreateRootShelf,
  DeleteMyRootShelfById,
  GetMyRootShelfById,
  RestoreMyRootShelfById,
  UpdateMyRootShelfById,
} from "@/api/functions/rootShelf.function";
import {
  CreateRoutineByStationId,
  CreateRoutinesByStationIds,
  DeleteMyRoutineById,
  DeleteMyRoutinesByIds,
  GetMyRoutineById,
  LinkRoutineItemById,
  LinkRoutineTagById,
  RestoreMyRoutineById,
  RestoreMyRoutinesByIds,
  UpdateMyRoutineById,
  UpdateMyRoutinesByIds,
} from "@/api/functions/routine.function";
import {
  CreateRoutineTag,
  CreateRoutineTags,
  GetMyRoutineTagById,
  HardDeleteMyRoutineTagById,
  HardDeleteMyRoutineTagsByIds,
  UpdateMyRoutineTagById,
  UpdateMyRoutineTagsByIds,
} from "@/api/functions/routineTag.function";
import {
  CreateRoutineTaskByRoutineId,
  GetMyRoutineTaskById,
  GetMyRoutineTasksByRoutineId,
  HardDeleteMyRoutineTaskById,
  UpdateMyRoutineTaskById,
} from "@/api/functions/routineTask.function";
import {
  GetRoutineTaskDependenciesByRoutineId,
  UpdateRoutineTaskGraphByRoutineId,
} from "@/api/functions/routineTaskDependency.function";
import { SearchRootShelves } from "@/api/functions/search.function";
import {
  CreateStation,
  DeleteMyStationById,
  GetMyStationById,
  RestoreMyStationById,
  UpdateMyStationById,
} from "@/api/functions/station.function";
import {
  CreateSubShelfByRootShelfId,
  DeleteMySubShelfById,
  GetMySubShelfById,
  GetMySubShelvesByRootShelfId,
  MoveMySubShelf,
  MoveMySubShelvesByRootShelfId,
  MoveMySubShelvesByRootShelfIds,
  RestoreMySubShelfById,
  UpdateMySubShelfById,
} from "@/api/functions/subShelf.function";
import { GetMe } from "@/api/functions/user.function";
import { sidecarDriver } from "@/api/local/driver";
import { localDBRecovery } from "@/api/local/recovery";
import { setAccessToken } from "@/api/tokens/accessToken";
import { readNativeSession } from "@/invocations/nativeAuth.invocation";
import { readNetworkOnline } from "@/invocations/network.invocation";
import { sidecarSession } from "@/invocations/sidecar.invocation";

const transactionFunctions: TransactionFunctions = {
  create: CreateRootShelf,
  get: GetMyRootShelfById,
  update: UpdateMyRootShelfById,
  delete: DeleteMyRootShelfById,
  restore: RestoreMyRootShelfById,
  createSubShelf: CreateSubShelfByRootShelfId,
  getSubShelf: GetMySubShelfById,
  updateSubShelf: UpdateMySubShelfById,
  deleteSubShelf: DeleteMySubShelfById,
  restoreSubShelf: RestoreMySubShelfById,
  moveSubShelf: MoveMySubShelf,
  moveSubShelvesByRootShelfId: MoveMySubShelvesByRootShelfId,
  moveSubShelvesByRootShelfIds: MoveMySubShelvesByRootShelfIds,
  createMaterial: CreateMyMaterial,
  getMaterial: GetMyMaterialById,
  getMaterialAndItsParent: GetMyMaterialAndItsParentById,
  updateMaterial: UpdateMyMaterialById,
  deleteMaterial: DeleteMyMaterialById,
  restoreMaterial: RestoreMyMaterialById,
  moveMaterial: MoveMyMaterialById,
  createBlockPack: CreateBlockPack,
  getBlockPack: GetMyBlockPackById,
  updateBlockPack: UpdateMyBlockPackById,
  deleteBlockPack: DeleteMyBlockPackById,
  restoreBlockPack: RestoreMyBlockPackById,
  moveBlockPack: MoveMyBlockPackById,
  createStation: CreateStation,
  getStation: GetMyStationById,
  updateStation: UpdateMyStationById,
  deleteStation: DeleteMyStationById,
  restoreStation: RestoreMyStationById,
  createRoutine: CreateRoutineByStationId,
  createRoutines: CreateRoutinesByStationIds,
  getRoutine: GetMyRoutineById,
  linkRoutineTag: LinkRoutineTagById,
  linkRoutineItem: LinkRoutineItemById,
  updateRoutine: UpdateMyRoutineById,
  updateRoutines: UpdateMyRoutinesByIds,
  deleteRoutine: DeleteMyRoutineById,
  deleteRoutines: DeleteMyRoutinesByIds,
  restoreRoutine: RestoreMyRoutineById,
  restoreRoutines: RestoreMyRoutinesByIds,
  createRoutineTag: CreateRoutineTag,
  createRoutineTags: CreateRoutineTags,
  getRoutineTag: GetMyRoutineTagById,
  updateRoutineTag: UpdateMyRoutineTagById,
  updateRoutineTags: UpdateMyRoutineTagsByIds,
  hardDeleteRoutineTag: HardDeleteMyRoutineTagById,
  hardDeleteRoutineTags: HardDeleteMyRoutineTagsByIds,
  createRoutineTask: CreateRoutineTaskByRoutineId,
  getRoutineTask: GetMyRoutineTaskById,
  getRoutineTasksByRoutineId: GetMyRoutineTasksByRoutineId,
  getRoutineTaskDependencies: GetRoutineTaskDependenciesByRoutineId,
  updateRoutineTask: UpdateMyRoutineTaskById,
  updateRoutineTaskGraph: UpdateRoutineTaskGraphByRoutineId,
  hardDeleteRoutineTask: HardDeleteMyRoutineTaskById,
  searchRootShelves: SearchRootShelves,
  getSubShelves: GetMySubShelvesByRootShelfId,
  getMaterials: GetMyMaterialsByRootShelfId,
  getBlockPacks: GetMyBlockPacksByRootShelfId,
};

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

export type DesktopSessionValue = {
  client: Client | undefined;
  account: DesktopAccount | null;
  offline: boolean;
  setAccount: (account: DesktopAccount | null) => void;
};

export const DesktopSessionContext = createContext<
  DesktopSessionValue | undefined
>(undefined);

export const DesktopSessionProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const { openCleanupRecovery } = useLocalDataCleanup();
  const [client, setClient] = useState<Client | undefined>();
  const [account, setAccountState] = useState<DesktopAccount | null>(null);
  const [offline, setOffline] = useState(false);
  const accountId = useRef<string | null>(null);

  const setAccount = useCallback((next: DesktopAccount | null) => {
    const publicId = next?.publicId ?? null;

    if (accountId.current !== publicId) {
      getQueryClient().clear();
    }

    accountId.current = publicId;

    if (next === null) {
      setAccessToken("");
      setOffline(false);
    }

    setAccountState(next);
  }, []);

  const isCurrentAccount = useCallback(
    () => !!account?.publicId && accountId.current === account.publicId,
    [account?.publicId]
  );

  const reportSynchronizationError = useCallback(
    (error: unknown) => toast.error(tError(error, t)),
    [t]
  );

  const refreshLoggedInMe = useCallback(async () => {
    if (!client || !account || offline) return false;

    const response = await queryFnGetMe({}, GetMe);
    if (accountId.current !== account.publicId) return false;

    if (
      response.data.publicId !== account.publicId ||
      response.embedded?.publicId !== account.publicId
    ) {
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
    }

    const result = await UserRepository.UpsertLoggedIn(client, response.data);
    if (result.changed)
      await getQueryClient().invalidateQueries({
        queryKey: queryKeys.user.all(),
      });

    return result.changed;
  }, [account, client, offline]);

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
        if (cancelled) return;
        const connected = connectDefaultClient(sidecarDriver(session));
        setClient(connected);
        openCleanupRecovery(connected, localDBRecovery).catch(error => {
          console.error(
            "Failed to check the remote data cleanup marker.",
            error
          );
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [openCleanupRecovery]);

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

  return (
    <DesktopSessionContext.Provider
      value={{
        client,
        account,
        offline,
        setAccount,
      }}
    >
      {client && account ? (
        <TransactionSynchronizerProvider
          key={account.publicId}
          client={client}
          ownerPublicId={account.publicId}
          offline={offline}
          functions={transactionFunctions}
          isOnline={readNetworkOnline}
          isCurrentAccount={isCurrentAccount}
          refreshLoggedInUser={refreshLoggedInMe}
          onSynchronizationError={reportSynchronizationError}
        >
          {children}
        </TransactionSynchronizerProvider>
      ) : (
        children
      )}
    </DesktopSessionContext.Provider>
  );
};
