import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import PublicAvatarImage from "@packages/components/icons/PublicAvatarImage";
import {
  BlockPackIcon,
  MaterialIcon,
  RoutineIcon,
  StationIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
} from "@packages/components/shadcn/avatar";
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
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { cn } from "@packages/lib/classname/cn";
import { tError } from "@packages/i18n/error";
import type { StationNode } from "@packages/types/stationNode.type";
import { useNavigate } from "@tanstack/react-router";
import type { UUID } from "crypto";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ExternalLink,
  FolderPlus,
  LogIn,
  PackagePlus,
  Pencil,
  SquarePen,
  Trash2,
  UserRoundPlus,
} from "lucide-react";
import { useRef } from "react";
import { setAccessToken } from "@/api/tokens/accessToken";
import {
  WorkspaceSidebar,
  type WorkspaceSidebarProps,
} from "@/components/core/AppUtilitiesWrapper/WorkspaceSidebar/WorkspaceSidebar";
import RoutineMenuItem from "@/components/menus/RoutineMenu/RoutineMenuItem";
import RoutineTagMenuItem from "@/components/menus/RoutineTagMenu/RoutineTagMenuItem";
import { NotificationPopover } from "@/components/popovers/NotificationPopover";
import { useSession } from "@/hooks/useSession";
import { useModal } from "@/hooks/useModal";
import { useShelfItem } from "@/hooks/useShelfItem";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useUser } from "@/hooks/useUser";
import { useWindow } from "@/hooks/useWindow";
import {
  logoutNative,
  startNativeLogin,
  startNativeRegister,
} from "@/invocations/nativeAuth.invocation";

export function AppSidebar({
  sidebarResize,
}: {
  sidebarResize: NonNullable<WorkspaceSidebarProps["resize"]>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = useSession();
  const window = useWindow();
  const userManager = useUser();
  const account = session.client ? session.account : null;
  const userName =
    userManager.userData?.name ||
    account?.name ||
    t("workspace.navigation.userName");
  const displayName =
    userManager.userData?.displayName || account?.displayName || userName;
  const avatarURL =
    userManager.userInfo?.avatarURL || userManager.userData?.avatarURL || null;
  const avatarInitial = (
    displayName.match(/[A-Za-z]/)?.[0] ||
    displayName.charAt(0) ||
    "U"
  ).toUpperCase();
  const isOnline = !session.offline;
  const modal = useModal();
  const openCreateRootShelf = useRef<(() => void) | null>(null);

  return (
    <WorkspaceSidebar
      titleBar={
        <div
          className="w-full shrink-0"
          style={{ height: "var(--desktop-titlebar-height)" }}
        />
      }
      collapsible="offcanvas"
      headerTrigger={false}
      resize={sidebarResize}
      onContentMouseDown={window.onDragRegionMouseDown}
      dashboardLabel={t("workspace.navigation.dashboard")}
      onDashboard={() => void navigate({ to: "/app/dashboard" })}
      routinesLabel={t("workspace.navigation.routinesOverview")}
      onRoutines={
        account ? () => void navigate({ to: "/app/routines" }) : undefined
      }
      trashLabel={t("workspace.navigation.trash")}
      onTrash={account ? () => void navigate({ to: "/app/trash" }) : undefined}
      reportLabel={t("workspace.navigation.report")}
      onReport={
        account
          ? () =>
              void navigate({
                to: "/app/setting/preferences",
                hash: "feedback",
              })
          : undefined
      }
      shelvesLabel={t("workspace.navigation.shelves")}
      createShelfLabel={t("workspace.navigation.createRootShelf")}
      onCreateShelf={
        account ? () => openCreateRootShelf.current?.() : undefined
      }
      shelfMenu={
        account ? (
          <DesktopShelfMenu openCreateRootShelf={openCreateRootShelf} />
        ) : null
      }
      stationsLabel={t("workspace.navigation.stations")}
      createStationLabel={t("workspace.navigation.createStation")}
      onCreateStation={
        account ? () => modal.open("CreateStationDialog", {}) : undefined
      }
      stationMenu={account ? <DesktopStationMenu /> : null}
      routineTagsLabel={t("workspace.navigation.routineTags")}
      createRoutineTagLabel={t("workspace.navigation.createRoutineTag")}
      onCreateRoutineTag={
        account ? () => modal.open("CreateRoutineTagDialog", {}) : undefined
      }
      routineTagMenu={account ? <DesktopRoutineTagMenu /> : null}
      account={
        account
          ? {
              displayName,
              name: userName,
              avatar: (
                <Avatar className="size-(--density-control-height)">
                  <PublicAvatarImage avatarURL={avatarURL} alt={displayName} />
                  <AvatarFallback className="bg-sidebar-accent text-[13px] font-semibold text-sidebar-accent-foreground">
                    {avatarInitial}
                  </AvatarFallback>
                  <AvatarBadge
                    role="img"
                    aria-label={
                      isOnline
                        ? t("workspace.navigation.online")
                        : t("workspace.navigation.offline")
                    }
                    className={cn(
                      "ring-1 ring-sidebar group-data-[size=default]/avatar:size-[9px]",
                      isOnline ? "bg-emerald-500" : "bg-muted-foreground"
                    )}
                  />
                </Avatar>
              ),
            }
          : undefined
      }
      notifications={
        account && !session.offline
          ? mobile => <NotificationPopover mobile={mobile} />
          : undefined
      }
      settingsLabel={t("workspace.navigation.settings")}
      onAccount={
        account
          ? () => void navigate({ to: "/app/setting/account" })
          : undefined
      }
      accountLabel={t("workspace.navigation.account")}
      onPreferences={() => void navigate({ to: "/app/setting/preferences" })}
      preferencesLabel={t("workspace.navigation.preferences")}
      logoutLabel={t("auth.logout")}
      onLogout={
        account
          ? async () => {
              await logoutNative();
              setAccessToken("");
              session.setAccount(null);
            }
          : undefined
      }
      signedOut={account ? undefined : <SignedOutMenu />}
    />
  );
}

const SignedOutMenu = () => {
  const { t } = useTranslation();
  const sidebar = useSidebar();
  const expanded = sidebar.open || sidebar.isMobile;

  return (
    <SidebarMenu className={expanded ? "px-1 py-1" : "items-center px-1 py-1"}>
      <SidebarMenuItem>
        <SidebarMenuButton
          className={`flex w-full items-center select-none hover:bg-primary ${
            expanded ? "justify-start" : "justify-center"
          }`}
          onClick={() =>
            void startNativeLogin().catch(error =>
              toast.error(tError(error, t))
            )
          }
        >
          <LogIn />
          {expanded ? (
            <span className="truncate">{t("auth.login")}</span>
          ) : null}
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton
          className={`flex w-full items-center select-none hover:bg-primary ${
            expanded ? "justify-start" : "justify-center"
          }`}
          onClick={() =>
            void startNativeRegister().catch(error =>
              toast.error(tError(error, t))
            )
          }
        >
          <UserRoundPlus />
          {expanded ? (
            <span className="truncate">{t("auth.register")}</span>
          ) : null}
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};

const NameField = ({
  label,
  value,
  onChange,
  onSubmit,
  onCancel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) => (
  <div className="relative flex items-center rounded-sm border border-foreground bg-muted px-2 py-1">
    <input
      autoFocus
      type="text"
      value={value}
      aria-label={label}
      className="h-6 min-w-0 flex-1 overflow-hidden bg-transparent outline-none"
      onChange={event => onChange(event.target.value)}
      onKeyDown={event => {
        if (event.key === "Enter") {
          event.preventDefault();
          onSubmit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
      }}
    />
  </div>
);

const DesktopShelfMenu = ({
  openCreateRootShelf,
}: {
  openCreateRootShelf: { current: (() => void) | null };
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const modal = useModal();
  const shelfItem = useShelfItem();
  const shelves = shelfItem.shelvesRef.current;

  openCreateRootShelf.current = () => {
    modal.open("CreateShelfItemDialog", {
      dialogHeader: t("workspace.navigation.createRootShelfDialog"),
      dialogDescription: t("workspace.navigation.typeRootShelfName"),
      inputPlaceholder: t("workspace.navigation.typeNewName"),
      onCancel: modal.close,
      onCreate: async name => {
        try {
          await shelfItem.createRootShelf(name);
          toast.success(
            t("workspace.notifications.created", { name: name.trim() })
          );
        } catch (error) {
          toast.error(tError(error, t));
        }
      },
    });
  };

  return (
    <SidebarMenu>
      {shelves.map(shelf => (
        <Collapsible key={shelf.id} open={shelf.open}>
          <SidebarMenuItem>
            {shelfItem.editingId === shelf.id ? (
              <NameField
                label={t("workspace.navigation.typeNewName")}
                value={shelfItem.editName}
                onChange={shelfItem.setEditName}
                onSubmit={() =>
                  void shelfItem
                    .renameEditing()
                    .catch(error => toast.error(tError(error, t)))
                }
                onCancel={shelfItem.cancelRenaming}
              />
            ) : (
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className="w-full overflow-hidden rounded-sm text-ellipsis whitespace-nowrap"
                      onClick={() => shelfItem.toggleRootShelf(shelf.id)}
                    >
                      {shelf.open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                      <span>{shelf.name}</span>
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
                  <ContextMenuGroup>
                    <ContextMenuItem
                      onSelect={() => {
                        const name = t("workspace.menu.newSubShelf");
                        void shelfItem
                          .createSubShelf(shelf.id, name)
                          .then(() =>
                            toast.success(
                              t("workspace.notifications.created", { name })
                            )
                          )
                          .catch(error => toast.error(tError(error, t)));
                      }}
                    >
                      <FolderPlus className="mr-2 size-4" />
                      {t("workspace.menu.subShelf")}
                    </ContextMenuItem>
                  </ContextMenuGroup>
                  <ContextMenuSeparator />
                  <ContextMenuLabel>
                    {t("workspace.menu.edit")}
                  </ContextMenuLabel>
                  <ContextMenuGroup>
                    <ContextMenuItem
                      onSelect={() =>
                        shelfItem.startRenaming(shelf.id, shelf.name)
                      }
                    >
                      <Pencil className="mr-2 size-4" />
                      {t("workspace.menu.rename")}
                    </ContextMenuItem>
                    <ContextMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() =>
                        void shelfItem
                          .deleteRootShelf(shelf.id)
                          .catch(error => toast.error(tError(error, t)))
                      }
                    >
                      <Trash2 className="mr-2 size-4" />
                      {t("workspace.menu.delete")}
                    </ContextMenuItem>
                  </ContextMenuGroup>
                </ContextMenuContent>
              </ContextMenu>
            )}
            <CollapsibleContent>
              <SidebarMenuSub>
                {shelf.subShelves.map(subShelf => (
                  <Collapsible
                    key={subShelf.id}
                    open={subShelf.open ?? false}
                    onOpenChange={() =>
                      shelfItem.toggleSubShelf(shelf.id, subShelf.id)
                    }
                    asChild
                  >
                    <SidebarMenuItem>
                      {shelfItem.editingId === subShelf.id ? (
                        <NameField
                          label={t("workspace.navigation.typeNewName")}
                          value={shelfItem.editName}
                          onChange={shelfItem.setEditName}
                          onSubmit={() =>
                            void shelfItem
                              .renameEditing()
                              .catch(error => toast.error(tError(error, t)))
                          }
                          onCancel={shelfItem.cancelRenaming}
                        />
                      ) : (
                        <ContextMenu>
                          <ContextMenuTrigger asChild>
                            <CollapsibleTrigger asChild>
                              <SidebarMenuButton className="group/sub-shelf w-full overflow-hidden rounded-sm text-ellipsis whitespace-nowrap">
                                <ChevronRightIcon className="group-aria-expanded/sub-shelf:rotate-90" />
                                <span>{subShelf.name}</span>
                              </SidebarMenuButton>
                            </CollapsibleTrigger>
                          </ContextMenuTrigger>
                          <ContextMenuContent>
                            <ContextMenuLabel>
                              {t("workspace.menu.add")}
                            </ContextMenuLabel>
                            <ContextMenuGroup>
                              <ContextMenuSub>
                                <ContextMenuSubTrigger>
                                  <PackagePlus className="mr-2 size-4" />
                                  {t("workspace.menu.items")}
                                </ContextMenuSubTrigger>
                                <ContextMenuSubContent>
                                  <ContextMenuItem
                                    onSelect={() => {
                                      const name = t(
                                        "workspace.menu.newMaterial"
                                      );
                                      void shelfItem
                                        .createItem(
                                          shelf.id,
                                          subShelf.id,
                                          name,
                                          ItemType.Material
                                        )
                                        .then(() =>
                                          toast.success(
                                            t(
                                              "workspace.notifications.created",
                                              {
                                                name,
                                              }
                                            )
                                          )
                                        )
                                        .catch(error =>
                                          toast.error(tError(error, t))
                                        );
                                    }}
                                  >
                                    <MaterialIcon className="mr-2 size-4" />
                                    {t("workspace.menu.material")}
                                  </ContextMenuItem>
                                  <ContextMenuItem
                                    onSelect={() => {
                                      const name = t(
                                        "workspace.menu.newBlockPack"
                                      );
                                      void shelfItem
                                        .createItem(
                                          shelf.id,
                                          subShelf.id,
                                          name,
                                          ItemType.BlockPack
                                        )
                                        .then(() =>
                                          toast.success(
                                            t(
                                              "workspace.notifications.created",
                                              {
                                                name,
                                              }
                                            )
                                          )
                                        )
                                        .catch(error =>
                                          toast.error(tError(error, t))
                                        );
                                    }}
                                  >
                                    <BlockPackIcon className="mr-2 size-4" />
                                    {t("workspace.menu.blockPack")}
                                  </ContextMenuItem>
                                </ContextMenuSubContent>
                              </ContextMenuSub>
                            </ContextMenuGroup>
                            <ContextMenuSeparator />
                            <ContextMenuLabel>
                              {t("workspace.menu.edit")}
                            </ContextMenuLabel>
                            <ContextMenuGroup>
                              <ContextMenuItem
                                onSelect={() =>
                                  shelfItem.startRenaming(
                                    subShelf.id,
                                    subShelf.name
                                  )
                                }
                              >
                                <Pencil className="mr-2 size-4" />
                                {t("workspace.menu.rename")}
                              </ContextMenuItem>
                              <ContextMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() =>
                                  void shelfItem
                                    .deleteSubShelf(shelf.id, subShelf.id)
                                    .catch(error =>
                                      toast.error(tError(error, t))
                                    )
                                }
                              >
                                <Trash2 className="mr-2 size-4" />
                                {t("workspace.menu.delete")}
                              </ContextMenuItem>
                            </ContextMenuGroup>
                          </ContextMenuContent>
                        </ContextMenu>
                      )}
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {subShelf.items.map(item => (
                            <SidebarMenuItem key={item.id}>
                              {shelfItem.editingId === item.id ? (
                                <NameField
                                  label={t("workspace.navigation.typeNewName")}
                                  value={shelfItem.editName}
                                  onChange={shelfItem.setEditName}
                                  onSubmit={() =>
                                    void shelfItem
                                      .renameEditing()
                                      .catch(error =>
                                        toast.error(tError(error, t))
                                      )
                                  }
                                  onCancel={shelfItem.cancelRenaming}
                                />
                              ) : (
                                <ContextMenu>
                                  <ContextMenuTrigger asChild>
                                    <SidebarMenuButton
                                      className="w-full overflow-hidden rounded-sm text-ellipsis whitespace-nowrap"
                                      onClick={() =>
                                        void navigate({
                                          to:
                                            item.type === ItemType.BlockPack
                                              ? "/app/block-pack-editor/$blockPackId"
                                              : "/app/material-viewer/$materialId",
                                          params:
                                            item.type === ItemType.BlockPack
                                              ? { blockPackId: item.id }
                                              : { materialId: item.id },
                                        })
                                      }
                                    >
                                      <span>{item.name}</span>
                                    </SidebarMenuButton>
                                  </ContextMenuTrigger>
                                  <ContextMenuContent>
                                    <ContextMenuLabel>
                                      {t("workspace.menu.edit")}
                                    </ContextMenuLabel>
                                    <ContextMenuGroup>
                                      <ContextMenuItem
                                        onSelect={() =>
                                          shelfItem.startRenaming(
                                            item.id,
                                            item.name
                                          )
                                        }
                                      >
                                        <Pencil className="mr-2 size-4" />
                                        {t("workspace.menu.rename")}
                                      </ContextMenuItem>
                                      <ContextMenuItem
                                        className="text-destructive focus:text-destructive"
                                        onSelect={() =>
                                          void shelfItem
                                            .deleteItem(
                                              shelf.id,
                                              subShelf.id,
                                              item.id
                                            )
                                            .catch(error =>
                                              toast.error(tError(error, t))
                                            )
                                        }
                                      >
                                        <Trash2 className="mr-2 size-4" />
                                        {t("workspace.menu.delete")}
                                      </ContextMenuItem>
                                    </ContextMenuGroup>
                                  </ContextMenuContent>
                                </ContextMenu>
                              )}
                            </SidebarMenuItem>
                          ))}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                ))}
              </SidebarMenuSub>
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>
      ))}
    </SidebarMenu>
  );
};

const DesktopStationMenu = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const modal = useModal();
  const stationRoutine = useStationRoutine();

  return (
    <SidebarMenu>
      {stationRoutine.stations.map(station => (
        <Collapsible key={station.id} open={station.isOpen}>
          <SidebarMenuItem>
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    className="w-full overflow-hidden rounded-sm text-ellipsis whitespace-nowrap"
                    onClick={() => {
                      void stationRoutine
                        .toggleStation(station.id)
                        .catch(error => toast.error(tError(error, t)));
                    }}
                  >
                    {station.isOpen ? (
                      <ChevronDownIcon />
                    ) : (
                      <ChevronRightIcon />
                    )}
                    {station.icon ? (
                      <span className="shrink-0 select-none text-sm">
                        {station.icon}
                      </span>
                    ) : (
                      <StationIcon size={16} />
                    )}
                    <span className="min-w-0 truncate">{station.name}</span>
                  </SidebarMenuButton>
                </CollapsibleTrigger>
              </ContextMenuTrigger>
              <ContextMenuContent className="min-w-40">
                <ContextMenuLabel>{t("workspace.menu.view")}</ContextMenuLabel>
                <ContextMenuGroup>
                  <ContextMenuItem
                    onSelect={() =>
                      void navigate({
                        to: "/app/routines/$stationId",
                        params: { stationId: station.id },
                      })
                    }
                  >
                    <ExternalLink className="mr-2 size-4" />
                    {t("workspace.menu.viewInOverview")}
                  </ContextMenuItem>
                  <ContextMenuItem
                    onSelect={() =>
                      stationRoutine.openInspector({
                        type: "station",
                        id: station.id,
                      })
                    }
                  >
                    <SquarePen className="mr-2 size-4" />
                    {t("workspace.menu.openInspector")}
                  </ContextMenuItem>
                </ContextMenuGroup>
                <ContextMenuSeparator />
                <ContextMenuLabel>{t("workspace.menu.add")}</ContextMenuLabel>
                <ContextMenuGroup>
                  <ContextMenuItem
                    onSelect={() =>
                      modal.open("CreateRoutineDialog", {
                        stationId: station.id as UUID,
                        stationName: station.name,
                        onCreated: async routineId => {
                          if (!station.isOpen) {
                            await stationRoutine.toggleStation(station.id);
                          }
                          stationRoutine.selectStation(station.id);
                          stationRoutine.selectRoutine(routineId);
                        },
                      })
                    }
                  >
                    <RoutineIcon className="mr-2 size-4" />
                    {t("workspace.table.routine")}
                  </ContextMenuItem>
                </ContextMenuGroup>
                <ContextMenuSeparator />
                <ContextMenuLabel>{t("workspace.menu.edit")}</ContextMenuLabel>
                <ContextMenuGroup>
                  <ContextMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() =>
                      void stationRoutine
                        .deleteStation(station.id)
                        .catch(error => toast.error(tError(error, t)))
                    }
                  >
                    <Trash2 className="mr-2 size-4" />
                    {t("workspace.menu.delete")}
                  </ContextMenuItem>
                </ContextMenuGroup>
              </ContextMenuContent>
            </ContextMenu>
            <CollapsibleContent>
              <StationRoutines station={station} />
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>
      ))}
    </SidebarMenu>
  );
};

const StationRoutines = ({ station }: { station: StationNode }) => {
  return (
    <SidebarMenuSub>
      {station.routines.map(routine => (
        <RoutineMenuItem key={routine.id} station={station} routine={routine} />
      ))}
    </SidebarMenuSub>
  );
};

const DesktopRoutineTagMenu = () => {
  const stationRoutine = useStationRoutine();

  return (
    <SidebarMenu>
      {stationRoutine.routineTags.map(routineTag => (
        <RoutineTagMenuItem key={routineTag.id} routineTag={routineTag} />
      ))}
    </SidebarMenu>
  );
};

export default AppSidebar;
