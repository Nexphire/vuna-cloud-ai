import { fromUrl } from "geotiff";
import proj4 from "proj4";

const WEATHER_CACHE_MS = 3 * 60 * 60 * 1000;
const NDVI_CACHE_MS = 12 * 60 * 60 * 1000;
const MAX_SCENE_AGE_MS = 120 * 24 * 60 * 60 * 1000;

type WeatherReading = {
  observedAt: string | null;
  temperatureC: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
};

type NdviReading = {
  score: number | null;
  observedAt: string | null;
  status: "available" | "no_recent_scene" | "unavailable";
};

const weatherCache = new Map<string, { expiresAt: number; value: WeatherReading }>();
const ndviCache = new Map<string, { expiresAt: number; value: NdviReading }>();

function validCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

async function getWeather(latitude: number, longitude: number): Promise<WeatherReading> {
  const roundedLat = latitude.toFixed(4);
  const roundedLon = longitude.toFixed(4);
  const key = `${roundedLat},${roundedLon}`;
  const cached = weatherCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
  url.searchParams.set("lat", roundedLat);
  url.searchParams.set("lon", roundedLon);
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "VunaCloudAI/0.1",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Weather provider returned ${response.status}`);

  const payload = (await response.json()) as {
    properties?: {
      timeseries?: Array<{
        time?: string;
        data?: {
          instant?: { details?: { air_temperature?: number; wind_speed?: number } };
          next_1_hours?: { details?: { precipitation_amount?: number } };
        };
      }>;
    };
  };
  const current = payload.properties?.timeseries?.[0];
  const details = current?.data?.instant?.details;
  if (!current || !details) throw new Error("Weather provider returned an unexpected response");

  const reading: WeatherReading = {
    observedAt: current.time ?? null,
    temperatureC: details.air_temperature ?? null,
    precipitationMm: current.data?.next_1_hours?.details?.precipitation_amount ?? null,
    windSpeedKmh:
      details.wind_speed == null ? null : Number((details.wind_speed * 3.6).toFixed(1)),
  };
  weatherCache.set(key, { expiresAt: Date.now() + WEATHER_CACHE_MS, value: reading });
  return reading;
}

async function searchSentinelScenes(latitude: number, longitude: number) {
  const end = new Date();
  const start = new Date(end.getTime() - MAX_SCENE_AGE_MS);
  const response = await fetch("https://earth-search.aws.element84.com/v1/search", {
    method: "POST",
    headers: {
      Accept: "application/geo+json, application/json",
      "Content-Type": "application/json",
      "User-Agent": "VunaCloudAI/0.1",
    },
    body: JSON.stringify({
      collections: ["sentinel-2-l2a"],
      intersects: {
        type: "Point",
        coordinates: [longitude, latitude],
      },
      datetime: `${start.toISOString()}/${end.toISOString()}`,
      limit: 6,
      query: { "eo:cloud_cover": { lt: 0.45 } },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Satellite catalog returned ${response.status}`);

  const collection = (await response.json()) as {
    features?: Array<{
      id: string;
      properties?: {
        datetime?: string;
        "eo:cloud_cover"?: number;
        "proj:epsg"?: number;
      };
      assets?: {
        red?: { href?: string; "raster:bands"?: Array<{ scale?: number; offset?: number }> };
        nir?: { href?: string; "raster:bands"?: Array<{ scale?: number; offset?: number }> };
      };
    }>;
  };
  return (collection.features ?? []).filter(
    (item) =>
      item.properties?.datetime &&
      item.properties?.["proj:epsg"] &&
      item.assets?.red?.href &&
      item.assets?.nir?.href,
  );
}

async function readRasterValue(
  url: string,
  x: number,
  y: number,
): Promise<{ value: number; nodata: number | null }> {
  const tiff = await fromUrl(url);
  const image = await tiff.getImage();
  const [originX, originY] = image.getOrigin();
  const [resolutionX, resolutionY] = image.getResolution();
  const pixelX = Math.floor((x - originX) / resolutionX);
  const pixelY = Math.floor((y - originY) / resolutionY);
  if (
    pixelX < 0 ||
    pixelY < 0 ||
    pixelX >= image.getWidth() ||
    pixelY >= image.getHeight()
  ) {
    throw new Error("Farm point is outside the satellite image");
  }

  const pixels = await image.readRasters({
    window: [pixelX, pixelY, pixelX + 1, pixelY + 1],
  });
  const value = Number(pixels[0][0]);
  const nodata = image.getGDALNoData();
  return { value, nodata: nodata == null ? null : Number(nodata) };
}

async function getNdvi(latitude: number, longitude: number): Promise<NdviReading> {
  const key = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const cached = ndviCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const scenes = await searchSentinelScenes(latitude, longitude);
  for (const scene of scenes) {
    const properties = scene.properties;
    const assets = scene.assets;
    if (!properties?.datetime || !properties["proj:epsg"] || !assets?.red?.href || !assets.nir?.href) {
      continue;
    }

    const [x, y] = proj4(
      "EPSG:4326",
      `EPSG:${properties["proj:epsg"]}`,
      [longitude, latitude],
    );
    const [red, nir] = await Promise.all([
      readRasterValue(assets.red.href, x, y),
      readRasterValue(assets.nir.href, x, y),
    ]);
    if (red.value === red.nodata || nir.value === nir.nodata || red.value === 0 || nir.value === 0) {
      continue;
    }

    const redBand = assets.red["raster:bands"]?.[0];
    const nirBand = assets.nir["raster:bands"]?.[0];
    const redReflectance = red.value * (redBand?.scale ?? 1) + (redBand?.offset ?? 0);
    const nirReflectance = nir.value * (nirBand?.scale ?? 1) + (nirBand?.offset ?? 0);
    const denominator = nirReflectance + redReflectance;
    if (denominator === 0) continue;

    const score = (nirReflectance - redReflectance) / denominator;
    if (!Number.isFinite(score) || score < -1 || score > 1) continue;
    const reading: NdviReading = {
      score: Number(score.toFixed(3)),
      observedAt: properties.datetime,
      status: "available",
    };
    ndviCache.set(key, { expiresAt: Date.now() + NDVI_CACHE_MS, value: reading });
    return reading;
  }

  const reading: NdviReading = { score: null, observedAt: null, status: "no_recent_scene" };
  ndviCache.set(key, { expiresAt: Date.now() + NDVI_CACHE_MS, value: reading });
  return reading;
}

export async function getPlotEnvironment(latitude: number, longitude: number) {
  if (!validCoordinate(latitude, longitude)) {
    throw new Error("Valid farm coordinates are required.");
  }

  const [weatherResult, ndviResult] = await Promise.allSettled([
    getWeather(latitude, longitude),
    getNdvi(latitude, longitude),
  ]);
  const weather = weatherResult.status === "fulfilled" ? weatherResult.value : null;
  const ndvi =
    ndviResult.status === "fulfilled"
      ? ndviResult.value
      : { score: null, observedAt: null, status: "unavailable" as const };

  return {
    latitude,
    longitude,
    weatherSource: weather ? "MET Norway" : "Weather temporarily unavailable",
    weatherObservedAt: weather?.observedAt ?? null,
    temperatureC: weather?.temperatureC ?? null,
    precipitationMm: weather?.precipitationMm ?? null,
    windSpeedKmh: weather?.windSpeedKmh ?? null,
    ndviSource: ndvi.status === "available" ? "Sentinel-2 / Earth Search" : null,
    ndviObservedAt: ndvi.observedAt,
    ndviScore: ndvi.score,
    ndviStatus: ndvi.status,
  };
}
