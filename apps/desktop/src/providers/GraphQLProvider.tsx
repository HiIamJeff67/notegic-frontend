import { ApolloProvider } from "@apollo/client/react";
import { BlockPackAdapter } from "@packages/api/hooks/graphql/adapters/blockPack.adapter";
import { ItemAdapter } from "@packages/api/hooks/graphql/adapters/item.adapter";
import { MaterialAdapter } from "@packages/api/hooks/graphql/adapters/material.adapter";
import { RootShelfAdapter } from "@packages/api/hooks/graphql/adapters/rootShelf.adapter";
import { RoutineAdapter } from "@packages/api/hooks/graphql/adapters/routine.adapter";
import { RoutineTagAdapter } from "@packages/api/hooks/graphql/adapters/routineTag.adapter";
import { RoutineTaskAdapter } from "@packages/api/hooks/graphql/adapters/routineTask.adapter";
import { StationAdapter } from "@packages/api/hooks/graphql/adapters/station.adapter";
import { SubShelfAdapter } from "@packages/api/hooks/graphql/adapters/subShelf.adapter";
import type { LocalFirstSearchOptions } from "@packages/api/hooks/graphql/localFirstSearchLink";
import type { Client } from "@packages/api/local/client";
import { OutboxRepository } from "@packages/api/local/repositories/outbox.repository";
import { type ReactNode, useMemo, useRef } from "react";
import { createApolloClient } from "@/api/apolloClient";
import { createSearchObservationWriters } from "@/api/local/search";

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
  const session = useRef({ ownerPublicId, offline });
  session.current = { ownerPublicId, offline };

  const value = useMemo((): LocalFirstSearchOptions => {
    const writers = createSearchObservationWriters(client, ownerPublicId);

    return {
      offline: () => session.current.offline,
      isScopeCurrent: () => session.current.ownerPublicId === ownerPublicId,
      getFirstUnsyncedSequence: () =>
        OutboxRepository.GetFirstUnsyncedSequence(client, { ownerPublicId }),
      adapters: {
        searchRootShelves: RootShelfAdapter.createGraphQLSearchAdapter(
          input =>
            RootShelfAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.rootShelves
        ),
        searchSubShelves: SubShelfAdapter.createGraphQLSearchAdapter(
          input =>
            SubShelfAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.subShelves
        ),
        searchMaterials: MaterialAdapter.createGraphQLSearchAdapter(
          input =>
            MaterialAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.materials
        ),
        searchBlockPacks: BlockPackAdapter.createGraphQLSearchAdapter(
          input =>
            BlockPackAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.blockPacks
        ),
        searchItems: ItemAdapter.createGraphQLSearchAdapter(
          input => ItemAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.items
        ),
        searchStations: StationAdapter.createGraphQLSearchAdapter(
          input => StationAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.stations
        ),
        searchRoutines: RoutineAdapter.createGraphQLSearchAdapter(
          input => RoutineAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.routines
        ),
        searchRoutineTags: RoutineTagAdapter.createGraphQLSearchAdapter(
          input =>
            RoutineTagAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.routineTags
        ),
        searchRoutineTasks: RoutineTaskAdapter.createGraphQLSearchAdapter(
          input =>
            RoutineTaskAdapter.readLocalSearch(client, ownerPublicId, input),
          writers.routineTasks
        ),
      },
    };
  }, [client, ownerPublicId]);
  const apollo = useMemo(() => createApolloClient(value), [value]);

  return <ApolloProvider client={apollo}>{children}</ApolloProvider>;
}
