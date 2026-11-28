import SeparatableTable from "@packages/components/commons/SeparatableTable/SeparatableTable";
import { Button } from "@packages/components/shadcn/button";
import {
  Dialog,
  DialogContent,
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
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@packages/components/shadcn/table";
import { PlusIcon, SquarePen, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "@packages/hooks/useTranslation";

export type RoutineTaskTemplatePattern = Record<
  string,
  {
    source:
      | "scheduledAt"
      | "recordId"
      | "shortRecordId"
      | "routineTaskId"
      | "blockText"
      | "blockCheckboxCount";
    format?: string;
    timezone?: string;
    blockId?: string;
    blockPackId?: string;
    checked?: boolean;
  }
>;

interface TemplatePatternEditorProps {
  label: string;
  pattern: RoutineTaskTemplatePattern;
  onPatternChange: (pattern: RoutineTaskTemplatePattern) => void;
}

const TemplatePatternEditor = ({
  label,
  pattern,
  onPatternChange,
}: TemplatePatternEditorProps) => {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [editingPattern, setEditingPattern] = useState<{
    originalToken: string;
    token: string;
    binding: RoutineTaskTemplatePattern[string];
    bindings: Partial<
      Record<
        RoutineTaskTemplatePattern[string]["source"],
        RoutineTaskTemplatePattern[string]
      >
    >;
  } | null>(null);

  const updateEditingBinding = (
    binding: RoutineTaskTemplatePattern[string]
  ) => {
    setEditingPattern(current =>
      current
        ? {
            ...current,
            binding,
            bindings: { ...current.bindings, [binding.source]: binding },
          }
        : current
    );
  };

  const changeEditingSource = (
    source: RoutineTaskTemplatePattern[string]["source"]
  ) => {
    setEditingPattern(current => {
      if (!current) return current;

      const bindings = {
        ...current.bindings,
        [current.binding.source]: current.binding,
      };
      const binding = bindings[source] ?? {
        source,
        ...(source === "scheduledAt"
          ? {
              format: "2006-01-02",
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            }
          : {}),
      };

      return {
        ...current,
        binding,
        bindings: { ...bindings, [source]: binding },
      };
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Label>{label}</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("workspace.payloadEditor.valuesAvailableAsTokens", {
              token: "{{token}}",
            })}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={() => {
            let index = Object.keys(pattern).length + 1;

            while (pattern[`date${index}`]) index += 1;

            onPatternChange({
              ...pattern,
              [`date${index}`]: {
                source: "scheduledAt",
                format: "2006-01-02",
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              },
            });
            setIsExpanded(true);
          }}
        >
          <PlusIcon className="size-4" />
        </Button>
      </div>

      <div className="flex flex-col">
        <div
          className={
            isExpanded
              ? "h-72 min-h-72 shrink-0 overflow-y-auto overflow-x-hidden rounded-t-sm border bg-background"
              : "h-24 min-h-24 shrink-0 overflow-hidden rounded-t-sm border bg-background"
          }
        >
          <SeparatableTable
            className="w-full table-fixed"
            separatedColumns={[1, 2, 3]}
          >
            <TableHeader>
              <TableRow className="transition-none hover:bg-transparent">
                <TableHead className="h-8 w-[18%] px-0.5 py-0 text-center">
                  {t("workspace.payloadEditor.token")}
                </TableHead>
                <TableHead className="h-8 w-[20%] px-0.5 py-0 text-center">
                  {t("workspace.payloadEditor.source")}
                </TableHead>
                <TableHead className="h-8 w-[20%] px-0.5 py-0 text-center">
                  {t("workspace.payloadEditor.target")}
                </TableHead>
                <TableHead className="h-8 px-0.5 py-0 text-center">
                  {t("workspace.payloadEditor.option")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.keys(pattern).length === 0 ? (
                <TableRow className="transition-none hover:bg-transparent">
                  <TableCell
                    colSpan={4}
                    className="h-14 px-2 py-2 text-center text-xs text-muted-foreground align-middle"
                  >
                    {t("workspace.payloadEditor.noPatternValues")}
                  </TableCell>
                </TableRow>
              ) : (
                Object.entries(pattern).map(([token, binding]) => {
                  const target =
                    binding.source === "blockText"
                      ? binding.blockId
                      : binding.source === "blockCheckboxCount"
                        ? binding.blockPackId
                        : binding.format;
                  const option =
                    binding.source === "blockCheckboxCount"
                      ? binding.checked === undefined
                        ? t("workspace.payloadEditor.any")
                        : binding.checked
                          ? t("workspace.payloadEditor.checked")
                          : t("workspace.payloadEditor.unchecked")
                      : binding.timezone;

                  return (
                    <TableRow
                      key={token}
                      className="transition-none hover:bg-transparent"
                    >
                      <TableCell
                        className="w-[18%] min-w-0 truncate px-0.5 py-0 text-center text-xs"
                        title={`{{${token}}}`}
                      >
                        {token}
                      </TableCell>
                      <TableCell
                        className="min-w-0 truncate px-0.5 py-0 text-center text-xs"
                        title={binding.source}
                      >
                        {binding.source}
                      </TableCell>
                      <TableCell
                        className="min-w-0 truncate px-0.5 py-0 text-center text-xs"
                        title={target}
                      >
                        {target || "—"}
                      </TableCell>
                      <TableCell
                        className="min-w-0 px-0.5 py-0 text-center text-xs"
                        title={option}
                      >
                        <div className="flex min-w-0 items-center justify-center gap-1">
                          <span className="min-w-0 flex-1 truncate">
                            {option || "—"}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6 shrink-0"
                            aria-label={t("workspace.payloadEditor.editToken", {
                              token,
                            })}
                            onClick={() =>
                              setEditingPattern({
                                originalToken: token,
                                token,
                                binding: { ...binding },
                                bindings: { [binding.source]: { ...binding } },
                              })
                            }
                          >
                            <SquarePen className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6 shrink-0"
                            aria-label={t(
                              "workspace.payloadEditor.deleteToken",
                              { token }
                            )}
                            onClick={() => {
                              const nextPattern = { ...pattern };
                              delete nextPattern[token];
                              onPatternChange(nextPattern);
                            }}
                          >
                            <Trash2Icon className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </SeparatableTable>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="-mt-px h-8 min-h-8 w-full shrink-0 rounded-t-none rounded-b-sm py-0"
          onClick={() => setIsExpanded(current => !current)}
        >
          {isExpanded
            ? t("workspace.payloadEditor.close")
            : t("workspace.payloadEditor.expand")}
        </Button>
      </div>

      <Dialog
        modal={false}
        open={editingPattern !== null}
        onOpenChange={open => !open && setEditingPattern(null)}
      >
        <DialogContent
          showOverlay={false}
          className="z-[230] w-[min(480px,calc(100vw-2rem))] rounded-sm"
        >
          <DialogHeader>
            <DialogTitle>
              {t("workspace.payloadEditor.editPattern")}
            </DialogTitle>
          </DialogHeader>
          {editingPattern && (
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="pattern-token">
                  {t("workspace.payloadEditor.token")}
                </Label>
                <Input
                  id="pattern-token"
                  value={editingPattern.token}
                  onChange={event =>
                    setEditingPattern(current =>
                      current
                        ? { ...current, token: event.currentTarget.value }
                        : current
                    )
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pattern-source">
                  {t("workspace.payloadEditor.source")}
                </Label>
                <Select
                  value={editingPattern.binding.source}
                  onValueChange={value =>
                    changeEditingSource(
                      value as RoutineTaskTemplatePattern[string]["source"]
                    )
                  }
                >
                  <SelectTrigger
                    id="pattern-source"
                    className="w-full rounded-sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[240]">
                    <SelectItem value="scheduledAt">scheduledAt</SelectItem>
                    <SelectItem value="recordId">recordId</SelectItem>
                    <SelectItem value="shortRecordId">shortRecordId</SelectItem>
                    <SelectItem value="routineTaskId">routineTaskId</SelectItem>
                    <SelectItem value="blockText">blockText</SelectItem>
                    <SelectItem value="blockCheckboxCount">
                      blockCheckboxCount
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pattern-target">
                  {t("workspace.payloadEditor.target")}
                </Label>
                <Input
                  id="pattern-target"
                  value={
                    editingPattern.binding.source === "blockText"
                      ? (editingPattern.binding.blockId ?? "")
                      : editingPattern.binding.source === "blockCheckboxCount"
                        ? (editingPattern.binding.blockPackId ?? "")
                        : (editingPattern.binding.format ?? "")
                  }
                  disabled={
                    editingPattern.binding.source !== "scheduledAt" &&
                    editingPattern.binding.source !== "blockText" &&
                    editingPattern.binding.source !== "blockCheckboxCount"
                  }
                  placeholder={
                    editingPattern.binding.source === "blockText"
                      ? t("workspace.payloadEditor.blockId")
                      : editingPattern.binding.source === "blockCheckboxCount"
                        ? t("workspace.payloadEditor.blockPackId")
                        : "2006-01-02"
                  }
                  onChange={event => {
                    const value = event.currentTarget.value || undefined;
                    const binding = editingPattern.binding;
                    updateEditingBinding(
                      binding.source === "blockText"
                        ? { ...binding, blockId: value }
                        : binding.source === "blockCheckboxCount"
                          ? { ...binding, blockPackId: value }
                          : { ...binding, format: value }
                    );
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pattern-option">
                  {t("workspace.payloadEditor.option")}
                </Label>
                {editingPattern.binding.source === "blockCheckboxCount" ? (
                  <Select
                    value={
                      editingPattern.binding.checked === undefined
                        ? "any"
                        : editingPattern.binding.checked
                          ? "true"
                          : "false"
                    }
                    onValueChange={value =>
                      updateEditingBinding({
                        ...editingPattern.binding,
                        checked: value === "any" ? undefined : value === "true",
                      })
                    }
                  >
                    <SelectTrigger
                      id="pattern-option"
                      className="w-full rounded-sm"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[240]">
                      <SelectItem value="any">
                        {t("workspace.payloadEditor.any")}
                      </SelectItem>
                      <SelectItem value="true">
                        {t("workspace.payloadEditor.checked")}
                      </SelectItem>
                      <SelectItem value="false">
                        {t("workspace.payloadEditor.unchecked")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="pattern-option"
                    value={editingPattern.binding.timezone ?? ""}
                    disabled={editingPattern.binding.source !== "scheduledAt"}
                    placeholder="Asia/Taipei"
                    onChange={event =>
                      updateEditingBinding({
                        ...editingPattern.binding,
                        timezone: event.currentTarget.value || undefined,
                      })
                    }
                  />
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingPattern(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!editingPattern?.token.trim()) return;

                const nextPattern = { ...pattern };
                delete nextPattern[editingPattern.originalToken];
                nextPattern[editingPattern.token.trim()] =
                  editingPattern.binding;
                onPatternChange(nextPattern);
                setEditingPattern(null);
              }}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TemplatePatternEditor;
