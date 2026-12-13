import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from 'recharts';
import { PerformanceSample } from '../../types/metrics';
import { formatRate } from '../../utils/formatBytes';
import { computeSeriesStats } from '../../utils/chartHelpers';

interface NetworkChartProps {
  data: PerformanceSample[];
  height?: number;
}

export const NetworkChart: React.FC<NetworkChartProps> = ({ data, height = 220 }) => {
  const chartData = useMemo(() => {
    return (data || []).map((s) => ({
      ...s,
      networkRxBytesPerSec: Math.max(0, s.networkRxBytesPerSec || 0),
      networkTxBytesPerSec: Math.max(0, s.networkTxBytesPerSec || 0),
    }));
  }, [data]);

  const rxStats = useMemo(
    () => computeSeriesStats(chartData.map((d) => d.networkRxBytesPerSec)),
    [chartData]
  );
  const txStats = useMemo(
    () => computeSeriesStats(chartData.map((d) => d.networkTxBytesPerSec)),
    [chartData]
  );

  if (!chartData || chartData.length === 0 || !rxStats || !txStats) {
    return (
      <div
        className="flex items-center justify-center text-xs font-mono text-slate-500 bg-slate-900/50 rounded-xl border border-slate-800"
        style={{ height }}
      >
        Awaiting network stream...
      </div>
    );
  }

  const lastIndex = chartData.length - 1;
  const chartHeight = Math.max(140, height - 28);

  return (
    <div className="w-full space-y-2">
      {/* Trading Ticker Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            RX Peak: <strong className="text-emerald-400">{formatRate(rxStats.max)}</strong>
          </span>
          <span>
            TX Peak: <strong className="text-sky-400">{formatRate(txStats.max)}</strong>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span>
            Now RX: <strong className="text-slate-200">{formatRate(rxStats.latest)}</strong>
          </span>
          <span>
            TX: <strong className="text-slate-200">{formatRate(txStats.latest)}</strong>
          </span>
        </div>
      </div>

      <div className="w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id="rxGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="txGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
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
              width={58}
              stroke="#64748b"
              tick={{ fontSize: 10, fontFamily: 'monospace' }}
              tickFormatter={(v) => formatRate(v, 0)}
              tickLine={false}
              axisLine={false}
              domain={[0, (dataMax: number) => Math.max(dataMax * 1.15, 1024)]}
              allowDataOverflow={false}
            />
            <ReferenceLine
              y={rxStats.latest}
              stroke="#10b981"
              strokeDasharray="3 3"
              strokeOpacity={0.45}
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
              formatter={(val: any, name: any) => [
                formatRate(Number(val) || 0),
                name === 'networkRxBytesPerSec' ? 'Download (RX)' : 'Upload (TX)',
              ]}
              labelFormatter={(label) => `Time: ${label}`}
            />
            <Legend
              verticalAlign="top"
              height={26}
              formatter={(value) => (
                <span className="text-xs font-mono text-slate-300">
                  {value === 'networkRxBytesPerSec' ? 'Download (RX)' : 'Upload (TX)'}
                </span>
              )}
            />
            <Area
              type="linear"
              dataKey="networkRxBytesPerSec"
              stroke="#10b981"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#rxGradient)"
              name="networkRxBytesPerSec"
              isAnimationActive={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#0f172a', fill: '#10b981' }}
              dot={(dotProps: any) => {
                if (dotProps.index !== lastIndex) return <g key={`rx-${dotProps.index}`} />;
                return (
                  <circle
                    key={`rx-last-${dotProps.index}`}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    r={3.5}
                    fill="#10b981"
                    stroke="#0f172a"
                    strokeWidth={1.5}
                  />
                );
              }}
            />
            <Area
              type="linear"
              dataKey="networkTxBytesPerSec"
              stroke="#38bdf8"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#txGradient)"
              name="networkTxBytesPerSec"
              isAnimationActive={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#0f172a', fill: '#38bdf8' }}
              dot={(dotProps: any) => {
                if (dotProps.index !== lastIndex) return <g key={`tx-${dotProps.index}`} />;
                return (
                  <circle
                    key={`tx-last-${dotProps.index}`}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    r={3.5}
                    fill="#38bdf8"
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
