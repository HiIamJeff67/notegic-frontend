import { Button } from "@packages/components/shadcn/button";
import { Checkbox } from "@packages/components/shadcn/checkbox";
import FunctionBar from "@packages/components/commons/FunctionBar/FunctionBar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@packages/components/shadcn/popover";
import { Separator } from "@packages/components/shadcn/separator";
import {
  SidebarTrigger,
  useSidebar,
} from "@packages/components/shadcn/sidebar";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@packages/components/shadcn/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@packages/components/shadcn/tooltip";
import { ChartNoAxesCombined, Tags } from "lucide-react";
import {
  type ComponentPropsWithoutRef,
  forwardRef,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import {
  RoutineIcon,
  RoutineTaskIcon,
  StationIcon,
} from "@packages/components/icons/WorkspaceEntityIcons";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import { useTranslation } from "@packages/hooks/useTranslation";

type RoutineScopeBarProps = {
  onOpenAddChart?: () => void;
  showAddChart?: boolean;
  showStationStatus?: boolean;
};

type StatusPillProps = ComponentPropsWithoutRef<"button"> & {
  icon: ReactNode;
  presentCount: number;
  totalCount: number;
  title: string;
};

const RoutineScopeBar = ({
  onOpenAddChart,
  showAddChart = true,
  showStationStatus = true,
}: RoutineScopeBarProps) => {
  const { t } = useTranslation();
  const sidebarManager = useSidebar();
  const stationRoutineManager = useStationRoutine();

  const [pendingStationIds, setPendingStationIds] = useState(
    stationRoutineManager.presence.stationIds
  );
  const [pendingRoutineTagIds, setPendingRoutineTagIds] = useState(
    stationRoutineManager.presence.routineTagIds
  );
  const [pendingShowUntaggedRoutines, setPendingShowUntaggedRoutines] =
    useState(stationRoutineManager.presence.showUntaggedRoutines);
  const [openFilter, setOpenFilter] = useState<
    "stations" | "routineTags" | null
  >(null);

  useEffect(() => {
    setPendingStationIds(stationRoutineManager.presence.stationIds);
  }, [stationRoutineManager.presence.stationIds]);

  useEffect(() => {
    setPendingRoutineTagIds(stationRoutineManager.presence.routineTagIds);
    setPendingShowUntaggedRoutines(
      stationRoutineManager.presence.showUntaggedRoutines
    );
  }, [
    stationRoutineManager.presence.routineTagIds,
    stationRoutineManager.presence.showUntaggedRoutines,
  ]);

  return (
    <FunctionBar
      className="@container"
      start={
        <>
          {sidebarManager.isMobile && (
            <SidebarTrigger variant="bar" size="bar" />
          )}
          {showAddChart && onOpenAddChart && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="bar"
                  size="bar"
                  aria-label={t("workspace.scope.addChart")}
                  onClick={onOpenAddChart}
                >
                  <ChartNoAxesCombined />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {t("workspace.scope.addCharts")}
              </TooltipContent>
            </Tooltip>
          )}
        </>
      }
      end={
        <>
          <div className="flex shrink-0 items-center">
            {showStationStatus && (
              <Popover
                open={openFilter === "stations"}
                onOpenChange={open => {
                  setOpenFilter(open ? "stations" : null);
                  if (!open) return;
                  setPendingStationIds(
                    stationRoutineManager.presence.stationIds
                  );
                }}
              >
                <PopoverTrigger asChild>
                  <StatusPill
                    icon={<StationIcon size={14} />}
                    presentCount={stationRoutineManager.visibleStations.length}
                    totalCount={
                      stationRoutineManager.statusSummary.totalStations
                    }
                    title={t("workspace.scope.stations")}
                  />
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 rounded-sm p-0">
                  <div className="flex h-(--density-two-line-row-height) flex-col justify-center border-b px-3">
                    <p className="text-sm font-medium">
                      {t("workspace.scope.presentStations")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("workspace.scope.stationsShown", {
                        shown: stationRoutineManager.presence.stationIds.length,
                        total: stationRoutineManager.stations.length,
                      })}
                    </p>
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1">
                    {stationRoutineManager.stations.map(station => (
                      <label
                        key={station.id}
                        className="flex h-(--density-menu-item-height) cursor-default items-center gap-2 rounded-sm px-2 hover:bg-accent/50"
                      >
                        <Checkbox
                          checked={pendingStationIds.includes(station.id)}
                          onCheckedChange={() => {
                            setPendingStationIds(previousStationIds =>
                              previousStationIds.includes(station.id)
                                ? previousStationIds.filter(
                                    id => id !== station.id
                                  )
                                : [...previousStationIds, station.id]
                            );
                          }}
                        />
                        {station.icon ? (
                          <span className="shrink-0 text-sm">
                            {station.icon}
                          </span>
                        ) : (
                          <StationIcon size={14} />
                        )}
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {station.name}
                        </span>
                        <span className="tabular-nums text-xs text-muted-foreground">
                          {station.routineCount}
                        </span>
                      </label>
                    ))}
                    {stationRoutineManager.stations.length === 0 && (
                      <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                        {t("workspace.scope.noStations")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t px-3 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-sm"
                      onClick={() => setOpenFilter(null)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-sm"
                      onClick={() => {
                        setOpenFilter(null);
                        const currentStationIds = [
                          ...stationRoutineManager.presence.stationIds,
                        ].sort();
                        const nextStationIds = [...pendingStationIds].sort();
                        const hasChanged =
                          currentStationIds.length !== nextStationIds.length ||
                          currentStationIds.some(
                            (stationId, index) =>
                              stationId !== nextStationIds[index]
                          );
                        if (!hasChanged) return;

                        stationRoutineManager.setStationPresence(
                          pendingStationIds
                        );
                      }}
                    >
                      {t("workspace.scope.filter")}
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            )}
            <StatusPill
              disabled
              icon={<RoutineIcon className="size-3.5" />}
              presentCount={stationRoutineManager.visibleRoutines.length}
              totalCount={stationRoutineManager.statusSummary.totalRoutines}
              title={t("workspace.scope.routines")}
            />
            <Popover
              open={openFilter === "routineTags"}
              onOpenChange={open => {
                setOpenFilter(open ? "routineTags" : null);
                if (!open) return;
                setPendingRoutineTagIds(
                  stationRoutineManager.presence.routineTagIds
                );
                setPendingShowUntaggedRoutines(
                  stationRoutineManager.presence.showUntaggedRoutines
                );
              }}
            >
              <PopoverTrigger asChild>
                <StatusPill
                  icon={<Tags className="size-3.5" />}
                  presentCount={stationRoutineManager.visibleRoutineTags.length}
                  totalCount={
                    stationRoutineManager.statusSummary.totalRoutineTags
                  }
                  title={t("workspace.scope.routineTags")}
                />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 rounded-sm p-0">
                <div className="flex h-(--density-two-line-row-height) flex-col justify-center border-b px-3">
                  <p className="text-sm font-medium">
                    {t("workspace.scope.presentRoutineTags")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("workspace.scope.tagsShown", {
                      shown:
                        stationRoutineManager.presence.routineTagIds.length,
                      total: stationRoutineManager.routineTags.length,
                    })}
                  </p>
                </div>
                <div className="max-h-64 overflow-y-auto p-1">
                  {stationRoutineManager.routineTags.map(routineTag => (
                    <label
                      key={routineTag.id}
                      className="flex h-(--density-menu-item-height) cursor-default items-center gap-2 rounded-sm px-2 hover:bg-accent/50"
                    >
                      <Checkbox
                        checked={pendingRoutineTagIds.includes(routineTag.id)}
                        onCheckedChange={() => {
                          setPendingRoutineTagIds(previousRoutineTagIds =>
                            previousRoutineTagIds.includes(routineTag.id)
                              ? previousRoutineTagIds.filter(
                                  id => id !== routineTag.id
                                )
                              : [...previousRoutineTagIds, routineTag.id]
                          );
                        }}
                      />
                      <span
                        className="size-2.5 shrink-0 rounded-full border border-foreground/15"
                        style={{ backgroundColor: routineTag.color }}
                      />
                      {routineTag.icon && (
                        <span className="shrink-0 text-sm">
                          {routineTag.icon}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {routineTag.name}
                      </span>
                      <span className="tabular-nums text-xs text-muted-foreground">
                        {routineTag.routineCount}
                      </span>
                    </label>
                  ))}
                  {stationRoutineManager.routineTags.length === 0 && (
                    <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                      {t("workspace.scope.noRoutineTags")}
                    </p>
                  )}
                  <Separator className="my-1.5" />
                  <label className="flex h-(--density-menu-item-height) cursor-default items-center gap-2 rounded-sm px-2 hover:bg-accent/50">
                    <Checkbox
                      checked={pendingShowUntaggedRoutines}
                      onCheckedChange={() =>
                        setPendingShowUntaggedRoutines(
                          currentValue => !currentValue
                        )
                      }
                    />
                    <span className="text-sm">
                      {t("workspace.scope.untaggedRoutines")}
                    </span>
                  </label>
                </div>
                <div className="flex items-center justify-end gap-2 border-t px-3 py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-sm"
                    onClick={() => setOpenFilter(null)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-sm"
                    onClick={() => {
                      setOpenFilter(null);
                      const currentRoutineTagIds = [
                        ...stationRoutineManager.presence.routineTagIds,
                      ].sort();
                      const nextRoutineTagIds = [
                        ...pendingRoutineTagIds,
                      ].sort();
                      const hasChanged =
                        currentRoutineTagIds.length !==
                          nextRoutineTagIds.length ||
                        currentRoutineTagIds.some(
                          (routineTagId, index) =>
                            routineTagId !== nextRoutineTagIds[index]
                        ) ||
                        stationRoutineManager.presence.showUntaggedRoutines !==
                          pendingShowUntaggedRoutines;
                      if (!hasChanged) return;

                      stationRoutineManager.setRoutineTagPresence(
                        pendingRoutineTagIds
                      );
                      if (
                        stationRoutineManager.presence.showUntaggedRoutines !==
                        pendingShowUntaggedRoutines
                      ) {
                        stationRoutineManager.toggleUntaggedRoutines();
                      }
                    }}
                  >
                    {t("workspace.scope.filter")}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <StatusPill
              disabled
              icon={<RoutineTaskIcon className="size-3.5" />}
              presentCount={stationRoutineManager.visibleRoutineTasks.length}
              totalCount={stationRoutineManager.statusSummary.totalRoutineTasks}
              title={t("workspace.scope.routineTasks")}
            />
          </div>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <ToggleGroup
            type="single"
            value={stationRoutineManager.timeRailScale}
            onValueChange={value => {
              if (value === "day" || value === "week" || value === "month") {
                stationRoutineManager.setTimeRailScale(value);
              }
            }}
            variant="bar"
            size="bar"
            className="shrink-0 gap-0"
          >
            <ToggleGroupItem value="day" className="@max-[480px]:text-[10px]">
              <span className="@max-[480px]:hidden">
                {t("workspace.scope.daily")}
              </span>
              <span className="hidden @max-[480px]:inline">
                {t("workspace.scope.dailyShort")}
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem value="week" className="@max-[480px]:text-[10px]">
              <span className="@max-[480px]:hidden">
                {t("workspace.scope.weekly")}
              </span>
              <span className="hidden @max-[480px]:inline">
                {t("workspace.scope.weeklyShort")}
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem value="month" className="@max-[480px]:text-[10px]">
              <span className="@max-[480px]:hidden">
                {t("workspace.scope.monthly")}
              </span>
              <span className="hidden @max-[480px]:inline">
                {t("workspace.scope.monthlyShort")}
              </span>
            </ToggleGroupItem>
          </ToggleGroup>
        </>
      }
    />
  );
};

const StatusPill = forwardRef<HTMLButtonElement, StatusPillProps>(
  ({ icon, presentCount, totalCount, title, ...props }, ref) => {
    const { t } = useTranslation();
    return (
      <Button
        ref={ref}
        type="button"
        variant="bar"
        size="bar"
        {...props}
        className="gap-1 tabular-nums @max-[480px]:text-[10px]"
        aria-label={t("workspace.scope.presentSummary", {
          title,
          shown: presentCount,
          total: totalCount,
        })}
      >
        {icon}
        {presentCount}
      </Button>
    );
  }
);
StatusPill.displayName = "StatusPill";

export default RoutineScopeBar;
