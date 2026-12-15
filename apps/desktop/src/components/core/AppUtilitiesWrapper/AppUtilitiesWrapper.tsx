import { SidebarProvider } from "@packages/components/shadcn/sidebar";
import type { CSSProperties, ReactNode } from "react";
import { useSidebarWidth } from "@/hooks/useSidebarWidth";
import { useLocalPreferences } from "@/hooks/useLocalPreferences";
import { AppCommandProvider } from "@/providers/AppCommandProvider";
import { TabsProvider } from "@/providers/TabsProvider";
import AppCommand from "@/components/core/AppUtilitiesWrapper/AppCommand/AppCommand";
import AppSidebar from "@/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebar";
import AppSidebarInset from "@/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebarInset";
import {
  WindowTitleBar,
  windowTitleBarHeight,
} from "@/components/core/AppUtilitiesWrapper/WindowTitleBar";

const AppUtilitiesWrapper = ({ children }: { children: ReactNode }) => {
  const sidebarWidth = useSidebarWidth();
  const { preferences } = useLocalPreferences();
  const sidebarProviderStyle = {
    ...sidebarWidth.style,
    "--desktop-titlebar-height": `calc(${windowTitleBarHeight}px / ${preferences.zoomFactor})`,
  } as CSSProperties;

  return (
    <SidebarProvider
      className="h-full min-h-0"
      mobile={false}
      data-resizing={sidebarWidth.dragging ? "" : undefined}
      style={sidebarProviderStyle}
    >
      <AppCommandProvider>
        <TabsProvider>
          <div className="flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden">
            <AppCommand />
            <WindowTitleBar
              resizing={sidebarWidth.dragging}
              zoomFactor={preferences.zoomFactor}
            />
            <AppSidebar
              sidebarResize={{
                style: sidebarWidth.style,
                width: sidebarWidth.width,
                onMouseDown: sidebarWidth.onMouseDown,
                onDoubleClick: sidebarWidth.onDoubleClick,
              }}
            />
            <AppSidebarInset>{children}</AppSidebarInset>
          </div>
        </TabsProvider>
      </AppCommandProvider>
    </SidebarProvider>
  );
};

export default AppUtilitiesWrapper;
