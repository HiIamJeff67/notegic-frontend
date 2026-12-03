import type { LocalSearchRuntime } from "@api/hooks/graphql/LocalSearchProvider";
import type { SearchLocalDatabase } from "@api/hooks/graphql/adapters/adapter.type";
import {
  createSearchBlockPacksLocalAdapter,
  simulateSearchBlockPacks,
} from "@api/hooks/graphql/adapters/blockPack.adapter";
import {
  createSearchItemsLocalAdapter,
  simulateSearchItems,
} from "@api/hooks/graphql/adapters/item.adapter";
import {
  createSearchMaterialsLocalAdapter,
  simulateSearchMaterials,
} from "@api/hooks/graphql/adapters/material.adapter";
import {
  createSearchRootShelvesLocalAdapter,
  simulateSearchRootShelves,
} from "@api/hooks/graphql/adapters/rootShelf.adapter";
import {
  createSearchRoutinesLocalAdapter,
  simulateSearchRoutines,
} from "@api/hooks/graphql/adapters/routine.adapter";
import {
  createSearchRoutineTagsLocalAdapter,
  simulateSearchRoutineTags,
} from "@api/hooks/graphql/adapters/routineTag.adapter";
import {
  createSearchRoutineTasksLocalAdapter,
  simulateSearchRoutineTasks,
} from "@api/hooks/graphql/adapters/routineTask.adapter";
import {
  createSearchStationsLocalAdapter,
  simulateSearchStations,
} from "@api/hooks/graphql/adapters/station.adapter";
import {
  createSearchSubShelvesLocalAdapter,
  simulateSearchSubShelves,
} from "@api/hooks/graphql/adapters/subShelf.adapter";

export type SearchLocalSynchronizers = {
  rootShelves: NonNullable<
    Parameters<typeof createSearchRootShelvesLocalAdapter>[1]
  >;
  subShelves: NonNullable<
    Parameters<typeof createSearchSubShelvesLocalAdapter>[1]
  >;
  materials?: NonNullable<
    Parameters<typeof createSearchMaterialsLocalAdapter>[1]
  >;
  blockPacks?: NonNullable<
    Parameters<typeof createSearchBlockPacksLocalAdapter>[1]
  >;
  items?: NonNullable<Parameters<typeof createSearchItemsLocalAdapter>[1]>;
  stations: NonNullable<Parameters<typeof createSearchStationsLocalAdapter>[1]>;
  routines: NonNullable<Parameters<typeof createSearchRoutinesLocalAdapter>[1]>;
  routineTags: NonNullable<
    Parameters<typeof createSearchRoutineTagsLocalAdapter>[1]
  >;
  routineTasks?: NonNullable<
    Parameters<typeof createSearchRoutineTasksLocalAdapter>[1]
  >;
};

export const createLocalSearchAdapters = (
  database: () => SearchLocalDatabase | Promise<SearchLocalDatabase>,
  ownerPublicId: string,
  synchronize: SearchLocalSynchronizers
): LocalSearchRuntime["adapters"] => ({
  searchRootShelves: createSearchRootShelvesLocalAdapter(
    async input =>
      simulateSearchRootShelves(await database(), ownerPublicId, input),
    synchronize.rootShelves
  ),
  searchSubShelves: createSearchSubShelvesLocalAdapter(
    async input =>
      simulateSearchSubShelves(await database(), ownerPublicId, input),
    synchronize.subShelves
  ),
  searchMaterials: createSearchMaterialsLocalAdapter(
    async input =>
      simulateSearchMaterials(await database(), ownerPublicId, input),
    synchronize.materials
  ),
  searchBlockPacks: createSearchBlockPacksLocalAdapter(
    async input =>
      simulateSearchBlockPacks(await database(), ownerPublicId, input),
    synchronize.blockPacks
  ),
  searchItems: createSearchItemsLocalAdapter(
    async input => simulateSearchItems(await database(), ownerPublicId, input),
    synchronize.items
  ),
  searchStations: createSearchStationsLocalAdapter(
    async input =>
      simulateSearchStations(await database(), ownerPublicId, input),
    synchronize.stations
  ),
  searchRoutines: createSearchRoutinesLocalAdapter(
    async input =>
      simulateSearchRoutines(await database(), ownerPublicId, input),
    synchronize.routines
  ),
  searchRoutineTags: createSearchRoutineTagsLocalAdapter(
    async input =>
      simulateSearchRoutineTags(await database(), ownerPublicId, input),
    synchronize.routineTags
  ),
  searchRoutineTasks: createSearchRoutineTasksLocalAdapter(
    async input =>
      simulateSearchRoutineTasks(await database(), ownerPublicId, input),
    synchronize.routineTasks
  ),
});
