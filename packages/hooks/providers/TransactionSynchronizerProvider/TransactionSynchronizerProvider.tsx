import { NotegicAPIError } from "@api/exceptions";
import { ValidationClientException } from "@api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@api/exceptions/errors/validation.error";
import { NetworkExceptions } from "@api/exceptions/network.exception";
import type { GetMyBlockPackByIdRequest } from "@api/interfaces/blockPack.interface";
import type { GetMyMaterialAndItsParentByIdRequest } from "@api/interfaces/material.interface";
import { queryFnGetMyBlockPacksByRootShelfId } from "@api/invokers/blockPack.invoker";
import { queryFnGetMyMaterialsByRootShelfId } from "@api/invokers/material.invoker";
import { queryFnGetMySubShelvesByRootShelfId } from "@api/invokers/subShelf.invoker";
import type { Client } from "@api/local/client";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { refreshMyRoutineById } from "@hooks/providers/TransactionSynchronizerProvider/RoutineSyncLogic";
import { refreshMyRoutineTagById } from "@hooks/providers/TransactionSynchronizerProvider/RoutineTagSyncLogic";
import {
  refreshMyRoutineTaskById,
  refreshMyRoutineTaskDependenciesByRoutineId,
  refreshMyRoutineTasksByRoutineId,
} from "@hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic";
import {
  refreshMyBlockPackById,
  refreshMyMaterialAndItsParentById,
} from "@hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic";
import { synchronizeShelfTree as synchronizeShelfTreeLogic } from "@hooks/providers/TransactionSynchronizerProvider/ShelfTreeSyncLogic";
import { refreshMyStationById } from "@hooks/providers/TransactionSynchronizerProvider/StationSyncLogic";
import {
  synchronizeTransactions,
  type TransactionFunctions,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import { type UseMutationResult, useMutation } from "@tanstack/react-query";
import type { UUID } from "crypto";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type TransactionSynchronizerContextValue = {
  shelfRevision: number;
  synchronizeShelfTree: (signal?: AbortSignal) => Promise<boolean>;
  refreshMaterial: UseMutationResult<
    boolean,
    Error,
    GetMyMaterialAndItsParentByIdRequest,
    unknown
  >;
  refreshBlockPack: UseMutationResult<
    boolean,
    Error,
    GetMyBlockPackByIdRequest,
    unknown
  >;
  refreshStationById: (stationId: UUID) => Promise<boolean>;
  refreshRoutineById: (routineId: UUID) => Promise<boolean>;
  refreshRoutineTagById: (routineTagId: UUID) => Promise<boolean>;
  refreshRoutineTaskById: (routineTaskId: UUID) => Promise<boolean>;
  refreshRoutineTasksByRoutineId: (routineId: UUID) => Promise<boolean>;
  refreshRoutineTaskDependenciesByRoutineId: (routineId: UUID) => Promise<void>;
};

export type TransactionSynchronizerProviderProps = {
  children: ReactNode;
  client: Client;
  ownerPublicId: string;
  offline: boolean;
  functions: TransactionFunctions;
  isOnline: () => Promise<boolean>;
  isCurrentAccount: () => boolean;
  refreshLoggedInUser: () => Promise<unknown>;
  onSynchronizationError: (error: unknown) => void;
};

const TransactionSynchronizerContext = createContext<
  TransactionSynchronizerContextValue | undefined
>(undefined);

type ActiveShelfTreeSynchronization = {
  signal?: AbortSignal;
  promise: Promise<boolean>;
};

export const TransactionSynchronizerProvider = ({
  children,
  client,
  ownerPublicId,
  offline,
  functions,
  isOnline,
  isCurrentAccount,
  refreshLoggedInUser,
  onSynchronizationError,
}: TransactionSynchronizerProviderProps) => {
  const [shelfRevision, setShelfRevision] = useState(0);
  const currentOwnerPublicId = useRef<string | null>(ownerPublicId);
  const networkOnline = useRef<boolean | undefined>(undefined);
  const activeShelfTreeSynchronization = useRef<
    ActiveShelfTreeSynchronization | undefined
  >(undefined);
  const shelfTreeSyncController = useRef<AbortController | undefined>(
    undefined
  );

  useEffect(() => {
    currentOwnerPublicId.current = ownerPublicId;

    return () => {
      currentOwnerPublicId.current = null;
    };
  }, [ownerPublicId]);

  const isActiveAccount = useCallback(
    () => currentOwnerPublicId.current === ownerPublicId && isCurrentAccount(),
    [isCurrentAccount, ownerPublicId]
  );

  const synchronizeOutbox = useCallback(() => {
    if (offline) return;

    void synchronizeTransactions(
      client,
      ownerPublicId,
      functions,
      isActiveAccount
    ).catch(onSynchronizationError);
  }, [
    client,
    functions,
    isActiveAccount,
    offline,
    onSynchronizationError,
    ownerPublicId,
  ]);

  const synchronizeShelfTree = useCallback(
    (signal?: AbortSignal): Promise<boolean> => {
      const currentSignal = signal ?? shelfTreeSyncController.current?.signal;
      const active = activeShelfTreeSynchronization.current;
      let previousSynchronization: Promise<boolean> | undefined;
      if (active) {
        if (!active.signal?.aborted) return active.promise;

        previousSynchronization = active.promise.catch(() => false);
      }

      const synchronization = (async () => {
        if (previousSynchronization) await previousSynchronization;

        if (offline || currentSignal?.aborted || !isActiveAccount()) {
          return false;
        }

        const online = await isOnline();
        networkOnline.current = online;
        if (!online || !functions.searchRootShelves) return false;
        if (!functions.getSubShelves || !functions.getMaterials) return false;
        if (!functions.getBlockPacks || !isActiveAccount()) return false;

        const firstUnsyncedSequence =
          await OutboxRepository.GetFirstUnsyncedSequence(client, {
            ownerPublicId,
          });
        const remoteShelves = await functions.searchRootShelves();
        if (currentSignal?.aborted || !isActiveAccount()) return false;

        let changed = await RootShelfRepository.DeleteUnlisted(client, {
          ownerPublicId,
          exceptIds: [
            ...(await OutboxRepository.GetUnsyncedEntityIds(client, {
              ownerPublicId,
              fromSequence: firstUnsyncedSequence,
            })),
            ...remoteShelves
              .filter(rootShelf => rootShelf.deletedAt === null)
              .map(rootShelf => rootShelf.id),
          ],
        });
        for (const rootShelf of remoteShelves) {
          if (currentSignal?.aborted || !isActiveAccount()) return changed;
          if (rootShelf.deletedAt) continue;

          const [subShelvesResult, materialsResult, blockPacksResult] =
            await Promise.allSettled([
              queryFnGetMySubShelvesByRootShelfId(
                {
                  param: { rootShelfId: rootShelf.id, areDeleted: false },
                },
                functions.getSubShelves
              ),
              queryFnGetMyMaterialsByRootShelfId(
                {
                  param: { rootShelfId: rootShelf.id, areDeleted: false },
                },
                functions.getMaterials
              ),
              queryFnGetMyBlockPacksByRootShelfId(
                {
                  param: { rootShelfId: rootShelf.id, areDeleted: false },
                },
                functions.getBlockPacks
              ),
            ]);

          if (currentSignal?.aborted || !isActiveAccount()) return changed;

          const childResponses = [
            subShelvesResult,
            materialsResult,
            blockPacksResult,
          ].flatMap(result =>
            result.status === "fulfilled" ? [result.value] : []
          );
          if (
            childResponses.some(
              response =>
                response.embedded?.publicId !== "" &&
                response.embedded?.publicId !== ownerPublicId
            )
          ) {
            throw new Error("The remote response belongs to another account.");
          }

          const failures = [
            subShelvesResult,
            materialsResult,
            blockPacksResult,
          ].flatMap(result =>
            result.status === "rejected" ? [result.reason] : []
          );
          if (
            failures.some(
              error =>
                error instanceof NotegicAPIError && error.unWrap.status === 404
            )
          ) {
            continue;
          }

          const failedPermanently = failures.find(
            error =>
              !NetworkExceptions.isNetworkFallbackError(error) &&
              !(error instanceof NotegicAPIError && error.unWrap.status >= 500)
          );
          if (failedPermanently) throw failedPermanently;

          const shelfChanged = await synchronizeShelfTreeLogic({
            client,
            ownerPublicId,
            shelves: [
              {
                rootShelf,
                subShelves:
                  subShelvesResult.status === "fulfilled"
                    ? subShelvesResult.value.data
                    : undefined,
                materials:
                  materialsResult.status === "fulfilled"
                    ? materialsResult.value.data
                    : undefined,
                blockPacks:
                  blockPacksResult.status === "fulfilled"
                    ? blockPacksResult.value.data
                    : undefined,
              },
            ],
            firstUnsyncedSequence,
            signal: currentSignal,
          });
          changed = shelfChanged || changed;
          if (!isActiveAccount()) return changed;
        }

        if (changed && isActiveAccount()) {
          setShelfRevision(revision => revision + 1);
        }

        return changed;
      })();

      const activeSynchronization = {
        signal: currentSignal,
        promise: synchronization,
      };
      activeShelfTreeSynchronization.current = activeSynchronization;
      void synchronization.then(
        () => {
          if (
            activeShelfTreeSynchronization.current === activeSynchronization
          ) {
            activeShelfTreeSynchronization.current = undefined;
          }
        },
        () => {
          if (
            activeShelfTreeSynchronization.current === activeSynchronization
          ) {
            activeShelfTreeSynchronization.current = undefined;
          }
        }
      );

      return synchronization;
    },
    [client, functions, isActiveAccount, isOnline, offline, ownerPublicId]
  );

  const refreshMaterial = useMutation({
    mutationFn: (request: GetMyMaterialAndItsParentByIdRequest) => {
      if (offline || !functions.getMaterialAndItsParent || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyMaterialAndItsParentById(
        client,
        ownerPublicId,
        functions.getMaterialAndItsParent,
        request,
        isActiveAccount
      );
    },
  });

  const refreshBlockPack = useMutation({
    mutationFn: (request: GetMyBlockPackByIdRequest) => {
      if (offline || !functions.getBlockPack || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyBlockPackById(
        client,
        ownerPublicId,
        functions.getBlockPack,
        request,
        isActiveAccount
      );
    },
  });

  const refreshStationById = useCallback(
    (stationId: UUID) => {
      if (offline || !functions.getStation || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyStationById(
        client,
        ownerPublicId,
        functions.getStation,
        { param: { stationId } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  const refreshRoutineById = useCallback(
    (routineId: UUID) => {
      if (offline || !functions.getRoutine || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyRoutineById(
        client,
        ownerPublicId,
        functions.getRoutine,
        { param: { routineId } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  const refreshRoutineTagById = useCallback(
    (routineTagId: UUID) => {
      if (offline || !functions.getRoutineTag || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyRoutineTagById(
        client,
        ownerPublicId,
        functions.getRoutineTag,
        { param: { routineTagId } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  const refreshRoutineTaskById = useCallback(
    (routineTaskId: UUID) => {
      if (offline || !functions.getRoutineTask || !isActiveAccount())
        return Promise.resolve(false);

      return refreshMyRoutineTaskById(
        client,
        ownerPublicId,
        functions.getRoutineTask,
        { param: { routineTaskId } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  const refreshRoutineTasksByRoutineId = useCallback(
    (routineId: UUID) => {
      if (
        offline ||
        !functions.getRoutineTasksByRoutineId ||
        !isActiveAccount()
      )
        return Promise.resolve(false);

      return refreshMyRoutineTasksByRoutineId(
        client,
        ownerPublicId,
        functions.getRoutineTasksByRoutineId,
        { param: { routineId, areDeleted: false } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  const refreshRoutineTaskDependenciesByRoutineId = useCallback(
    async (routineId: UUID) => {
      if (
        offline ||
        !functions.getRoutineTaskDependencies ||
        !isActiveAccount()
      )
        return;

      await refreshMyRoutineTaskDependenciesByRoutineId(
        client,
        ownerPublicId,
        functions.getRoutineTaskDependencies,
        { param: { routineId } },
        isActiveAccount
      );
    },
    [client, functions, isActiveAccount, offline, ownerPublicId]
  );

  useEffect(() => {
    if (offline) return;

    const controller = new AbortController();
    shelfTreeSyncController.current = controller;
    let checkingNetwork = false;
    const synchronize = async () => {
      try {
        const online = await isOnline();
        networkOnline.current = online;
        if (!online || !isActiveAccount()) return;

        synchronizeOutbox();
        await refreshLoggedInUser();
        if (!isActiveAccount()) return;

        await synchronizeShelfTree(controller.signal);
      } catch (error) {
        console.error("Failed to synchronize the Desktop shelf tree.", error);
      }
    };
    const checkNetwork = async () => {
      if (checkingNetwork) return;
      checkingNetwork = true;

      try {
        const wasOnline = networkOnline.current;
        const online = await isOnline();
        networkOnline.current = online;
        if (online && wasOnline === false) {
          await synchronize();
        } else if (online) {
          synchronizeOutbox();
        }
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
  }, [
    isOnline,
    isActiveAccount,
    offline,
    ownerPublicId,
    refreshLoggedInUser,
    synchronizeOutbox,
    synchronizeShelfTree,
  ]);

  const value = useMemo(
    () => ({
      shelfRevision,
      synchronizeShelfTree,
      refreshMaterial,
      refreshBlockPack,
      refreshStationById,
      refreshRoutineById,
      refreshRoutineTagById,
      refreshRoutineTaskById,
      refreshRoutineTasksByRoutineId,
      refreshRoutineTaskDependenciesByRoutineId,
    }),
    [
      shelfRevision,
      synchronizeShelfTree,
      refreshMaterial,
      refreshBlockPack,
      refreshStationById,
      refreshRoutineById,
      refreshRoutineTagById,
      refreshRoutineTaskById,
      refreshRoutineTasksByRoutineId,
      refreshRoutineTaskDependenciesByRoutineId,
    ]
  );

  return (
    <TransactionSynchronizerContext.Provider value={value}>
      {children}
    </TransactionSynchronizerContext.Provider>
  );
};

export const useTransactionSynchronizer = () => {
  const context = useContext(TransactionSynchronizerContext);

  if (!context) {
    throw new NotegicValidationError(
      ValidationClientException.ReceivedUndefinedRequest()
    );
  }

  return context;
};
