import { AccessControlPermission } from "@packages/api/interfaces/enums";
import { useVisualizeMyTotalCount } from "@/api/hooks/station.hook";
import { IntChart } from "@packages/components/charts";
import { useTranslation } from "@packages/hooks/useTranslation";
import { ChartWidgetFrame } from "@/components/core/RoutineOverviewer/RoutineCharts/ChartWidgetFrame";
import type { OverallChartType } from "@/components/core/RoutineOverviewer/RoutineCharts/RoutineCharts";

interface OverallChartWidgetProps {
  chartType: OverallChartType;
  onChartTypeChange: (chartType: OverallChartType) => void;
  onRemove: () => void;
}

const OverallChartWidget = ({
  chartType,
  onChartTypeChange,
  onRemove,
}: OverallChartWidgetProps) => {
  const { t } = useTranslation();
  const query = useVisualizeMyTotalCount({
    param: { permission: AccessControlPermission.Owner },
  });
  const points = query.data?.data.data ?? [];
  const displayPoints =
    query.isError || !points.some(point => point.value > 0) ? [] : points;

  return (
    <ChartWidgetFrame
      title={t("workspace.charts.overall")}
      value={chartType}
      options={[
        { value: "totalCount", label: t("workspace.charts.totalCounts") },
      ]}
      onValueChange={onChartTypeChange}
      onRemove={onRemove}
    >
      <IntChart
        ariaLabel={t("workspace.charts.workspaceTotals")}
        chartType="column"
        data={{ data: displayPoints }}
        emptyMessage={
          query.isError
            ? t("workspace.charts.unableToLoadTotals")
            : t("workspace.charts.noData")
        }
        height={280}
        loading={query.isPending}
        series={{
          id: "totalCount",
          label: t("workspace.charts.total"),
          color: "var(--chart-1)",
        }}
        showLegend={false}
      />
    </ChartWidgetFrame>
  );
};

export default OverallChartWidget;
