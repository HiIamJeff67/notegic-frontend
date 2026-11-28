import { createLocalSearchAdapters } from "@packages/api/hooks/graphql/adapters/localSearch.adapter";
import { LocalSearchProvider } from "@packages/api/hooks/graphql/LocalSearchProvider";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { type ReactNode, useMemo } from "react";
import { isVirtualMode } from "@/api/functions/helpers/availability";
import { localDB } from "@/api/local/db";
import { RootShelfLocalSynchronizer } from "@/api/local/synchronizers/rootShelf.synchronizer";
import { RoutineLocalSynchronizer } from "@/api/local/synchronizers/routine.synchronizer";
import { RoutineTagLocalSynchronizer } from "@/api/local/synchronizers/routineTag.synchronizer";
import { StationLocalSynchronizer } from "@/api/local/synchronizers/station.synchronizer";
import { SubShelfLocalSynchronizer } from "@/api/local/synchronizers/subShelf.synchronizer";
import { useUser } from "@/hooks/useUser";

export function GraphQLLocalProvider({ children }: { children: ReactNode }) {
  const { userData } = useUser();
  const { preferences } = useLocalPreferences();
  const owner = userData?.publicId ?? "";
  const adapters = useMemo(
    () =>
      createLocalSearchAdapters(
        async () => {
          if (!localDB.isReady) await localDB.ensureReady();
          return localDB;
        },
        owner,
        {
          rootShelves: rows =>
            RootShelfLocalSynchronizer.syncSearchRootShelves(rows, owner),
          subShelves: rows =>
            SubShelfLocalSynchronizer.syncSearchSubShelves(rows, owner),
          stations: rows =>
            StationLocalSynchronizer.syncSearchStations(rows, owner),
          routines: rows =>
            RoutineLocalSynchronizer.syncSearchRoutines(rows, owner),
          routineTags: rows =>
            RoutineTagLocalSynchronizer.syncSearchRoutineTags(rows, owner),
        }
      ),
    [owner]
  );
  const value = useMemo(
    () => ({
      scope: owner,
      enabled: preferences.localVault,
      virtual: isVirtualMode(),
      adapters,
    }),
    [owner, preferences.localVault, adapters]
  );
  return <LocalSearchProvider value={value}>{children}</LocalSearchProvider>;
}
