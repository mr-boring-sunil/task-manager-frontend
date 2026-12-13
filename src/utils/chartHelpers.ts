export interface DynamicDomainOptions {
  minSpan?: number;
  clampMin?: number;
  clampMax?: number;
  paddingRatio?: number;
}

export interface SeriesStats {
  latest: number;
  first: number;
  min: number;
  max: number;
  avg: number;
  delta: number;
}

/**
 * Compute a tight Y-axis domain around visible telemetry values so small
 * fluctuations remain clearly legible like a live trading chart.
 */
export function computeDynamicDomain(
  values: number[],
  options: DynamicDomainOptions = {}
): [number, number] {
  const {
    minSpan = 4,
    clampMin,
    clampMax,
    paddingRatio = 0.2,
  } = options;

  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return [clampMin ?? 0, clampMax ?? minSpan];
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const rawSpan = max - min;
  const effectiveSpan = Math.max(rawSpan, minSpan);
  const extra = Math.max(0, minSpan - rawSpan) / 2;
  const pad = effectiveSpan * paddingRatio;

  let low = min - extra - pad;
  let high = max + extra + pad;

  if (clampMin !== undefined && low < clampMin) {
    low = clampMin;
  }
  if (clampMax !== undefined && high > clampMax) {
    high = clampMax;
  }

  if (high <= low) {
    high = low + minSpan;
  }

  return [Math.floor(low * 10) / 10, Math.ceil(high * 10) / 10];
}

/**
 * Compute summary ticker statistics (latest, min, max, avg, delta) for a series.
 */
export function computeSeriesStats(values: number[]): SeriesStats | null {
  const valid = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;

  const first = valid[0];
  const latest = valid[valid.length - 1];
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const sum = valid.reduce((acc, v) => acc + v, 0);

  return {
    latest,
    first,
    min,
    max,
    avg: sum / valid.length,
    delta: latest - first,
  };
}
