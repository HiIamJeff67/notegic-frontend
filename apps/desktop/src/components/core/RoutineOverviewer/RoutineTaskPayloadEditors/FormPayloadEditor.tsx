import { RoutineTaskPurpose } from "@packages/api/interfaces/enums";
import { Button } from "@packages/components/shadcn/button";
import { Card, CardContent } from "@packages/components/shadcn/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import { Label } from "@packages/components/shadcn/label";
import { routineTaskPurposeTKeys } from "@packages/i18n/tKeys/routineTaskPurpose.tKey";
import { cn } from "@packages/lib/classname/cn";
import type { ReactNode } from "react";
import { useTranslation } from "@packages/hooks/useTranslation";

interface FormPayloadEditorProps {
  isOpen: boolean;
  purpose: RoutineTaskPurpose;
  title: string;
  description: string;
  payloadPreview: string;
  error?: string;
  contentWidthClassName?: string;
  formWidthClassName?: string;
  children: ReactNode;
  onClose: () => void;
  onConfirm: (payload: string) => void;
}

const FormPayloadEditor = ({
  isOpen,
  purpose,
  title,
  description,
  payloadPreview,
  error,
  contentWidthClassName,
  formWidthClassName,
  children,
  onClose,
  onConfirm,
}: FormPayloadEditorProps) => {
  const { t } = useTranslation();

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent
        className={cn(
          "z-[180] max-h-[92vh] !w-[min(1120px,96vw)] !max-w-none overflow-hidden rounded-sm bg-card p-0",
          contentWidthClassName
        )}
      >
        <DialogHeader className="border-b bg-secondary px-6 py-5">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_440px] gap-3 overflow-hidden px-6 py-5">
          <div
            className={cn(
              "flex max-h-[68vh] min-h-0 w-full max-w-[560px] flex-col gap-5 overflow-y-auto px-1 pb-1 pr-3",
              formWidthClassName
            )}
          >
            {children}
          </div>

          <div className="flex max-h-[68vh] min-h-0 flex-col gap-2">
            <div>
              <Label>{t("workspace.payloadEditor.payloadPreview")}</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("workspace.payloadEditor.generatedJson", {
                  purpose: `${t(routineTaskPurposeTKeys[purpose].action)} · ${t(routineTaskPurposeTKeys[purpose].target)}`,
                })}
              </p>
            </div>
            <Card className="min-h-0 flex-1 overflow-hidden rounded-sm bg-background py-0">
              <CardContent className="h-full overflow-auto p-4">
                <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                  {payloadPreview}
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>

        <DialogFooter className="border-t bg-secondary px-6 py-4">
          {error && <span className="text-destructive text-xs">{error}</span>}
          <Button type="button" variant="destructive" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              JSON.parse(payloadPreview);
              onConfirm(JSON.stringify(JSON.parse(payloadPreview), null, 2));
              onClose();
            }}
          >
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default FormPayloadEditor;
