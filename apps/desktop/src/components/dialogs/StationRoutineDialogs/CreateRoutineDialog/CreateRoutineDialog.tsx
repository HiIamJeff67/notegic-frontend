import { NotegicError } from "@packages/api/exceptions/errors";
import {
  AllRoutinePeriods,
  RoutinePeriod,
} from "@packages/api/interfaces/enums";
import MonthlyDayPicker from "@packages/components/commons/MonthlyDayPicker/MonthlyDayPicker";
import { Button } from "@packages/components/shadcn/button";
import { Checkbox } from "@packages/components/shadcn/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@packages/components/shadcn/dialog";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { Spinner } from "@packages/components/shadcn/spinner";
import { Switch } from "@packages/components/shadcn/switch";
import { Textarea } from "@packages/components/shadcn/textarea";
import { tError } from "@packages/i18n/error";
import { routinePeriodTKeys } from "@packages/i18n/tKeys/routinePeriod.tKey";
import toast from "@packages/components/toast/toast";
import type { UUID } from "crypto";
import { useEffect, useState } from "react";
import DatePicker from "@packages/components/commons/DatePicker/DatePicker";
import TimePicker from "@packages/components/commons/TimePicker/TimePicker";
import WeekdayPicker from "@packages/components/commons/WeekdayPicker/WeekdayPicker";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { ModalProps } from "@/providers/ModalProvider";
import CreateRoutineDialogSkeleton from "@/components/dialogs/StationRoutineDialogs/CreateRoutineDialog/CreateRoutineDialogSkeleton";

interface CreateRoutineDialogProps extends ModalProps {
  stationId: UUID;
  stationName?: string;
  onCreated?: (routineId: UUID) => void | Promise<void>;
}

const CreateRoutineDialog = ({
  isOpen,
  onClose,
  stationId,
  stationName,
  onCreated,
}: CreateRoutineDialogProps) => {
  const { t } = useTranslation();
  const stationRoutineManager = useStationRoutine();

  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [timeoutMinutes, setTimeoutMinutes] = useState<number>(5);
  const [hasCustomSchedule, setHasCustomSchedule] = useState<boolean>(false);
  const [scheduledStartAt, setScheduledStartAt] = useState<Date | undefined>(
    undefined
  );
  const [scheduledEndAt, setScheduledEndAt] = useState<Date | undefined>(
    undefined
  );
  const [period, setPeriod] = useState<RoutinePeriod | null>(null);
  const [weekdayRange, setWeekdayRange] = useState<{
    start: number;
    end: number;
  }>({ start: 1, end: 1 });
  const [monthlyDayRange, setMonthlyDayRange] = useState<{
    start: number;
    end: number;
  }>({ start: 1, end: 1 });
  const [isPinned, setIsPinned] = useState<boolean>(false);
  const [isOpening, setIsOpening] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) return;

    setTitle("");
    setDescription("");
    setTimeoutMinutes(5);
    setHasCustomSchedule(false);
    setScheduledStartAt(undefined);
    setScheduledEndAt(undefined);
    setPeriod(null);
    setWeekdayRange({ start: 1, end: 1 });
    setMonthlyDayRange({ start: 1, end: 1 });
    setIsPinned(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    setIsOpening(true);

    const frame = window.requestAnimationFrame(() => setIsOpening(false));

    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={open => {
        if (!open && !stationRoutineManager.isCreatingRoutine) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-visible rounded-sm sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("workspace.routine.createTitle")}</DialogTitle>
          <DialogDescription>
            {stationName
              ? t("workspace.routine.createDescriptionForStation", {
                  station: stationName,
                })
              : t("workspace.routine.createDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          autoComplete="off"
          className="flex flex-col gap-4"
          onSubmit={async event => {
            event.preventDefault();

            try {
              let nextScheduledStartAt = scheduledStartAt;
              let nextScheduledEndAt = scheduledEndAt;

              if (period === RoutinePeriod.Weekly) {
                const now = new Date();
                const currentWeekday = now.getDay() || 7;
                const daysUntilStart =
                  (weekdayRange.start - currentWeekday + 7) % 7;
                nextScheduledStartAt = new Date(
                  now.getFullYear(),
                  now.getMonth(),
                  now.getDate() + daysUntilStart
                );
                nextScheduledStartAt.setHours(0, 0, 0, 0);

                if (nextScheduledStartAt <= now) {
                  nextScheduledStartAt.setDate(
                    nextScheduledStartAt.getDate() + 7
                  );
                }

                nextScheduledEndAt = new Date(nextScheduledStartAt);
                nextScheduledEndAt.setDate(
                  nextScheduledEndAt.getDate() +
                    weekdayRange.end -
                    weekdayRange.start
                );
                nextScheduledEndAt.setHours(23, 59, 0, 0);
              }

              if (period === RoutinePeriod.Monthly) {
                nextScheduledStartAt = new Date(2026, 0, monthlyDayRange.start);
                nextScheduledStartAt.setHours(0, 0, 0, 0);
                nextScheduledEndAt = new Date(2026, 0, monthlyDayRange.end);
                nextScheduledEndAt.setHours(23, 59, 0, 0);
              }

              if (
                period === RoutinePeriod.Daily &&
                scheduledStartAt &&
                scheduledEndAt
              ) {
                const today = new Date();
                nextScheduledStartAt = new Date(
                  today.getFullYear(),
                  today.getMonth(),
                  today.getDate(),
                  scheduledStartAt.getHours(),
                  scheduledStartAt.getMinutes(),
                  0,
                  0
                );
                nextScheduledEndAt = new Date(
                  today.getFullYear(),
                  today.getMonth(),
                  today.getDate(),
                  scheduledEndAt.getHours(),
                  scheduledEndAt.getMinutes(),
                  0,
                  0
                );
              }

              if (!Number.isInteger(timeoutMinutes))
                throw new NotegicError("InvalidTimeout").setPresentation(
                  "validation.timeout"
                );

              const routineNode = await stationRoutineManager.createRoutine(
                stationId,
                {
                  title,
                  description,
                  hasCustomSchedule,
                  timeoutSeconds: timeoutMinutes * 60,
                  isPinned,
                  ...((hasCustomSchedule ||
                    period === RoutinePeriod.Weekly ||
                    period === RoutinePeriod.Monthly) &&
                  nextScheduledStartAt &&
                  nextScheduledEndAt
                    ? {
                        scheduledStartAt: nextScheduledStartAt,
                        scheduledEndAt: nextScheduledEndAt,
                        timezone:
                          Intl.DateTimeFormat().resolvedOptions().timeZone,
                      }
                    : {}),
                  period,
                }
              );
              await onCreated?.(routineNode.id);
              toast.success(
                t("workspace.notifications.created", { name: title.trim() })
              );
              onClose();
            } catch (error) {
              toast.error(tError(error, t));
            }
          }}
        >
          {isOpening ? (
            <CreateRoutineDialogSkeleton />
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-title">
                  {t("workspace.fields.title")}
                </Label>
                <Input
                  id="routine-title"
                  value={title}
                  autoComplete="off"
                  maxLength={128}
                  autoFocus
                  onChange={event => setTitle(event.currentTarget.value)}
                  placeholder={t("workspace.routine.titlePlaceholder")}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-description">
                  {t("workspace.fields.description")}
                </Label>
                <Textarea
                  id="routine-description"
                  value={description}
                  maxLength={1024}
                  onChange={event => setDescription(event.currentTarget.value)}
                  className="min-h-24 resize-none"
                  placeholder={t("workspace.routine.descriptionPlaceholder")}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="routine-timeout-minutes">
                  {t("workspace.fields.executionTimeoutMinutes")}
                </Label>
                <Input
                  id="routine-timeout-minutes"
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

              <div className="flex items-center justify-between border-y py-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="routine-custom-schedule">
                    {t("workspace.fields.customSchedule")}
                  </Label>
                  <span className="text-muted-foreground text-xs">
                    {t("workspace.fields.customScheduleDescription")}
                  </span>
                </div>
                <Switch
                  id="routine-custom-schedule"
                  checked={
                    hasCustomSchedule ||
                    period === RoutinePeriod.Weekly ||
                    period === RoutinePeriod.Monthly
                  }
                  disabled={
                    period === RoutinePeriod.Weekly ||
                    period === RoutinePeriod.Monthly
                  }
                  onCheckedChange={setHasCustomSchedule}
                />
              </div>

              {(hasCustomSchedule ||
                period === RoutinePeriod.Weekly ||
                period === RoutinePeriod.Monthly) && (
                <>
                  {period === RoutinePeriod.Weekly ? (
                    <div className="flex flex-col gap-2">
                      <Label>{t("workspace.fields.weekdays")}</Label>
                      <WeekdayPicker
                        value={weekdayRange}
                        onValueChange={setWeekdayRange}
                      />
                    </div>
                  ) : period === RoutinePeriod.Monthly ? (
                    <div className="flex flex-col gap-2">
                      <Label>{t("workspace.fields.monthDays")}</Label>
                      <MonthlyDayPicker
                        value={monthlyDayRange}
                        onValueChange={setMonthlyDayRange}
                      />
                      <span className="text-xs text-muted-foreground">
                        {t("workspace.fields.monthDaysDescription")}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4 sm:flex-row">
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <Label>{t("workspace.fields.starts")}</Label>
                        {period === RoutinePeriod.Daily ? (
                          <TimePicker
                            value={scheduledStartAt}
                            onValueChange={setScheduledStartAt}
                            placeholder={t("workspace.fields.selectStartTime")}
                            className="bg-card/45 hover:bg-card/60"
                            contentClassName="bg-card"
                          />
                        ) : (
                          <DatePicker
                            value={scheduledStartAt}
                            onValueChange={setScheduledStartAt}
                            placeholder={t(
                              "workspace.fields.selectStartDateTime"
                            )}
                            className="bg-card/45 hover:bg-card/60"
                            contentClassName="bg-card"
                          />
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <Label>{t("workspace.fields.ends")}</Label>
                        {period === RoutinePeriod.Daily ? (
                          <TimePicker
                            value={scheduledEndAt}
                            onValueChange={setScheduledEndAt}
                            placeholder={t("workspace.fields.selectEndTime")}
                            className="bg-card/45 hover:bg-card/60"
                            contentClassName="bg-card"
                          />
                        ) : (
                          <DatePicker
                            value={scheduledEndAt}
                            onValueChange={setScheduledEndAt}
                            disabled={
                              scheduledStartAt
                                ? { before: scheduledStartAt }
                                : undefined
                            }
                            placeholder={t(
                              "workspace.fields.selectEndDateTime"
                            )}
                            className="bg-card/45 hover:bg-card/60"
                            contentClassName="bg-card"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-col gap-4 sm:flex-row sm:items-stretch">
                <div className="flex w-full flex-col gap-2 sm:w-56 sm:shrink-0">
                  <Label>{t("workspace.fields.repeat")}</Label>
                  <Select
                    value={period ?? "none"}
                    onValueChange={value => {
                      const nextPeriod =
                        value === "none" ? null : (value as RoutinePeriod);
                      setPeriod(nextPeriod);

                      if (
                        nextPeriod === RoutinePeriod.Weekly ||
                        nextPeriod === RoutinePeriod.Monthly
                      ) {
                        setHasCustomSchedule(true);
                      }
                    }}
                  >
                    <SelectTrigger className="w-full rounded-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[160]">
                      <SelectItem value="none">
                        {t("workspace.fields.noRepeat")}
                      </SelectItem>
                      {AllRoutinePeriods.map(routinePeriod => (
                        <SelectItem key={routinePeriod} value={routinePeriod}>
                          {t(routinePeriodTKeys[routinePeriod])}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <label
                  htmlFor="routine-pinned"
                  className="flex cursor-pointer items-center gap-2 self-end pb-2 text-sm"
                >
                  <Checkbox
                    id="routine-pinned"
                    checked={isPinned}
                    onCheckedChange={checked => setIsPinned(checked === true)}
                  />
                  <span>{t("workspace.routine.pin")}</span>
                </label>
              </div>
            </>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="destructive"
              disabled={stationRoutineManager.isCreatingRoutine}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="default"
              disabled={stationRoutineManager.isCreatingRoutine}
            >
              {stationRoutineManager.isCreatingRoutine && <Spinner />}
              {t("common.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CreateRoutineDialog;
