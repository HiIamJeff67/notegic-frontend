import { BarChart } from "@ui/charts/BarChart/BarChart";
import type {
  TwoDimensionalChartType,
  TwoDimensionalData,
} from "@ui/charts/BaseChart/BaseChart.type";
import { ColumnChart } from "@ui/charts/ColumnChart/ColumnChart";
import { toCartesianChartData } from "@ui/charts/cartesian";
import type {
  ChartActive,
  ChartMargin,
  ChartSeries,
  ChartTooltipContext,
  ChartValueMode,
} from "@ui/charts/chart.type";
import { LineChart } from "@ui/charts/LineChart/LineChart";
import { PieChart } from "@ui/charts/PieChart/PieChart";
import { toPieChartData } from "@ui/charts/PieChart/PieChart.type";
import type { CSSProperties, ReactNode } from "react";

export interface BaseChartProps<TMeta = unknown> {
  data: TwoDimensionalData<TMeta>;
  chartType: TwoDimensionalChartType;
  series: ChartSeries;
  className?: string;
  style?: CSSProperties;
  height?: number | string;
  width?: number | string;
  ariaLabel?: string;
  loading?: boolean;
  emptyMessage?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  tooltip?: (context: ChartTooltipContext<TMeta>) => ReactNode;
  onActiveChange?: (active: ChartActive<TMeta> | null) => void;
  margin?: Partial<ChartMargin>;
  valueDomain?: [number, number];
  formatX?: (value: string) => string;
  formatY?: (value: number) => string;
  maxXAxisLabels?: number;
  valueMode?: ChartValueMode;
  innerRadiusRatio?: number;
}

export function BaseChart<TMeta = unknown>({
  data,
  chartType,
  series,
  innerRadiusRatio,
  valueMode,
  ...props
}: BaseChartProps<TMeta>) {
  if (chartType === "pie") {
    return (
      <PieChart
        {...props}
        data={toPieChartData(data)}
        innerRadiusRatio={innerRadiusRatio}
        valueMode={valueMode}
      />
    );
  }

  const cartesianData = toCartesianChartData(data, series);

  if (chartType === "bar") {
    return <BarChart {...props} data={cartesianData} valueMode={valueMode} />;
  }

  if (chartType === "column") {
    return (
      <ColumnChart {...props} data={cartesianData} valueMode={valueMode} />
    );
  }

  return <LineChart {...props} data={cartesianData} valueMode={valueMode} />;
}

export function IntChart<TMeta = unknown>({
  ...props
}: Omit<BaseChartProps<TMeta>, "valueMode">) {
  return <BaseChart {...props} valueMode="integer" />;
}

export function FloatChart<TMeta = unknown>({
  ...props
}: Omit<BaseChartProps<TMeta>, "valueMode">) {
  return <BaseChart {...props} valueMode="continuous" />;
}
