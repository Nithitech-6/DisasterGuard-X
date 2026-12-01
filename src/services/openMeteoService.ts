import type {
  MonitoredLocation,
  OfficialAlertItem,
  OfficialAlertsResult,
  WeatherFeedResult,
} from '../types/disaster';

const WMO_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function degreesToWindCardinal(deg: number): string {
  const dirs = [
    'N', 'NNE', 'NE', 'ENE',
    'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW',
    'W', 'WNW', 'NW', 'NNW',
  ];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

export const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const WEATHER_STORAGE_PREFIX = 'dg_weather_cache_v1_';
const STATIONS_STORAGE_PREFIX = 'dg_stations_cache_v1_';
const POINT_STORAGE_PREFIX = 'dg_point_cache_v1_';

interface CacheEnvelope<T> {
  cachedAt: number;
  data: T;
}

const memoryWeatherCache = new Map<string, CacheEnvelope<WeatherFeedResult>>();
const inFlightWeatherRequests = new Map<string, Promise<WeatherFeedResult>>();
const inFlightStationRequests = new Map<string, Promise<RainfallStationPoint[]>>();
const inFlightPointRequests = new Map<
  string,
  Promise<{
    temperatureC: number;
    precipitationMm: number;
    dailyRainMm: number;
    windSpeedKmh: number;
    windDirectionDeg: number;
    windCardinal: string;
    weatherLabel: string;
  }>
>();

export function getWeatherCoordKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)}_${longitude.toFixed(4)}`;
}

function readSessionCache<T>(storageKey: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.cachedAt !== 'number') return null;
    if (Date.now() - parsed.cachedAt > WEATHER_CACHE_TTL_MS) {
      window.sessionStorage.removeItem(storageKey);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function writeSessionCache<T>(storageKey: string, data: T): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const payload: CacheEnvelope<T> = {
      cachedAt: Date.now(),
      data,
    };
    window.sessionStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function getCachedWeatherForLocation(
  location: MonitoredLocation
): WeatherFeedResult | null {
  const coordKey = getWeatherCoordKey(location.latitude, location.longitude);
  const memEntry = memoryWeatherCache.get(coordKey);
  if (memEntry && Date.now() - memEntry.cachedAt <= WEATHER_CACHE_TTL_MS) {
    return { ...memEntry.data, location };
  }
  const sessionData = readSessionCache<WeatherFeedResult>(`${WEATHER_STORAGE_PREFIX}${coordKey}`);
  if (sessionData) {
    memoryWeatherCache.set(coordKey, { cachedAt: Date.now(), data: sessionData });
    return { ...sessionData, location };
  }
  return null;
}

export async function fetchOpenMeteoWeather(
  location: MonitoredLocation,
  options?: { forceRefresh?: boolean }
): Promise<WeatherFeedResult> {
  const coordKey = getWeatherCoordKey(location.latitude, location.longitude);

  if (!options?.forceRefresh) {
    const cached = getCachedWeatherForLocation(location);
    if (cached) {
      return cached;
    }
    const existingFlight = inFlightWeatherRequests.get(coordKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const requestPromise = (async (): Promise<WeatherFeedResult> => {
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      current:
        'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
      hourly: 'temperature_2m,precipitation,rain,wind_speed_10m',
      daily:
        'precipitation_sum,precipitation_probability_max,wind_speed_10m_max,temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: '7',
    });

    const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Open-Meteo API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      timezone: string;
      current: {
        temperature_2m: number;
        apparent_temperature: number;
        relative_humidity_2m: number;
        precipitation: number;
        rain: number;
        windSpeed_10m?: never;
        wind_speed_10m: number;
        wind_direction_10m?: number;
        wind_gusts_10m: number;
        surface_pressure: number;
        weather_code: number;
      };
      hourly: {
        time: string[];
        precipitation: number[];
        rain: number[];
        wind_speed_10m: number[];
        temperature_2m: number[];
      };
      daily: {
        time: string[];
        precipitation_sum: number[];
        precipitation_probability_max: number[];
        wind_speed_10m_max: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
      };
    };

    const hourly = (data.hourly?.time ?? []).slice(0, 24).map((iso, idx) => {
      const dt = new Date(iso);
      return {
        time: iso,
        label: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        precipitationMm: data.hourly.precipitation[idx] ?? 0,
        rainMm: data.hourly.rain[idx] ?? 0,
        windSpeedKmh: data.hourly.wind_speed_10m[idx] ?? 0,
        temperatureC: data.hourly.temperature_2m[idx] ?? 0,
      };
    });

    const daily = (data.daily?.time ?? []).map((iso, idx) => {
      const dt = new Date(`${iso}T12:00:00`);
      return {
        date: iso,
        label: dt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
        precipitationSumMm: data.daily.precipitation_sum[idx] ?? 0,
        precipitationProbMax: data.daily.precipitation_probability_max[idx] ?? 0,
        windSpeedMaxKmh: data.daily.wind_speed_10m_max[idx] ?? 0,
        tempMaxC: data.daily.temperature_2m_max[idx] ?? 0,
        tempMinC: data.daily.temperature_2m_min[idx] ?? 0,
      };
    });

    const code = data.current?.weather_code ?? 0;

    const result: WeatherFeedResult = {
      location,
      fetchedAt: new Date().toISOString(),
      timezone: data.timezone || 'UTC',
      current: {
        temperatureC: data.current?.temperature_2m ?? 0,
        apparentTempC: data.current?.apparent_temperature ?? 0,
        humidityPct: data.current?.relative_humidity_2m ?? 0,
        precipitationMm: data.current?.precipitation ?? 0,
        rainMm: data.current?.rain ?? 0,
        windSpeedKmh: data.current?.wind_speed_10m ?? 0,
        windDirectionDeg: Math.round(data.current?.wind_direction_10m ?? 0),
        windCardinal: degreesToWindCardinal(data.current?.wind_direction_10m ?? 0),
        windGustsKmh: data.current?.wind_gusts_10m ?? 0,
        pressureHpa: data.current?.surface_pressure ?? 1013,
        weatherCode: code,
        weatherLabel: WMO_CODES[code] ?? 'Observed weather',
      },
      hourly,
      daily,
      sourceName: 'Open-Meteo Weather & Forecast API',
      sourceUrl: 'https://open-meteo.com/en/docs',
    };

    memoryWeatherCache.set(coordKey, { cachedAt: Date.now(), data: result });
    writeSessionCache(`${WEATHER_STORAGE_PREFIX}${coordKey}`, result);
    return result;
  })();

  inFlightWeatherRequests.set(coordKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightWeatherRequests.delete(coordKey);
  }
}

export async function searchOpenMeteoLocations(query: string): Promise<MonitoredLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=en&format=json`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo Geocoding returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    results?: Array<{
      id: number;
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  return (data.results ?? []).map((r) => ({
    id: `om-${r.id}`,
    name: r.name,
    region: r.admin1 || r.country || 'Region',
    country: r.country || '',
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

export async function fetchOfficialAlertsForPoint(
  latitude: number,
  longitude: number
): Promise<OfficialAlertsResult> {
  // India bounding box check: report official Indian CAP portals (NDMA SACHET, IMD, INCOIS, CWC) transparently
  const isIndia = latitude >= 6.0 && latitude <= 37.5 && longitude >= 68.0 && longitude <= 97.5;
  if (isIndia) {
    return {
      alerts: [],
      coverageSupported: false,
      statusNote:
        'Official live warnings for India are published by NDMA SACHET (CAP), IMD Mausam, INCOIS (Tsunami/Surge), and CWC (River Floods). No simulated emergency warnings are generated here—consult the linked portals below.',
      fetchedAt: new Date().toISOString(),
      sourceName: 'NDMA SACHET · IMD · INCOIS · CWC (India Official Portals)',
    };
  }

  // NOAA National Weather Service CAP feed covers US territories.
  // For non-US coordinates, NWS returns 404/out-of-bounds, which we report transparently without inventing warnings.
  const url = `https://api.weather.gov/alerts/active?point=${latitude.toFixed(
    4
  )},${longitude.toFixed(4)}`;

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/geo+json',
      },
    });

    if (response.status === 404 || response.status === 400) {
      return {
        alerts: [],
        coverageSupported: false,
        statusNote:
          'NOAA NWS live CAP feed covers U.S. jurisdictions only. Consult official Indian/national meteorological portals linked below.',
        fetchedAt: new Date().toISOString(),
        sourceName: 'Official Regional CAP Directory',
      };
    }

    if (!response.ok) {
      throw new Error(`NWS Alerts API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      features?: Array<{
        id: string;
        properties: {
          event?: string;
          headline?: string;
          severity?: string;
          urgency?: string;
          areaDesc?: string;
          effective?: string;
          expires?: string;
          senderName?: string;
          '@id'?: string;
        };
      }>;
    };

    const alerts: OfficialAlertItem[] = (data.features ?? []).map((f) => ({
      id: f.id,
      event: f.properties?.event || 'Weather Advisory',
      headline: f.properties?.headline || f.properties?.event || 'Active NWS Bulletin',
      severity: f.properties?.severity || 'Unknown',
      urgency: f.properties?.urgency || 'Expected',
      areaDesc: f.properties?.areaDesc || 'Selected point',
      effective: f.properties?.effective || '',
      expires: f.properties?.expires || '',
      senderName: f.properties?.senderName || 'NOAA National Weather Service',
      webUrl: f.properties?.['@id'] || 'https://alerts.weather.gov',
    }));

    return {
      alerts,
      coverageSupported: true,
      statusNote:
        alerts.length === 0
          ? 'No active NOAA National Weather Service warnings at these coordinates.'
          : `${alerts.length} active NOAA National Weather Service bulletin(s) retrieved.`,
      fetchedAt: new Date().toISOString(),
      sourceName: 'NOAA National Weather Service CAP API',
    };
  } catch {
    return {
      alerts: [],
      coverageSupported: false,
      statusNote:
        'Unable to reach NOAA NWS regional alert endpoint. Consult official national agencies below — no simulated warnings are displayed.',
      fetchedAt: new Date().toISOString(),
      sourceName: 'NOAA National Weather Service CAP API',
    };
  }
}

export interface RainfallStationPoint {
  id: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  currentRainMm: number;
  dailyRainMm: number;
  temperatureC: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windCardinal: string;
  weatherLabel: string;
}

export async function fetchIndiaRainfallStations(
  locations: MonitoredLocation[],
  options?: { forceRefresh?: boolean }
): Promise<RainfallStationPoint[]> {
  if (locations.length === 0) return [];
  const lats = locations.map((l) => l.latitude.toFixed(4)).join(',');
  const lons = locations.map((l) => l.longitude.toFixed(4)).join(',');
  const cacheKey = `${STATIONS_STORAGE_PREFIX}${lats}|${lons}`;

  if (!options?.forceRefresh) {
    const cached = readSessionCache<RainfallStationPoint[]>(cacheKey);
    if (cached) return cached;
    const existingFlight = inFlightStationRequests.get(cacheKey);
    if (existingFlight) return existingFlight;
  }

  const requestPromise = (async (): Promise<RainfallStationPoint[]> => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&daily=precipitation_sum&forecast_days=1&timezone=auto`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });

    if (!response.ok) {
      throw new Error(`Open-Meteo multi-station rainfall returned HTTP ${response.status}`);
    }

    const raw = (await response.json()) as
      | Array<{
          current?: {
            temperature_2m?: number;
            precipitation?: number;
            weather_code?: number;
            wind_speed_10m?: number;
            wind_direction_10m?: number;
          };
          daily?: { precipitation_sum?: number[] };
        }>
      | {
          current?: {
            temperature_2m?: number;
            precipitation?: number;
            weather_code?: number;
            wind_speed_10m?: number;
            wind_direction_10m?: number;
          };
          daily?: { precipitation_sum?: number[] };
        };

    const list = Array.isArray(raw) ? raw : [raw];
    const stations = locations.map((loc, idx) => {
      const entry = list[idx];
      const code = entry?.current?.weather_code ?? 0;
      const windDeg = Math.round(entry?.current?.wind_direction_10m ?? 0);
      return {
        id: loc.id,
        name: loc.name,
        region: loc.region,
        latitude: loc.latitude,
        longitude: loc.longitude,
        currentRainMm: entry?.current?.precipitation ?? 0,
        dailyRainMm: entry?.daily?.precipitation_sum?.[0] ?? 0,
        temperatureC: entry?.current?.temperature_2m ?? 0,
        windSpeedKmh: entry?.current?.wind_speed_10m ?? 0,
        windDirectionDeg: windDeg,
        windCardinal: degreesToWindCardinal(windDeg),
        weatherLabel: WMO_CODES[code] ?? 'Observed weather',
      };
    });

    writeSessionCache(cacheKey, stations);
    return stations;
  })();

  inFlightStationRequests.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightStationRequests.delete(cacheKey);
  }
}

export async function fetchPointWeatherPopup(
  latitude: number,
  longitude: number
): Promise<{
  temperatureC: number;
  precipitationMm: number;
  dailyRainMm: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windCardinal: string;
  weatherLabel: string;
}> {
  const coordKey = getWeatherCoordKey(latitude, longitude);
  const storageKey = `${POINT_STORAGE_PREFIX}${coordKey}`;
  const cached = readSessionCache<{
    temperatureC: number;
    precipitationMm: number;
    dailyRainMm: number;
    windSpeedKmh: number;
    windDirectionDeg: number;
    windCardinal: string;
    weatherLabel: string;
  }>(storageKey);
  if (cached) return cached;

  const existingFlight = inFlightPointRequests.get(coordKey);
  if (existingFlight) return existingFlight;

  const requestPromise = (async () => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(
      4
    )}&longitude=${longitude.toFixed(
      4
    )}&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&daily=precipitation_sum&forecast_days=1&timezone=auto`;

    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      throw new Error(`Open-Meteo point lookup returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
      };
      daily?: { precipitation_sum?: number[] };
    };

    const code = data.current?.weather_code ?? 0;
    const windDeg = Math.round(data.current?.wind_direction_10m ?? 0);
    const point = {
      temperatureC: data.current?.temperature_2m ?? 0,
      precipitationMm: data.current?.precipitation ?? 0,
      dailyRainMm: data.daily?.precipitation_sum?.[0] ?? 0,
      windSpeedKmh: data.current?.wind_speed_10m ?? 0,
      windDirectionDeg: windDeg,
      windCardinal: degreesToWindCardinal(windDeg),
      weatherLabel: WMO_CODES[code] ?? 'Observed weather',
    };

    writeSessionCache(storageKey, point);
    return point;
  })();

  inFlightPointRequests.set(coordKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightPointRequests.delete(coordKey);
  }
}

