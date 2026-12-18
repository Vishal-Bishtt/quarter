import type {
  GeoCoordinates,
  WeekendWeatherDay,
  WeekendWeatherResponse,
} from '../src/types/concierge.ts';

const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REQUEST_TIMEOUT_MS = 5_000;
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const weatherCache = new Map<string, CacheEntry<WeekendWeatherResponse>>();

function mapWmoCode(code: number): {
  condition: string;
  icon: WeekendWeatherDay['icon'];
} {
  if (code === 0) return { condition: 'Clear sky', icon: 'sun' };
  if (code === 1 || code === 2) return { condition: 'Partly cloudy', icon: 'sun' };
  if (code === 3) return { condition: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { condition: 'Misty', icon: 'cloud' };
  if (code >= 51 && code <= 67) return { condition: 'Light rain', icon: 'rain' };
  if (code >= 71 && code <= 77) return { condition: 'Snow', icon: 'cloud' };
  if (code >= 80 && code <= 82) return { condition: 'Rain showers', icon: 'rain' };
  if (code >= 95) return { condition: 'Thunderstorms', icon: 'storm' };
  return { condition: 'Mild weather', icon: 'cloud' };
}

async function geocodeNeighborhoodForWeather(
  neighborhood: string
): Promise<GeoCoordinates | null> {
  const clean = neighborhood.trim();
  if (!clean) return null;

  const queryCandidate = clean.includes(',')
    ? clean.split(',').slice(-1)[0].trim()
    : clean;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${OPEN_METEO_GEOCODE_URL}?name=${encodeURIComponent(queryCandidate)}&count=1&language=en&format=json`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{ latitude?: number; longitude?: number }>;
    };
    const first = data.results?.[0];
    if (
      first &&
      typeof first.latitude === 'number' &&
      typeof first.longitude === 'number'
    ) {
      return { latitude: first.latitude, longitude: first.longitude };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getWeekendWeather(
  neighborhood: string,
  coordinates?: GeoCoordinates | null
): Promise<WeekendWeatherResponse | null> {
  const cleanArea = neighborhood.trim();
  const cacheKey = `${cleanArea.toLowerCase()}|${coordinates?.latitude?.toFixed(2) ?? ''}|${coordinates?.longitude?.toFixed(2) ?? ''}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  let coords = coordinates ?? null;
  if (!coords && cleanArea) {
    coords = await geocodeNeighborhoodForWeather(cleanArea);
  }
  if (!coords) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      latitude: coords.latitude.toFixed(3),
      longitude: coords.longitude.toFixed(3),
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'auto',
      forecast_days: '7',
    });

    const res = await fetch(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const times = data.daily?.time ?? [];
    const codes = data.daily?.weather_code ?? [];
    const maxTemps = data.daily?.temperature_2m_max ?? [];
    const minTemps = data.daily?.temperature_2m_min ?? [];
    const rainProbs = data.daily?.precipitation_probability_max ?? [];

    const days: WeekendWeatherDay[] = [];
    for (let i = 0; i < times.length; i++) {
      const dateStr = times[i];
      const dayOfWeek = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
      if (dayOfWeek !== 6 && dayOfWeek !== 0) continue;

      const label: 'Saturday' | 'Sunday' = dayOfWeek === 6 ? 'Saturday' : 'Sunday';
      if (days.some((d) => d.label === label)) continue;

      const mapped = mapWmoCode(Number(codes[i] ?? 0));
      days.push({
        label,
        date: dateStr,
        tempMaxC: Math.round(Number(maxTemps[i] ?? 26)),
        tempMinC: Math.round(Number(minTemps[i] ?? 18)),
        rainChance: Math.round(Number(rainProbs[i] ?? 0)),
        condition: mapped.condition,
        icon: mapped.icon,
      });

      if (days.length === 2) break;
    }

    if (days.length === 0) return null;

    // Ensure Saturday appears before Sunday if fetched on a Sunday
    days.sort((a, b) => (a.label === b.label ? 0 : a.label === 'Saturday' ? -1 : 1));

    const summary = days
      .map(
        (d) =>
          `${d.label}: ${d.tempMaxC}°C/${d.tempMinC}°C, ${d.condition} (${d.rainChance}% rain)`
      )
      .join('; ');

    const result: WeekendWeatherResponse = {
      locationLabel: cleanArea || 'Your area',
      days,
      summary,
    };

    weatherCache.set(cacheKey, {
      expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
      value: result,
    });

    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
