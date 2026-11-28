import { NetworkStatus } from "@apollo/client";
import { useLazyQuery, useQuery } from "@apollo/client/react";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LocalSearchField } from "./LocalSearchProvider";
import { searchFieldKey } from "./policies/searchPagination.policy";
import { useLocalSearch } from "./useLocalSearch";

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
  const variablesKey =
    runtime.scope + JSON.stringify(searchFieldKey(field, result.variables));

  const syncOnce = useCallback(
    async (data?: TData): Promise<void> => {
      if (
        !runtime.enabled ||
        runtime.virtual ||
        !active.current ||
        scope.current !== runtime.scope ||
        data === undefined
      )
        return;

      const nextSignature = runtime.scope + adapter.signature(data);

      if (nextSignature === latestSyncedSignatureRef.current) return;

      await adapter.sync(data);
      latestSyncedSignatureRef.current = nextSignature;
    },
    [adapter, runtime.scope, runtime.enabled, runtime.virtual]
  );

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
      setFallbackResult({
        key: runtime.scope + JSON.stringify(searchFieldKey(field, variables)),
        data: cached ?? (data as TData),
      });

      return { data } as any;
    },
    [adapter, document, runtime.scope, runtime.enabled, field]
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
      const queryPromise = (execute as any)(...args);
      const handledPromise = queryPromise
        .then(async (queryResult: any) => {
          await syncOnce(queryResult.data);

          return queryResult;
        })
        .catch(async (error: unknown) => {
          if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

          const fallbackVariables =
            (executeOptions?.variables as TVariables | undefined) ??
            (resultRef.current.variables as TVariables | undefined);
          const fallback = await writeFallback(fallbackVariables);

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
        await syncOnce(fetched.data as TData);

        return fetched;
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
    fallbackResult?.key === variablesKey &&
    (runtime.virtual || NetworkExceptions.isNetworkFallbackError(result.error))
      ? fallbackResult
      : undefined;

  return [
    executeWithSync,
    useMemo(
      () => ({
        ...result,
        ...(local
          ? {
              data: local.data,
              error: undefined,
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
  const variablesKey =
    runtime.scope + JSON.stringify(searchFieldKey(field, variables));

  const syncOnce = (data?: TData) => {
    if (
      !runtime.enabled ||
      runtime.virtual ||
      !active.current ||
      scope.current !== runtime.scope ||
      data === undefined
    )
      return;

    const nextSignature = runtime.scope + adapter.signature(data);

    if (nextSignature === latestSyncedSignatureRef.current) return;

    void adapter
      .sync(data)
      .then(() => {
        if (active.current && scope.current === runtime.scope)
          latestSyncedSignatureRef.current = nextSignature;
      })
      .catch(error => console.error(adapter.syncErrorMessage, error));
  };

  const writeFallback = async (fallbackVariables?: TVariables) => {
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
  };

  useEffect(() => {
    if (
      options?.skip ||
      queryResult.error ||
      runtime.virtual ||
      queryResult.loading
    )
      return;

    if (
      fallbackResult?.key === variablesKey &&
      adapter.signature(queryResult.data) === fallbackResult.signature
    )
      return;

    syncOnce(queryResult.data);
  }, [
    queryResult.data,
    queryResult.error,
    queryResult.loading,
    options?.skip,
    fallbackResult,
    variablesKey,
    adapter,
    runtime.scope,
    runtime.enabled,
    runtime.virtual,
  ]);

  useEffect(() => {
    if (!runtime.virtual || options?.skip) return;

    const fallbackKey =
      runtime.scope + JSON.stringify((variables as any)?.input);

    if (fallbackKey === latestFallbackKeyRef.current) return;

    latestFallbackKeyRef.current = fallbackKey;
    void writeFallback(variables).catch(error => {
      latestFallbackKeyRef.current = "";
      console.error(adapter.simulateErrorMessage, error);
    });
  }, [variables, adapter, runtime.scope, runtime.virtual, runtime.enabled]);

  useEffect(() => {
    if (options?.skip || queryResult.error === undefined) return;

    if (!NetworkExceptions.isNetworkFallbackError(queryResult.error)) return;

    const fallbackVariables =
      (queryResult.variables as TVariables | undefined) ?? variables;
    const fallbackKey =
      runtime.scope + JSON.stringify((fallbackVariables as any)?.input);

    if (fallbackKey === latestFallbackKeyRef.current) return;

    latestFallbackKeyRef.current = fallbackKey;

    void writeFallback(fallbackVariables).catch(error => {
      latestFallbackKeyRef.current = "";
      console.error(adapter.simulateErrorMessage, error);
    });
  }, [queryResult.client, queryResult.error, queryResult.variables, variables]);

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
      syncOnce(fetched.data as TData);

      return fetched;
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

  const refetchWithFallback = ((nextVariables?: Partial<TVariables>) => {
    const merged = { ...variables, ...nextVariables } as TVariables;
    const remote = runtime.virtual
      ? undefined
      : queryResult.refetch(nextVariables);
    const handled = (remote ?? writeFallback(merged)).catch(
      (error: unknown) => {
        if (!NetworkExceptions.isNetworkFallbackError(error)) throw error;

        return writeFallback(merged);
      }
    ) as ReturnType<typeof queryResult.refetch>;

    return handled;
  }) as typeof queryResult.refetch;
  const local =
    fallbackResult?.key === variablesKey &&
    (runtime.virtual ||
      NetworkExceptions.isNetworkFallbackError(queryResult.error))
      ? fallbackResult
      : undefined;

  return useMemo(
    () => ({
      ...queryResult,
      ...(local
        ? {
            data: local.data,
            error: undefined,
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
