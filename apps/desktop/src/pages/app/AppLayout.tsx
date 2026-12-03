import { getQueryClient } from "@packages/api/queryClient";
import { LoadingProvider } from "@packages/components/hooks/providers/LoadingProvider";
import { BackgroundImagesProvider } from "@packages/hooks/providers/BackgroundImagesProvider";
import { ThemeProvider } from "@packages/hooks/providers/ThemeProvider";
import { useTranslation } from "@packages/hooks/useTranslation";
import { QueryClientProvider } from "@tanstack/react-query";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import SettingsSheet from "@/components/sheets/SettingsSheet/SettingsSheet";
import { AppRouterProvider } from "@/providers/AppRouterProvider";
import { SettingsDisplayProvider } from "@/providers/SettingsDisplayProvider";
import { StationRoutineProvider } from "@/providers/StationRoutineProvider/StationRoutineProvider";
import { UserProvider } from "@/providers/UserProvider";
import AppUtilitiesWrapper from "@/components/core/AppUtilitiesWrapper/AppUtilitiesWrapper";
import StationRoutineInspectorHost from "@/components/inspectors/StationRoutineInspectorHost";
import {
  DesktopSessionProvider,
  useDesktopSession,
} from "@/providers/DesktopSessionProvider";
import { GraphQLProvider } from "@/providers/GraphQLProvider";
import { LocalPreferencesProvider } from "@/providers/LocalPreferencesProvider";
import { ModalProvider } from "@/providers/ModalProvider";
import { RealtimeProviders } from "@/providers/RealtimeProviders/RealtimeProviders";
import { ShelfItemProvider } from "@/providers/ShelfItemProvider";

const SignedInFrame = ({ children }: { children: ReactNode }) => {
  const session = useDesktopSession();
  const path = useRouterState({ select: state => state.location.pathname });
  const { t } = useTranslation();

  if (!session.client || !session.account) {
    return (
      <ModalProvider>
        <UserProvider>
          <AppUtilitiesWrapper>
            {path === "/app/dashboard" ? (
              children
            ) : (
              <main className="p-6">
                <h1>{t("auth.login")}</h1>
              </main>
            )}
          </AppUtilitiesWrapper>
        </UserProvider>
      </ModalProvider>
    );
  }

  return (
    <GraphQLProvider
      key={session.account.publicId}
      client={session.client}
      ownerPublicId={session.account.publicId}
      offline={session.offline}
    >
      <ShelfItemProvider
        key={session.account.publicId}
        client={session.client}
        owner={session.account}
        onObservedUser={session.setAccount}
      >
        <UserProvider key={session.account.publicId} autoFetchUserData>
          <RealtimeProviders userPublicId={session.account.publicId}>
            <StationRoutineProvider>
              <SettingsDisplayProvider>
                <ModalProvider>
                  <AppUtilitiesWrapper>
                    {children}
                    <StationRoutineInspectorHost />
                    <SettingsSheet />
                  </AppUtilitiesWrapper>
                </ModalProvider>
              </SettingsDisplayProvider>
            </StationRoutineProvider>
          </RealtimeProviders>
        </UserProvider>
      </ShelfItemProvider>
    </GraphQLProvider>
  );
};

export default function AppLayout() {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <ThemeProvider>
        <LocalPreferencesProvider persistAll>
          <LoadingProvider>
            <BackgroundImagesProvider>
              <DndProvider backend={HTML5Backend}>
                <AppRouterProvider>
                  <DesktopSessionProvider>
                    <SignedInFrame>
                      <Outlet />
                    </SignedInFrame>
                  </DesktopSessionProvider>
                </AppRouterProvider>
              </DndProvider>
            </BackgroundImagesProvider>
          </LoadingProvider>
        </LocalPreferencesProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
