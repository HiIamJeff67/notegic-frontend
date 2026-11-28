import { ApolloProvider } from "@apollo/client/react";
import { createLocalSearchAdapters } from "@packages/api/hooks/graphql/adapters/localSearch.adapter";
import { LocalSearchProvider } from "@packages/api/hooks/graphql/LocalSearchProvider";
import type { Client } from "@packages/api/local/client";
import { type ReactNode, useMemo } from "react";
import { createApolloClient } from "../api/apolloClient";
import { createSearchSynchronizers } from "../api/local/search";

export function GraphQLProvider({
  client,
  ownerPublicId,
  offline = false,
  children,
}: {
  client: Client;
  ownerPublicId: string;
  offline?: boolean;
  children: ReactNode;
}) {
  const apollo = useMemo(() => createApolloClient(), [ownerPublicId]);

  const value = useMemo(
    () => ({
      scope: ownerPublicId,
      enabled: true,
      virtual: offline,
      adapters: createLocalSearchAdapters(
        () => client,
        ownerPublicId,
        createSearchSynchronizers(client, ownerPublicId)
      ),
    }),
    [client, ownerPublicId, offline]
  );

  return (
    <ApolloProvider client={apollo}>
      <LocalSearchProvider value={value}>{children}</LocalSearchProvider>
    </ApolloProvider>
  );
}
