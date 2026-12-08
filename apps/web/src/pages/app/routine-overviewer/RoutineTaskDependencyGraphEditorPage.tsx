import { RoutineTaskDependencyGraphDraftProvider } from "@packages/components/hooks/providers/RoutineTaskDependencyGraphDraftProvider";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import type { UUID } from "crypto";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { UpdateRoutineTaskGraphByRoutineId } from "@/api/functions/routineTaskDependency.serverFn";
import { useGetMyRoutineById } from "@/api/hooks/routine.hook";
import { useGetMyRoutineTasksByRoutineId } from "@/api/hooks/routineTask.hook";
import {
  useGetRoutineTaskDependenciesByRoutineId,
  useUpdateRoutineTaskGraphByRoutineId,
} from "@/api/hooks/routineTaskDependency.hook";
import { useGetMyStationById } from "@/api/hooks/station.hook";
import { localDB } from "@/api/local/db";
import { RoutineTaskDependencyLocalSynchronizer } from "@/api/local/synchronizers/routineTaskDependency.synchronizer";
import RoutineTaskDependencyGraphEditor from "@/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskDependencyGraphEditor";
import RoutineTaskInspector from "@/components/inspectors/RoutineTaskInspector";
import { useModal } from "@/hooks/useModal";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { pageTitle } from "@/seo/pageTitle";

interface RoutineTaskDependencyGraphEditorPageProps {
  routineId: UUID;
}

const RoutineTaskDependencyGraphEditorPage = ({
  routineId,
}: RoutineTaskDependencyGraphEditorPageProps) => {
  const manager = useStationRoutine();
  const modal = useModal();
  const { stations } = manager;
  const routineQuery = useGetMyRoutineById(
    {
      header: getClientRequestHeaders(navigator.userAgent),
      param: { routineId },
    },
    { staleTime: 0, retry: false, refetchOnWindowFocus: true }
  );
  const stationQuery = useGetMyStationById();
  const routineTasksQuery = useGetMyRoutineTasksByRoutineId(undefined, {
    staleTime: 0,
    retry: false,
  });
  const dependenciesQuery = useGetRoutineTaskDependenciesByRoutineId({
    staleTime: 0,
    retry: false,
  });
  const updateGraph = useUpdateRoutineTaskGraphByRoutineId(
    UpdateRoutineTaskGraphByRoutineId,
    () => typeof navigator === "undefined" || navigator.onLine
  );
  const routineTitle = stations
    .flatMap(station => station.routines)
    .find(routine => routine.id === routineId)?.title;

  usePageTitle(pageTitle(routineTitle || "Dependency Graph"));

  return (
    <RoutineTaskDependencyGraphDraftProvider
      key={routineId}
      routineId={routineId}
      client={localDB.isEnabled ? localDB : null}
      ensureReady={async () => {
        if (!localDB.isReady) await localDB.ensureReady();
      }}
      getClientRequestHeaders={getClientRequestHeaders}
      stationRoutineManager={manager}
      routineQuery={routineQuery}
      stationQuery={stationQuery}
      routineTasksQuery={routineTasksQuery}
      dependenciesQuery={dependenciesQuery}
      updateGraph={updateGraph}
      applyGraph={
        RoutineTaskDependencyLocalSynchronizer.syncUpdateRoutineTaskGraphByRoutineId
      }
    >
      <RoutineTaskDependencyGraphEditor
        stationRoutineManager={manager}
        onCreateTask={values => modal.open("CreateRoutineTaskDialog", values)}
        TaskInspector={RoutineTaskInspector}
      />
    </RoutineTaskDependencyGraphDraftProvider>
  );
};

export default RoutineTaskDependencyGraphEditorPage;
