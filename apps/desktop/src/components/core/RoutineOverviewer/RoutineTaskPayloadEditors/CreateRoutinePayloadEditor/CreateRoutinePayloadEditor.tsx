import type { PayloadSearch } from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/PayloadSearchPickers";
import {
  AllRoutinePeriods,
  RoutineTaskPurpose,
} from "@packages/api/interfaces/enums";
import { Checkbox } from "@packages/components/shadcn/checkbox";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/components/shadcn/select";
import { Textarea } from "@packages/components/shadcn/textarea";
import { routinePeriodTKeys } from "@packages/i18n/tKeys/routinePeriod.tKey";
import { useEffect, useState } from "react";
import DatePicker from "@packages/components/commons/DatePicker/DatePicker";
import TimezoneSelector from "@packages/components/commons/TimezoneSelector/TimezoneSelector";
import { useTranslation } from "@packages/hooks/useTranslation";
import FormPayloadEditor from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/FormPayloadEditor";
import { StationPicker } from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/PayloadSearchPickers";
import TemplatePatternEditor, {
  type RoutineTaskTemplatePattern,
} from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/TemplatePatternEditor";

interface PayloadEditorProps {
  search: PayloadSearch;
  isOpen: boolean;
  purpose: RoutineTaskPurpose;
  initialPayload: string;
  onClose: () => void;
  onConfirm: (payload: string) => void;
}

const CreateRoutinePayloadEditor = ({
  search,
  isOpen,
  purpose,
  initialPayload,
  onClose,
  onConfirm,
}: PayloadEditorProps) => {
  const { t } = useTranslation();
  const [stationId, setStationId] = useState("");
  const [title, setTitle] = useState("");
  const [pattern, setPattern] = useState<RoutineTaskTemplatePattern>({});
  const [description, setDescription] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [scheduledStartAt, setScheduledStartAt] = useState("");
  const [scheduledEndAt, setScheduledEndAt] = useState("");
  const [period, setPeriod] = useState("None");
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );

  useEffect(() => {
    if (!isOpen) return;

    try {
      const payload = JSON.parse(initialPayload);
      setStationId(payload.stationId ?? "");
      setTitle(payload.title ?? "");
      setPattern(payload.pattern ?? {});
      setDescription(payload.description ?? "");
      setIsPinned(Boolean(payload.isPinned));
      setScheduledStartAt(
        payload.scheduledStartAt
          ? new Date(payload.scheduledStartAt).toISOString().slice(0, 16)
          : ""
      );
      setScheduledEndAt(
        payload.scheduledEndAt
          ? new Date(payload.scheduledEndAt).toISOString().slice(0, 16)
          : ""
      );
      setPeriod(payload.period ?? "None");
      setTimezone(
        payload.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
      );
    } catch {
      setStationId("");
      setTitle("");
      setPattern({});
      setDescription("");
      setIsPinned(false);
      setScheduledStartAt("");
      setScheduledEndAt("");
      setPeriod("None");
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    }
  }, [initialPayload, isOpen]);

  return (
    <FormPayloadEditor
      isOpen={isOpen}
      purpose={purpose}
      title={t("workspace.payloadEditor.createRoutineTitle")}
      description={t("workspace.payloadEditor.createRoutineDescription")}
      payloadPreview={JSON.stringify(
        {
          stationId,
          ...(title.trim() && { title: title.trim() }),
          ...(Object.keys(pattern).length > 0 && {
            pattern,
          }),
          description,
          isPinned,
          scheduledStartAt: scheduledStartAt
            ? new Date(scheduledStartAt).toISOString()
            : null,
          scheduledEndAt: scheduledEndAt
            ? new Date(scheduledEndAt).toISOString()
            : null,
          period: period === "None" ? null : period,
          timezone,
        },
        null,
        2
      )}
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <StationPicker
        search={search}
        value={stationId}
        onValueChange={setStationId}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label>{t("workspace.fields.title")}</Label>
          <Input
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder={t("workspace.payloadEditor.routineTitleExample")}
          />
        </div>
      </div>
      <TemplatePatternEditor
        label={t("workspace.payloadEditor.patternTable")}
        pattern={pattern}
        onPatternChange={setPattern}
      />
      <div className="flex flex-col gap-2">
        <Label>{t("workspace.fields.description")}</Label>
        <Textarea
          value={description}
          onChange={event => setDescription(event.target.value)}
          className="min-h-24"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label>{t("workspace.payloadEditor.scheduledStart")}</Label>
          <DatePicker
            value={scheduledStartAt ? new Date(scheduledStartAt) : undefined}
            onValueChange={value => {
              value?.setSeconds(0, 0);
              setScheduledStartAt(value ? value.toISOString() : "");
            }}
            placeholder={t("workspace.fields.selectStartDateTime")}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label>{t("workspace.payloadEditor.scheduledEnd")}</Label>
          <DatePicker
            value={scheduledEndAt ? new Date(scheduledEndAt) : undefined}
            onValueChange={value => {
              value?.setSeconds(0, 0);
              setScheduledEndAt(value ? value.toISOString() : "");
            }}
            placeholder={t("workspace.fields.selectEndDateTime")}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label>{t("workspace.payloadEditor.period")}</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[190]">
              <SelectItem value="None">{t("workspace.period.none")}</SelectItem>
              {AllRoutinePeriods.map(routinePeriod => (
                <SelectItem key={routinePeriod} value={routinePeriod}>
                  {t(routinePeriodTKeys[routinePeriod])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label>{t("workspace.inspector.timezone")}</Label>
          <TimezoneSelector value={timezone} onValueChange={setTimezone} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={isPinned}
          onCheckedChange={checked => setIsPinned(checked === true)}
        />
        {t("workspace.routine.pin")}
      </label>
    </FormPayloadEditor>
  );
};

export default CreateRoutinePayloadEditor;
