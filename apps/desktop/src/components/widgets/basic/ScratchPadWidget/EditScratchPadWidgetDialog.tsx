import { DeferredSuspense } from "@packages/components/commons/DeferredSuspense/DeferredSuspense";
import { Dispatch, lazy, SetStateAction } from "react";
import { useTranslation } from "@packages/hooks/useTranslation";
import {
  EditWidgetDialog,
  EditWidgetDialogContentSkeleton,
} from "@/components/dialogs/WidgetDialog/EditWidgetDialog";
import { ScratchPadSetting } from "@/components/widgets/basic/ScratchPadWidget/setting/scratchPadSetting";

const EditScratchPadWidgetDialogContent = lazy(
  () =>
    import(
      "@/components/widgets/basic/ScratchPadWidget/EditScratchPadWidgetDialogContent"
    )
);

interface EditScratchPadWidgetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setting: ScratchPadSetting;
  setSetting: Dispatch<SetStateAction<ScratchPadSetting>>;
}

const EditScratchPadWidgetDialog = ({
  open,
  onOpenChange,
  setting,
  setSetting,
}: EditScratchPadWidgetDialogProps) => {
  const { t } = useTranslation();

  return (
    <EditWidgetDialog open={open} onOpenChange={onOpenChange}>
      <DeferredSuspense
        trigger={open}
        fallback={
          <EditWidgetDialogContentSkeleton
            title={t("workspace.widgets.editScratchPad")}
            count={1}
          />
        }
        fallbackDelayMs={100}
      >
        <EditScratchPadWidgetDialogContent
          setting={setting}
          setSetting={setSetting}
        />
      </DeferredSuspense>
    </EditWidgetDialog>
  );
};

export default EditScratchPadWidgetDialog;
