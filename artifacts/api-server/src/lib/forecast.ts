const FORECAST_CACHE_MS = 60 * 60 * 1000;
/** Zimbabwe is UTC+2 all year (no daylight saving). */
const LOCAL_OFFSET_MS = 2 * 60 * 60 * 1000;

export type ForecastDay = {
  date: string;
  minTempC: number | null;
  maxTempC: number | null;
  precipitationMm: number;
  maxWindKmh: number | null;
  humidityPercent: number | null;
  symbol: string | null;
};

export type Forecast = { issuedAt: string | null; days: ForecastDay[] };

type MetEntry = {
  time?: string;
  data?: {
    instant?: { details?: { air_temperature?: number; wind_speed?: number; relative_humidity?: number } };
    next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
    next_6_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
  };
};

const cache = new Map<string, { expiresAt: number; value: Forecast }>();

/** Daily summaries (local Zimbabwe dates) built from MET Norway's hourly/6-hourly location forecast. */
export async function getDailyForecast(latitude: number, longitude: number): Promise<Forecast> {
  const lat = latitude.toFixed(3);
  const lon = longitude.toFixed(3);
  const key = `${lat},${lon}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
  url.searchParams.set("lat", lat);
  url.searchParams.set("lon", lon);
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "VunaCloudAI/0.1" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Weather provider returned ${response.status}`);
  const payload = (await response.json()) as { properties?: { meta?: { updated_at?: string }; timeseries?: MetEntry[] } };
  const series = (payload.properties?.timeseries ?? []).filter((entry) => entry.time);
  if (!series.length) throw new Error("Weather provider returned no forecast");

  const byDay = new Map<string, { temps: number[]; winds: number[]; humidity: number[]; rain: number; symbols: Array<{ hour: number; symbol: string }> }>();
  series.forEach((entry, index) => {
    const time = new Date(entry.time!).getTime();
    const local = new Date(time + LOCAL_OFFSET_MS);
    const date = local.toISOString().slice(0, 10);
    const hour = local.getUTCHours();
    const day = byDay.get(date) ?? { temps: [], winds: [], humidity: [], rain: 0, symbols: [] };
    const details = entry.data?.instant?.details;
    if (details?.air_temperature != null) day.temps.push(details.air_temperature);
    if (details?.wind_speed != null) day.winds.push(details.wind_speed * 3.6);
    if (details?.relative_humidity != null) day.humidity.push(details.relative_humidity);
    // Count each precipitation period once: hourly steps use next_1_hours, coarser steps use next_6_hours.
    const nextTime = series[index + 1]?.time ? new Date(series[index + 1].time!).getTime() : null;
    const stepHours = nextTime ? (nextTime - time) / 3_600_000 : 6;
    const period = stepHours <= 1 ? entry.data?.next_1_hours : entry.data?.next_6_hours;
    day.rain += period?.details?.precipitation_amount ?? 0;
    const symbol = entry.data?.next_6_hours?.summary?.symbol_code ?? entry.data?.next_1_hours?.summary?.symbol_code;
    if (symbol) day.symbols.push({ hour, symbol });
    byDay.set(date, day);
  });

  const days: ForecastDay[] = [...byDay.entries()]
    .filter(([, day]) => day.temps.length >= 2)
    .slice(0, 7)
    .map(([date, day]) => {
      const midday = [...day.symbols].sort((a, b) => Math.abs(a.hour - 12) - Math.abs(b.hour - 12))[0];
      return {
        date,
        minTempC: day.temps.length ? Math.round(Math.min(...day.temps)) : null,
        maxTempC: day.temps.length ? Math.round(Math.max(...day.temps)) : null,
        precipitationMm: Number(day.rain.toFixed(1)),
        maxWindKmh: day.winds.length ? Math.round(Math.max(...day.winds)) : null,
        humidityPercent: day.humidity.length ? Math.round(day.humidity.reduce((a, b) => a + b, 0) / day.humidity.length) : null,
        symbol: midday?.symbol ?? null,
      };
    });

  const value: Forecast = { issuedAt: payload.properties?.meta?.updated_at ?? null, days };
  cache.set(key, { expiresAt: Date.now() + FORECAST_CACHE_MS, value });
  return value;
}
