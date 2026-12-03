import { AccessControlPermission } from "@packages/api/interfaces/enums";
import { useVisualizeMyRoutineTaskPurposeCount } from "@/api/hooks/routineTask.hook";
import { IntChart } from "@packages/components/charts";
import { useTranslation } from "@packages/hooks/useTranslation";
import { ChartWidgetFrame } from "@/components/core/RoutineOverviewer/RoutineCharts/ChartWidgetFrame";
import type { RoutineTaskChartType } from "@/components/core/RoutineOverviewer/RoutineCharts/RoutineCharts";

interface RoutineTaskChartWidgetProps {
  chartType: RoutineTaskChartType;
  onChartTypeChange: (chartType: RoutineTaskChartType) => void;
  onRemove: () => void;
}

const RoutineTaskChartWidget = ({
  chartType,
  onChartTypeChange,
  onRemove,
}: RoutineTaskChartWidgetProps) => {
  const { t } = useTranslation();
  const options = [
    { value: "purposeCount", label: t("workspace.charts.purposeCounts") },
  ] satisfies { value: RoutineTaskChartType; label: string }[];
  const permission = AccessControlPermission.Owner;
  const purposeQuery = useVisualizeMyRoutineTaskPurposeCount(
    { param: { permission } },
    { enabled: chartType === "purposeCount" }
  );
  const points = purposeQuery.data?.data.data ?? [];
  const displayPoints =
    purposeQuery.isError || !points.some(point => point.value > 0)
      ? []
      : points;
  const data = { data: displayPoints };
  const series = {
    id: "routineTaskCount",
    label: t("workspace.scope.routineTasks"),
    color: "var(--chart-3)",
  };

  return (
    <ChartWidgetFrame
      title={t("workspace.charts.routineTask")}
      value={chartType}
      options={options}
      onValueChange={onChartTypeChange}
      onRemove={onRemove}
    >
      <IntChart
        ariaLabel={t("workspace.charts.chartLabel", {
          title: t("workspace.charts.routineTask"),
        })}
        chartType="column"
        data={data}
        emptyMessage={
          purposeQuery.isError
            ? t("workspace.charts.unableToLoadTaskPurposes")
            : t("workspace.charts.noData")
        }
        height={280}
        loading={purposeQuery.isPending}
        series={series}
        showLegend={false}
      />
    </ChartWidgetFrame>
  );
};

export default RoutineTaskChartWidget;
