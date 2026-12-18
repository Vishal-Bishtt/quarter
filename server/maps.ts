import type {
  GeoCoordinates,
  GroundedPlace,
  NeighborhoodPhotoItem,
  NeighborhoodPhotosResponse,
} from '../src/types/concierge.ts';

const GOOGLE_PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const WIKIPEDIA_API_URL = 'https://en.wikipedia.org/w/api.php';
const REQUEST_TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const neighborhoodCache = new Map<string, CacheEntry<NeighborhoodPhotosResponse>>();
const placeCache = new Map<string, CacheEntry<GroundedPlace | null>>();
const reverseGeocodeCache = new Map<string, CacheEntry<ReverseGeocodeResult>>();

export interface ReverseGeocodeResult {
  postalCode: string | null;
  locality: string | null;
  city: string | null;
  label: string;
  coordinates: GeoCoordinates;
}

export function isGoogleMapsConfigured(): boolean {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
}

function buildMapsSearchUri(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function normalizeCacheKey(parts: Array<string | number | undefined | null>): string {
  return parts
    .map((p) => (p === undefined || p === null ? '' : String(p).trim().toLowerCase()))
    .join('|');
}

interface GooglePlacePhoto {
  name?: string;
}

interface GooglePlaceResult {
  id?: string;
  displayName?: { text?: string };
  googleMapsUri?: string;
  formattedAddress?: string;
  rating?: number;
  location?: { latitude?: number; longitude?: number };
  photos?: GooglePlacePhoto[];
}

async function resolveGooglePhotoUri(photoName: string, apiKey: string): Promise<string | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&key=${encodeURIComponent(apiKey)}&skipHttpRedirect=true`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { photoUri?: string };
    return typeof data.photoUri === 'string' && data.photoUri.startsWith('http')
      ? data.photoUri
      : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function searchGooglePlace(
  query: string,
  coordinates?: GeoCoordinates | null,
  excludeUrls?: Set<string>
): Promise<GroundedPlace | null> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const body: Record<string, unknown> = {
      textQuery: query,
      maxResultCount: 4,
    };
    if (
      coordinates &&
      Number.isFinite(coordinates.latitude) &&
      Number.isFinite(coordinates.longitude)
    ) {
      body.locationBias = {
        circle: {
          center: {
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
          },
          radius: 8000,
        },
      };
    }

    const res = await fetch(GOOGLE_PLACES_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.googleMapsUri,places.formattedAddress,places.rating,places.location,places.photos',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { places?: GooglePlaceResult[] };
    const candidates = Array.isArray(data.places) ? data.places : [];
    if (candidates.length === 0) return null;

    for (const candidate of candidates) {
      const photoName = candidate.photos?.[0]?.name;
      const imageUrl = photoName ? await resolveGooglePhotoUri(photoName, apiKey) : undefined;
      if (imageUrl && excludeUrls?.has(imageUrl)) {
        continue;
      }
      if (imageUrl) {
        const title = candidate.displayName?.text?.trim() || query;
        return {
          id: candidate.id || `gmap_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          placeId: candidate.id,
          title,
          uri: candidate.googleMapsUri || buildMapsSearchUri(query),
          imageUrl,
          address: candidate.formattedAddress,
          rating: typeof candidate.rating === 'number' ? candidate.rating : undefined,
          coordinates:
            typeof candidate.location?.latitude === 'number' &&
            typeof candidate.location?.longitude === 'number'
              ? {
                  latitude: candidate.location.latitude,
                  longitude: candidate.location.longitude,
                }
              : undefined,
          reviewSnippets: [],
        };
      }
    }

    const first = candidates[0];
    const title = first.displayName?.text?.trim() || query;
    return {
      id: first.id || `gmap_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      placeId: first.id,
      title,
      uri: first.googleMapsUri || buildMapsSearchUri(query),
      address: first.formattedAddress,
      rating: typeof first.rating === 'number' ? first.rating : undefined,
      coordinates:
        typeof first.location?.latitude === 'number' &&
        typeof first.location?.longitude === 'number'
          ? {
              latitude: first.location.latitude,
              longitude: first.location.longitude,
            }
          : undefined,
      reviewSnippets: [],
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isUsableWikiImage(url: string, title?: string): boolean {
  if (!url.startsWith('http')) return false;
  if (/\.(svg|gif|ogg|webm|pdf)(\?|$)/i.test(url)) return false;
  if (/logo|icon|flag|map_of|locator|blank|coat_of_arms|emblem|seal/i.test(url)) return false;
  if (title && /disambiguation|list of/i.test(title)) return false;
  return true;
}

async function searchWikimediaPlace(
  query: string,
  mapsQuery: string,
  excludeUrls?: Set<string>
): Promise<GroundedPlace | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '6',
      prop: 'pageimages|info',
      piprop: 'thumbnail',
      pithumbsize: '900',
      inprop: 'url',
      format: 'json',
      origin: '*',
    });

    const res = await fetch(`${WIKIPEDIA_API_URL}?${params.toString()}`, {
      headers: {
        'User-Agent': 'QuarterConcierge/1.0 (https://quarter-rho.vercel.app)',
      },
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid?: number;
            title?: string;
            index?: number;
            thumbnail?: { source?: string };
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    for (const page of pages) {
      const thumb = page.thumbnail?.source;
      if (!thumb || !isUsableWikiImage(thumb, page.title)) continue;
      if (excludeUrls?.has(thumb)) continue;

      const title = page.title?.trim() || mapsQuery;
      return {
        id: `wiki_${page.pageid ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        title,
        uri: buildMapsSearchUri(mapsQuery),
        imageUrl: thumb,
        reviewSnippets: [],
      };
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function findPlacePhoto(
  searchQuery: string,
  mapsQuery: string,
  coordinates?: GeoCoordinates | null,
  excludeUrls?: Set<string>
): Promise<{ place: GroundedPlace | null; source: 'google_maps' | 'wikimedia' | 'fallback' }> {
  if (isGoogleMapsConfigured()) {
    const googlePlace = await searchGooglePlace(searchQuery, coordinates, excludeUrls);
    if (googlePlace?.imageUrl) {
      return { place: googlePlace, source: 'google_maps' };
    }
  }

  const wikiPlace = await searchWikimediaPlace(searchQuery, mapsQuery, excludeUrls);
  if (wikiPlace?.imageUrl) {
    return { place: wikiPlace, source: 'wikimedia' };
  }

  return { place: null, source: 'fallback' };
}

function toPhotoItem(place: GroundedPlace | null): NeighborhoodPhotoItem | null {
  if (!place?.imageUrl) return null;
  return {
    imageUrl: place.imageUrl,
    placeName: place.title,
    mapsUri: place.uri,
  };
}

export async function getNeighborhoodPhotos(
  neighborhood: string,
  coordinates?: GeoCoordinates | null
): Promise<NeighborhoodPhotosResponse> {
  const cleanArea = neighborhood.trim();
  if (!cleanArea) {
    return { source: 'fallback', hero: null, dining: null, parks: null };
  }

  const cacheKey = normalizeCacheKey([
    cleanArea,
    coordinates?.latitude?.toFixed(3),
    coordinates?.longitude?.toFixed(3),
    isGoogleMapsConfigured() ? 'g' : 'w',
  ]);

  const cached = neighborhoodCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  const cityPart = cleanArea.includes(',')
    ? cleanArea.split(',').slice(-1)[0].trim()
    : cleanArea;

  const [heroRes, diningRes, parksRes] = await Promise.all([
    findPlacePhoto(
      isGoogleMapsConfigured() ? `${cleanArea} neighborhood landmark` : cleanArea,
      cleanArea,
      coordinates
    ),
    findPlacePhoto(
      isGoogleMapsConfigured()
        ? `best cafe restaurant ${cleanArea}`
        : `${cleanArea} cafe OR restaurant OR street food`,
      `cafes and restaurants in ${cleanArea}`,
      coordinates
    ),
    findPlacePhoto(
      isGoogleMapsConfigured()
        ? `park garden ${cleanArea}`
        : `park garden ${cityPart}`,
      `parks in ${cleanArea}`,
      coordinates
    ),
  ]);

  const seenUrls = new Set<string>();
  const heroItem = toPhotoItem(heroRes.place);
  if (heroItem) seenUrls.add(heroItem.imageUrl);

  let diningItem = toPhotoItem(diningRes.place);
  if (diningItem && seenUrls.has(diningItem.imageUrl)) {
    const retryDining = await findPlacePhoto(
      `popular restaurant ${cityPart}`,
      `restaurants in ${cleanArea}`,
      coordinates,
      seenUrls
    );
    diningItem = toPhotoItem(retryDining.place);
  }
  if (diningItem) seenUrls.add(diningItem.imageUrl);

  let parksItem = toPhotoItem(parksRes.place);
  if (parksItem && seenUrls.has(parksItem.imageUrl)) {
    const retryParks = await findPlacePhoto(
      `botanical garden lake ${cityPart}`,
      `parks in ${cleanArea}`,
      coordinates,
      seenUrls
    );
    parksItem = toPhotoItem(retryParks.place);
  }

  const source =
    heroRes.source === 'google_maps' ||
    diningRes.source === 'google_maps' ||
    parksRes.source === 'google_maps'
      ? 'google_maps'
      : heroItem || diningItem || parksItem
        ? 'wikimedia'
        : 'fallback';

  const result: NeighborhoodPhotosResponse = {
    source,
    hero: heroItem,
    dining: diningItem,
    parks: parksItem,
  };

  neighborhoodCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: result,
  });

  return result;
}

export async function resolveVenuePlaces(
  venueNames: string[],
  neighborhood: string,
  coordinates?: GeoCoordinates | null
): Promise<GroundedPlace[]> {
  const uniqueNames = Array.from(
    new Set(venueNames.map((n) => n.trim()).filter((n) => n.length >= 2))
  ).slice(0, 6);

  if (uniqueNames.length === 0) return [];

  const area = neighborhood.trim();
  const cityPart = area.includes(',') ? area.split(',').slice(-1)[0].trim() : area;

  const settled = await Promise.allSettled(
    uniqueNames.map(async (venueName) => {
      const mapsQuery = area ? `${venueName}, ${area}` : venueName;
      const cacheKey = normalizeCacheKey([
        venueName,
        area,
        isGoogleMapsConfigured() ? 'g' : 'w',
      ]);

      const cached = placeCache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return cached.value;
      }

      let found: GroundedPlace | null = null;
      if (isGoogleMapsConfigured()) {
        found = await searchGooglePlace(mapsQuery, coordinates);
      }

      if (!found?.imageUrl) {
        const wikiSearch = cityPart ? `${venueName} ${cityPart}` : venueName;
        const wiki = await searchWikimediaPlace(wikiSearch, mapsQuery);
        if (wiki?.imageUrl) {
          found = found
            ? { ...found, imageUrl: wiki.imageUrl }
            : { ...wiki, title: venueName, uri: buildMapsSearchUri(mapsQuery) };
        }
      }

      if (!found) {
        found = {
          id: `map_${venueName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          title: venueName,
          uri: buildMapsSearchUri(mapsQuery),
          reviewSnippets: [],
        };
      } else {
        found = {
          ...found,
          title: venueName,
        };
      }

      placeCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        value: found,
      });

      return found;
    })
  );

  const places: GroundedPlace[] = [];
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value) {
      places.push(item.value);
    }
  }
  return places;
}

function formatPostalAreaLabel(
  locality: string | null,
  city: string | null,
  postalCode: string | null,
  coarseLat: number,
  coarseLng: number
): string {
  const parts: string[] = [];
  if (locality) parts.push(locality);
  if (city && city.toLowerCase() !== (locality ?? '').toLowerCase()) {
    parts.push(city);
  }

  const base = parts.join(', ');
  if (base && postalCode) {
    return `${base} (${postalCode})`;
  }
  if (base) {
    return base;
  }
  if (postalCode) {
    return `Postal code ${postalCode}`;
  }
  return `Near ${coarseLat.toFixed(2)}, ${coarseLng.toFixed(2)}`;
}

export async function reverseGeocodePostalArea(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult> {
  const coarseLat = Number(latitude.toFixed(2));
  const coarseLng = Number(longitude.toFixed(2));
  const cacheKey = `${coarseLat}|${coarseLng}|${isGoogleMapsConfigured() ? 'g' : 'o'}`;

  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value;
  }

  let postalCode: string | null = null;
  let locality: string | null = null;
  let city: string | null = null;
  let outLat = coarseLat;
  let outLng = coarseLng;

  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (apiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${coarseLat},${coarseLng}&result_type=postal_code|sublocality|locality&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            address_components?: Array<{
              long_name?: string;
              types?: string[];
            }>;
            geometry?: {
              location?: { lat?: number; lng?: number };
            };
            types?: string[];
          }>;
        };

        for (const result of data.results ?? []) {
          for (const comp of result.address_components ?? []) {
            const types = comp.types ?? [];
            const name = comp.long_name?.trim();
            if (!name) continue;
            if (!postalCode && types.includes('postal_code')) {
              postalCode = name;
              if (
                typeof result.geometry?.location?.lat === 'number' &&
                typeof result.geometry?.location?.lng === 'number'
              ) {
                outLat = Number(result.geometry.location.lat.toFixed(2));
                outLng = Number(result.geometry.location.lng.toFixed(2));
              }
            } else if (
              !locality &&
              (types.includes('sublocality_level_1') || types.includes('neighborhood'))
            ) {
              locality = name;
            } else if (!city && types.includes('locality')) {
              city = name;
            }
          }
        }
      }
    } catch {
      // Fall through to Nominatim
    } finally {
      clearTimeout(timer);
    }
  }

  if (!postalCode) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coarseLat}&lon=${coarseLng}&zoom=14&addressdetails=1`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'QuarterConcierge/1.0 (https://quarter-rho.vercel.app)',
        },
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as {
          address?: {
            postcode?: string;
            suburb?: string;
            neighbourhood?: string;
            city_district?: string;
            city?: string;
            town?: string;
            state_district?: string;
            state?: string;
          };
        };
        const addr = data.address;
        if (addr) {
          postalCode = addr.postcode?.trim() || postalCode;
          locality =
            locality ||
            addr.suburb?.trim() ||
            addr.neighbourhood?.trim() ||
            addr.city_district?.trim() ||
            null;
          city =
            city ||
            addr.city?.trim() ||
            addr.town?.trim() ||
            addr.state_district?.trim() ||
            addr.state?.trim() ||
            null;
        }
      }
    } catch {
      // Keep fallback values
    } finally {
      clearTimeout(timer);
    }
  }

  const result: ReverseGeocodeResult = {
    postalCode,
    locality,
    city,
    label: formatPostalAreaLabel(locality, city, postalCode, outLat, outLng),
    coordinates: { latitude: outLat, longitude: outLng },
  };

  reverseGeocodeCache.set(cacheKey, {
    expiresAt: Date.now() + 60 * 60 * 1000,
    value: result,
  });

  return result;
}

const stopCoordCache = new Map<string, CacheEntry<GeoCoordinates | null>>();

async function geocodeWithPhoton(
  query: string,
  bias?: GeoCoordinates | null
): Promise<GeoCoordinates | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const params = new URLSearchParams({ q: query, limit: '1' });
    if (
      bias &&
      Number.isFinite(bias.latitude) &&
      Number.isFinite(bias.longitude)
    ) {
      params.set('lat', String(bias.latitude));
      params.set('lon', String(bias.longitude));
    }
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      features?: Array<{ geometry?: { coordinates?: [number, number] } }>;
    };
    const coords = data.features?.[0]?.geometry?.coordinates;
    if (
      Array.isArray(coords) &&
      coords.length >= 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1])
    ) {
      return { latitude: coords[1], longitude: coords[0] };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function geocodeWithNominatim(query: string): Promise<GeoCoordinates | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      limit: '1',
    });
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          'User-Agent': 'QuarterConcierge/1.0 (https://quarter-rho.vercel.app)',
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = items[0];
    const lat = Number(first?.lat);
    const lon = Number(first?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { latitude: lat, longitude: lon };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function geocodeItineraryStops(
  stops: Array<{ id: string; title: string }>,
  neighborhood: string,
  bias?: GeoCoordinates | null
): Promise<{
  coordsById: Record<string, GeoCoordinates & { approximate?: boolean }>;
  areaCenter: GeoCoordinates | null;
}> {
  const coordsById: Record<string, GeoCoordinates & { approximate?: boolean }> = {};
  const area = neighborhood.trim();
  const cityPart = area.includes(',') ? area.split(',').slice(-1)[0].trim() : area;
  const limited = stops.slice(0, 10);

  let areaCenter: GeoCoordinates | null = bias ?? null;
  if (!areaCenter && area) {
    areaCenter =
      (await geocodeWithPhoton(area)) ??
      (await geocodeWithNominatim(area));
    if (!areaCenter && cityPart && cityPart !== area) {
      areaCenter =
        (await geocodeWithPhoton(cityPart)) ??
        (await geocodeWithNominatim(cityPart));
    }
  }

  const effectiveBias = bias ?? areaCenter;

  const results = await Promise.allSettled(
    limited.map(async (stop) => {
      const title = stop.title.trim();
      if (!title) return null;

      const cacheKey = normalizeCacheKey([title, area]);
      const cached = stopCoordCache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return cached.value ? { id: stop.id, coords: cached.value } : null;
      }

      const fullQuery = area ? `${title}, ${area}` : title;
      const cityQuery = cityPart && cityPart !== area ? `${title}, ${cityPart}` : fullQuery;
      let coords: GeoCoordinates | null = null;

      if (isGoogleMapsConfigured()) {
        const found = await searchGooglePlace(fullQuery, effectiveBias);
        if (found?.coordinates) {
          coords = found.coordinates;
        }
      }

      if (!coords) {
        coords = await geocodeWithPhoton(fullQuery, effectiveBias);
      }

      if (!coords && cityQuery !== fullQuery) {
        coords = await geocodeWithPhoton(cityQuery, effectiveBias);
      }

      if (!coords) {
        coords = await geocodeWithNominatim(cityQuery);
      }

      stopCoordCache.set(cacheKey, {
        expiresAt: Date.now() + 60 * 60 * 1000,
        value: coords,
      });

      return coords ? { id: stop.id, coords } : null;
    })
  );

  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) {
      coordsById[r.value.id] = r.value.coords;
    }
  }

  if (areaCenter) {
    let offsetIdx = 0;
    for (const stop of limited) {
      if (!coordsById[stop.id] && stop.title.trim()) {
        const angle = (offsetIdx * 137.5 * Math.PI) / 180;
        const radius = 0.0025 + offsetIdx * 0.0012;
        coordsById[stop.id] = {
          latitude: areaCenter.latitude + Math.sin(angle) * radius,
          longitude: areaCenter.longitude + Math.cos(angle) * radius,
          approximate: true,
        };
        offsetIdx += 1;
      }
    }
  }

  return { coordsById, areaCenter };
}
