import {
  BlockPackIcon,
  MaterialIcon,
  RoutineIcon,
  StationIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import { Button } from "@packages/components/shadcn/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/components/shadcn/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import { useTranslation } from "@packages/hooks/useTranslation";
import { cn } from "@packages/lib/classname/cn";
import {
  EllipsisVerticalIcon,
  House,
  LayoutDashboardIcon,
  Plus,
  SlidersHorizontalIcon,
  Trash2Icon,
  UserRoundIcon,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTabs } from "@/hooks/useTabs";

const routineGraphPathPattern =
  /^\/app\/routines\/[^/]+\/dependency-graph-editor$/;

const WindowTabStrip = () => {
  const { t } = useTranslation();
  const tabs = useTabs();

  const getTabPage = (path: string): { icon: ReactNode; label: string } => {
    const pathname = path.split(/[?#]/)[0];

    if (pathname === "/app/dashboard") {
      return {
        icon: <LayoutDashboardIcon />,
        label: t("workspace.navigation.dashboard"),
      };
    }
    if (pathname === "/app/routines") {
      return {
        icon: <RoutineIcon />,
        label: t("workspace.navigation.routinesOverview"),
      };
    }
    if (routineGraphPathPattern.test(pathname)) {
      return { icon: <RoutineIcon />, label: t("workspace.trash.routine") };
    }
    if (pathname.startsWith("/app/routines/")) {
      return { icon: <StationIcon />, label: t("workspace.trash.station") };
    }
    if (pathname.startsWith("/app/block-pack-editor/")) {
      return { icon: <BlockPackIcon />, label: t("workspace.trash.blockPack") };
    }
    if (pathname.startsWith("/app/material-viewer/")) {
      return { icon: <MaterialIcon />, label: t("workspace.trash.material") };
    }
    if (pathname === "/app/trash") {
      return { icon: <Trash2Icon />, label: t("workspace.navigation.trash") };
    }
    if (pathname === "/app/setting/account") {
      return {
        icon: <UserRoundIcon />,
        label: t("workspace.navigation.account"),
      };
    }
    if (pathname === "/app/setting/preferences") {
      return {
        icon: <SlidersHorizontalIcon />,
        label: t("workspace.navigation.preferences"),
      };
    }

    return { icon: <House />, label: t("workspace.navigation.home") };
  };

  return (
    <div
      data-tauri-drag-region
      className="flex h-full min-w-0 flex-1 items-center gap-1 border-b border-border bg-inset p-1"
    >
      <div role="tablist" className="flex min-w-0 items-center gap-1">
        {tabs.tabs.map(tab => {
          const entry = tab.entries[tab.index];
          const page = getTabPage(entry.path);
          const title = entry.title ?? page.label;
          const isActive = tab.id === tabs.activeTabId;

          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={0}
              aria-selected={isActive}
              title={title}
              className={cn(
                "flex h-7 w-42 min-w-14 shrink cursor-default items-center gap-1 rounded-sm border p-1 text-xs outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-border bg-muted font-semibold text-foreground"
                  : "border-border/50 text-muted-foreground hover:text-foreground"
              )}
              onClick={() => tabs.activateTab(tab.id)}
              onAuxClick={event => {
                if (event.button === 1) tabs.closeTab(tab.id);
              }}
              onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  tabs.activateTab(tab.id);
                }
              }}
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-sm [&_svg]:size-3.5">
                {page.icon}
              </span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <button
                type="button"
                className="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5"
                aria-label={t("workspace.navigation.closeTab")}
                onClick={event => {
                  event.stopPropagation();
                  tabs.closeTab(tab.id);
                }}
              >
                <X />
              </button>
            </div>
          );
        })}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="bar"
            size="bar"
            className="size-7 min-w-7 shrink-0 px-0 [&_svg]:size-4"
            aria-label={t("workspace.navigation.newTab")}
            onClick={tabs.openTab}
          >
            <Plus />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {t("workspace.navigation.newTab")}
        </TooltipContent>
      </Tooltip>
      <div data-tauri-drag-region className="h-full min-w-0 flex-1" />
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="bar"
                size="bar"
                className="size-7 min-w-7 shrink-0 px-0 [&_svg]:size-4"
                aria-label={t("workspace.navigation.tabActions")}
              >
                <EllipsisVerticalIcon />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t("workspace.navigation.tabActions")}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" side="bottom">
          <DropdownMenuItem onSelect={() => tabs.closeTab(tabs.activeTabId)}>
            {t("workspace.navigation.closeTab")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={tabs.tabs.length < 2}
            onSelect={() => tabs.closeOtherTabs(tabs.activeTabId)}
          >
            {t("workspace.navigation.closeOtherTabs")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!tabs.canReopenClosedTab}
            onSelect={tabs.reopenClosedTab}
          >
            {t("workspace.navigation.reopenClosedTab")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

export default WindowTabStrip;
