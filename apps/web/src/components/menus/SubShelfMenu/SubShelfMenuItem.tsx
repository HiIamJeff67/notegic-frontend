import { DNDType } from "@packages/components/commons/DNDable/dnd.type";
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
  HoverCardContent,
  HoverCardTrigger,
} from "@packages/components/shadcn/hover-card";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
} from "@packages/components/shadcn/sidebar";
import { tError } from "@packages/i18n/error";
import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import { MaxShelfDepth } from "@packages/lib/shelf/limits";
import {
  RootShelfNode,
  SubShelfNode,
} from "@packages/lib/shelf/shelfNodes.type";
import { SubShelf } from "@packages/lib/shelf/subShelf";
import { ShelfTreeSummary } from "@packages/lib/shelf/summary.type";
import toast from "@packages/components/toast/toast";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FolderPlus,
  PackagePlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { Suspense, useCallback, useState } from "react";
import { useDrag, useDrop } from "react-dnd";
import HoverDetailCard from "@/components/commons/HoverDetailCard/HoverDetailCard";
import SidebarHoverCard from "@/components/core/AppUtilitiesWrapper/SidebarHoverCard/SidebarHoverCard";
import {
  BlockPackIcon,
  MaterialIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import BlockPackMenu from "@/components/menus/BlockPackMenu/BlockPackMenu";
import BlockPackMenuItemSkeleton from "@/components/menus/BlockPackMenu/BlockPackMenuItemSkeleton";
import MaterialMenu from "@/components/menus/MaterialMenu/MaterialMenu";
import MaterialMenuItemSkeleton from "@/components/menus/MaterialMenu/MaterialMenuItemSkeleton";
import SubShelfMenuItemSkeleton from "@/components/menus/SubShelfMenu/SubShelfMenuItemSkeleton";
import { useLoading, useMobile, useShelfItem } from "@/hooks";
import { useModal } from "@/hooks/useModal";
import { useTranslation } from "@packages/hooks/useTranslation";

interface SubShelfMenuItemProps {
  summary: ShelfTreeSummary;
  root: RootShelfNode;
  prev: SubShelfNode | null;
  current: SubShelfNode;
  depth: number;
}

const SubShelfMenuItem = ({
  summary,
  root,
  prev,
  current,
  depth,
}: SubShelfMenuItemProps) => {
  const loadingManager = useLoading();
  const isMobile = useMobile();
  const { i18n, t } = useTranslation();
  const modalManager = useModal();
  const shelfItemManager = useShelfItem();
  const [isItemsMenuOpen, setIsItemsMenuOpen] = useState(false);

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: DNDType.DraggableSubShelf.toString(),
      item: { summary, prev, current, depth },
      canDrag:
        !shelfItemManager.isAnyRootShelfNodeEditing &&
        !shelfItemManager.isAnySubShelfNodeEditing,
      collect: monitor => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [
      shelfItemManager.isAnyRootShelfNodeEditing,
      shelfItemManager.isAnySubShelfNodeEditing,
    ]
  );

  const [{}, drop] = useDrop(() => ({
    accept: DNDType.DraggableSubShelf.toString(),
    hover: (_, monitor) => {
      if (!monitor.canDrop()) return;
    },
    drop: async (draggedItem: {
      summary: ShelfTreeSummary;
      prev: SubShelfNode | null;
      current: SubShelfNode;
      depth: number;
    }) => {
      if (
        draggedItem.prev === current || // cannot drop on its parent
        draggedItem.current === current || // cannot drop on itself
        SubShelf.isChildByPath(draggedItem.current, current) // cannot drop on its children
      ) {
        return;
      }

      await shelfItemManager.moveSubShelf(
        draggedItem.prev,
        draggedItem.current,
        root,
        current
      );
    },
    collect: monitor => ({
      isOver: monitor.isOver(),
    }),
  }));

  if (depth > MaxShelfDepth) {
    return (
      <SidebarMenuSubItem>
        <SidebarMenuButton className="rounded-sm text-muted">
          {t("workspace.menu.tooDeep")}
        </SidebarMenuButton>
      </SidebarMenuSubItem>
    );
  }

  const handleCreateMaterial = useCallback(async () => {
    try {
      const name = t("workspace.menu.newMaterial");
      await shelfItemManager.createMaterial(root.id, current, name);
      toast.success(t("workspace.notifications.created", { name }));
      if (!current.isExpanded) {
        await shelfItemManager.expandSubShelf(root, current);
      }
    } catch (error) {
      toast.error(tError(error, t));
    }
  }, [root, current, t, shelfItemManager]);

  const handleCreateBlockPack = useCallback(async () => {
    try {
      const name = t("workspace.menu.newBlockPack");
      await shelfItemManager.createBlockPack(root.id, current, name);
      toast.success(t("workspace.notifications.created", { name }));
      if (!current.isExpanded) {
        await shelfItemManager.expandSubShelf(root, current);
      }
    } catch (error) {
      toast.error(tError(error, t));
    }
  }, [root, current, t, shelfItemManager]);

  const handleCreateSubShelf = useCallback(async () => {
    try {
      const name = t("workspace.menu.newSubShelf");
      await shelfItemManager.createSubShelf(summary.root.id, current, name);
      toast.success(t("workspace.notifications.created", { name }));
      if (!current.isExpanded) {
        await shelfItemManager.expandSubShelf(root, current);
      }
    } catch (error) {
      toast.error(tError(error, t));
    }
  }, [root, current, t, shelfItemManager]);

  const handleRenameSubShelfOnSubmit = useCallback(
    async () => await shelfItemManager.renameEditingSubShelf(),
    [shelfItemManager]
  );

  return (
    <Collapsible open={current.isOpen}>
      <SidebarMenuItem
        ref={node => {
          drag(node);
        }}
        style={{ opacity: isDragging ? 0.5 : 1 }}
      >
        <ContextMenu
          onOpenChange={open => {
            if (!open) {
              setIsItemsMenuOpen(false);
            }
          }}
        >
          <SidebarHoverCard open={isMobile ? false : undefined}>
            <HoverCardTrigger asChild>
              <ContextMenuTrigger asChild>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    ref={node => {
                      drop(node);
                    }}
                    className="w-full rounded-sm whitespace-nowrap text-ellipsis overflow-hidden"
                    onClick={async () => {
                      shelfItemManager.toggleSubShelf(current);
                      if (!current.isExpanded) {
                        await shelfItemManager.expandSubShelf(root, current);
                      }
                    }}
                  >
                    {current.isOpen ? (
                      <ChevronDownIcon />
                    ) : (
                      <ChevronRightIcon />
                    )}
                    <span>{current.name}</span>
                  </SidebarMenuButton>
                </CollapsibleTrigger>
              </ContextMenuTrigger>
            </HoverCardTrigger>
            <HoverCardContent
              side="right"
              align="start"
              sideOffset={8}
              className="z-[90] w-72 rounded-sm p-3 text-xs"
            >
              <HoverDetailCard
                title={current.name}
                subtitle={t("workspace.trash.subShelf")}
                id={current.id}
                rows={[
                  {
                    field: t("workspace.menu.subShelves"),
                    value: Object.keys(current.children).length,
                  },
                  {
                    field: t("workspace.menu.materials"),
                    value: Object.keys(current.materialNodes).length,
                  },
                  {
                    field: t("workspace.menu.blockPacks"),
                    value: Object.keys(current.blockPackNodes).length,
                  },
                  {
                    field: t("workspace.menu.updated"),
                    value: new Date(current.updatedAt).toLocaleDateString(
                      i18n.resolvedLanguage
                    ),
                  },
                ]}
              />
            </HoverCardContent>
          </SidebarHoverCard>
          <ContextMenuContent>
            <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuSub
                open={isMobile ? isItemsMenuOpen : undefined}
                onOpenChange={
                  isMobile
                    ? open => {
                        if (open) {
                          setIsItemsMenuOpen(true);
                        }
                      }
                    : undefined
                }
              >
                <ContextMenuSubTrigger
                  onPointerMove={event => {
                    if (isMobile) {
                      event.preventDefault();
                    }
                  }}
                >
                  <PackagePlus className="mr-2 size-4" />
                  {t("workspace.menu.items")}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  <ContextMenuItem onClick={handleCreateMaterial}>
                    <MaterialIcon className="mr-2 size-4" />
                    {t("workspace.menu.material")}
                  </ContextMenuItem>
                  <ContextMenuItem onClick={handleCreateBlockPack}>
                    <BlockPackIcon className="mr-2 size-4" />
                    {t("workspace.menu.blockPack")}
                  </ContextMenuItem>
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuItem onClick={handleCreateSubShelf}>
                <FolderPlus className="mr-2 size-4" />
                {t("workspace.menu.subShelf")}
              </ContextMenuItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuLabel>{t("workspace.menu.edit")}</ContextMenuLabel>
            <ContextMenuGroup>
              <ContextMenuItem
                onClick={() =>
                  shelfItemManager.startRenamingSubShelfNode(current)
                }
              >
                <Pencil className="mr-2 size-4" />
                {t("workspace.menu.rename")}
              </ContextMenuItem>
              <ContextMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() =>
                  modalManager.open("DeleteShelfItemDialog", {
                    dialogHeader: t("workspace.menu.deleteSubShelf"),
                    dialogDescription: t(
                      "workspace.menu.deleteSubDescription",
                      {
                        name: current.name,
                      }
                    ),
                    onDelete: async () =>
                      await loadingManager.startAsyncTransactionLoading(
                        async () => {
                          try {
                            await shelfItemManager.deleteSubShelf(
                              prev,
                              current
                            );
                            toast.success(
                              t("workspace.notifications.deleted", {
                                name: current.name,
                              })
                            );
                          } catch (error) {
                            toast.error(tError(error, t));
                          }
                        }
                      ),
                    onCancel: modalManager.close,
                  })
                }
              >
                <Trash2 className="mr-2 size-4" />
                {t("workspace.menu.delete")}
              </ContextMenuItem>
            </ContextMenuGroup>
          </ContextMenuContent>
        </ContextMenu>
        <CollapsibleContent>
          <SidebarMenuSub className="w-full">
            {!current.isExpanded ? (
              <>
                <SubShelfMenuItemSkeleton number={1} />
                {/* <MaterialMenuItemSkeleton number={1} /> */}
                {/* <BlockPackMenuItemSkeleton number={1} /> */}
              </>
            ) : (
              <>
                {Object.keys(current.children).length > 0 &&
                  Object.entries(current.children)
                    .sort(([, left], [, right]) =>
                      compareEntityNames(left, right)
                    )
                    .map(([subShelfId, subShelfNode]) => {
                      return (
                        <Suspense
                          fallback={<SubShelfMenuItemSkeleton number={1} />}
                          key={subShelfId}
                        >
                          {shelfItemManager.isSubShelfNodeEditing(
                            subShelfNode.id
                          ) ? (
                            <SidebarMenuItem
                              key={subShelfId}
                              className="relative flex items-center justify-end rounded-sm border border-foreground bg-muted px-2 py-1"
                            >
                              <input
                                ref={shelfItemManager.inputRef}
                                type="text"
                                value={shelfItemManager.editSubShelfName}
                                className="h-6 min-w-0 flex-1 overflow-hidden bg-transparent pr-6 outline-none"
                                onChange={e =>
                                  shelfItemManager.setEditSubShelfName(
                                    e.target.value
                                  )
                                }
                                onKeyDown={async e => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    await handleRenameSubShelfOnSubmit();
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    shelfItemManager.cancelRenamingSubShelfNode();
                                  }
                                }}
                                // note that autoFocus doesn't work in this case,
                                // bcs the user clicked context menu trigger before the input element rendering
                              />
                              {shelfItemManager.isNewSubShelfName() && (
                                <button
                                  type="button"
                                  className="absolute right-1 flex size-5 items-center justify-center rounded-sm hover:bg-primary/60"
                                  onMouseDown={e => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  onClick={async e => {
                                    e.stopPropagation();
                                    await handleRenameSubShelfOnSubmit();
                                  }}
                                  aria-label={t(
                                    "workspace.menu.saveSubShelfName"
                                  )}
                                >
                                  <CheckIcon className="size-4" />
                                </button>
                              )}
                            </SidebarMenuItem>
                          ) : (
                            <SubShelfMenuItem
                              key={subShelfId}
                              summary={summary}
                              root={root}
                              prev={current}
                              current={subShelfNode}
                              depth={depth + 1}
                            />
                          )}
                        </Suspense>
                      );
                    })}
                <MaterialMenu parent={current} />
                <BlockPackMenu parent={current} />
              </>
            )}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
};

export default SubShelfMenuItem;
