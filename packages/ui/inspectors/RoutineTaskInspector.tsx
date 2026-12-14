import { NotegicAPIError } from "@api/exceptions";
import {
  RoutineTaskPurpose,
  RoutineTaskPurposeByAction,
} from "@api/interfaces/enums";
import type { GetMyRoutineTaskByIdResponse } from "@api/interfaces/routineTask.interface";
import ContainableSelect from "@ui/commons/ContainableSelect/ContainableSelect";
import { Button } from "@ui/shadcn/button";
import { Input } from "@ui/shadcn/input";
import { Label } from "@ui/shadcn/label";
import {
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
} from "@ui/shadcn/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@ui/shadcn/sheet";
import { Spinner } from "@ui/shadcn/spinner";
import { Textarea } from "@ui/shadcn/textarea";
import { tError } from "@i18n/error";
import { routineTaskPurposeTKeys } from "@i18n/tKeys/routineTaskPurpose.tKey";
import toast from "@ui/toast/toast";
import type { UUID } from "crypto";
import { Suspense, useEffect, useState } from "react";
import type { ComponentType } from "react";
import type {
  GetMyRoutineByIdRequest,
  GetMyRoutineByIdResponse,
} from "@api/interfaces/routine.interface";
import type {
  GetMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdResponse,
} from "@api/interfaces/routineTask.interface";
import type { RequestHeader } from "@api/interfaces/types/requestHeader.type";
import type { RoutineNode } from "@lib/types/routineNode.type";
import type { RoutineTaskNode } from "@lib/types/routineTaskNode.type";
import { useTranslation } from "@hooks/useTranslation";
import type { RoutineTaskPayloadEditorProps } from "@ui/dialogs/CreateRoutineTaskDialog/CreateRoutineTaskDialog";
import InspectorLoadingCover from "@ui/inspectors/InspectorLoadingCover";

export interface RoutineTaskInspectorProps {
  getClientRequestHeaders: (userAgent: string) => RequestHeader;
  getRoutineTaskQuerier: {
    data?: GetMyRoutineTaskByIdResponse;
    error?: Error | null;
    fetch: (
      request: GetMyRoutineTaskByIdRequest
    ) => Promise<GetMyRoutineTaskByIdResponse>;
  };
  getRoutineQuerier: {
    fetch: (
      request: GetMyRoutineByIdRequest
    ) => Promise<GetMyRoutineByIdResponse>;
  };
  updateNode: {
    isPending: boolean;
    mutateAsync: (
      request: UpdateMyRoutineTaskByIdRequest
    ) => Promise<UpdateMyRoutineTaskByIdResponse>;
  };
  stationRoutineManager: {
    isUpdatingRoutineTask: boolean;
    getRoutineById: (id: UUID) => RoutineNode | undefined;
    upsertRoutineTaskNode: (node: RoutineTaskNode) => unknown;
    updateRoutineTask: (
      id: UUID,
      values: Partial<
        Pick<
          GetMyRoutineTaskByIdResponse["data"],
          "title" | "payload" | "priority" | "maxAttempts"
        >
      >
    ) => Promise<unknown>;
  };
  refreshQuota: () => Promise<unknown>;
  PayloadEditor: ComponentType<RoutineTaskPayloadEditorProps>;

  routineTaskId: UUID;
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: () => void;
  draft?: GetMyRoutineTaskByIdResponse["data"];
  isPersisted?: boolean;
  onUpdate?: (
    values: Partial<
      Pick<
        GetMyRoutineTaskByIdResponse["data"],
        "title" | "payload" | "priority" | "maxAttempts"
      >
    >
  ) => Promise<void>;
}

const RoutineTaskInspector = ({
  routineTaskId,
  isOpen,
  onClose,
  onUpdated,
  draft,
  isPersisted = true,
  onUpdate,
  getClientRequestHeaders,
  getRoutineTaskQuerier,
  getRoutineQuerier,
  updateNode,
  stationRoutineManager,
  refreshQuota,
  PayloadEditor,
}: RoutineTaskInspectorProps) => {
  const { t } = useTranslation();
  const isUnavailable =
    isPersisted &&
    ((getRoutineTaskQuerier.data !== undefined &&
      !getRoutineTaskQuerier.data?.data) ||
      (getRoutineTaskQuerier.error instanceof NotegicAPIError &&
        getRoutineTaskQuerier.error.isResourceUnavailable));

  const [isUpdatingDraft, setIsUpdatingDraft] = useState(false);
  const [startingPayload, setStartingPayload] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [definitionVersion, setDefinitionVersion] = useState<
    number | undefined
  >();
  const isSaving =
    isUpdatingDraft ||
    updateNode.isPending ||
    stationRoutineManager.isUpdatingRoutineTask;

  const [isLoadingRoutineTaskDetail, setIsLoadingRoutineTaskDetail] =
    useState(false);
  const [values, setValues] = useState<{
    title: string;
    purpose: RoutineTaskPurpose;
    payload: string;
    priority: number;
    maxAttempts: number;
  }>({
    title: "",
    purpose: RoutineTaskPurpose.CreateBlockPack,
    payload: "{}",
    priority: 0,
    maxAttempts: 1,
  });
  const [isPayloadEditorOpen, setIsPayloadEditorOpen] =
    useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setValues({
      title: "",
      purpose: RoutineTaskPurpose.CreateBlockPack,
      payload: "{}",
      priority: 0,
      maxAttempts: 1,
    });
    setIsPayloadEditorOpen(false);
    setStartingPayload(null);
    setDefinitionVersion(undefined);

    if (draft) {
      setValues({
        title: draft.title,
        purpose: draft.payload.purpose ?? RoutineTaskPurpose.CreateBlockPack,
        payload: JSON.stringify(draft.payload ?? {}, null, 2),
        priority: draft.priority,
        maxAttempts: draft.maxAttempts,
      });
      if (draft.kind === "Start") setStartingPayload(draft.payload ?? {});
      setIsLoadingRoutineTaskDetail(false);
      return;
    }

    setIsLoadingRoutineTaskDetail(true);
    getRoutineTaskQuerier
      .fetch({
        header: getClientRequestHeaders(navigator.userAgent),
        param: {
          routineTaskId,
        },
      })
      .then(async response => {
        if (cancelled || !response.data) return;
        if (response.data.kind === "Start") {
          const parent = await getRoutineQuerier.fetch({
            param: { routineId: response.data.routineId as UUID },
          });
          if (cancelled) return;
          setStartingPayload(response.data.payload ?? {});
          setDefinitionVersion(parent.data.definitionVersion);
          setValues(current => ({ ...current, title: response.data.title }));
          return;
        }
        const parentRoutine = stationRoutineManager.getRoutineById(
          response.data.routineId as UUID
        );
        const routineTaskNode: RoutineTaskNode = {
          id: response.data.id as UUID,
          routineId: response.data.routineId as UUID,
          stationId: parentRoutine?.stationId ?? ("" as UUID),
          title: response.data.title,
          payload: response.data.payload,
          priority: response.data.priority,
          maxAttempts: response.data.maxAttempts,
          previousRoutineTaskIds: response.data
            .previousRoutineTaskIds as UUID[],
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
        };
        await stationRoutineManager.upsertRoutineTaskNode(routineTaskNode);
        setValues({
          title: response.data.title,
          purpose: response.data.payload.purpose,
          payload: JSON.stringify(response.data.payload ?? {}, null, 2),
          priority: response.data.priority,
          maxAttempts: response.data.maxAttempts,
        });
      })
      .catch(error => {
        if (!cancelled) toast.error(tError(error, t));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRoutineTaskDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, routineTaskId, draft]);

  const updateRoutineTask = async () => {
    if (isUnavailable) return;
    const title = values.title.trim();
    if (title.length === 0) return;
    if (startingPayload) {
      try {
        if (onUpdate) {
          setIsUpdatingDraft(true);
          await onUpdate({ title, payload: startingPayload });
          onUpdated?.();
          onClose();
          return;
        }
        const response = await updateNode.mutateAsync({
          header: getClientRequestHeaders(navigator.userAgent),
          body: {
            routineTaskId,
            values: { title, payload: startingPayload },
            expectedDefinitionVersion: definitionVersion,
          },
        });
        if (response.success) toast.success(t("workspace.routineTask.updated"));
        else toast.info(t("workspace.fields.pendingSync"));
        onUpdated?.();
        onClose();
      } catch (error) {
        toast.error(tError(error, t));
      } finally {
        setIsUpdatingDraft(false);
      }
      return;
    }
    let payload: unknown;
    try {
      payload =
        values.payload.trim().length === 0 ? {} : JSON.parse(values.payload);
    } catch {
      toast.error(t("workspace.validation.invalidJson"));
      return;
    }
    if (
      new TextEncoder().encode(JSON.stringify(payload ?? {})).length >
      16_777_216
    ) {
      toast.error(t("workspace.validation.payloadTooLarge"));
      return;
    }
    try {
      const updates = {
        title,
        payload: {
          ...(payload as Record<string, unknown>),
          schemaVersion: 1,
          purpose: values.purpose,
        },
        priority: values.priority,
        maxAttempts: values.maxAttempts,
      };
      if (onUpdate) {
        setIsUpdatingDraft(true);
        await onUpdate(updates);
      } else {
        await stationRoutineManager.updateRoutineTask(routineTaskId, updates);
        void refreshQuota();
      }
      toast.success(t("workspace.routineTask.updated"));
      onUpdated?.();
      onClose();
    } catch (error) {
      toast.error(tError(error, t));
    } finally {
      setIsUpdatingDraft(false);
    }
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={open => {
        if (!open && !isSaving) onClose();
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
                {t("workspace.inspector.editRoutineTaskOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{values.title || t("workspace.table.task")}"
              </span>
            </SheetTitle>
            <SheetDescription>
              {t("workspace.inspector.routineTaskDescription")}
            </SheetDescription>
          </SheetHeader>
          {isUnavailable && (
            <p
              className="flex flex-1 items-center justify-center p-6"
              role="status"
            >
              {t("workspace.pages.routineTaskNotFound")}
            </p>
          )}
          <form
            noValidate
            autoComplete="off"
            className={
              isUnavailable ? "hidden" : "flex min-h-0 flex-1 flex-col"
            }
            onSubmit={async event => {
              event.preventDefault();
              await updateRoutineTask();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-(--density-content-gap) overflow-y-auto p-(--density-content-padding)">
              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="routine-task-inspector-title">
                  {t("workspace.fields.title")}
                </Label>
                <Input
                  id="routine-task-inspector-title"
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

              {startingPayload ? (
                <div className="flex flex-col gap-(--density-field-label-gap)">
                  <Label htmlFor="routine-task-inspector-description">
                    {t("workspace.fields.description")}
                  </Label>
                  <Textarea
                    id="routine-task-inspector-description"
                    maxLength={1024}
                    value={String(startingPayload.description ?? "")}
                    onChange={event => {
                      const description = event.currentTarget.value;
                      setStartingPayload(current => ({
                        ...current,
                        description,
                      }));
                    }}
                  />
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-(--density-field-label-gap)">
                    <Label>{t("workspace.fields.purpose")}</Label>
                    <ContainableSelect
                      value={values.purpose}
                      onValueChange={purpose =>
                        setValues(current => ({
                          ...current,
                          purpose: purpose as RoutineTaskPurpose,
                        }))
                      }
                      valueLabel={`${t(routineTaskPurposeTKeys[values.purpose].action)} · ${t(routineTaskPurposeTKeys[values.purpose].target)}`}
                    >
                      {Object.entries(RoutineTaskPurposeByAction).map(
                        ([action, purposes], index) => (
                          <SelectGroup key={action}>
                            {index > 0 && <SelectSeparator />}
                            <SelectLabel>
                              {action === "Get"
                                ? t("workspace.fields.get")
                                : action === "Create"
                                  ? t("workspace.fields.create")
                                  : action === "Update"
                                    ? t("workspace.fields.update")
                                    : t("workspace.fields.delete")}
                            </SelectLabel>
                            {purposes.map(taskPurpose => (
                              <SelectItem key={taskPurpose} value={taskPurpose}>
                                {`${t(routineTaskPurposeTKeys[taskPurpose].action)} · ${t(routineTaskPurposeTKeys[taskPurpose].target)}`}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )
                      )}
                    </ContainableSelect>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-(--density-field-label-gap)">
                      <Label htmlFor="routine-task-inspector-priority">
                        {t("workspace.fields.priority")}
                      </Label>
                      <Input
                        id="routine-task-inspector-priority"
                        type="number"
                        min={0}
                        value={values.priority}
                        onChange={event => {
                          const priority = event.currentTarget.valueAsNumber;
                          setValues(current => ({
                            ...current,
                            priority: Math.max(0, priority),
                          }));
                        }}
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-(--density-field-label-gap)">
                      <Label htmlFor="routine-task-inspector-attempts">
                        {t("workspace.fields.maxAttempts")}
                      </Label>
                      <Input
                        id="routine-task-inspector-attempts"
                        type="number"
                        min={1}
                        max={20}
                        value={values.maxAttempts}
                        onChange={event => {
                          const maxAttempts = event.currentTarget.valueAsNumber;
                          setValues(current => ({
                            ...current,
                            maxAttempts: Math.min(20, Math.max(1, maxAttempts)),
                          }));
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-(--density-field-label-gap)">
                    <Label htmlFor="routine-task-inspector-payload">
                      {t("workspace.fields.payload")}
                    </Label>
                    <div
                      id="routine-task-inspector-payload"
                      className="max-h-64 overflow-y-auto rounded-sm border bg-background p-(--density-content-gap)"
                    >
                      <pre className="whitespace-pre-wrap break-words font-mono text-xs text-muted-foreground">
                        {values.payload}
                      </pre>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-fit"
                      onClick={() => setIsPayloadEditorOpen(true)}
                    >
                      {t("workspace.payload.edit")}
                    </Button>
                  </div>
                </>
              )}
            </div>

            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border p-(--density-content-padding) sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  isSaving ||
                  isLoadingRoutineTaskDetail ||
                  values.title.trim().length === 0
                }
              >
                {isSaving && <Spinner />}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={isSaving}
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
            </SheetFooter>
          </form>
          {isPayloadEditorOpen && !isUnavailable && (
            <Suspense fallback={null}>
              <PayloadEditor
                isOpen={isPayloadEditorOpen}
                purpose={values.purpose}
                initialPayload={values.payload}
                onClose={() => setIsPayloadEditorOpen(false)}
                onConfirm={payload => {
                  setValues(current => ({
                    ...current,
                    payload,
                  }));
                }}
              />
            </Suspense>
          )}
          <InspectorLoadingCover
            label={t("common.loading")}
            show={isLoadingRoutineTaskDetail}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default RoutineTaskInspector;
