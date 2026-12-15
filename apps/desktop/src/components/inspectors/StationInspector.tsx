import { useGetMyStationById } from "@packages/api/hooks/station.hook";
import type {
  AccessControlPermission,
  SupportedIcon,
} from "@packages/api/interfaces/enums";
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
import { Textarea } from "@packages/components/shadcn/textarea";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import type { StationNode } from "@packages/types/stationNode.type";
import type { UUID } from "crypto";
import { useEffect, useState } from "react";
import { useSession } from "@/hooks/useSession";
import { useStationRoutine } from "@/hooks/useStationRoutine";

interface StationInspectorProps {
  stationId: UUID;
  isOpen: boolean;
  onClose: () => void;
}

const StationInspector = ({
  stationId,
  isOpen,
  onClose,
}: StationInspectorProps) => {
  const { t } = useTranslation();
  const stationRoutineManager = useStationRoutine();
  const session = useSession();
  const stationQuery = useGetMyStationById(
    session.client ?? defaultClient,
    session.account?.publicId ?? "",
    isOpen ? { param: { stationId } } : undefined
  );

  const isLoadingStationDetail = isOpen && stationQuery.isLoading;
  const [values, setValues] = useState<{
    name: string;
    description: string;
    icon: SupportedIcon | null;
    headerBackgroundURL: string;
  }>({
    name: "",
    description: "",
    icon: null,
    headerBackgroundURL: "",
  });

  useEffect(() => {
    if (!isOpen) return;
    const data = stationQuery.data?.data;
    if (!data) return;

    const stationNode: StationNode = {
      ...data,
      id: data.id as UUID,
      isOpen: false,
      isExpanded: true,
      routines: [],
      routineTasks: [],
    };
    stationRoutineManager.upsertStationNode(stationNode);
    setValues({
      name: data.name,
      description: data.description,
      icon: data.icon,
      headerBackgroundURL: data.headerBackgroundURL ?? "",
    });
  }, [isOpen, stationId, stationQuery.data]);

  const updateStation = async () => {
    const name = values.name.trim();
    const description = values.description.trim();
    const headerBackgroundURL = values.headerBackgroundURL.trim();

    if (name.length === 0) return;

    try {
      await stationRoutineManager.updateStation(
        stationId,
        {
          name,
          description,
          ...(values.icon === null ? {} : { icon: values.icon }),
          ...(headerBackgroundURL.length === 0 ? {} : { headerBackgroundURL }),
        },
        {
          icon: values.icon === null,
          headerBackgroundURL: headerBackgroundURL.length === 0,
        }
      );
      toast.success(t("workspace.station.updated"));
      onClose();
    } catch (error) {
      toast.error(tError(error, t));
    }
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={open => {
        if (!open && !stationRoutineManager.isUpdatingStation) onClose();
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
                {t("workspace.inspector.editStationOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{values.name || t("workspace.trash.station")}"
              </span>
            </SheetTitle>
            <SheetDescription>
              {t("workspace.inspector.stationDescription")}
            </SheetDescription>
          </SheetHeader>
          <form
            noValidate
            autoComplete="off"
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={async event => {
              event.preventDefault();
              await updateStation();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-(--density-content-gap) overflow-y-auto p-(--density-content-padding)">
              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="station-inspector-name">
                  {t("workspace.fields.name")}
                </Label>
                <Input
                  id="station-inspector-name"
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

              <div className="flex flex-col gap-(--density-field-label-gap)">
                <Label htmlFor="station-inspector-description">
                  {t("workspace.fields.description")}
                </Label>
                <Textarea
                  id="station-inspector-description"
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

              <div className="flex items-end gap-(--density-content-gap)">
                <div className="flex shrink-0 flex-col gap-(--density-field-label-gap)">
                  <Label>{t("workspace.fields.icon")}</Label>
                  <SupportedIconTable
                    value={values.icon}
                    onValueChange={icon =>
                      setValues(current => ({ ...current, icon }))
                    }
                    disabled={stationRoutineManager.isUpdatingStation}
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-(--density-field-label-gap)">
                  <Label htmlFor="station-inspector-background">
                    {t("workspace.fields.backgroundUrl")}
                  </Label>
                  <Input
                    id="station-inspector-background"
                    type="url"
                    value={values.headerBackgroundURL}
                    autoComplete="off"
                    placeholder="https://"
                    onChange={event => {
                      const headerBackgroundURL = event.currentTarget.value;

                      setValues(current => ({
                        ...current,
                        headerBackgroundURL,
                      }));
                    }}
                  />
                </div>
              </div>
            </div>

            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border p-(--density-content-padding) sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  stationRoutineManager.isUpdatingStation ||
                  isLoadingStationDetail ||
                  values.name.trim().length === 0
                }
              >
                {stationRoutineManager.isUpdatingStation && <Spinner />}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={stationRoutineManager.isUpdatingStation}
                onClick={onClose}
              >
                {t("common.cancel")}
              </Button>
            </SheetFooter>
          </form>
          <InspectorLoadingCover
            label={t("common.loading")}
            show={isLoadingStationDetail}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default StationInspector;
