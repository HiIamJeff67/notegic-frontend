import AccountSettingsPage from "./pages/app/setting/account/AccountSettingsPage";
import PreferencesPage from "./pages/app/setting/preferences/PreferencesPage";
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
import { syncStoredLanguage } from "./i18n";
import AppLayout from "./pages/app/AppLayout";
import BlockPackPage from "./pages/app/block-packs/BlockPackPage";
import DashboardLayout from "./pages/app/dashboard/DashboardLayout";
import DashboardPage from "./pages/app/dashboard/DashboardPage";
import MaterialPage from "./pages/app/materials/MaterialPage";
import ReportPage from "./pages/app/report/ReportPage";
import RoutineOverviewPage from "./pages/app/routines/RoutineOverviewPage";
import RoutineTaskDependencyGraphEditorPage from "./pages/app/routines/RoutineTaskDependencyGraphEditorPage";
import ShelfPage from "./pages/app/shelves/ShelfPage";
import StationPage from "./pages/app/stations/StationPage";
import TrashPage from "./pages/app/trash/TrashPage";
import { RootNotFoundPage } from "./pages/RootNotFoundPage";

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

const shelfRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/shelves/$rootShelfId",
  component: ShelfPage,
});

const materialRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/materials/$materialId",
  component: MaterialPage,
  remountDeps: ({ params }) => params.materialId,
});

const blockPackRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/block-packs/$blockPackId",
  component: BlockPackPage,
  remountDeps: ({ params }) => params.blockPackId,
});

const stationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/stations/$stationId",
  component: StationPage,
});

const routineOverviewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines",
  component: RoutineOverviewPage,
});

const routineRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines/$routineId",
  component: RoutineTaskDependencyGraphEditorPage,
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

const reportRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/report",
  component: ReportPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  appRoute.addChildren([
    dashboardRoute,
    shelfRoute,
    materialRoute,
    blockPackRoute,
    stationRoute,
    routineOverviewRoute,
    routineRoute,
    routineGraphRoute,
    trashRoute,
    reportRoute,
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
