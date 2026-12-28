import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LocationRow } from '../../types';
import { CATEGORY_META, cn, normalizeLocationCategory } from '../../lib/utils';

const DEFAULT_CENTER: [number, number] = [6.1164, 125.1716];
const DEFAULT_ZOOM = 12;

function pinIcon(color: string, label: string, selected = false) {
  const size = selected ? 42 : 34;
  return L.divIcon({
    className: 'tryst-pin',
    html: `<div style="position:relative;width:${size}px;height:${size}px;">
      <div style="position:absolute;inset:0;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2.5px solid #fff;box-shadow:0 6px 14px rgba(150,30,80,0.35);"></div>
      <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:${selected ? 16 : 13}px;font-weight:600;">${label}</div>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size]
  });
}

function FitBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom(), 11));
    } else {
      const bounds = L.latLngBounds(points.map(([lat, lng]) => L.latLng(lat, lng)));
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 12 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

function FocusLocation({ coords }: { coords: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (coords) map.setView([coords.lat, coords.lng], Math.max(map.getZoom(), 14));
  }, [coords?.lat, coords?.lng, map]);
  return null;
}

function ClickPicker({
  onPick,
  active
}: {
  onPick?: (lat: number, lng: number) => void;
  active?: boolean;
}) {
  useMapEvents({
    click(e) {
      if (active && onPick) onPick(e.latlng.lat, e.latlng.lng);
    }
  });
  return null;
}

export function MapView({
  locations,
  selectedId,
  onSelect,
  onPick,
  pickMode = false,
  pickedCoords,
  focusCoords,
  className,
  zoom
}: {
  locations: LocationRow[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  focusCoords?: { lat: number; lng: number } | null;
  className?: string;
  zoom?: number;
}) {
  const pinned = useMemo(
    () => locations.filter((l) => typeof l.latitude === 'number' && typeof l.longitude === 'number'),
    [locations]
  );

  const points = useMemo(() => {
    const pts: Array<[number, number]> = pinned.map((l) => [l.latitude as number, l.longitude as number]);
    if (pickedCoords) pts.push([pickedCoords.lat, pickedCoords.lng]);
    return pts;
  }, [pinned, pickedCoords]);

  return (
    <div className={cn('relative isolate overflow-hidden rounded-3xl border border-beige bg-cream shadow-card', className)}>
      <MapContainer
        center={pinned[0] ? [pinned[0].latitude as number, pinned[0].longitude as number] : DEFAULT_CENTER}
        zoom={zoom ?? DEFAULT_ZOOM}
        scrollWheelZoom
        className="h-full w-full"
        style={{ minHeight: 260 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        <FocusLocation coords={focusCoords ?? null} />
        <ClickPicker onPick={onPick} active={pickMode} />

        {pinned.map((loc) => {
          const meta = CATEGORY_META[normalizeLocationCategory(loc.category)];
          const selected = selectedId === loc.id;
          return (
            <Marker
              key={loc.id}
              position={[loc.latitude as number, loc.longitude as number]}
              icon={pinIcon(meta.pin, loc.category === 'dream' ? '★' : '♥', selected)}
              eventHandlers={{
                click: () => onSelect?.(loc.id)
              }}
            />
          );
        })}

        {pickedCoords && (
          <Marker
            position={[pickedCoords.lat, pickedCoords.lng]}
            icon={pinIcon('#B4235F', '✓', true)}
            interactive={false}
          />
        )}

        {focusCoords && (
          <Marker
            position={[focusCoords.lat, focusCoords.lng]}
            icon={pinIcon('#B4235F', '•', true)}
            interactive={false}
          />
        )}
      </MapContainer>
      {pickMode && (
        <div className="pointer-events-none absolute right-3 top-3 z-[500] rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-medium text-charcoal shadow-card backdrop-blur">
          Tap the map to drop a pin
        </div>
      )}
    </div>
  );
}
