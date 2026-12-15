import {
  RoutineRecordStatus,
  RoutineTaskPurpose,
  RoutineTaskRecordStatus,
  SearchRoutineRecordSortBy,
  SearchRoutineTaskRecordSortBy,
  SearchSortOrder,
} from "@packages/api/graphql/generated/graphql";
import type {
  RoutineRecordStatus as RecordStatus,
  RoutineTaskPurpose as TaskPurpose,
  RoutineTaskRecordStatus as TaskStatus,
} from "@packages/api/interfaces/enums";
import { Button } from "@packages/components/shadcn/button";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@packages/components/shadcn/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { routineRecordStatusTKeys } from "@packages/i18n/tKeys/routineRecordStatus.tKey";
import { routineTaskPurposeTKeys } from "@packages/i18n/tKeys/routineTaskPurpose.tKey";
import { routineTaskRecordStatusTKeys } from "@packages/i18n/tKeys/routineTaskRecordStatus.tKey";
import { ListFilter } from "lucide-react";
import { useId } from "react";
import DatePicker from "@packages/components/commons/DatePicker/DatePicker";
import { useTranslation } from "@packages/hooks/useTranslation";
import RoutineSearchOrder from "@/components/core/RoutineOverviewer/RoutineSearchOrder/RoutineSearchOrder";

export interface RoutineRecordFiltersValue {
  query: string;
  status?: RoutineRecordStatus | RoutineTaskRecordStatus;
  purpose?: RoutineTaskPurpose;
  actualStartedAtFrom?: Date;
  actualStartedAtBefore?: Date;
  sortBy: SearchRoutineRecordSortBy | SearchRoutineTaskRecordSortBy;
  sortOrder: SearchSortOrder;
}

export const defaultRoutineRecordFilters: RoutineRecordFiltersValue = {
  query: "",
  sortBy: SearchRoutineRecordSortBy.ActualStartedAt,
  sortOrder: SearchSortOrder.Desc,
};

interface RoutineRecordFiltersProps {
  task?: boolean;
  value: RoutineRecordFiltersValue;
  onChange: (value: RoutineRecordFiltersValue) => void;
}

const RoutineRecordFilters = ({
  task = false,
  value,
  onChange,
}: RoutineRecordFiltersProps) => {
  const { t } = useTranslation();
  const id = useId();
  const hasFilters = Boolean(
    value.query ||
      value.status ||
      value.purpose ||
      value.actualStartedAtFrom ||
      value.actualStartedAtBefore
  );
  const invalidRange = Boolean(
    value.actualStartedAtFrom &&
      value.actualStartedAtBefore &&
      value.actualStartedAtFrom >= value.actualStartedAtBefore
  );

  return (
    <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
      <Input
        aria-label={t("workspace.records.search")}
        placeholder={t("workspace.records.search")}
        value={value.query}
        onChange={event => onChange({ ...value, query: event.target.value })}
        className="w-40 min-w-0 flex-1 sm:flex-none"
      />
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant={hasFilters ? "secondary" : "outline"}
            className="size-(--density-control-height) shrink-0 rounded-sm"
            aria-label={t("workspace.records.filters")}
            title={t("workspace.records.filters")}
          >
            <ListFilter className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t("workspace.records.filters")}
          className="z-[120] w-[min(24rem,calc(100vw-2rem))] max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain p-(--density-content-padding)"
        >
          <p className="mb-(--density-content-gap) text-sm font-medium">
            {t("workspace.records.filters")}
          </p>
          <div className="grid grid-cols-1 gap-y-(--density-field-label-gap) [&>label:not(:first-child)]:mt-[calc(var(--density-content-gap)_-_var(--density-field-label-gap))]">
            <Label htmlFor={`${id}-status`} className="text-xs leading-normal">
              {t("workspace.table.status")}
            </Label>
            <Select
              value={value.status ?? "All"}
              onValueChange={status =>
                onChange({
                  ...value,
                  status:
                    status === "All"
                      ? undefined
                      : (status as RoutineRecordFiltersValue["status"]),
                })
              }
            >
              <SelectTrigger
                id={`${id}-status`}
                aria-label={t("workspace.table.status")}
                className="w-full min-w-0 rounded-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[130] max-h-[min(16rem,var(--radix-select-content-available-height))]">
                <SelectItem value="All">
                  {t("workspace.table.allStatus")}
                </SelectItem>
                {Object.values(
                  task ? RoutineTaskRecordStatus : RoutineRecordStatus
                ).map(status => (
                  <SelectItem key={status} value={status}>
                    {task
                      ? t(
                          routineTaskRecordStatusTKeys[
                            status.replace(
                              "RoutineTaskRecordStatus_",
                              ""
                            ) as TaskStatus
                          ]
                        )
                      : t(
                          routineRecordStatusTKeys[
                            status.replace(
                              "RoutineRecordStatus_",
                              ""
                            ) as RecordStatus
                          ]
                        )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {task && (
              <>
                <Label
                  htmlFor={`${id}-purpose`}
                  className="text-xs leading-normal"
                >
                  {t("workspace.table.purpose")}
                </Label>
                <Select
                  value={value.purpose ?? "All"}
                  onValueChange={purpose =>
                    onChange({
                      ...value,
                      purpose:
                        purpose === "All"
                          ? undefined
                          : (purpose as RoutineTaskPurpose),
                    })
                  }
                >
                  <SelectTrigger
                    id={`${id}-purpose`}
                    aria-label={t("workspace.table.purpose")}
                    className="w-full min-w-0 rounded-sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[130] max-h-[min(16rem,var(--radix-select-content-available-height))]">
                    <SelectItem value="All">
                      {t("workspace.table.allPurpose")}
                    </SelectItem>
                    {Object.values(RoutineTaskPurpose).map(purpose => {
                      const taskPurpose = purpose.replace(
                        "RoutineTaskPurpose_",
                        ""
                      ) as TaskPurpose;

                      return (
                        <SelectItem key={purpose} value={purpose}>
                          {t(routineTaskPurposeTKeys[taskPurpose].action)} ·{" "}
                          {t(routineTaskPurposeTKeys[taskPurpose].target)}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </>
            )}
            <Label htmlFor={`${id}-from`} className="text-xs leading-normal">
              {t("workspace.records.startedFrom")}
            </Label>
            <DatePicker
              id={`${id}-from`}
              value={value.actualStartedAtFrom}
              onValueChange={actualStartedAtFrom =>
                onChange({ ...value, actualStartedAtFrom })
              }
              placeholder={t("workspace.records.startedFrom")}
              isInvalid={invalidRange}
              className="w-full min-w-0"
              contentClassName="max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto"
            />
            <Label htmlFor={`${id}-before`} className="text-xs leading-normal">
              {t("workspace.records.startedBefore")}
            </Label>
            <DatePicker
              id={`${id}-before`}
              value={value.actualStartedAtBefore}
              onValueChange={actualStartedAtBefore =>
                onChange({ ...value, actualStartedAtBefore })
              }
              placeholder={t("workspace.records.startedBefore")}
              isInvalid={invalidRange}
              className="w-full min-w-0"
              contentClassName="max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto"
            />
            <Button
              type="button"
              className="mt-[calc(var(--density-content-gap)_-_var(--density-field-label-gap))] w-full"
              onClick={() =>
                onChange({
                  ...defaultRoutineRecordFilters,
                  sortBy: value.sortBy,
                  sortOrder: value.sortOrder,
                })
              }
            >
              {t("workspace.records.resetFilters")}
            </Button>
            {invalidRange && (
              <p role="alert" className="text-xs text-destructive">
                {t("workspace.records.invalidRange")}
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <RoutineSearchOrder
        label={t("workspace.records.sort")}
        value={value}
        defaultValue={defaultRoutineRecordFilters}
        onChange={order => onChange({ ...value, ...order })}
        options={[
          {
            value: SearchRoutineRecordSortBy.ActualStartedAt,
            label: t("workspace.table.started"),
          },
          {
            value: SearchRoutineRecordSortBy.ActualEndedAt,
            label: t("workspace.table.ended"),
          },
          {
            value: SearchRoutineRecordSortBy.ScheduledAt,
            label: t("workspace.table.scheduled"),
          },
          {
            value: SearchRoutineRecordSortBy.CreatedAt,
            label: t("workspace.records.createdAt"),
          },
          {
            value: SearchRoutineRecordSortBy.LastUpdate,
            label: t("workspace.records.updatedAt"),
          },
          {
            value: SearchRoutineRecordSortBy.Status,
            label: t("workspace.table.status"),
          },
          ...(task
            ? [
                {
                  value: SearchRoutineTaskRecordSortBy.Purpose,
                  label: t("workspace.table.purpose"),
                },
                {
                  value: SearchRoutineTaskRecordSortBy.Attempts,
                  label: t("workspace.table.attempts"),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
};

export default RoutineRecordFilters;
