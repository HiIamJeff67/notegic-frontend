import { useTranslation } from "@packages/hooks/useTranslation";
import { useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import AppUtilitiesWrapper from "@/components/core/AppUtilitiesWrapper/AppUtilitiesWrapper";
import StationRoutineInspectorHost from "@/components/inspectors/StationRoutineInspectorHost";
import SettingsSheet from "@/components/sheets/SettingsSheet/SettingsSheet";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { GraphQLProvider } from "@/providers/GraphQLProvider";
import { ModalProvider } from "@/providers/ModalProvider";
import { RealtimeProviders } from "@/providers/RealtimeProviders/RealtimeProviders";
import { SettingsDisplayProvider } from "@/providers/SettingsDisplayProvider";
import { ShelfItemProvider } from "@/providers/ShelfItemProvider/ShelfItemProvider";
import { StationRoutineProvider } from "@/providers/StationRoutineProvider/StationRoutineProvider";
import { UserProvider } from "@/providers/UserProvider";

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

export default SignedInFrame;
