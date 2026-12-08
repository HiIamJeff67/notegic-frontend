import { createFileRoute } from "@tanstack/react-router";
import {
  loadStationRoutines,
  StationRoutineOverviewerRoute,
} from "@/pages/app/routine-overviewer/StationRoutineOverviewerRoute";

export const Route = createFileRoute("/app/routines/$stationId")({
  ssr: false,
  loader: ({ params }) => loadStationRoutines(params.stationId),
  component: StationRoutineOverviewerRoute,
});
