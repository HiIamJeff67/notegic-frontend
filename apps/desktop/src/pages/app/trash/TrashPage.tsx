import HardDeleteDialog from "./HardDeleteDialog";
import {
  type FragmentedBasicPrivateBlockPackFragment,
  type FragmentedBasicPrivateMaterialFragment,
  type FragmentedBasicPrivateRootShelfFragment,
  type FragmentedBasicPrivateSearchableRoutineFragment,
  type FragmentedBasicPrivateSearchableStationFragment,
  type FragmentedBasicPrivateSubShelfFragment,
  SearchBlockPackSortBy,
  SearchMaterialSortBy,
  SearchRootShelfSortBy,
  SearchRoutineSortBy,
  SearchSortOrder,
  SearchStationSortBy,
  SearchSubShelfSortBy,
} from "@packages/api/graphql/generated/graphql";
import { useSearchBlockPacksQuery } from "@packages/api/hooks/graphql/useSearchBlockPacks";
import { useSearchMaterialsQuery } from "@packages/api/hooks/graphql/useSearchMaterials";
import { useSearchRoutinesQuery } from "@packages/api/hooks/graphql/useSearchRoutines";
import { useSearchShelvesQuery } from "@packages/api/hooks/graphql/useSearchShelves";
import { useSearchStationsQuery } from "@packages/api/hooks/graphql/useSearchStations";
import { useSearchSubShelvesQuery } from "@packages/api/hooks/graphql/useSearchSubShelves";
import { useShelfItem } from "@packages/api/hooks/react/useShelfItem";
import {
  BlockPackIcon,
  MaterialIcon,
  RootShelfIcon,
  RoutineIcon,
  StationIcon,
  SubShelfIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import { Button } from "@packages/components/shadcn/button";
import { Checkbox } from "@packages/components/shadcn/checkbox";
import { Input } from "@packages/components/shadcn/input";
import {
  SidebarTrigger,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import { Spinner } from "@packages/components/shadcn/spinner";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@packages/components/shadcn/toggle-group";
import toast from "@packages/components/toast/toast";
import { useDebounceValue } from "@packages/hooks/useDebounce";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { ArchiveRestoreIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import {
  getTrashEntryKey,
  type TrashEntry,
  type TrashItemType,
  useTrashActions,
} from "../../../hooks/useTrashActions";
import { useDesktopSession } from "../../../providers/DesktopSessionProvider";
import { pageTitle } from "../../../seo/pageTitle";

const typeIcon = {
  rootShelf: RootShelfIcon,
  subShelf: SubShelfIcon,
  material: MaterialIcon,
  blockPack: BlockPackIcon,
  station: StationIcon,
  routine: RoutineIcon,
} as const;

export default function TrashPage() {
  const shelf = useShelfItem();
  const session = useDesktopSession();
  const { i18n, t } = useTranslation();
  const sidebar = useSidebar();
  const [query, setQuery] = useState("");
  const [selectedType, setSelectedType] = useState<TrashItemType | "all">(
    "all"
  );
  const debouncedQuery = useDebounceValue(query);

  const input = useMemo(
    () => ({
      query: debouncedQuery,
      isDeletedAt: true,
      first: 50,
      sortOrder: SearchSortOrder.Desc,
    }),
    [debouncedQuery]
  );

  const roots = useSearchShelvesQuery(
    { input: { ...input, sortBy: SearchRootShelfSortBy.LastUpdate } },
    { fetchPolicy: "network-only" }
  );
  const subs = useSearchSubShelvesQuery(
    { input: { ...input, sortBy: SearchSubShelfSortBy.LastUpdate } },
    { fetchPolicy: "network-only" }
  );
  const materials = useSearchMaterialsQuery(
    { input: { ...input, sortBy: SearchMaterialSortBy.LastUpdate } },
    { fetchPolicy: "network-only" }
  );
  const packs = useSearchBlockPacksQuery(
    { input: { ...input, sortBy: SearchBlockPackSortBy.LastUpdate } },
    { fetchPolicy: "network-only" }
  );
  const stations = useSearchStationsQuery(
    { input: { ...input, sortBy: SearchStationSortBy.LastUpdate } },
    { fetchPolicy: "network-only" }
  );
  const routines = useSearchRoutinesQuery(
    {
      input: {
        ...input,
        stationIds: [],
        tagIds: [],
        sortBy: SearchRoutineSortBy.LastUpdate,
      },
    },
    { fetchPolicy: "network-only" }
  );
  const searches = [roots, subs, materials, packs, stations, routines];
  const deleted = {
    isPending: searches.some(search => search.loading),
    isError: searches.some(search => Boolean(search.error)),
    data: useMemo(() => {
      const entries: TrashEntry[] = [];

      for (const edge of roots.data?.searchRootShelves.searchEdges ?? []) {
        const node = edge.node as FragmentedBasicPrivateRootShelfFragment;
        entries.push({
          id: node.id,
          name: node.name,
          deletedAt: node.deletedAt,
          type: "rootShelf",
        });
      }

      for (const edge of subs.data?.searchSubShelves.searchEdges ?? []) {
        const node = edge.node as FragmentedBasicPrivateSubShelfFragment;
        entries.push({
          id: node.id,
          name: node.name,
          deletedAt: node.deletedAt,
          type: "subShelf",
          rootShelfId: node.rootShelfId,
          prevSubShelfId: node.prevSubShelfId,
          path: node.path ?? [],
        });
      }

      for (const edge of materials.data?.searchMaterials.searchEdges ?? []) {
        const node = edge.node as FragmentedBasicPrivateMaterialFragment;
        entries.push({
          id: node.id,
          name: node.name,
          deletedAt: node.deletedAt,
          type: "material",
          parentSubShelfId: node.parentSubShelfId,
        });
      }

      for (const edge of packs.data?.searchBlockPacks.searchEdges ?? []) {
        const node = edge.node as FragmentedBasicPrivateBlockPackFragment;
        entries.push({
          id: node.id,
          name: node.name,
          deletedAt: node.deletedAt,
          type: "blockPack",
          parentSubShelfId: node.parentSubShelfId,
        });
      }

      for (const edge of stations.data?.searchStations.searchEdges ?? []) {
        const node =
          edge.node as FragmentedBasicPrivateSearchableStationFragment;
        entries.push({
          id: node.id,
          name: node.name,
          deletedAt: node.deletedAt,
          type: "station",
        });
      }

      for (const edge of routines.data?.searchRoutines.searchEdges ?? []) {
        const node =
          edge.node as FragmentedBasicPrivateSearchableRoutineFragment;
        entries.push({
          id: node.id,
          name: node.title,
          deletedAt: node.deletedAt,
          type: "routine",
        });
      }

      return entries;
    }, [
      roots.data,
      subs.data,
      materials.data,
      packs.data,
      stations.data,
      routines.data,
    ]),
  };

  const actions = useTrashActions(async expansion => {
    shelf.refresh(expansion);
    await Promise.all(searches.map(search => search.refetch()));
  });

  const [deleteTargets, setDeleteTargets] = useState<TrashEntry[]>([]);
  const [selectedEntryKeys, setSelectedEntryKeys] = useState<Set<string>>(
    new Set()
  );
  usePageTitle(pageTitle(t("workspace.trash.title")));

  const typeLabel = (type: TrashItemType) => {
    switch (type) {
      case "rootShelf":
        return t("workspace.trash.rootShelf");
      case "subShelf":
        return t("workspace.trash.subShelf");
      case "material":
        return t("workspace.trash.material");
      case "blockPack":
        return t("workspace.trash.blockPack");
      case "station":
        return t("workspace.trash.station");
      case "routine":
        return t("workspace.trash.routine");
    }
  };

  const visibleEntries = (deleted.data ?? [])
    .filter(
      entry =>
        entry.deletedAt &&
        !actions.completedEntries.has(getTrashEntryKey(entry))
    )
    .filter(entry => selectedType === "all" || entry.type === selectedType)
    .sort(
      (left, right) =>
        new Date(right.deletedAt ?? 0).getTime() -
        new Date(left.deletedAt ?? 0).getTime()
    );

  const selectedEntries = visibleEntries.filter(entry =>
    selectedEntryKeys.has(getTrashEntryKey(entry))
  );

  return (
    <main
      className={
        sidebar.isMobile
          ? "h-full min-h-0 overflow-y-auto bg-canvas px-4 pt-12 pb-8 sm:px-6 lg:px-10"
          : "h-full min-h-0 overflow-y-auto bg-canvas px-4 py-8 sm:px-6 lg:px-10"
      }
    >
      {sidebar.isMobile ? (
        <SidebarTrigger className="fixed top-2 left-2 z-40 border-none bg-transparent" />
      ) : null}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 pb-10">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Trash2Icon className="size-6" />
            {t("workspace.trash.title")}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t("workspace.trash.description")}
          </p>
        </header>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={t("workspace.trash.searchPlaceholder")}
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={t("workspace.trash.searchPlaceholder")}
            className="pl-9"
          />
        </div>
        <div className="overflow-x-auto rounded-md border border-border bg-card p-1">
          <ToggleGroup
            type="single"
            value={selectedType}
            onValueChange={value => {
              if (
                value === "all" ||
                value === "rootShelf" ||
                value === "subShelf" ||
                value === "material" ||
                value === "blockPack" ||
                value === "station" ||
                value === "routine"
              ) {
                setSelectedType(value);
              }
            }}
            className="w-max min-w-full justify-start"
          >
            {(
              [
                ["all", t("workspace.trash.all")],
                ["rootShelf", t("workspace.trash.rootShelves")],
                ["subShelf", t("workspace.trash.subShelves")],
                ["material", t("workspace.trash.materials")],
                ["blockPack", t("workspace.trash.blockPacks")],
                ["station", t("workspace.trash.stations")],
                ["routine", t("workspace.trash.routines")],
              ] as const
            ).map(([value, label]) => (
              <ToggleGroupItem
                key={value}
                value={value}
                variant="outline"
                size="sm"
                className="h-8 flex-none rounded-sm border-none px-3 text-xs data-[state=on]:bg-accent data-[state=on]:text-accent-foreground"
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {session.offline ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("workspace.navigation.offline")}
          </p>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm">
            <Checkbox
              checked={
                selectedEntries.length > 0 &&
                selectedEntries.length === visibleEntries.length
                  ? true
                  : selectedEntries.length > 0
                    ? "indeterminate"
                    : false
              }
              disabled={
                visibleEntries.length === 0 || actions.pendingEntry !== null
              }
              onCheckedChange={checked =>
                setSelectedEntryKeys(
                  new Set(
                    checked === true ? visibleEntries.map(getTrashEntryKey) : []
                  )
                )
              }
            />
            {t("workspace.trash.selectVisible")}
          </label>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={
                session.offline ||
                selectedEntries.length === 0 ||
                actions.pendingEntry !== null
              }
              onClick={() => {
                void actions
                  .perform(selectedEntries, "restore")
                  .then(completed => {
                    if (completed) setSelectedEntryKeys(new Set());
                  })
                  .catch(error => toast.error(tError(error, t)));
              }}
            >
              {t("workspace.trash.restoreSelected")}
            </Button>
            <Button
              variant="destructive"
              disabled={
                session.offline ||
                selectedEntries.length === 0 ||
                actions.pendingEntry !== null
              }
              onClick={() => setDeleteTargets(selectedEntries)}
            >
              {t("workspace.trash.deleteSelected")}
            </Button>
          </div>
        </div>
        <section className="border-y border-border">
          {visibleEntries.length === 0 ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
              {deleted.isPending ? (
                <Spinner />
              ) : (
                <Trash2Icon className="size-6 text-muted-foreground" />
              )}
              <p className="text-sm font-medium">
                {deleted.isError
                  ? t("workspace.trash.loadFailed")
                  : t("workspace.trash.emptyTitle")}
              </p>
              {deleted.isError || deleted.isPending ? null : (
                <p className="text-sm text-muted-foreground">
                  {t("workspace.trash.emptyDescription")}
                </p>
              )}
            </div>
          ) : (
            visibleEntries.map(entry => {
              const Icon = typeIcon[entry.type];

              return (
                <div
                  key={getTrashEntryKey(entry)}
                  className="flex min-w-0 items-center gap-3 border-b border-border px-1 py-4 last:border-b-0"
                >
                  <Checkbox
                    aria-label={t("workspace.trash.selectItem", {
                      name: entry.name || t("workspace.trash.untitled"),
                    })}
                    checked={selectedEntryKeys.has(getTrashEntryKey(entry))}
                    disabled={session.offline || actions.pendingEntry !== null}
                    onCheckedChange={checked =>
                      setSelectedEntryKeys(previous => {
                        const selected = new Set(previous);

                        if (checked === true)
                          selected.add(getTrashEntryKey(entry));
                        else selected.delete(getTrashEntryKey(entry));

                        return selected;
                      })
                    }
                  />
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {entry.name || t("workspace.trash.untitled")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {typeLabel(entry.type)} ·{" "}
                      {entry.deletedAt
                        ? t("workspace.trash.deletedAt", {
                            date: new Date(entry.deletedAt).toLocaleString(
                              i18n.resolvedLanguage
                            ),
                          })
                        : t("workspace.trash.unknownTime")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label={t("workspace.trash.restore")}
                      title={t("workspace.trash.restore")}
                      disabled={
                        session.offline || actions.pendingEntry !== null
                      }
                      onClick={() => {
                        void actions
                          .perform([entry], "restore")
                          .catch(error => toast.error(tError(error, t)));
                      }}
                    >
                      {actions.pendingEntry === getTrashEntryKey(entry) ? (
                        <Spinner />
                      ) : (
                        <ArchiveRestoreIcon className="size-4" />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="destructive"
                      aria-label={t("workspace.trash.hardDelete")}
                      title={t("workspace.trash.hardDelete")}
                      disabled={
                        session.offline || actions.pendingEntry !== null
                      }
                      onClick={() => setDeleteTargets([entry])}
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
      {deleteTargets.length > 0 ? (
        <HardDeleteDialog
          entries={deleteTargets}
          onClose={() => setDeleteTargets([])}
          onDelete={async () => {
            const completed = await actions.perform(
              deleteTargets,
              "hardDelete"
            );

            if (completed) {
              setSelectedEntryKeys(previous => {
                const selected = new Set(previous);

                for (const entry of deleteTargets) {
                  selected.delete(getTrashEntryKey(entry));
                }

                return selected;
              });
            }

            return completed;
          }}
        />
      ) : null}
    </main>
  );
}
