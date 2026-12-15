import { useAppCommand } from "@packages/components/hooks/useAppCommand";
import { Button } from "@packages/components/shadcn/button";
import { useSidebar } from "@packages/components/shadcn/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import { useTranslation } from "@packages/hooks/useTranslation";
import { cn } from "@packages/lib/classname/cn";
import {
  ChevronLeft,
  ChevronRight,
  PanelLeftIcon,
  SearchIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import WindowTabStrip from "@/components/core/AppUtilitiesWrapper/WindowTabStrip";
import { useTabs } from "@/hooks/useTabs";

// The title row is the window chrome: one 36px row with 28px controls and a
// 4px inset, in physical pixels so it stays aligned with the native traffic
// lights at every zoom. `trafficLightPosition` in tauri.conf.json uses
// `windowTrafficLightPosition`.
export const windowTitleBarHeight = 36;
export const windowTrafficLightSize = 12;
export const windowTrafficLightPitch = 23;
export const windowTrafficLightGap =
  windowTrafficLightPitch - windowTrafficLightSize;
export const windowTrafficLightCluster =
  windowTrafficLightSize + 2 * windowTrafficLightPitch;
export const windowTrafficLightPosition = {
  x: 12,
  y: windowTitleBarHeight / 2 + 2,
};

const WindowTitleBarButton = ({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        type="button"
        variant="bar"
        size="bar"
        className="size-7 min-w-7 px-0 [&_svg]:size-4"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </Button>
    </TooltipTrigger>
    <TooltipContent side="bottom">{label}</TooltipContent>
  </Tooltip>
);

export const WindowTitleBar = ({
  resizing,
  zoomFactor,
}: {
  resizing: boolean;
  zoomFactor: number;
}) => {
  const { t } = useTranslation();
  const sidebarManager = useSidebar();
  const command = useAppCommand();
  const tabs = useTabs();

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-(--desktop-titlebar-height)">
      <div
        className={cn(
          "flex h-full shrink-0",
          sidebarManager.open && "w-(--sidebar-width)",
          !resizing && "transition-[width] duration-200 ease-linear"
        )}
      >
        <div
          className={cn(
            "flex h-full min-w-0 flex-1 items-center pr-1 pl-3",
            !sidebarManager.open && "border-b border-border bg-inset"
          )}
          style={{ zoom: 1 / zoomFactor }}
        >
          <div
            aria-hidden
            data-tauri-drag-region
            className="h-full shrink-0"
            style={{
              width: windowTrafficLightCluster,
              marginRight: windowTrafficLightGap,
            }}
          />
          <div className="flex shrink-0 items-center gap-1">
            <WindowTitleBarButton
              label={t("common.toggleSidebar")}
              onClick={sidebarManager.toggleSidebar}
            >
              <PanelLeftIcon />
            </WindowTitleBarButton>
            <WindowTitleBarButton
              label={t("common.commandPaletteHint")}
              onClick={() => command.setOpen(true)}
            >
              <SearchIcon />
            </WindowTitleBarButton>
          </div>
          <div data-tauri-drag-region className="h-full min-w-1 flex-1" />
          <div className="flex shrink-0 items-center gap-1">
            <WindowTitleBarButton
              label={t("workspace.navigation.back")}
              disabled={!tabs.canGoBack}
              onClick={tabs.goBack}
            >
              <ChevronLeft />
            </WindowTitleBarButton>
            <WindowTitleBarButton
              label={t("workspace.navigation.forward")}
              disabled={!tabs.canGoForward}
              onClick={tabs.goForward}
            >
              <ChevronRight />
            </WindowTitleBarButton>
          </div>
        </div>
      </div>
      <div
        className="flex h-full min-w-0 flex-1"
        style={{ zoom: 1 / zoomFactor }}
      >
        <WindowTabStrip />
      </div>
    </header>
  );
};
