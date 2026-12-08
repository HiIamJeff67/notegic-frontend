import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { Suspense, useEffect } from "react";
import RoutineOverviewer from "@/components/core/RoutineOverviewer/RoutineOverviewer";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useUser } from "@/hooks/useUser";
import { pageTitle } from "@/seo/pageTitle";

const RoutineOverviewerPage = () => {
  usePageTitle(pageTitle("Routines Overview"));

  const { initializeStationRoutineData } = useStationRoutine();
  const { userData } = useUser();

  useEffect(() => {
    if (!userData) return;

    void initializeStationRoutineData().catch(error =>
      console.error("failed to initialize routines data", error)
    );
  }, [initializeStationRoutineData, userData?.publicId]);

  return (
    <Suspense fallback={<LoadingCover />}>
      <RoutineOverviewer />
    </Suspense>
  );
};

export default RoutineOverviewerPage;
