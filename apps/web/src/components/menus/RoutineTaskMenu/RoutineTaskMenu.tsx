import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import { lazy, Suspense } from "react";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";
import RoutineTaskMenuItemSkeleton from "@/components/menus/RoutineTaskMenu/RoutineTaskMenuItemSkeleton";

const RoutineTaskMenuItem = lazy(
  () => import("@/components/menus/RoutineTaskMenu/RoutineTaskMenuItem")
);

interface RoutineTaskMenuProps {
  routineTasks: RoutineTaskNode[];
}

const RoutineTaskMenu = ({ routineTasks }: RoutineTaskMenuProps) => {
  return (
    <>
      <Suspense fallback={<RoutineTaskMenuItemSkeleton />}>
        {[...routineTasks].sort(compareEntityNames).map(routineTask => (
          <Suspense
            fallback={<RoutineTaskMenuItemSkeleton />}
            key={routineTask.id}
          >
            <RoutineTaskMenuItem routineTask={routineTask} />
          </Suspense>
        ))}
      </Suspense>
    </>
  );
};

export default RoutineTaskMenu;
