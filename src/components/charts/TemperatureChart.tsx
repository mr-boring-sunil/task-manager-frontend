import React, { useMemo } from 'react';
import { PerformanceSample } from '../../types/metrics';
import { useTemperatureUnit } from '../../context/BackendContext';
import {
  TemperatureUnit,
  convertTemperature,
  getTemperatureUnitSymbol,
} from '../../utils/formatTemperature';
import { TradingAreaChart } from './TradingAreaChart';

interface TemperatureChartProps {
  data: PerformanceSample[];
  isAvailable: boolean;
  height?: number;
  unit?: TemperatureUnit;
}

export const TemperatureChart: React.FC<TemperatureChartProps> = ({
  data,
  isAvailable,
  height = 220,
  unit,
}) => {
  const storedUnit = useTemperatureUnit();
  const activeUnit = unit ?? storedUnit;
  const unitSymbol = getTemperatureUnitSymbol(activeUnit);

  const series = useMemo(
    () =>
      (data || [])
        .filter((d) => typeof d.temperature === 'number' && !isNaN(d.temperature))
        .map((d) => ({
          timeStr: d.timeStr,
          value: convertTemperature(d.temperature as number, activeUnit),
        })),
    [data, activeUnit]
  );

  if (!isAvailable) {
    return (
      <div
        className="flex flex-col items-center justify-center p-6 text-center text-slate-500 bg-slate-900/50 rounded-xl border border-slate-800"
        style={{ height }}
      >
        <span className="text-xs font-mono font-medium text-slate-400">
          Temperature sensor unavailable
        </span>
        <span className="text-[11px] text-slate-500 mt-1">
          No hardware thermal sensor detected on host
        </span>
      </div>
    );
  }

  const fixedDomain: [number, number] = [
    Math.round(convertTemperature(30, activeUnit)),
    Math.round(convertTemperature(85, activeUnit)),
  ];

  const minSpan = activeUnit === 'fahrenheit' ? 5 : 3;

  return (
    <TradingAreaChart
      data={series}
      gradientId="tempGradient"
      seriesLabel="CPU Core Temp"
      strokeColor="#f59e0b"
      height={height}
      fixedDomain={fixedDomain}
      domainOptions={{ minSpan, paddingRatio: 0.25 }}
      formatTick={(v) => `${Number(v).toFixed(0)}${unitSymbol}`}
      formatValue={(v) => `${Number(v).toFixed(1)} ${unitSymbol}`}
      emptyMessage="Collecting thermal readings..."
    />
  );
};
