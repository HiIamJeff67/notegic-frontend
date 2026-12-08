import { useGetMyRoutineById } from "@packages/api/hooks/routine.hook";
import {
  useGetMyRoutineTaskById,
  useUpdateMyRoutineTaskById,
} from "@packages/api/hooks/routineTask.hook";
import { defaultClient } from "@packages/api/local/client";
import Inspector, {
  type RoutineTaskInspectorProps,
} from "@packages/components/inspectors/RoutineTaskInspector";
import { lazy } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useUser } from "@/hooks/useUser";

const PayloadEditor = lazy(
  () =>
    import(
      "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/RoutineTaskPayloadEditor"
    )
);

type Props = Omit<
  RoutineTaskInspectorProps,
  | "getClientRequestHeaders"
  | "getRoutineTaskQuerier"
  | "getRoutineQuerier"
  | "updateNode"
  | "stationRoutineManager"
  | "refreshQuota"
  | "PayloadEditor"
>;

export default function RoutineTaskInspector(props: Props) {
  const manager = useStationRoutine();
  const user = useUser();
  const desktopSession = useDesktopSession();
  const client = desktopSession.client ?? defaultClient;
  const ownerPublicId = desktopSession.account?.publicId ?? "";
  const task = useGetMyRoutineTaskById(
    client,
    ownerPublicId,
    (props.isPersisted ?? true) && props.isOpen
      ? { param: { routineTaskId: props.routineTaskId } }
      : undefined
  );
  const taskQuerier = {
    data: task.data ?? undefined,
    error: task.error,
    fetch: task.fetch,
  };
  const routine = useGetMyRoutineById(client, ownerPublicId, undefined);
  const update = useUpdateMyRoutineTaskById(client, ownerPublicId);

  return (
    <Inspector
      {...props}
      getClientRequestHeaders={getClientRequestHeaders}
      getRoutineTaskQuerier={taskQuerier}
      getRoutineQuerier={routine}
      updateNode={update}
      stationRoutineManager={manager}
      refreshQuota={user.fetchUserQuota}
      PayloadEditor={PayloadEditor}
    />
  );
}
