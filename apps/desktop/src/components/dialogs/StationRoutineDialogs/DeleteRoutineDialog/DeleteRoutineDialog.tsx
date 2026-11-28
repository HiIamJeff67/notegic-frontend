import { Button } from "@packages/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import { Spinner } from "@packages/components/shadcn/spinner";
import { tError } from "@packages/i18n/error";
import toast from "@packages/components/toast/toast";
import type { UUID } from "crypto";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { ModalProps } from "@/providers/ModalProvider";

interface DeleteRoutineDialogProps extends ModalProps {
  routineId: UUID;
  routineTitle: string;
  onDeleted?: () => void | Promise<void>;
}

const DeleteRoutineDialog = ({
  isOpen,
  onClose,
  routineId,
  routineTitle,
  onDeleted,
}: DeleteRoutineDialogProps) => {
  const { t } = useTranslation();
  const stationRoutineManager = useStationRoutine();

  const deleteRoutine = async () => {
    try {
      await stationRoutineManager.deleteRoutine(routineId);
      await onDeleted?.();
      toast.success(
        t("workspace.notifications.deleted", { name: routineTitle })
      );
      onClose();
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={open => {
        if (!open && !stationRoutineManager.isDeletingRoutine) onClose();
      }}
    >
      <DialogContent className="w-4/5">
        <DialogHeader className="w-full">
          <DialogTitle>{t("workspace.routine.deleteTitle")}</DialogTitle>
        </DialogHeader>
        <DialogDescription>
          {t("workspace.routine.deleteDescription", { title: routineTitle })}
        </DialogDescription>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={stationRoutineManager.isDeletingRoutine}
            onClick={onClose}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={stationRoutineManager.isDeletingRoutine}
            onClick={deleteRoutine}
          >
            {stationRoutineManager.isDeletingRoutine && <Spinner />}
            {t("common.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DeleteRoutineDialog;
