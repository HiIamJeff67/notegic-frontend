import { Toaster } from "@packages/components/shadcn/toaster";
import { ScreenProvider } from "@packages/hooks/providers/ScreenProvider";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { syncStoredLanguage } from "@/i18n";
import AppLayout from "@/pages/app/AppLayout";
import BlockPackEditorPage from "@/pages/app/block-pack-editor/BlockPackEditorPage";
import DashboardLayout from "@/pages/app/dashboard/DashboardLayout";
import DashboardPage from "@/pages/app/dashboard/DashboardPage";
import HomePage from "@/pages/app/home/HomePage";
import MaterialViewerPage from "@/pages/app/material-viewer/MaterialViewerPage";
import RoutineOverviewerPage from "@/pages/app/routine-overviewer/RoutineOverviewerPage";
import RoutineTaskDependencyGraphEditorPage from "@/pages/app/routine-overviewer/RoutineTaskDependencyGraphEditorPage";
import StationRoutinesPage from "@/pages/app/routine-overviewer/StationRoutinesPage";
import AccountSettingsPage from "@/pages/app/setting/account/AccountSettingsPage";
import PreferencesPage from "@/pages/app/setting/preferences/PreferencesPage";
import TrashPage from "@/pages/app/trash/TrashPage";
import { RootNotFoundPage } from "@/pages/RootNotFoundPage";

const dashboardPath = "/app/dashboard";

function DesktopRoot() {
  useEffect(() => {
    syncStoredLanguage();
  }, []);

  return (
    <ScreenProvider>
      <Toaster>
        <Outlet />
      </Toaster>
    </ScreenProvider>
  );
}

function DashboardScreen() {
  return (
    <DashboardLayout>
      <DashboardPage />
    </DashboardLayout>
  );
}

const rootRoute = createRootRoute({
  component: DesktopRoot,
  notFoundComponent: RootNotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: dashboardPath });
  },
});

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  component: AppLayout,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/dashboard",
  component: DashboardScreen,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/home",
  component: HomePage,
});

const materialRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/material-viewer/$materialId",
  component: MaterialViewerPage,
  remountDeps: ({ params }) => params.materialId,
});

const blockPackRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/block-pack-editor/$blockPackId",
  component: BlockPackEditorPage,
  remountDeps: ({ params }) => params.blockPackId,
});

const stationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines/$stationId",
  component: StationRoutinesPage,
});

const routineOverviewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines",
  component: RoutineOverviewerPage,
});
const routineGraphRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines/$routineId/dependency-graph-editor",
  component: RoutineTaskDependencyGraphEditorPage,
});

const trashRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/trash",
  component: TrashPage,
});

const accountRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/setting/account",
  component: AccountSettingsPage,
});

const preferencesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/setting/preferences",
  component: PreferencesPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  appRoute.addChildren([
    homeRoute,
    dashboardRoute,
    materialRoute,
    blockPackRoute,
    stationRoute,
    routineOverviewRoute,
    routineGraphRoute,
    trashRoute,
    preferencesRoute,
    accountRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  scrollRestoration: true,
  notFoundMode: "root",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
