import { useGetMyRoutineById } from "@packages/api/hooks/routine.hook";
import { RoutinePeriod, RoutinePhase } from "@packages/api/interfaces/enums";
import { defaultClient } from "@packages/api/local/client";
import ContainableSelect from "@packages/components/commons/ContainableSelect/ContainableSelect";
import DatePicker from "@packages/components/commons/DatePicker/DatePicker";
import MonthlyDayPicker from "@packages/components/commons/MonthlyDayPicker/MonthlyDayPicker";
import TimePicker from "@packages/components/commons/TimePicker/TimePicker";
import TimezoneSelector, {
  SupportedTimezones,
} from "@packages/components/commons/TimezoneSelector/TimezoneSelector";
import WeekdayPicker from "@packages/components/commons/WeekdayPicker/WeekdayPicker";
import InspectorLoadingCover from "@packages/components/inspectors/InspectorLoadingCover";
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
import { routinePeriodTKeys } from "@packages/i18n/tKeys/routinePeriod.tKey";
import { routinePhaseTKeys } from "@packages/i18n/tKeys/routinePhase.tKey";
import type { RoutineNode } from "@packages/types/routineNode.type";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";
import type { UUID } from "crypto";
import { useEffect, useState } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useSession } from "@/hooks/useSession";
import { useStationRoutine } from "@/hooks/useStationRoutine";

interface RoutineInspectorProps {
  routineId: UUID;
  isOpen: boolean;
  onClose: () => void;
}

const RoutineInspector = ({
  routineId,
  isOpen,
  onClose,
}: RoutineInspectorProps) => {
  const { t } = useTranslation();
  const stationRoutineManager = useStationRoutine();
  const session = useSession();
  const getRoutineQuerier = useGetMyRoutineById(
    session.client ?? defaultClient,
    session.account?.publicId ?? "",
    { param: { routineId } }
  );

  const [isLoadingRoutineDetail, setIsLoadingRoutineDetail] = useState(false);
  const [values, setValues] = useState<{
    title: string;
    description: string;
    timeoutMinutes: number;
    phase: RoutinePhase | null;
    isActive: boolean;
    hasCustomSchedule: boolean;
    isPinned: boolean;
    scheduledStartAt: Date;
    scheduledEndAt: Date;
    period: RoutinePeriod | null;
    timezone: string;
  }>({
    title: "",
    description: "",
    timeoutMinutes: 5,
    phase: null,
    isActive: false,
    hasCustomSchedule: false,
    isPinned: false,
    scheduledStartAt: new Date(),
    scheduledEndAt: new Date(),
    period: null,
    timezone: "",
  });
  const [weekdayRange, setWeekdayRange] = useState<{
    start: number;
    end: number;
  }>({ start: 1, end: 1 });
  const [monthlyDayRange, setMonthlyDayRange] = useState<{
    start: number;
    end: number;
  }>({ start: 1, end: 1 });
  const hasInvalidSchedule =
    (values.hasCustomSchedule || values.period !== null) &&
    values.period !== RoutinePeriod.Weekly &&
    values.period !== RoutinePeriod.Monthly &&
    (values.period === RoutinePeriod.Daily
      ? values.scheduledEndAt.getHours() * 60 +
          values.scheduledEndAt.getMinutes() <=
        values.scheduledStartAt.getHours() * 60 +
          values.scheduledStartAt.getMinutes()
      : values.scheduledEndAt <= values.scheduledStartAt);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const scheduledStartAt = new Date();
    const scheduledEndAt = new Date(
      scheduledStartAt.getTime() + 60 * 60 * 1000
    );
    setValues({
      title: "",
      description: "",
      timeoutMinutes: 5,
      phase: null,
      isActive: false,
      hasCustomSchedule: false,
      isPinned: false,
      scheduledStartAt,
      scheduledEndAt,
      period: null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    setWeekdayRange({ start: 1, end: 1 });
    setMonthlyDayRange({ start: 1, end: 1 });

    setIsLoadingRoutineDetail(true);

    getRoutineQuerier
      .fetch({
        header: getClientRequestHeaders(navigator.userAgent),
        param: {
          routineId,
        },
      })
      .then(response => {
        if (cancelled || response.success === false || !response.data) return;

        const routineTasks = response.data.taskIds
          .map(taskId =>
            stationRoutineManager.getRoutineTaskById(taskId as UUID)
          )
          .filter(
            (routineTask): routineTask is RoutineTaskNode =>
              routineTask !== undefined
          );

        const routineNode: RoutineNode = {
          id: response.data.id as UUID,
          stationId: response.data.stationId as UUID,
          title: response.data.title,
          description: response.data.description,
          phase: response.data.phase,
          isActive: response.data.isActive,
          hasCustomSchedule: response.data.hasCustomSchedule,
          definitionVersion: response.data.definitionVersion,
          isPinned: response.data.isPinned,
          scheduledStartAt: response.data.scheduledStartAt,
          scheduledEndAt: response.data.scheduledEndAt,
          period: response.data.period,
          timezone: response.data.timezone,
          deletedAt: response.data.deletedAt,
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
          isOpen: false,
          isExpanded: true,
          routineTagIds: response.data.tagIds as UUID[],
          routineTaskIds: response.data.taskIds as UUID[],
          itemIds: response.data.itemIds as UUID[],
          routineTasks,
        };
        stationRoutineManager.upsertRoutineNode(routineNode);

        if (response.data.period === RoutinePeriod.Weekly) {
          const startWeekday = response.data.scheduledStartAt.getDay() || 7;
          const endWeekday = response.data.scheduledEndAt.getDay() || 7;
          setWeekdayRange({
            start: Math.min(startWeekday, endWeekday),
            end: Math.max(startWeekday, endWeekday),
          });
        }

        if (response.data.period === RoutinePeriod.Monthly) {
          const startDay = Math.min(
            28,
            Math.max(1, response.data.scheduledStartAt.getDate())
          );
          const endDay = Math.min(
            28,
            Math.max(1, response.data.scheduledEndAt.getDate())
          );
          setMonthlyDayRange({
            start: Math.min(startDay, endDay),
            end: Math.max(startDay, endDay),
          });
        }

        setValues({
          title: response.data.title,
          description: response.data.description,
          timeoutMinutes: (response.data.timeoutSeconds ?? 300) / 60,
          phase: response.data.phase,
          isActive: response.data.isActive,
          hasCustomSchedule: response.data.hasCustomSchedule,
          isPinned: response.data.isPinned,
          scheduledStartAt: response.data.scheduledStartAt,
          scheduledEndAt: response.data.scheduledEndAt,
          period: response.data.period,
          timezone: response.data.timezone,
        });
      })
      .catch(error => {
        if (!cancelled) toast.error(tError(error, t));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRoutineDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, routineId]);

  const updateRoutine = async () => {
    const title = values.title.trim();

    if (title.length === 0) return;

    const weekStartAt = new Date(2026, 0, 4 + weekdayRange.start);
    weekStartAt.setHours(0, 0, 0, 0);
    const weekEndAt = new Date(2026, 0, 4 + weekdayRange.end);
    weekEndAt.setHours(23, 59, 0, 0);
    const monthStartAt = new Date(2026, 0, monthlyDayRange.start);
    monthStartAt.setHours(0, 0, 0, 0);
    const monthEndAt = new Date(2026, 0, monthlyDayRange.end);
    monthEndAt.setHours(23, 59, 0, 0);
    const today = new Date();
    const dailyStartAt = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      values.scheduledStartAt.getHours(),
      values.scheduledStartAt.getMinutes(),
      0,
      0
    );
    const dailyEndAt = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      values.scheduledEndAt.getHours(),
      values.scheduledEndAt.getMinutes(),
      0,
      0
    );
    const scheduledStartAt =
      values.period === RoutinePeriod.Weekly
        ? weekStartAt
        : values.period === RoutinePeriod.Monthly
          ? monthStartAt
          : values.period === RoutinePeriod.Daily
            ? dailyStartAt
            : values.scheduledStartAt;
    const scheduledEndAt =
      values.period === RoutinePeriod.Weekly
        ? weekEndAt
        : values.period === RoutinePeriod.Monthly
          ? monthEndAt
          : values.period === RoutinePeriod.Daily
            ? dailyEndAt
            : values.scheduledEndAt;

    if (hasInvalidSchedule) {
      toast.error(t("workspace.validation.invalidSchedule"));

      return;
    }

    if (
      !Number.isInteger(values.timeoutMinutes) ||
      values.timeoutMinutes < 1 ||
      values.timeoutMinutes > 60
    ) {
      toast.error(t("validation.timeout"));

      return;
    }

    if (!SupportedTimezones.includes(values.timezone)) {
      toast.error(t("workspace.validation.unsupportedTimezone"));

      return;
    }

    try {
      await stationRoutineManager.updateRoutine(
        routineId,
        {
          title,
          description: values.description.trim(),
          timeoutSeconds: values.timeoutMinutes * 60,
          isActive: values.isActive,
          hasCustomSchedule: values.hasCustomSchedule,
          isPinned: values.isPinned,
          ...(values.hasCustomSchedule || values.period !== null
            ? { scheduledStartAt, scheduledEndAt }
            : {}),
          ...(values.period === null ? {} : { period: values.period }),
          timezone: values.timezone.trim(),
        },
        {
          period: values.period === null,
        }
      );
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
        if (!open && !stationRoutineManager.isUpdatingRoutine) onClose();
      }}
    >
      <SheetContent
        overlayClassName="z-[110]"
        className="inspector-surface z-[110] flex h-full w-full flex-col gap-0 bg-sidebar p-0 sm:max-w-md"
      >
        <div className="relative flex h-full min-h-0 w-full flex-col">
          <SheetHeader className="min-w-0 shrink-0 border-b border-border p-(--density-content-padding) pr-12">
            <SheetTitle className="flex min-w-0 items-center gap-2">
              <span className="shrink-0">
                {t("workspace.inspector.editRoutineOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{values.title || t("workspace.trash.routine")}"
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
            onSubmit={async event => {
              event.preventDefault();
              await updateRoutine();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-(--density-content-gap) overflow-y-auto p-(--density-content-padding)">
              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="routine-inspector-title">
                  {t("workspace.fields.title")}
                </Label>
                <Input
                  id="routine-inspector-title"
                  value={values.title}
                  autoComplete="off"
                  maxLength={128}
                  autoFocus
                  onChange={event => {
                    const title = event.currentTarget.value;

                    setValues(current => ({
                      ...current,
                      title,
                    }));
                  }}
                />
              </div>

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="routine-inspector-description">
                  {t("workspace.fields.description")}
                </Label>
                <Textarea
                  id="routine-inspector-description"
                  value={values.description}
                  maxLength={1024}
                  className="min-h-48 max-h-72 resize-y overflow-y-auto"
                  onChange={event => {
                    const description = event.currentTarget.value;

                    setValues(current => ({
                      ...current,
                      description,
                    }));
                  }}
                />
              </div>

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="routine-inspector-timeout-minutes">
                  {t("workspace.fields.executionTimeoutMinutes")}
                </Label>
                <Input
                  id="routine-inspector-timeout-minutes"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  value={values.timeoutMinutes}
                  onChange={event => {
                    const value = event.currentTarget.value;

                    setValues(current => ({
                      ...current,
                      timeoutMinutes: Number(value),
                    }));
                  }}
                />
              </div>

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label>{t("workspace.table.phase")}</Label>
                <div className="flex min-h-(--density-control-height) items-center rounded-sm border border-border bg-muted px-(--density-control-padding-x) text-sm">
                  {values.phase
                    ? t(routinePhaseTKeys[values.phase])
                    : t("workspace.period.none")}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-sm border border-border p-(--density-control-padding-x)">
                <Label htmlFor="routine-inspector-active">
                  {t("workspace.fields.active")}
                </Label>
                <Switch
                  id="routine-inspector-active"
                  checked={values.isActive}
                  onCheckedChange={isActive =>
                    setValues(current => ({ ...current, isActive }))
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-sm border border-border p-(--density-control-padding-x)">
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
                  checked={values.isPinned}
                  onCheckedChange={isPinned =>
                    setValues(current => ({ ...current, isPinned }))
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-sm border border-border p-(--density-control-padding-x)">
                <div className="flex min-w-0 flex-col gap-1">
                  <Label htmlFor="routine-inspector-custom-schedule">
                    {t("workspace.fields.customSchedule")}
                  </Label>
                  <span className="text-xs text-muted-foreground">
                    {values.hasCustomSchedule || values.period !== null
                      ? t("workspace.fields.customScheduleDescription")
                      : t("workspace.fields.startOnActivation")}
                  </span>
                </div>
                <Switch
                  id="routine-inspector-custom-schedule"
                  checked={values.hasCustomSchedule || values.period !== null}
                  disabled={values.period !== null}
                  onCheckedChange={hasCustomSchedule =>
                    setValues(current => ({ ...current, hasCustomSchedule }))
                  }
                />
              </div>

              {(values.hasCustomSchedule || values.period !== null) && (
                <div className="flex flex-col gap-(--density-field-label-gap)">
                  {values.period === RoutinePeriod.Weekly ? (
                    <>
                      <Label>{t("workspace.fields.weekdays")}</Label>
                      <WeekdayPicker
                        value={weekdayRange}
                        onValueChange={setWeekdayRange}
                      />
                    </>
                  ) : values.period === RoutinePeriod.Monthly ? (
                    <>
                      <Label>{t("workspace.fields.monthDays")}</Label>
                      <MonthlyDayPicker
                        value={monthlyDayRange}
                        onValueChange={setMonthlyDayRange}
                      />
                      <span className="text-xs text-muted-foreground">
                        {t("workspace.fields.monthDaysDescription")}
                      </span>
                    </>
                  ) : (
                    <>
                      <Label>{t("workspace.inspector.start")}</Label>
                      {values.period === RoutinePeriod.Daily ? (
                        <TimePicker
                          value={values.scheduledStartAt}
                          onValueChange={scheduledStartAt => {
                            if (!scheduledStartAt) return;

                            setValues(current => ({
                              ...current,
                              scheduledStartAt,
                            }));
                          }}
                          placeholder={t("workspace.fields.selectStartTime")}
                        />
                      ) : (
                        <DatePicker
                          value={values.scheduledStartAt}
                          onValueChange={scheduledStartAt => {
                            if (!scheduledStartAt) return;

                            setValues(current => ({
                              ...current,
                              scheduledStartAt,
                            }));
                          }}
                          placeholder={t(
                            "workspace.fields.selectStartDateTime"
                          )}
                        />
                      )}

                      <Label>{t("workspace.inspector.end")}</Label>
                      {values.period === RoutinePeriod.Daily ? (
                        <TimePicker
                          value={values.scheduledEndAt}
                          onValueChange={scheduledEndAt => {
                            if (!scheduledEndAt) return;

                            setValues(current => ({
                              ...current,
                              scheduledEndAt,
                            }));
                          }}
                          isInvalid={hasInvalidSchedule}
                          placeholder={t("workspace.fields.selectEndTime")}
                        />
                      ) : (
                        <DatePicker
                          value={values.scheduledEndAt}
                          onValueChange={scheduledEndAt => {
                            if (!scheduledEndAt) return;

                            setValues(current => ({
                              ...current,
                              scheduledEndAt,
                            }));
                          }}
                          disabled={{ before: values.scheduledStartAt }}
                          isInvalid={hasInvalidSchedule}
                          placeholder={t("workspace.fields.selectEndDateTime")}
                        />
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label>{t("workspace.fields.repeat")}</Label>
                <ContainableSelect
                  value={values.period ?? "None"}
                  onValueChange={period =>
                    setValues(current => ({
                      ...current,
                      period:
                        period === "None" ? null : (period as RoutinePeriod),
                    }))
                  }
                  options={[
                    {
                      value: "None",
                      label: t(routinePeriodTKeys.none),
                    },
                    {
                      value: RoutinePeriod.Daily,
                      label: t(routinePeriodTKeys[RoutinePeriod.Daily]),
                    },
                    {
                      value: RoutinePeriod.Weekly,
                      label: t(routinePeriodTKeys[RoutinePeriod.Weekly]),
                    },
                    {
                      value: RoutinePeriod.Monthly,
                      label: t(routinePeriodTKeys[RoutinePeriod.Monthly]),
                    },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label>{t("workspace.inspector.timezone")}</Label>
                <TimezoneSelector
                  value={values.timezone}
                  onValueChange={timezone =>
                    setValues(current => ({
                      ...current,
                      timezone,
                    }))
                  }
                />
              </div>
            </div>

            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border p-(--density-content-padding) sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  stationRoutineManager.isUpdatingRoutine ||
                  isLoadingRoutineDetail ||
                  values.title.trim().length === 0 ||
                  hasInvalidSchedule ||
                  !SupportedTimezones.includes(values.timezone)
                }
              >
                {stationRoutineManager.isUpdatingRoutine && <Spinner />}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={stationRoutineManager.isUpdatingRoutine}
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
            </SheetFooter>
          </form>
          <InspectorLoadingCover
            label={t("common.loading")}
            show={isLoadingRoutineDetail}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default RoutineInspector;
