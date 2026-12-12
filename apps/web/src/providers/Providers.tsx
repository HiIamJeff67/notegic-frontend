import { getQueryClient } from "@packages/api/queryClient";
import { LocalDBRecoveryCover } from "@packages/components/covers/LocalDBRecoveryCover/LocalDBRecoveryCover";
import { LoadingProvider } from "@packages/components/hooks/providers/LoadingProvider";
import { LocalDataCleanupProvider } from "@packages/hooks/providers/LocalDataCleanupProvider";
import { LocalPreferencesProvider } from "@packages/hooks/providers/LocalPreferencesProvider";
import { ScreenProvider } from "@packages/hooks/providers/ScreenProvider";
import { ThemeProvider } from "@packages/hooks/providers/ThemeProvider";
import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { localDB } from "@/api/local/db";
import { AppRouterProvider } from "@/providers/AppRouterProvider";
import { AuthCodeProvider } from "@/providers/AuthCodeProvider";
import { ClipboardGuardProvider } from "@/providers/ClipboardGuardProvider";
import { LocalDataMaintenanceProvider } from "@/providers/LocalDataMaintenanceProvider";
import { PerformanceProvider } from "@/providers/PerformanceProvider";

export default function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    <PerformanceProvider>
      <ScreenProvider>
        <QueryClientProvider client={queryClient}>
          <AuthCodeProvider>
            <LoadingProvider>
              <AppRouterProvider>
                <ThemeProvider>
                  <LocalPreferencesProvider>
                    <LocalDataCleanupProvider
                      cleanedAt={import.meta.env.VITE_LOCAL_DATA_CLEANED_AT}
                    >
                      <LocalDataMaintenanceProvider />
                      <ClipboardGuardProvider>
                        <LocalDBRecoveryCover localDB={localDB} />
                        {children}
                      </ClipboardGuardProvider>
                    </LocalDataCleanupProvider>
                  </LocalPreferencesProvider>
                </ThemeProvider>
              </AppRouterProvider>
            </LoadingProvider>
          </AuthCodeProvider>
        </QueryClientProvider>
      </ScreenProvider>
    </PerformanceProvider>
  );
}
