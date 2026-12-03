import type { ReactNode } from "react";
import { AppRealtimeProvider } from "@/providers/RealtimeProviders/AppRealtimeProvider";
import { RealtimeConnectionProvider } from "@/providers/RealtimeProviders/RealtimeConnectionProvider";

export function RealtimeProviders({
  children,
  userPublicId,
}: {
  children: ReactNode;
  userPublicId: string;
}) {
  return (
    <RealtimeConnectionProvider key={userPublicId} userPublicId={userPublicId}>
      <AppRealtimeProvider userPublicId={userPublicId}>
        {children}
      </AppRealtimeProvider>
    </RealtimeConnectionProvider>
  );
}
