import { lazy } from "react";
import Inspector, {
  type RoutineTaskInspectorProps,
} from "@packages/components/inspectors/RoutineTaskInspector";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useGetMyRoutineById } from "@/api/hooks/routine.hook";
import {
  useGetMyRoutineTaskById,
  useUpdateMyRoutineTaskById,
} from "@/api/hooks/routineTask.hook";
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
  const task = useGetMyRoutineTaskById(
    (props.isPersisted ?? true) && props.isOpen
      ? {
          header: getClientRequestHeaders(navigator.userAgent),
          param: { routineTaskId: props.routineTaskId },
        }
      : undefined,
    { staleTime: 0, refetchOnWindowFocus: true }
  );
  const routine = useGetMyRoutineById();
  const update = useUpdateMyRoutineTaskById();

  return (
    <Inspector
      {...props}
      getClientRequestHeaders={getClientRequestHeaders}
      getRoutineTaskQuerier={task}
      getRoutineQuerier={routine}
      updateNode={update}
      stationRoutineManager={manager}
      refreshQuota={user.fetchUserQuota}
      PayloadEditor={PayloadEditor}
    />
  );
}
