import {
  ItemType as GraphQLItemType,
  SearchItemSortBy,
  SearchSortOrder,
} from "@packages/api/graphql/generated/graphql";
import { useSearchItemsLazyQuery } from "@packages/api/hooks/graphql/useSearchItems";
import { useShelfItem } from "@packages/hooks/providers/useShelfItem";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import {
  BlockPackIcon,
  MaterialIcon,
  RoutineIcon,
  RoutineTagIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@packages/components/shadcn/collapsible";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@packages/components/shadcn/context-menu";
import {
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@packages/components/shadcn/sidebar";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import toast from "@packages/components/toast/toast";
import type { RoutineNode } from "@packages/types/routineNode.type";
import type { StationNode } from "@packages/types/stationNode.type";
import { useNavigate } from "@tanstack/react-router";
import type { UUID } from "crypto";
import {
  Bookmark,
  CheckIcon,
  Copy,
  ExternalLink,
  HistoryIcon,
  LoaderCircle,
  PackagePlus,
  Pencil,
  SquarePen,
  Trash2,
  Workflow,
} from "lucide-react";
import { useCallback } from "react";
import { useModal } from "@/hooks/useModal";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import RoutineTaskMenuItem from "@/components/menus/RoutineTaskMenu/RoutineTaskMenuItem";

interface RoutineMenuItemProps {
  station: StationNode;
  routine: RoutineNode;
}

const RoutineMenuItem = ({ station, routine }: RoutineMenuItemProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const modal = useModal();
  const stationRoutine = useStationRoutine();
  const shelfItem = useShelfItem();
  const [searchItems, itemSearch] = useSearchItemsLazyQuery();

  const handleRename = useCallback(async () => {
    await stationRoutine
      .renameEditingRoutine()
      .catch(error => toast.error(tError(error, t)));
  }, [stationRoutine, t]);

  const loadItems = async () => {
    await searchItems({
      variables: {
        input: {
          query: "",
          rootShelfId: null,
          parentSubShelfId: null,
          first: 50,
          isDeletedAt: false,
          sortBy: SearchItemSortBy.Relevance,
          sortOrder: SearchSortOrder.Desc,
        },
      },
    });
  };

  const loadMoreItems = async () => {
    const connection = itemSearch.data?.searchItems;
    const cursor = connection?.searchPageInfo?.endEncodedSearchCursor;
    if (
      !connection?.searchPageInfo?.hasNextPage ||
      !cursor ||
      itemSearch.loading
    ) {
      return;
    }

    await itemSearch.fetchMore({
      variables: {
        input: {
          ...(itemSearch.variables?.input ?? {
            query: "",
            rootShelfId: null,
            parentSubShelfId: null,
          }),
          after: cursor,
          first: 50,
          isDeletedAt: false,
          sortBy: SearchItemSortBy.Relevance,
          sortOrder: SearchSortOrder.Desc,
        },
      },
    });
  };

  const searchedItems =
    (itemSearch.data?.searchItems?.searchEdges ?? []).map(edge => {
      const item = edge.node as unknown as {
        id: UUID;
        name: string;
        rootShelfId: UUID;
        parentSubShelfId: UUID;
        type: GraphQLItemType;
      };
      const rootShelf = shelfItem.shelvesRef.current.find(
        shelf => shelf.id === item.rootShelfId
      );
      const parentSubShelf = rootShelf?.subShelves.find(
        subShelf => subShelf.id === item.parentSubShelfId
      );

      return {
        id: item.id,
        name: item.name,
        rootShelfName: rootShelf?.name ?? t("workspace.menu.unknownRootShelf"),
        parentSubShelfName:
          parentSubShelf?.name ?? t("workspace.menu.unknownSubShelf"),
        type:
          item.type === GraphQLItemType.ItemTypeBlockPack
            ? ItemType.BlockPack
            : ItemType.Material,
      };
    }) ?? [];

  return (
    <Collapsible open={routine.isOpen}>
      <SidebarMenuSubItem>
        <ContextMenu>
          {stationRoutine.isRoutineEditing(routine.id) ? (
            <div className="relative flex h-7 items-center justify-end rounded-sm bg-muted px-2">
              <input
                ref={stationRoutine.routineTitleInputRef}
                type="text"
                value={stationRoutine.editRoutineTitle}
                maxLength={128}
                className="h-6 min-w-0 flex-1 bg-transparent pr-6 text-sm outline-none"
                onChange={event =>
                  stationRoutine.setEditRoutineTitle(event.currentTarget.value)
                }
                onKeyDown={async event => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    await handleRename();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    stationRoutine.cancelRenamingRoutine();
                  }
                }}
              />
              {stationRoutine.isNewRoutineTitle() && (
                <button
                  type="button"
                  className="absolute right-1 flex size-5 items-center justify-center rounded-sm hover:bg-primary/60"
                  onMouseDown={event => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  onClick={async event => {
                    event.stopPropagation();
                    await handleRename();
                  }}
                  aria-label={t("workspace.menu.saveRoutineTitle")}
                >
                  <CheckIcon className="size-4" />
                </button>
              )}
            </div>
          ) : (
            <ContextMenuTrigger asChild>
              <CollapsibleTrigger asChild>
                <SidebarMenuSubButton
                  isActive={stationRoutine.selectedRoutineId === routine.id}
                  className="cursor-pointer select-none"
                  onClick={() => {
                    stationRoutine.selectStation(station.id);
                    stationRoutine.selectRoutine(routine.id);
                    void stationRoutine
                      .toggleRoutine(station.id, routine.id)
                      .catch(error => toast.error(tError(error, t)));
                  }}
                >
                  {routine.isPinned && (
                    <Bookmark className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 truncate">{routine.title}</span>
                </SidebarMenuSubButton>
              </CollapsibleTrigger>
            </ContextMenuTrigger>
          )}

          <ContextMenuContent className="min-w-44">
            <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onSelect={() =>
                  void navigate({
                    to: "/app/stations/$stationId",
                    params: { stationId: station.id },
                  })
                }
              >
                <ExternalLink className="mr-2 size-4" />
                {t("workspace.menu.viewInOverview")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  modal.open("RoutineTaskRecordDialog", {
                    routineTitle: routine.title,
                    routineId: routine.id,
                    routineTaskIds: routine.routineTaskIds,
                  })
                }
              >
                <HistoryIcon className="mr-2 size-4" />
                {t("workspace.menu.viewAllTaskRecords")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => {
                  stationRoutine.selectStation(station.id);
                  stationRoutine.selectRoutine(routine.id);
                  stationRoutine.openInspector({
                    type: "routine",
                    id: routine.id,
                  });
                }}
              >
                <SquarePen className="mr-2 size-4" />
                {t("workspace.menu.openInspector")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  void navigate({
                    to: "/app/routines/$routineId/dependency-graph-editor",
                    params: { routineId: routine.id },
                  })
                }
              >
                <Workflow className="mr-2 size-4" />
                {t("workspace.menu.orchestrateRoutineTasks")}
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onSelect={() => {
                  void stationRoutine
                    .duplicateRoutine(routine.id)
                    .catch(error => toast.error(tError(error, t)));
                }}
              >
                <Copy className="mr-2 size-4" />
                {t("workspace.menu.duplicate")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  modal.open("CreateRoutineTaskDialog", {
                    routineId: routine.id,
                    stationName: station.name,
                    routineTitle: routine.title,
                    onCreated: async () => {
                      if (!routine.isOpen) {
                        await stationRoutine.toggleRoutine(
                          station.id,
                          routine.id
                        );
                      }
                    },
                  })
                }
              >
                <RoutineIcon className="mr-2 size-4" />
                {t("workspace.table.task")}
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.link")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuSub
                onOpenChange={open => {
                  if (!open) return;
                  window.setTimeout(() => {
                    void stationRoutine
                      .searchRoutineTags()
                      .catch(error => toast.error(tError(error, t)));
                  }, 0);
                }}
              >
                <ContextMenuSubTrigger>
                  <RoutineTagIcon className="mr-2 size-4" />
                  {t("workspace.table.tags")}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="max-h-72 min-w-48 overflow-y-auto">
                  {stationRoutine.routineTags.length === 0 ? (
                    <ContextMenuItem disabled>
                      {t("workspace.menu.noTags")}
                    </ContextMenuItem>
                  ) : (
                    stationRoutine.routineTags.map(routineTag => {
                      const isLinked = routine.routineTagIds.includes(
                        routineTag.id
                      );

                      return (
                        <ContextMenuCheckboxItem
                          key={routineTag.id}
                          className="pl-2 pr-8 [&>span:first-child]:left-auto [&>span:first-child]:right-2"
                          checked={isLinked}
                          onSelect={event => event.preventDefault()}
                          onCheckedChange={() => {
                            void stationRoutine
                              .linkRoutineTag(
                                routine.id,
                                routineTag.id,
                                isLinked
                              )
                              .catch(error => toast.error(tError(error, t)));
                          }}
                        >
                          <RoutineTagIcon className="mr-2 size-4" />
                          {routineTag.name}
                        </ContextMenuCheckboxItem>
                      );
                    })
                  )}
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuSub
                onOpenChange={open => {
                  if (!open) return;
                  window.setTimeout(() => {
                    void loadItems().catch(error =>
                      toast.error(tError(error, t))
                    );
                  }, 0);
                }}
              >
                <ContextMenuSubTrigger>
                  <PackagePlus className="mr-2 size-4" />
                  {t("workspace.menu.items")}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent
                  className="max-h-80 min-w-64 overflow-y-auto"
                  onScroll={event => {
                    const target = event.currentTarget;
                    const pageInfo =
                      itemSearch.data?.searchItems?.searchPageInfo;
                    if (
                      target.scrollTop + target.clientHeight <
                        target.scrollHeight - 16 ||
                      !pageInfo?.hasNextPage ||
                      itemSearch.loading
                    ) {
                      return;
                    }

                    void loadMoreItems().catch(error =>
                      toast.error(tError(error, t))
                    );
                  }}
                >
                  {itemSearch.loading && searchedItems.length === 0 ? (
                    <ContextMenuItem disabled>
                      <LoaderCircle className="mr-2 size-4 animate-spin" />
                      {t("workspace.fields.loading")}
                    </ContextMenuItem>
                  ) : searchedItems.length === 0 ? (
                    <ContextMenuItem disabled>
                      {t("workspace.menu.noItems")}
                    </ContextMenuItem>
                  ) : (
                    searchedItems.map(item => {
                      const isLinked = routine.itemIds.includes(item.id);

                      return (
                        <ContextMenuCheckboxItem
                          key={`${item.type}-${item.id}`}
                          className="pl-2 pr-8 [&>span:first-child]:left-auto [&>span:first-child]:right-2"
                          checked={isLinked}
                          onSelect={event => event.preventDefault()}
                          onCheckedChange={() => {
                            void stationRoutine
                              .linkRoutineItem(
                                routine.id,
                                item.id,
                                item.type,
                                isLinked
                              )
                              .then(() =>
                                toast.success(
                                  t(
                                    isLinked
                                      ? "workspace.menu.itemDisconnected"
                                      : "workspace.menu.itemConnected"
                                  )
                                )
                              )
                              .catch(error => toast.error(tError(error, t)));
                          }}
                        >
                          {item.type === ItemType.BlockPack ? (
                            <BlockPackIcon className="mr-2 size-4" />
                          ) : (
                            <MaterialIcon className="mr-2 size-4" />
                          )}
                          <span className="min-w-0 truncate">
                            {item.rootShelfName} / {item.parentSubShelfName} /{" "}
                            {item.type === ItemType.BlockPack
                              ? t("workspace.trash.blockPack")
                              : t("workspace.trash.material")}{" "}
                            · {item.id.slice(0, 8)}
                          </span>
                        </ContextMenuCheckboxItem>
                      );
                    })
                  )}
                </ContextMenuSubContent>
              </ContextMenuSub>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.edit")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onSelect={() => {
                  void stationRoutine
                    .updateRoutine(routine.id, { isPinned: !routine.isPinned })
                    .catch(error => toast.error(tError(error, t)));
                }}
              >
                <Bookmark className="mr-2 size-4" />
                {routine.isPinned
                  ? t("workspace.menu.unpin")
                  : t("workspace.menu.pin")}
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => stationRoutine.startRenamingRoutine(routine)}
              >
                <Pencil className="mr-2 size-4" />
                {t("workspace.menu.rename")}
              </ContextMenuItem>
              <ContextMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() =>
                  modal.open("DeleteRoutineDialog", {
                    routineId: routine.id,
                    routineTitle: routine.title,
                  })
                }
              >
                <Trash2 className="mr-2 size-4" />
                {t("workspace.menu.delete")}
              </ContextMenuItem>
            </ContextMenuGroup>
          </ContextMenuContent>
        </ContextMenu>
        {!stationRoutine.isRoutineEditing(routine.id) && (
          <CollapsibleContent>
            <SidebarMenuSub>
              {routine.routineTasks.map(routineTask => (
                <RoutineTaskMenuItem
                  key={routineTask.id}
                  routineTask={routineTask}
                />
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        )}
      </SidebarMenuSubItem>
    </Collapsible>
  );
};

export default RoutineMenuItem;
