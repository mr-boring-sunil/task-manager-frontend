import React, { useMemo } from 'react';
import { PerformanceSample } from '../../types/metrics';
import { TradingAreaChart } from './TradingAreaChart';

interface MemoryChartProps {
  data: PerformanceSample[];
  height?: number;
}

export const MemoryChart: React.FC<MemoryChartProps> = ({ data, height = 220 }) => {
  const series = useMemo(
    () =>
      (data || []).map((s) => ({
        timeStr: s.timeStr,
        value: Number.isFinite(s.memory) ? s.memory : 0,
      })),
    [data]
  );

  return (
    <TradingAreaChart
      data={series}
      gradientId="memGradient"
      seriesLabel="RAM Used"
      strokeColor="#38bdf8"
      height={height}
      fixedDomain={[0, 100]}
      domainOptions={{ minSpan: 4, clampMin: 0, clampMax: 100, paddingRatio: 0.25 }}
      formatTick={(v) => `${Number(v).toFixed(0)}%`}
      formatValue={(v) => `${Number(v).toFixed(1)}%`}
      emptyMessage="Awaiting telemetry data stream..."
    />
  );
};
