import { SidebarProvider } from "@packages/components/shadcn/sidebar";
import { BackgroundImagesProvider } from "@packages/hooks/providers/BackgroundImagesProvider";
import { Outlet } from "@tanstack/react-router";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import AppUtilitiesWrapper from "@/components/core/AppUtilitiesWrapper/AppUtilitiesWrapper";
import StationRoutineInspectorHost from "@/components/inspectors/StationRoutineInspectorHost";
import SettingsSheet from "@/components/sheets/SettingsSheet/SettingsSheet";
import { GraphQLLocalProvider } from "@/providers/GraphQLLocalProvider";
import { MaterialAttachmentCacheProvider } from "@/providers/MaterialAttachmentCacheProvider";
import { ModalProvider } from "@/providers/ModalProvider";
import { OAuthProvider } from "@/providers/OAuthProvider";
import { RealtimeProvider } from "@/providers/RealtimeProvider";
import { SettingsDisplayProvider } from "@/providers/SettingsDisplayProvider";
import { ShelfItemProvider } from "@/providers/ShelfItemProvider/ShelfItemProvider";
import { StationRoutineProvider } from "@/providers/StationRoutineProvider/StationRoutineProvider";
import { TransactionSynchronizerProvider } from "@/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { UserProvider } from "@/providers/UserProvider";
import { UserSettingsProvider } from "@/providers/UserSettingsProvider";

export default function AppLayout() {
  return (
    <MaterialAttachmentCacheProvider>
      <TransactionSynchronizerProvider>
        <UserProvider autoFetchUserData>
          <GraphQLLocalProvider>
            <OAuthProvider>
              <UserSettingsProvider>
                <RealtimeProvider>
                  <BackgroundImagesProvider>
                    <DndProvider backend={HTML5Backend}>
                      <SidebarProvider>
                        <ShelfItemProvider>
                          <StationRoutineProvider>
                            <ModalProvider>
                              <SettingsDisplayProvider>
                                <AppUtilitiesWrapper>
                                  <Outlet />
                                </AppUtilitiesWrapper>
                                <SettingsSheet />
                                <StationRoutineInspectorHost />
                              </SettingsDisplayProvider>
                            </ModalProvider>
                          </StationRoutineProvider>
                        </ShelfItemProvider>
                      </SidebarProvider>
                    </DndProvider>
                  </BackgroundImagesProvider>
                </RealtimeProvider>
              </UserSettingsProvider>
            </OAuthProvider>
          </GraphQLLocalProvider>
        </UserProvider>
      </TransactionSynchronizerProvider>
    </MaterialAttachmentCacheProvider>
  );
}
