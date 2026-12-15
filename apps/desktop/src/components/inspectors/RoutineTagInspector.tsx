import { useGetMyRoutineTagById } from "@packages/api/hooks/routineTag.hook";
import type { SupportedIcon } from "@packages/api/interfaces/enums";
import { defaultClient } from "@packages/api/local/client";
import SupportedIconTable from "@packages/components/commons/SupportedIconTable/SupportedIconTable";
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
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import type { UUID } from "crypto";
import { useEffect, useState } from "react";
import ColorSelector from "@/components/commons/ColorSelector/ColorSelector";
import { useSession } from "@/hooks/useSession";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import type { RoutineTagNode } from "@/providers/StationRoutineProvider/routineTagNode.type";

interface RoutineTagInspectorProps {
  routineTagId: UUID;
  isOpen: boolean;
  onClose: () => void;
}

const RoutineTagInspector = ({
  routineTagId,
  isOpen,
  onClose,
}: RoutineTagInspectorProps) => {
  const { t } = useTranslation();
  const stationRoutineManager = useStationRoutine();
  const session = useSession();
  const routineTagQuery = useGetMyRoutineTagById(
    session.client ?? defaultClient,
    session.account?.publicId ?? "",
    isOpen ? { param: { routineTagId } } : undefined
  );

  const [isLoadingRoutineTagDetail, setIsLoadingRoutineTagDetail] =
    useState(false);
  const [values, setValues] = useState<{
    name: string;
    color: string;
    icon: SupportedIcon | null;
  }>({
    name: "",
    color: "#64748b",
    icon: null,
  });

  useEffect(() => {
    if (!isOpen) return;

    setValues({
      name: "",
      color: "#64748b",
      icon: null,
    });

    setIsLoadingRoutineTagDetail(routineTagQuery.isLoading);
    const tag = routineTagQuery.data?.success
      ? routineTagQuery.data.data
      : null;
    if (!tag) return;

    const routineTagNode: RoutineTagNode = {
      id: tag.id as UUID,
      name: tag.name,
      color: tag.color,
      icon: tag.icon,
      updatedAt: tag.updatedAt,
      createdAt: tag.createdAt,
      routines: [],
      routineCount: 0,
      isOpen: false,
      isExpanded: true,
    };
    stationRoutineManager.upsertRoutineTagNode(routineTagNode);
    setValues({ name: tag.name, color: tag.color, icon: tag.icon });
  }, [
    isOpen,
    routineTagId,
    routineTagQuery.data,
    routineTagQuery.isLoading,
    stationRoutineManager.upsertRoutineTagNode,
  ]);

  useEffect(() => {
    if (routineTagQuery.error) toast.error(tError(routineTagQuery.error, t));
  }, [routineTagQuery.error, t]);

  const updateRoutineTag = async () => {
    const name = values.name.trim();

    if (name.length === 0) return;

    try {
      await stationRoutineManager.updateRoutineTag(
        routineTagId,
        {
          name,
          color: values.color,
          ...(values.icon === null ? {} : { icon: values.icon }),
        },
        {
          icon: values.icon === null,
        }
      );
      toast.success(t("workspace.routineTag.updated"));
      onClose();
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={open => {
        if (!open && !stationRoutineManager.isUpdatingRoutineTag) onClose();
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
                {t("workspace.inspector.editRoutineTagOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{values.name || t("workspace.scope.routineTags")}"
              </span>
            </SheetTitle>
            <SheetDescription>
              {t("workspace.inspector.routineTagDescription")}
            </SheetDescription>
          </SheetHeader>
          <form
            autoComplete="off"
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={async event => {
              event.preventDefault();
              await updateRoutineTag();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-(--density-content-gap) overflow-y-auto p-(--density-content-padding)">
              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="routine-tag-inspector-name">
                  {t("workspace.fields.name")}
                </Label>
                <Input
                  id="routine-tag-inspector-name"
                  value={values.name}
                  autoComplete="off"
                  maxLength={128}
                  autoFocus
                  onChange={event => {
                    const name = event.currentTarget.value;

                    setValues(current => ({
                      ...current,
                      name,
                    }));
                  }}
                />
              </div>

              <div className="flex items-end gap-(--density-content-gap)">
                <div className="flex shrink-0 flex-col gap-(--density-field-label-gap)">
                  <Label>{t("workspace.fields.color")}</Label>
                  <ColorSelector
                    value={values.color}
                    onValueChange={color =>
                      setValues(current => ({ ...current, color }))
                    }
                    disabled={stationRoutineManager.isUpdatingRoutineTag}
                  />
                </div>

                <div className="flex shrink-0 flex-col gap-(--density-field-label-gap)">
                  <Label>{t("workspace.fields.icon")}</Label>
                  <SupportedIconTable
                    value={values.icon}
                    onValueChange={icon =>
                      setValues(current => ({ ...current, icon }))
                    }
                    disabled={stationRoutineManager.isUpdatingRoutineTag}
                  />
                </div>
              </div>
            </div>

            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border p-(--density-content-padding) sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  stationRoutineManager.isUpdatingRoutineTag ||
                  isLoadingRoutineTagDetail ||
                  values.name.trim().length === 0
                }
              >
                {stationRoutineManager.isUpdatingRoutineTag && <Spinner />}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={stationRoutineManager.isUpdatingRoutineTag}
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
            </SheetFooter>
          </form>
          <InspectorLoadingCover
            label={t("common.loading")}
            show={isLoadingRoutineTagDetail}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default RoutineTagInspector;
