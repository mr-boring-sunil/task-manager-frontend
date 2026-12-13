import React, { useMemo } from 'react';
import { PerformanceSample } from '../../types/metrics';
import { TradingAreaChart } from './TradingAreaChart';

interface CpuChartProps {
  data: PerformanceSample[];
  height?: number;
}

export const CpuChart: React.FC<CpuChartProps> = ({ data, height = 220 }) => {
  const series = useMemo(
    () =>
      (data || []).map((s) => ({
        timeStr: s.timeStr,
        value: Number.isFinite(s.cpu) ? s.cpu : 0,
      })),
    [data]
  );

  return (
    <TradingAreaChart
      data={series}
      gradientId="cpuGradient"
      seriesLabel="CPU Load"
      strokeColor="#f43f5e"
      height={height}
      fixedDomain={[0, 100]}
      domainOptions={{ minSpan: 5, clampMin: 0, clampMax: 100, paddingRatio: 0.2 }}
      formatTick={(v) => `${Number(v).toFixed(0)}%`}
      formatValue={(v) => `${Number(v).toFixed(1)}%`}
      emptyMessage="Awaiting telemetry data stream..."
    />
  );
};
