import { useGetMyRoutineById } from "@packages/api/hooks/routine.hook";
import { useGetMyRoutineTasksByRoutineId } from "@packages/api/hooks/routineTask.hook";
import {
  useGetRoutineTaskDependenciesByRoutineId,
  useUpdateRoutineTaskGraphByRoutineId,
} from "@packages/api/hooks/routineTaskDependency.hook";
import { useGetMyStationById } from "@packages/api/hooks/station.hook";
import { defaultClient } from "@packages/api/local/client";
import { RoutineTaskGraphRepository } from "@packages/api/local/repositories/routineTaskGraph.repository";
import toast from "@packages/components/toast/toast";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { usePageTitle } from "@packages/hooks/usePageTitle";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { useParams } from "@tanstack/react-router";
import type { UUID } from "crypto";
import { useEffect } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import RoutineTaskDependencyGraphEditor from "@/components/core/RoutineTaskDependencyGraphEditor/RoutineTaskDependencyGraphEditor";
import RoutineTaskInspector from "@/components/inspectors/RoutineTaskInspector";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useModal } from "@/hooks/useModal";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { RoutineTaskDependencyGraphDraftProvider } from "@/providers/RoutineTaskDependencyGraphDraftProvider";
import { pageTitle } from "@/seo/pageTitle";

const RoutineTaskDependencyGraphEditorPage = () => {
  const routineId = useParams({
    from: "/app/routines/$routineId/dependency-graph-editor",
  }).routineId as UUID;
  const manager = useStationRoutine();
  const desktopSession = useDesktopSession();
  const {
    refreshRoutineTasksByRoutineId,
    refreshRoutineTaskDependenciesByRoutineId,
  } = useTransactionSynchronizer();
  const { t } = useTranslation();
  const modal = useModal();
  const { stations } = manager;
  const routineQuery = useGetMyRoutineById(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? "",
    { param: { routineId } }
  );
  const stationQuery = useGetMyStationById(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? ""
  );
  const routineTasksQuery = useGetMyRoutineTasksByRoutineId(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? "",
    { param: { routineId, areDeleted: false } }
  );
  useEffect(() => {
    const ownerPublicId = desktopSession.account?.publicId;
    if (!ownerPublicId || !desktopSession.client || desktopSession.offline)
      return;

    void refreshRoutineTasksByRoutineId(routineId).catch(error =>
      toast.error(tError(error, t))
    );
    void refreshRoutineTaskDependenciesByRoutineId(routineId).catch(error =>
      toast.error(tError(error, t))
    );
  }, [
    desktopSession.account?.publicId,
    desktopSession.client,
    desktopSession.offline,
    refreshRoutineTasksByRoutineId,
    refreshRoutineTaskDependenciesByRoutineId,
    routineId,
    t,
  ]);
  const dependenciesQuery = useGetRoutineTaskDependenciesByRoutineId(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? "",
    { param: { routineId } },
    { retry: false }
  );
  const updateGraph = useUpdateRoutineTaskGraphByRoutineId(
    desktopSession.client ?? defaultClient,
    desktopSession.account?.publicId ?? ""
  );
  const routineTitle = stations
    .flatMap(station => station.routines)
    .find(routine => routine.id === routineId)?.title;

  usePageTitle(pageTitle(routineTitle || "Dependency Graph"));

  return (
    <RoutineTaskDependencyGraphDraftProvider
      key={routineId}
      routineId={routineId}
      client={desktopSession.client ?? defaultClient}
      getClientRequestHeaders={getClientRequestHeaders}
      stationRoutineManager={manager}
      routineQuery={routineQuery}
      stationQuery={stationQuery}
      routineTasksQuery={routineTasksQuery}
      dependenciesQuery={dependenciesQuery}
      updateGraph={updateGraph}
      applyGraph={(request, graph) =>
        RoutineTaskGraphRepository.ApplyConfirmed(
          desktopSession.client ?? defaultClient,
          { request, graph }
        )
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
