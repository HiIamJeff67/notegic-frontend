import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useParams } from "@tanstack/react-router";
import type { UUID } from "crypto";
import { useEffect } from "react";
import RoutineViewer from "@/components/core/RoutineOverviewer/RoutineViewer/RoutineViewer";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useUser } from "@/hooks/useUser";
import { pageTitle } from "@/seo/pageTitle";
import { useTabTitle } from "@/hooks/useTabs";

const StationRoutinesPage = () => {
  const stationId = useParams({ from: "/app/routines/$stationId" })
    .stationId as UUID;
  const { initializeStationRoutineData, stations } = useStationRoutine();
  const stationName = stations.find(station => station.id === stationId)?.name;
  const { userData } = useUser();

  usePageTitle(pageTitle(stationName || "Routines"));
  useTabTitle(stationName);

  useEffect(() => {
    if (!userData) return;

    void initializeStationRoutineData().catch(error =>
      console.error("failed to initialize routines data", error)
    );
  }, [initializeStationRoutineData, userData?.publicId]);

  return <RoutineViewer stationId={stationId} />;
};

export default StationRoutinesPage;
