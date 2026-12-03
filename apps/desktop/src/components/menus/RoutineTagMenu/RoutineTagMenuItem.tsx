import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@packages/components/shadcn/collapsible";
import {
  ContextMenu,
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
} from "@packages/components/shadcn/sidebar";
import { RoutineIcon } from "@packages/components/icons/WorkspaceEntityIcons";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import toast from "@packages/components/toast/toast";
import type { RoutineTagNode } from "@/providers/StationRoutineProvider/routineTagNode.type";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import RoutineMenuItem from "@/components/menus/RoutineMenu/RoutineMenuItem";
import {
  CheckIcon,
  ChevronDown,
  ChevronRight,
  Copy,
  Pencil,
  SquarePen,
  Trash2,
} from "lucide-react";
import { useCallback } from "react";

const RoutineTagMenuItem = ({ routineTag }: { routineTag: RoutineTagNode }) => {
  const { t } = useTranslation();
  const stationRoutine = useStationRoutine();
  const visibleRoutineCount = routineTag.isExpanded
    ? routineTag.routineCount
    : 0;

  const handleRename = useCallback(async () => {
    await stationRoutine
      .renameEditingRoutineTag()
      .catch(error => toast.error(tError(error, t)));
  }, [stationRoutine, t]);

  return (
    <Collapsible open={routineTag.isOpen}>
      <SidebarMenuItem>
        <ContextMenu>
          {stationRoutine.isRoutineTagEditing(routineTag.id) ? (
            <div className="relative flex h-8 items-center justify-end rounded-sm bg-muted px-2">
              <input
                ref={stationRoutine.routineTagNameInputRef}
                type="text"
                value={stationRoutine.editRoutineTagName}
                maxLength={128}
                className="h-6 min-w-0 flex-1 bg-transparent pr-6 text-sm outline-none"
                onChange={event =>
                  stationRoutine.setEditRoutineTagName(
                    event.currentTarget.value
                  )
                }
                onKeyDown={async event => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    await handleRename();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    stationRoutine.cancelRenamingRoutineTag();
                  }
                }}
              />
              {stationRoutine.isNewRoutineTagName() && (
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
                  aria-label={t("workspace.menu.saveRoutineTagName")}
                >
                  <CheckIcon className="size-4" />
                </button>
              )}
            </div>
          ) : (
            <ContextMenuTrigger asChild>
              <CollapsibleTrigger asChild>
                <SidebarMenuButton
                  className="w-full rounded-sm pr-12"
                  onClick={() => {
                    stationRoutine.selectRoutineTag(routineTag.id);
                    void stationRoutine
                      .toggleRoutineTag(routineTag.id)
                      .catch(error => toast.error(tError(error, t)));
                  }}
                >
                  {routineTag.isOpen ? <ChevronDown /> : <ChevronRight />}
                  <span
                    className="size-3 shrink-0 rounded-[2px] border border-border/60"
                    style={{ backgroundColor: routineTag.color }}
                  />
                  {routineTag.icon ? (
                    <span className="shrink-0 select-none text-sm">
                      {routineTag.icon}
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate">{routineTag.name}</span>
                </SidebarMenuButton>
              </CollapsibleTrigger>
            </ContextMenuTrigger>
          )}
          <ContextMenuContent className="min-w-40">
            <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onSelect={() => {
                  stationRoutine.selectRoutineTag(routineTag.id);
                  stationRoutine.openInspector({
                    type: "routineTag",
                    id: routineTag.id,
                  });
                }}
              >
                <SquarePen className="mr-2 size-4" />
                {t("workspace.menu.openInspector")}
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onSelect={() => {
                  void stationRoutine
                    .duplicateRoutineTag(routineTag.id)
                    .catch(error => toast.error(tError(error, t)));
                }}
              >
                <Copy className="mr-2 size-4" />
                {t("workspace.menu.duplicate")}
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.link")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuSub
                onOpenChange={open => {
                  if (!open) return;
                  void stationRoutine
                    .searchRoutines()
                    .catch(error => toast.error(tError(error, t)));
                }}
              >
                <ContextMenuSubTrigger>
                  <RoutineIcon className="mr-2 size-4" />
                  {t("workspace.scope.routines")}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="max-h-72 min-w-48 overflow-y-auto">
                  {stationRoutine.routines.length === 0 ? (
                    <ContextMenuItem disabled>
                      {t("workspace.menu.noRoutines")}
                    </ContextMenuItem>
                  ) : (
                    stationRoutine.routines.map(routine => {
                      const isLinked = routineTag.routines.some(
                        linkedRoutine => linkedRoutine.id === routine.id
                      );

                      return (
                        <ContextMenuItem
                          key={routine.id}
                          disabled={isLinked}
                          onSelect={() => {
                            void stationRoutine
                              .linkRoutineTag(routine.id, routineTag.id)
                              .catch(error => toast.error(tError(error, t)));
                          }}
                        >
                          <RoutineIcon className="mr-2 size-4" />
                          <span className="min-w-0 truncate">
                            {routine.title}
                          </span>
                        </ContextMenuItem>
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
                onSelect={() =>
                  stationRoutine.startRenamingRoutineTag(routineTag)
                }
              >
                <Pencil className="mr-2 size-4" />
                {t("workspace.menu.rename")}
              </ContextMenuItem>
              <ContextMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() => {
                  void stationRoutine
                    .hardDeleteRoutineTag(routineTag.id)
                    .then(() =>
                      toast.success(
                        t("workspace.notifications.deleted", {
                          name: routineTag.name,
                        })
                      )
                    )
                    .catch(error => toast.error(tError(error, t)));
                }}
              >
                <Trash2 className="mr-2 size-4" />
                {t("workspace.menu.delete")}
              </ContextMenuItem>
            </ContextMenuGroup>
          </ContextMenuContent>
        </ContextMenu>

        {!stationRoutine.isRoutineTagEditing(routineTag.id) && (
          <>
            {visibleRoutineCount > 0 && (
              <SidebarMenuBadge>{visibleRoutineCount}</SidebarMenuBadge>
            )}
            <CollapsibleContent>
              <SidebarMenuSub>
                {routineTag.routines.map(routine => {
                  const station = stationRoutine.getStationById(
                    routine.stationId
                  );
                  if (!station) return null;

                  return (
                    <RoutineMenuItem
                      key={routine.id}
                      station={station}
                      routine={routine}
                    />
                  );
                })}
              </SidebarMenuSub>
            </CollapsibleContent>
          </>
        )}
      </SidebarMenuItem>
    </Collapsible>
  );
};

export default RoutineTagMenuItem;
