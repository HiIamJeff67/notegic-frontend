import { RoutineTaskPurpose } from "@packages/api/interfaces/enums";
import type { UUID } from "crypto";
import { lazy } from "react";
import Dialog, {
  type CreateRoutineTaskDialogProps,
} from "@packages/components/dialogs/CreateRoutineTaskDialog/CreateRoutineTaskDialog";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useUser } from "@/hooks/useUser";
const PayloadEditor = lazy(
  () =>
    import(
      "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/RoutineTaskPayloadEditor"
    )
);

type Props = Omit<
  CreateRoutineTaskDialogProps,
  | "PayloadEditor"
  | "isCreatingRoutineTask"
  | "createRoutineTask"
  | "refreshQuota"
>;

export default function CreateRoutineTaskDialog(props: Props) {
  const manager = useStationRoutine();
  const user = useUser();

  return (
    <Dialog
      {...props}
      PayloadEditor={PayloadEditor}
      isCreatingRoutineTask={manager.isCreatingRoutineTask}
      refreshQuota={user.fetchUserQuota}
      createRoutineTask={async body =>
        (
          await manager.createRoutineTask(
            body.routineId as UUID,
            body.title,
            body.purpose ?? RoutineTaskPurpose.CreateBlockPack,
            body.payload,
            body.priority,
            body.maxAttempts,
            body.expectedDefinitionVersion
          )
        ).id
      }
    />
  );
}
