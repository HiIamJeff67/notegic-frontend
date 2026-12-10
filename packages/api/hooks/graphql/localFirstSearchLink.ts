import { NetworkExceptions } from "@api/exceptions/network.exception";
import type { GraphQLSearchAdapter } from "@api/hooks/graphql/adapters/adapter.type";
import { ApolloLink, Observable } from "@apollo/client";
import { getMainDefinition } from "@apollo/client/utilities";
import type { DocumentNode } from "graphql";
import { from, mergeMap } from "rxjs";

export type LocalFirstSearchField =
  | "searchRootShelves"
  | "searchSubShelves"
  | "searchMaterials"
  | "searchBlockPacks"
  | "searchItems"
  | "searchStations"
  | "searchRoutines"
  | "searchRoutineTasks"
  | "searchRoutineTags";

export type LocalFirstSearchOptions = {
  offline: () => boolean;
  isScopeCurrent: () => boolean;
  getFirstUnsyncedSequence: () => Promise<number>;
  adapters: Partial<Record<LocalFirstSearchField, GraphQLSearchAdapter>>;
};

const getSearchField = (query: DocumentNode) => {
  const definition = getMainDefinition(query);
  if (definition.kind !== "OperationDefinition") return;

  const selection = definition.selectionSet.selections.find(
    node => node.kind === "Field" && node.name.value.startsWith("search")
  );
  if (selection?.kind !== "Field") return;

  return {
    name: selection.name.value as LocalFirstSearchField,
    resultKey: selection.alias?.value ?? selection.name.value,
  };
};

export const createLocalFirstSearchLink = (
  options: LocalFirstSearchOptions
): ApolloLink =>
  new ApolloLink((operation, forward) => {
    const field = getSearchField(operation.query);
    const adapter = field && options.adapters[field.name];
    const input = (
      operation.variables as {
        input?: { query?: string; after?: unknown };
      }
    ).input;

    if (!field || !adapter || input === undefined) {
      return forward(operation);
    }

    return new Observable(observer => {
      let cancelled = false;
      let remoteSubscription: { unsubscribe: () => void } | undefined;
      let pendingRemoteWrite = Promise.resolve();
      let localResult: unknown;
      let firstUnsyncedSequence = 0;

      const localRead = adapter.readLocal(input).then(
        localData => {
          if (cancelled || !options.isScopeCurrent()) return false;

          localResult = localData;
          observer.next({
            data: { [field.resultKey]: localData },
          });
          return true;
        },
        error => {
          remoteSubscription?.unsubscribe();
          observer.error(error);
          return false;
        }
      );

      if (options.offline()) {
        void localRead.then(() => {
          if (!cancelled) observer.complete();
        });
      } else {
        const remote = from(options.getFirstUnsyncedSequence()).pipe(
          mergeMap(sequence => {
            firstUnsyncedSequence = sequence;
            return forward(operation);
          })
        );
        remoteSubscription = remote.subscribe({
          next(result) {
            pendingRemoteWrite = pendingRemoteWrite
              .then(async () => {
                if (
                  !(await localRead) ||
                  cancelled ||
                  !options.isScopeCurrent()
                )
                  return;
                if (result.errors?.length) {
                  observer.next({ errors: result.errors });
                  return;
                }
                if (result.data == null) return;

                const remoteData = result.data[field.resultKey];
                if (remoteData === undefined) return;

                await adapter.applyRemote(
                  { [field.name]: remoteData },
                  remoteData.searchPageInfo?.hasNextPage === false &&
                    !input.query?.trim() &&
                    !input.after
                    ? { input, firstUnsyncedSequence }
                    : undefined
                );
                if (cancelled || !options.isScopeCurrent()) return;

                const refreshed = await adapter.readLocal(input);
                if (cancelled || !options.isScopeCurrent()) return;

                observer.next({
                  data: { [field.resultKey]: refreshed },
                });
              })
              .catch(error => {
                observer.error(error);
              });
          },
          error(error) {
            void localRead.then(() =>
              pendingRemoteWrite.then(() => {
                if (cancelled) return;
                if (NetworkExceptions.isNetworkFallbackError(error)) {
                  const localPage = localResult as
                    | { totalCount?: number; searchEdges?: unknown[] }
                    | undefined;
                  if (
                    (localPage?.totalCount ?? 0) > 0 ||
                    localPage?.searchEdges?.length
                  )
                    observer.complete();
                  else observer.error(error);
                  return;
                }

                observer.error(error);
              })
            );
          },
          complete() {
            void localRead.then(() =>
              pendingRemoteWrite.then(() => {
                if (!cancelled) observer.complete();
              })
            );
          },
        });
      }

      return () => {
        cancelled = true;
        remoteSubscription?.unsubscribe();
      };
    });
  });
