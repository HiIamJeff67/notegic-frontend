import {
  useGetMyRoutineById,
  useUpdateMyRoutineById,
} from "@packages/api/hooks/routine.hook";
import { Button } from "@packages/components/shadcn/button";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@packages/components/shadcn/sheet";
import { Spinner } from "@packages/components/shadcn/spinner";
import { Switch } from "@packages/components/shadcn/switch";
import { Textarea } from "@packages/components/shadcn/textarea";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { routinePhaseTKeys } from "@packages/i18n/tKeys/routinePhase.tKey";
import { useEffect, useState } from "react";

type RoutineInspectorProps = {
  routineId: string;
  isOpen: boolean;
  onClose: () => void;
  getRoutine: Parameters<typeof useGetMyRoutineById>[0];
  updateRoutine: Parameters<typeof useUpdateMyRoutineById>[0];
};

export const RoutineInspector = ({
  routineId,
  isOpen,
  onClose,
  getRoutine,
  updateRoutine,
}: RoutineInspectorProps) => {
  const { t } = useTranslation();
  const routine = useGetMyRoutineById(
    getRoutine,
    isOpen ? { param: { routineId, isDeleted: false } } : undefined
  );
  const update = useUpdateMyRoutineById(updateRoutine);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [timeoutMinutes, setTimeoutMinutes] = useState(5);
  const [isActive, setIsActive] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const phase = routine.data?.data.phase ?? null;

  useEffect(() => {
    const data = routine.data?.data;
    if (!data) return;
    setTitle(data.title);
    setDescription(data.description);
    setTimeoutMinutes(Math.round(data.timeoutSeconds / 60));
    setIsActive(data.isActive);
    setIsPinned(data.isPinned);
  }, [routine.data]);

  const save = async () => {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) return;
    try {
      await update.mutateAsync({
        body: {
          routineId,
          values: {
            title: trimmedTitle,
            description: description.trim(),
            timeoutSeconds: timeoutMinutes * 60,
            isActive,
            isPinned,
          },
        },
      });
      toast.success(t("workspace.routine.updated"));
      onClose();
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={open => {
        if (!open && !update.isPending) onClose();
      }}
    >
      <SheetContent
        overlayClassName="z-[110]"
        className="inspector-surface z-[110] flex h-full w-full flex-col gap-0 bg-sidebar p-0 sm:max-w-md"
      >
        <div className="relative flex h-full min-h-0 w-full flex-col">
          <SheetHeader className="min-w-0 shrink-0 border-b border-border px-6 py-5 pr-12">
            <SheetTitle className="flex min-w-0 items-center gap-2">
              <span className="shrink-0">
                {t("workspace.inspector.editRoutineOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{title || t("workspace.trash.routine")}"
              </span>
            </SheetTitle>
            <SheetDescription>
              {t("workspace.inspector.routineDescription")}
            </SheetDescription>
          </SheetHeader>
          <form
            noValidate
            autoComplete="off"
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={event => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-inspector-title">
                  {t("workspace.fields.title")}
                </Label>
                <Input
                  id="routine-inspector-title"
                  value={title}
                  maxLength={128}
                  autoFocus
                  onChange={event => setTitle(event.currentTarget.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-inspector-description">
                  {t("workspace.fields.description")}
                </Label>
                <Textarea
                  id="routine-inspector-description"
                  value={description}
                  maxLength={1024}
                  className="max-h-72 min-h-48 resize-y overflow-y-auto"
                  onChange={event => setDescription(event.currentTarget.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-inspector-timeout-minutes">
                  {t("workspace.fields.executionTimeoutMinutes")}
                </Label>
                <Input
                  id="routine-inspector-timeout-minutes"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  value={timeoutMinutes}
                  onChange={event =>
                    setTimeoutMinutes(Number(event.currentTarget.value))
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>{t("workspace.table.phase")}</Label>
                <div className="rounded-sm border border-border bg-muted px-3 py-2 text-sm">
                  {phase
                    ? t(routinePhaseTKeys[phase])
                    : t("workspace.period.none")}
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-sm border border-border px-3 py-3">
                <Label htmlFor="routine-inspector-active">
                  {t("workspace.fields.active")}
                </Label>
                <Switch
                  id="routine-inspector-active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-sm border border-border px-3 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <Label htmlFor="routine-inspector-pinned">
                    {t("workspace.inspector.pinned")}
                  </Label>
                  <span className="text-xs text-muted-foreground">
                    {t("workspace.inspector.pinnedDescription")}
                  </span>
                </div>
                <Switch
                  id="routine-inspector-pinned"
                  checked={isPinned}
                  onCheckedChange={setIsPinned}
                />
              </div>
            </div>
            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border px-6 py-5 sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  update.isPending ||
                  routine.isLoading ||
                  title.trim().length === 0
                }
              >
                {update.isPending && <Spinner />}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="w-full"
                disabled={update.isPending}
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
            </SheetFooter>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
};
