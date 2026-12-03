import { NetworkStatus } from "@apollo/client";
import { useLazyQuery, useQuery } from "@apollo/client/react";
import { NetworkExceptions } from "@api/exceptions/network.exception";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LocalSearchField } from "@api/hooks/graphql/LocalSearchProvider";
import { searchFieldKey } from "@api/hooks/graphql/policies/searchPagination.policy";
import { useLocalSearch } from "@api/hooks/graphql/useLocalSearch";

export const useLocalSearchLazyQuery = <TData, TVariables extends object>(
  document: any,
  options: useLazyQuery.Options<TData, TVariables> | undefined,
  field: LocalSearchField
): useLazyQuery.ResultTuple<TData, TVariables> => {
  const runtime = useLocalSearch();
  const adapter = runtime.adapters[field];
  const active = useRef(true);
  const scope = useRef(runtime.scope);
  scope.current = runtime.scope;

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  const [execute, result] = useLazyQuery<TData, TVariables>(document, {
    notifyOnNetworkStatusChange: true,
    ...options,
    ...(runtime.virtual ? { fetchPolicy: "cache-only" as const } : {}),
  });
  const resultRef = useRef(result);
  resultRef.current = result;
  const latestSyncedSignatureRef = useRef<string>("");
  const [fallbackResult, setFallbackResult] = useState<{
    key: string;
    data: TData;
  }>();
  const fallbackResultRef = useRef(fallbackResult);
  fallbackResultRef.current = fallbackResult;
  const variablesKey =
    runtime.scope + JSON.stringify(searchFieldKey(field, result.variables));

  const writeFallback = useCallback(
    async (variables?: TVariables) => {
      if (!runtime.enabled) {
        throw new Error("Local database is disabled.");
      }

      const input = (variables as any)?.input;

      if (input === undefined) throw new Error("missing search input");

      if (!active.current || scope.current !== runtime.scope)
        throw new DOMException("Search session changed", "AbortError");

      const fallback = await adapter.simulate(input);

      if (!active.current || scope.current !== runtime.scope)
        throw new DOMException("Search session changed", "AbortError");

      const data = { __typename: "Query", [adapter.fieldName]: fallback };
      resultRef.current.client.writeQuery({ query: document, variables, data });
      const cached = resultRef.current.client.readQuery<TData>({
        query: document,
        variables,
      });
      const localResult = {
        key: runtime.scope + JSON.stringify(searchFieldKey(field, variables)),
        data: cached ?? (data as TData),
      };
      fallbackResultRef.current = localResult;
      setFallbackResult(localResult);

      return { data } as any;
    },
    [adapter, document, runtime.scope, runtime.enabled, field]
  );

  const syncOnce = useCallback(
    async (data?: TData, variables?: TVariables) => {
      if (
        !runtime.enabled ||
        runtime.virtual ||
        !active.current ||
        scope.current !== runtime.scope ||
        data === undefined
      )
        return undefined;

      const nextSignature = runtime.scope + adapter.signature(data);

      const key =
        runtime.scope + JSON.stringify(searchFieldKey(field, variables));

      if (nextSignature === latestSyncedSignatureRef.current) {
        const cached = fallbackResultRef.current;

        return cached?.key === key
          ? { data: cached.data }
          : writeFallback(variables);
      }

      await adapter.sync(data);

      if (!active.current || scope.current !== runtime.scope) {
        return undefined;
      }

      latestSyncedSignatureRef.current = nextSignature;

      return writeFallback(variables);
    },
    [
      adapter,
      field,
      runtime.scope,
      runtime.enabled,
      runtime.virtual,
      writeFallback,
    ]
  );

  const executeWithSync = useCallback(
    ((...args: any[]) => {
      setFallbackResult(undefined);

      if (runtime.virtual) {
        const executeOptions = args[0];
        const variables = executeOptions?.variables as TVariables | undefined;
        const handledPromise = (async () => {
          const fallback = await writeFallback(variables);

          try {
            await execute({
              ...executeOptions,
              variables,
              fetchPolicy: "cache-only",
            });
          } catch {
            // The simulator payload remains the result when the cache read drops fields.
          }

          return fallback;
        })() as ReturnType<typeof execute>;
        handledPromise.retain = () => handledPromise;

        return handledPromise;
      }

      const executeOptions = args[0];
      const variables =
        (executeOptions?.variables as TVariables | undefined) ??
        (resultRef.current.variables as TVariables | undefined);
      const localPromise = runtime.enabled
        ? writeFallback(variables)
        : undefined;
      void localPromise?.catch(() => undefined);
      const queryPromise = (execute as any)(...args);
      const handledPromise = queryPromise
        .then(async (remoteResult: any) => {
          const local = await syncOnce(remoteResult.data, variables);

          return local ?? localPromise ?? remoteResult;
        })
        .catch(async (error: unknown) => {
          if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

          const fallback = await (localPromise ?? writeFallback(variables));

          return fallback;
        }) as ReturnType<typeof execute>;

      handledPromise.retain = () => {
        queryPromise.retain();

        return handledPromise;
      };

      return handledPromise;
    }) as typeof execute,
    [execute, syncOnce, writeFallback, runtime.virtual]
  );

  const fetchMoreWithFallback = useCallback(
    (async fetchMoreOptions => {
      const current = resultRef.current;
      const variables = {
        ...current.variables,
        ...fetchMoreOptions.variables,
        input: {
          ...(current.variables as any)?.input,
          ...(fetchMoreOptions.variables as any)?.input,
        },
      } as TVariables;

      if (runtime.virtual) return writeFallback(variables);

      try {
        const fetched = await current.fetchMore({
          ...fetchMoreOptions,
          variables,
        });
        const local = await syncOnce(fetched.data as TData, variables);

        return local ?? fetched;
      } catch (error) {
        if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

        const fallback = await writeFallback(variables);

        if (fetchMoreOptions.updateQuery && current.data) {
          const data = fetchMoreOptions.updateQuery(current.data, {
            fetchMoreResult: fallback.data,
            variables,
          } as any);
          current.client.writeQuery({
            query: document,
            variables: current.variables,
            data,
          });
        }

        return fallback;
      }
    }) as typeof result.fetchMore,
    [document, syncOnce, writeFallback, runtime.virtual]
  );

  const local =
    fallbackResult?.key === variablesKey ? fallbackResult : undefined;

  return [
    executeWithSync,
    useMemo(
      () => ({
        ...result,
        data: local?.data,
        ...(local
          ? {
              error: NetworkExceptions.isNetworkFallbackError(result.error)
                ? undefined
                : result.error,
              loading: false,
              networkStatus: NetworkStatus.ready,
              dataState: "complete" as const,
            }
          : {}),
        fetchMore: fetchMoreWithFallback,
      }),
      [fetchMoreWithFallback, result, local]
    ) as typeof result,
  ];
};

export const useLocalSearchQuery = <TData, TVariables extends object>(
  document: any,
  variables: TVariables,
  options: Omit<useQuery.Options<TData, TVariables>, "variables"> | undefined,
  field: LocalSearchField
) => {
  const runtime = useLocalSearch();
  const adapter = runtime.adapters[field];
  const active = useRef(true);
  const scope = useRef(runtime.scope);
  scope.current = runtime.scope;

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  const queryResult = useQuery<TData, TVariables>(document, {
    variables,
    notifyOnNetworkStatusChange: true,
    ...options,
    skip: options?.skip,
    ...(runtime.virtual ? { fetchPolicy: "cache-only" as const } : {}),
  });
  const latestSyncedSignatureRef = useRef<string>("");
  const latestFallbackKeyRef = useRef<string>("");
  const [fallbackResult, setFallbackResult] = useState<{
    key: string;
    data: TData;
    signature: string;
  }>();
  const variablesRef = useRef(variables);
  variablesRef.current = variables;
  const variablesKey =
    runtime.scope + JSON.stringify(searchFieldKey(field, variables));

  const syncOnce = async (data?: TData, sourceVariables?: TVariables) => {
    if (
      !runtime.enabled ||
      runtime.virtual ||
      !active.current ||
      scope.current !== runtime.scope ||
      data === undefined
    ) {
      return undefined;
    }

    const nextSignature = runtime.scope + adapter.signature(data);

    if (nextSignature === latestSyncedSignatureRef.current) {
      return writeFallback(sourceVariables ?? variablesRef.current);
    }

    await adapter.sync(data);

    if (!active.current || scope.current !== runtime.scope) return undefined;

    latestSyncedSignatureRef.current = nextSignature;

    return writeFallback(sourceVariables ?? variablesRef.current);
  };

  const writeFallback = useCallback(
    async (fallbackVariables?: TVariables) => {
      if (!runtime.enabled) {
        throw new Error("Local database is disabled.");
      }

      const input = (fallbackVariables as any)?.input;

      if (input === undefined) throw new Error("missing search input");

      if (!active.current || scope.current !== runtime.scope)
        throw new DOMException("Search session changed", "AbortError");

      const fallback = await adapter.simulate(input);

      if (!active.current || scope.current !== runtime.scope)
        throw new DOMException("Search session changed", "AbortError");

      const data = { __typename: "Query", [adapter.fieldName]: fallback };
      queryResult.client.writeQuery({
        query: document,
        variables: fallbackVariables,
        data,
      });
      setFallbackResult({
        key:
          runtime.scope +
          JSON.stringify(searchFieldKey(field, fallbackVariables)),
        data:
          queryResult.client.readQuery<TData>({
            query: document,
            variables: fallbackVariables,
          }) ?? (data as TData),
        signature: adapter.signature(data),
      });

      return { data } as any;
    },
    [
      adapter,
      document,
      field,
      queryResult.client,
      runtime.enabled,
      runtime.scope,
    ]
  );

  useEffect(() => {
    if (
      options?.skip ||
      queryResult.error ||
      runtime.virtual ||
      queryResult.loading
    )
      return;

    void syncOnce(queryResult.data, variables).catch(error =>
      console.error(adapter.syncErrorMessage, error)
    );
  }, [
    queryResult.data,
    queryResult.error,
    queryResult.loading,
    options?.skip,
    variablesKey,
    adapter,
    runtime.scope,
    runtime.enabled,
    runtime.virtual,
  ]);

  useEffect(() => {
    if (options?.skip) return;

    if (
      queryResult.error &&
      !NetworkExceptions.isNetworkFallbackError(queryResult.error)
    )
      return;

    const sourceVariables =
      (queryResult.variables as TVariables | undefined) ?? variables;
    const localKey =
      runtime.scope + JSON.stringify(searchFieldKey(field, sourceVariables));

    if (localKey === latestFallbackKeyRef.current) return;

    latestFallbackKeyRef.current = localKey;
    void writeFallback(sourceVariables).catch(error => {
      latestFallbackKeyRef.current = "";
      console.error(adapter.simulateErrorMessage, error);
    });
  }, [
    adapter,
    field,
    options?.skip,
    queryResult.error,
    queryResult.variables,
    runtime.scope,
    variables,
    writeFallback,
  ]);

  const fetchMoreWithFallback = (async fetchMoreOptions => {
    const variables = {
      ...queryResult.variables,
      ...fetchMoreOptions.variables,
      input: {
        ...(queryResult.variables as any)?.input,
        ...(fetchMoreOptions.variables as any)?.input,
      },
    } as TVariables;

    if (runtime.virtual) return writeFallback(variables);

    try {
      const fetched = await queryResult.fetchMore({
        ...fetchMoreOptions,
        variables,
      });
      const local = await syncOnce(fetched.data as TData, variables);

      return { ...fetched, data: local?.data ?? fetched.data };
    } catch (error) {
      if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

      const fallback = await writeFallback(variables);

      if (fetchMoreOptions.updateQuery && queryResult.data) {
        const data = fetchMoreOptions.updateQuery(queryResult.data, {
          fetchMoreResult: fallback.data,
          variables,
        } as any);
        queryResult.client.writeQuery({
          query: document,
          variables: queryResult.variables,
          data,
        });
      }

      return fallback;
    }
  }) as typeof queryResult.fetchMore;

  const refetchWithFallback = useCallback(
    ((nextVariables?: Partial<TVariables>) => {
      const merged = {
        ...variablesRef.current,
        ...nextVariables,
      } as TVariables;
      if (runtime.virtual) return writeFallback(merged);

      return queryResult
        .refetch(nextVariables)
        .then(async result => {
          const local = await syncOnce(result.data, merged);

          return { ...result, data: local?.data ?? result.data };
        })
        .catch((error: unknown) => {
          if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

          return writeFallback(merged);
        }) as ReturnType<typeof queryResult.refetch>;
    }) as typeof queryResult.refetch,
    [queryResult.refetch, runtime.virtual, writeFallback]
  );
  const local =
    fallbackResult?.key === variablesKey ? fallbackResult : undefined;

  return useMemo(
    () => ({
      ...queryResult,
      data: local?.data,
      ...(local
        ? {
            error: NetworkExceptions.isNetworkFallbackError(queryResult.error)
              ? undefined
              : queryResult.error,
            loading: false,
            networkStatus: NetworkStatus.ready,
            dataState: "complete" as const,
          }
        : {}),
      fetchMore: fetchMoreWithFallback,
      refetch: refetchWithFallback,
    }),
    [fetchMoreWithFallback, queryResult, local, refetchWithFallback]
  );
};
