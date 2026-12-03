import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import { lazy, Suspense } from "react";
import RoutineMenuItemSkeleton from "@/components/menus/RoutineMenu/RoutineMenuItemSkeleton";
import { useStationRoutine } from "@/hooks";
import type { RoutineNode } from "@packages/types/routineNode.type";
import type { StationNode } from "@packages/types/stationNode.type";
import RoutineMenuItem from "@/components/menus/RoutineMenu/RoutineMenuItem";

interface RoutineMenuProps {
  routines: RoutineNode[];
  station?: StationNode;
}

const RoutineMenu = ({ routines, station }: RoutineMenuProps) => {
  const stationRoutineManager = useStationRoutine();

  return (
    <>
      <Suspense fallback={<RoutineMenuItemSkeleton />}>
        {[...routines].sort(compareEntityNames).map(routine => {
          const currentStation =
            station ?? stationRoutineManager.getStationById(routine.stationId);
          if (!currentStation) return null;

          return (
            <Suspense fallback={<RoutineMenuItemSkeleton />} key={routine.id}>
              <RoutineMenuItem station={currentStation} routine={routine} />
            </Suspense>
          );
        })}
      </Suspense>
    </>
  );
};

export default RoutineMenu;
