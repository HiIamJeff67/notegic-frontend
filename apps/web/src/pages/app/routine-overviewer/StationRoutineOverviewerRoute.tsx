import { isValidUUID } from "@packages/lib/uuid/uuidv4.type";
import { notFound, useLoaderData } from "@tanstack/react-router";
import type { UUID } from "crypto";
import StationRoutinesPage from "@/pages/app/routine-overviewer/StationRoutinesPage";

export const loadStationRoutines = (stationId: string) => {
  if (!isValidUUID(stationId)) throw notFound();
  return { stationId: stationId as UUID };
};

export function StationRoutineOverviewerRoute() {
  const { stationId } = useLoaderData({ strict: false }) as {
    stationId: UUID;
  };
  return <StationRoutinesPage stationId={stationId} />;
}
