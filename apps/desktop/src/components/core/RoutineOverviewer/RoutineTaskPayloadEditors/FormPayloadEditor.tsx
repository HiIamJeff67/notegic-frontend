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
          "z-[180] flex h-[calc(100dvh-2rem)] !w-[min(1120px,96vw)] !max-w-none flex-col gap-0 overflow-hidden rounded-sm bg-card p-0",
          contentWidthClassName
        )}
      >
        <DialogHeader className="shrink-0 border-b bg-secondary p-(--density-content-padding)">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_440px] grid-rows-[minmax(0,1fr)] gap-(--density-content-gap) overflow-hidden p-(--density-content-padding)">
          <div
            className={cn(
              "flex min-h-0 w-full max-w-[560px] flex-col gap-(--density-content-gap) overflow-y-auto px-1 pb-1 pr-3",
              formWidthClassName
            )}
          >
            {children}
          </div>

          <div className="flex min-h-0 flex-col gap-(--density-field-label-gap)">
            <div>
              <Label>{t("workspace.payloadEditor.payloadPreview")}</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("workspace.payloadEditor.generatedJson", {
                  purpose: `${t(routineTaskPurposeTKeys[purpose].action)} · ${t(routineTaskPurposeTKeys[purpose].target)}`,
                })}
              </p>
            </div>
            <Card className="min-h-0 flex-1 overflow-hidden rounded-sm bg-background py-0">
              <CardContent className="h-full overflow-auto p-(--density-content-gap)">
                <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                  {payloadPreview}
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t bg-secondary p-(--density-content-padding)">
          {error && <span className="text-destructive text-xs">{error}</span>}
          <Button type="button" variant="ghost" onClick={onClose}>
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
