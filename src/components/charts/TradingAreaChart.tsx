import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  computeDynamicDomain,
  computeSeriesStats,
  DynamicDomainOptions,
} from '../../utils/chartHelpers';

export interface TradingSeriesPoint {
  timeStr: string;
  value: number;
}

interface TradingAreaChartProps {
  data: TradingSeriesPoint[];
  gradientId: string;
  seriesLabel: string;
  strokeColor: string;
  height?: number;
  fixedDomain: [number, number];
  domainOptions?: DynamicDomainOptions;
  formatTick: (value: number) => string;
  formatValue: (value: number) => string;
  formatDelta?: (delta: number) => string;
  emptyMessage?: string;
}

export const TradingAreaChart: React.FC<TradingAreaChartProps> = ({
  data,
  gradientId,
  seriesLabel,
  strokeColor,
  height = 220,
  fixedDomain,
  domainOptions,
  formatTick,
  formatValue,
  formatDelta,
  emptyMessage = 'Awaiting telemetry data stream...',
}) => {
  const [autoScale, setAutoScale] = useState<boolean>(true);

  const values = useMemo(() => data.map((d) => d.value), [data]);
  const stats = useMemo(() => computeSeriesStats(values), [values]);
  const yDomain = useMemo<[number, number]>(() => {
    if (!autoScale) return fixedDomain;
    return computeDynamicDomain(values, domainOptions);
  }, [autoScale, fixedDomain, values, domainOptions]);

  if (!data || data.length === 0 || !stats) {
    return (
      <div
        className="flex items-center justify-center text-xs font-mono text-slate-500 bg-slate-900/50 rounded-xl border border-slate-800"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const isUp = stats.delta > 0.05;
  const isDown = stats.delta < -0.05;
  const deltaColor = isUp
    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
    : isDown
    ? 'text-rose-400 bg-rose-500/10 border-rose-500/25'
    : 'text-slate-400 bg-slate-800/80 border-slate-700';
  const deltaPrefix = stats.delta > 0 ? '+' : '';
  const deltaArrow = isUp ? '▲' : isDown ? '▼' : '•';
  const deltaText = formatDelta
    ? `${deltaArrow} ${deltaPrefix}${formatDelta(stats.delta)}`
    : `${deltaArrow} ${deltaPrefix}${formatValue(stats.delta)}`;

  const lastIndex = data.length - 1;
  const chartHeight = Math.max(140, height - 28);

  return (
    <div className="w-full space-y-2">
      {/* Trading Ticker Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span>
            L: <strong className="text-slate-200">{formatValue(stats.min)}</strong>
          </span>
          <span>
            Avg: <strong className="text-slate-200">{formatValue(stats.avg)}</strong>
          </span>
          <span>
            H: <strong className="text-slate-200">{formatValue(stats.max)}</strong>
          </span>
          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${deltaColor}`}>
            {deltaText}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAutoScale((prev) => !prev)}
          className="px-2 py-0.5 rounded border border-slate-700 bg-slate-850 hover:bg-slate-800 text-[10px] text-slate-300 transition"
          title={
            autoScale
              ? 'Auto-zoomed to highlight variation. Click for fixed scale.'
              : 'Fixed full scale. Click to auto-fit variation.'
          }
        >
          Scale: {autoScale ? 'Auto' : 'Fixed'}
        </button>
      </div>

      {/* Chart Area */}
      <div className="w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.35} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis
              dataKey="timeStr"
              stroke="#64748b"
              tick={{ fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              orientation="right"
              width={48}
              domain={yDomain}
              stroke="#64748b"
              tick={{ fontSize: 10, fontFamily: 'monospace' }}
              tickFormatter={formatTick}
              tickLine={false}
              axisLine={false}
            />
            <ReferenceLine
              y={stats.latest}
              stroke={strokeColor}
              strokeDasharray="3 3"
              strokeOpacity={0.6}
            />
            <Tooltip
              cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }}
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: '0.75rem',
                fontSize: '12px',
                fontFamily: 'monospace',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
              }}
              formatter={(val: any) => [formatValue(Number(val)), seriesLabel]}
              labelFormatter={(label) => `Time: ${label}`}
            />
            <Area
              type="linear"
              dataKey="value"
              stroke={strokeColor}
              strokeWidth={2}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#0f172a', fill: strokeColor }}
              dot={(dotProps: any) => {
                if (dotProps.index !== lastIndex) {
                  return <g key={dotProps.index} />;
                }
                return (
                  <circle
                    key={`last-${dotProps.index}`}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    r={3.5}
                    fill={strokeColor}
                    stroke="#0f172a"
                    strokeWidth={1.5}
                  />
                );
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
