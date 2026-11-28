import {
  useGetMyStationById,
  useUpdateMyStationById,
} from "@packages/api/hooks/station.hook";
import type { SupportedIcon } from "@packages/api/interfaces/enums";
import SupportedIconTable from "@packages/components/commons/SupportedIconTable/SupportedIconTable";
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
import { useEffect, useState } from "react";

type StationInspectorProps = {
  stationId: string;
  isOpen: boolean;
  onClose: () => void;
  getStation: Parameters<typeof useGetMyStationById>[0];
  updateStation: Parameters<typeof useUpdateMyStationById>[0];
};

export const StationInspector = ({
  stationId,
  isOpen,
  onClose,
  getStation,
  updateStation,
}: StationInspectorProps) => {
  const { t } = useTranslation();
  const station = useGetMyStationById(
    getStation,
    isOpen ? { param: { stationId, isDeleted: false } } : undefined
  );
  const update = useUpdateMyStationById(updateStation);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<SupportedIcon | null>(null);
  const [headerBackgroundURL, setHeaderBackgroundURL] = useState("");

  useEffect(() => {
    const data = station.data?.data;
    if (!data) return;
    setName(data.name);
    setDescription(data.description);
    setIcon(data.icon);
    setHeaderBackgroundURL(data.headerBackgroundURL ?? "");
  }, [station.data]);

  const save = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length === 0) return;
    try {
      await update.mutateAsync({
        body: {
          stationId,
          values: {
            name: trimmedName,
            description: description.trim(),
            icon,
            headerBackgroundURL: headerBackgroundURL.trim() || null,
          },
        },
      });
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
                {t("workspace.inspector.editStationOf")}
              </span>
              <span className="min-w-0 truncate text-foreground">
                "{name || t("workspace.trash.station")}"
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
            onSubmit={event => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="station-inspector-name">
                  {t("workspace.fields.name")}
                </Label>
                <Input
                  id="station-inspector-name"
                  value={name}
                  autoComplete="off"
                  maxLength={128}
                  autoFocus
                  onChange={event => setName(event.currentTarget.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="station-inspector-description">
                  {t("workspace.fields.description")}
                </Label>
                <Textarea
                  id="station-inspector-description"
                  value={description}
                  maxLength={1024}
                  className="max-h-72 min-h-48 resize-y overflow-y-auto"
                  onChange={event => setDescription(event.currentTarget.value)}
                />
              </div>
              <div className="flex items-end gap-4">
                <div className="flex shrink-0 flex-col gap-2">
                  <Label>{t("workspace.fields.icon")}</Label>
                  <SupportedIconTable
                    value={icon}
                    onValueChange={setIcon}
                    disabled={update.isPending}
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Label htmlFor="station-inspector-background">
                    {t("workspace.fields.backgroundUrl")}
                  </Label>
                  <Input
                    id="station-inspector-background"
                    type="url"
                    value={headerBackgroundURL}
                    autoComplete="off"
                    placeholder="https://"
                    onChange={event =>
                      setHeaderBackgroundURL(event.currentTarget.value)
                    }
                  />
                </div>
              </div>
            </div>
            <SheetFooter className="shrink-0 flex-col gap-2 border-t border-border px-6 py-5 sm:flex-col sm:space-x-0">
              <Button
                type="submit"
                className="w-full"
                disabled={
                  update.isPending ||
                  station.isLoading ||
                  name.trim().length === 0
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
