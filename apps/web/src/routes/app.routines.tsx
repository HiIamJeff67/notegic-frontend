import { createFileRoute, Outlet } from "@tanstack/react-router";
import RoutineOverviewerLayout from "@/pages/app/routine-overviewer/RoutineOverviewerLayout";

export const Route = createFileRoute("/app/routines")({
  ssr: false,
  component: RoutineOverviewerRouteLayout,
});

function RoutineOverviewerRouteLayout() {
  return (
    <RoutineOverviewerLayout>
      <Outlet />
    </RoutineOverviewerLayout>
  );
}
