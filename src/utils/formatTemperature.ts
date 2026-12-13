export type TemperatureUnit = 'celsius' | 'fahrenheit';

export const TEMP_UNIT_KEY = 'rpi_taskmgr_temp_unit';

/**
 * Read persisted temperature unit preference from localStorage safely.
 */
export function getStoredTemperatureUnit(): TemperatureUnit {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(TEMP_UNIT_KEY);
    if (saved === 'fahrenheit' || saved === 'celsius') {
      return saved;
    }
  }
  return 'celsius';
}

/**
 * Convert a temperature value from Celsius to the target unit.
 */
export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === 'fahrenheit' ? (celsius * 9) / 5 + 32 : celsius;
}

/**
 * Return display unit symbol for the given temperature unit.
 */
export function getTemperatureUnitSymbol(unit: TemperatureUnit): '°C' | '°F' {
  return unit === 'fahrenheit' ? '°F' : '°C';
}

/**
 * Format a Celsius temperature reading in the target display unit.
 */
export function formatTemperature(
  celsius: number | null | undefined,
  unit: TemperatureUnit = getStoredTemperatureUnit(),
  decimals = 1
): string {
  if (celsius === null || celsius === undefined || isNaN(celsius)) {
    return 'N/A';
  }
  const converted = convertTemperature(celsius, unit);
  return `${converted.toFixed(decimals)} ${getTemperatureUnitSymbol(unit)}`;
}
