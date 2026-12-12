import { getQueryClient } from "@packages/api/queryClient";
import { LocalDBRecoveryCover } from "@packages/components/covers/LocalDBRecoveryCover/LocalDBRecoveryCover";
import { LoadingProvider } from "@packages/components/hooks/providers/LoadingProvider";
import { BackgroundImagesProvider } from "@packages/hooks/providers/BackgroundImagesProvider";
import { LocalDataCleanupProvider } from "@packages/hooks/providers/LocalDataCleanupProvider";
import { ThemeProvider } from "@packages/hooks/providers/ThemeProvider";
import { QueryClientProvider } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { localDBRecovery } from "@/api/local/recovery";
import SignedInFrame from "@/components/core/SignedInFrame";
import { AppRouterProvider } from "@/providers/AppRouterProvider";
import { DesktopSessionProvider } from "@/providers/DesktopSessionProvider";
import { LocalPreferencesProvider } from "@/providers/LocalPreferencesProvider";

export default function AppLayout() {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <ThemeProvider>
        <LocalPreferencesProvider persistAll>
          <LoadingProvider>
            <BackgroundImagesProvider>
              <DndProvider backend={HTML5Backend}>
                <AppRouterProvider>
                  <LocalDataCleanupProvider
                    cleanedAt={import.meta.env.VITE_LOCAL_DATA_CLEANED_AT}
                  >
                    <DesktopSessionProvider>
                      <LocalDBRecoveryCover localDB={localDBRecovery} />
                      <SignedInFrame>
                        <Outlet />
                      </SignedInFrame>
                    </DesktopSessionProvider>
                  </LocalDataCleanupProvider>
                </AppRouterProvider>
              </DndProvider>
            </BackgroundImagesProvider>
          </LoadingProvider>
        </LocalPreferencesProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
