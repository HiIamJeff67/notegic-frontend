import type { PayloadSearch } from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/PayloadSearchPickers";
import { RoutineTaskPurpose } from "@packages/api/interfaces/enums";
import { Input } from "@packages/components/shadcn/input";
import { Label } from "@packages/components/shadcn/label";
import { useEffect, useState } from "react";
import { useTranslation } from "@packages/hooks/useTranslation";
import FormPayloadEditor from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/FormPayloadEditor";
import { SubShelfPicker } from "@/components/core/RoutineOverviewer/RoutineTaskPayloadEditors/PayloadSearchPickers";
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

const UpdateSubShelfPayloadEditor = ({
  search,
  isOpen,
  purpose,
  initialPayload,
  onClose,
  onConfirm,
}: PayloadEditorProps) => {
  const { t } = useTranslation();
  const [subShelfId, setSubShelfId] = useState("");
  const [name, setName] = useState("");
  const [pattern, setPattern] = useState<RoutineTaskTemplatePattern>({});

  useEffect(() => {
    if (!isOpen) return;

    try {
      const payload = JSON.parse(initialPayload);
      setSubShelfId(payload.subShelfId ?? "");
      setName(payload.name ?? "");
      setPattern(payload.pattern ?? {});
    } catch {
      setSubShelfId("");
      setName("");
      setPattern({});
    }
  }, [initialPayload, isOpen]);

  return (
    <FormPayloadEditor
      isOpen={isOpen}
      purpose={purpose}
      title={t("workspace.payloadEditor.updateSubTitle")}
      description={t("workspace.payloadEditor.updateSubDescription")}
      payloadPreview={JSON.stringify(
        {
          subShelfId,
          ...(name.trim() && { name }),
          ...(Object.keys(pattern).length > 0 && { pattern }),
        },
        null,
        2
      )}
      contentWidthClassName="!w-[min(940px,94vw)]"
      formWidthClassName="max-w-[460px]"
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <SubShelfPicker
        search={search}
        value={subShelfId}
        onValueChange={setSubShelfId}
      />
      <div className="flex flex-col gap-2">
        <Label>{t("workspace.fields.name")}</Label>
        <Input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder={t("workspace.payloadEditor.nameExampleUpdate")}
        />
      </div>
      <TemplatePatternEditor
        label={t("workspace.payloadEditor.patternTable")}
        pattern={pattern}
        onPatternChange={setPattern}
      />
    </FormPayloadEditor>
  );
};

export default UpdateSubShelfPayloadEditor;
