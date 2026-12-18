import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoCoordinates, ItineraryItem, ThemeMode } from '../types/concierge.ts';

interface ItineraryMapProps {
  items: ItineraryItem[];
  neighborhood: string;
  centerCoordinates: GeoCoordinates | null;
  theme: ThemeMode;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ItineraryMap({
  items,
  neighborhood,
  centerCoordinates,
  theme,
}: ItineraryMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [geocoded, setGeocoded] = useState<Record<string, GeoCoordinates>>({});
  const [loadingCoords, setLoadingCoords] = useState(false);

  const missingStops = useMemo(
    () => items.filter((item) => !item.coordinates && !geocoded[item.id]),
    [items, geocoded]
  );

  useEffect(() => {
    if (missingStops.length === 0) return;

    let active = true;
    const controller = new AbortController();
    setLoadingCoords(true);

    fetch('/api/maps/geocode-stops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stops: missingStops.map((s) => ({ id: s.id, title: s.title })),
        neighborhood,
        coordinates: centerCoordinates,
      }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ coordsById?: Record<string, GeoCoordinates> }>) : null))
      .then((data) => {
        if (!active || !data?.coordsById) return;
        setGeocoded((prev) => ({ ...prev, ...data.coordsById }));
      })
      .catch(() => {
        // Ignore geocode network errors
      })
      .finally(() => {
        if (active) setLoadingCoords(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [missingStops, neighborhood, centerCoordinates]);

  const plottedStops = useMemo(() => {
    return items
      .map((item, idx) => ({
        item,
        order: idx + 1,
        coords: item.coordinates || geocoded[item.id] || null,
      }))
      .filter((entry): entry is { item: ItineraryItem; order: number; coords: GeoCoordinates } =>
        Boolean(entry.coords)
      );
  }, [items, geocoded]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const fallbackCenter: [number, number] = centerCoordinates
      ? [centerCoordinates.latitude, centerCoordinates.longitude]
      : [12.9784, 77.6408];

    const map = L.map(containerRef.current, {
      center: fallbackCenter,
      zoom: 13,
      zoomControl: true,
      attributionControl: true,
    });
    mapRef.current = map;

    const tileUrl =
      theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    if (plottedStops.length > 0) {
      const latLngs: [number, number][] = [];

      for (const stop of plottedStops) {
        const pos: [number, number] = [stop.coords.latitude, stop.coords.longitude];
        latLngs.push(pos);

        const icon = L.divIcon({
          className: 'quarter-map-pin',
          html: `<div style="width:26px;height:26px;border-radius:9999px;background:#9A3412;color:#ffffff;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;">${String(stop.order).padStart(2, '0')}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });

        const noteHtml = stop.item.note.trim()
          ? `<div style="font-size:11px;color:#4B5563;margin-top:4px;">${escapeHtml(stop.item.note)}</div>`
          : '';

        L.marker(pos, { icon })
          .addTo(map)
          .bindPopup(
            `<div style="min-width:150px;font-family:'Plus Jakarta Sans',sans-serif;">
              <div style="font-weight:600;font-size:13px;color:#1C1917;">${escapeHtml(stop.item.title)}</div>
              <div style="font-size:11px;color:#6B655E;margin-top:2px;">${escapeHtml(stop.item.day)} · ${escapeHtml(stop.item.slot)}</div>
              ${noteHtml}
              <a href="${escapeHtml(stop.item.uri)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:11px;font-weight:600;color:#9A3412;text-decoration:underline;">Open in Google Maps</a>
            </div>`
          );
      }

      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: theme === 'dark' ? '#FDBA74' : '#9A3412',
          weight: 2.5,
          opacity: 0.75,
          dashArray: '6 6',
        }).addTo(map);
      }

      if (latLngs.length === 1) {
        map.setView(latLngs[0], 14);
      } else {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [32, 32], maxZoom: 15 });
      }
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [plottedStops, centerCoordinates, theme]);

  return (
    <div className="space-y-2.5">
      <div className="relative h-[55dvh] sm:h-[360px] w-full rounded-xl border border-border overflow-hidden bg-secondary">
        <div ref={containerRef} className="w-full h-full z-0" />
        {loadingCoords && (
          <div className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card/90 backdrop-blur-xs border border-border text-[11px] text-foreground shadow-xs">
            <Loader2 className="w-3 h-3 animate-spin text-[#9A3412] dark:text-[#FDBA74]" aria-hidden="true" />
            <span>Locating stops…</span>
          </div>
        )}
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <MapPin className="w-3 h-3 text-[#9A3412] dark:text-[#FDBA74] shrink-0" aria-hidden="true" />
        <span>
          Showing {plottedStops.length} of {items.length} pinned{' '}
          {items.length === 1 ? 'stop' : 'stops'} on the map.
        </span>
      </p>
    </div>
  );
}
