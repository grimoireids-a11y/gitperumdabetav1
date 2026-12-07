import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, LocateFixed } from 'lucide-react';
import { AttendanceLocation } from '../../types/hr';

interface AttendanceLocationMapProps {
  mode: 'picker' | 'checkin';
  targetLatitude: number;
  targetLongitude: number;
  radiusMeters: number;
  targetLabel: string;
  userLatitude?: number | null;
  userLongitude?: number | null;
  withinRadius?: boolean;
  allLocations?: AttendanceLocation[];
  selectedLocationId?: string;
  onSelectLocation?: (locationId: string) => void;
  onChangeCoordinates?: (lat: number, lng: number) => void;
  heightClassName?: string;
}

type TileLayerMode = 'street' | 'satellite';

function createOfficePinIcon(isPrimary: boolean, isHeadOffice: boolean): L.DivIcon {
  const fill = isPrimary ? '#047857' : '#475569';
  const stroke = isPrimary ? '#fde68a' : '#ffffff';
  const size = isPrimary ? 34 : 24;
  const label = isHeadOffice ? 'KP' : 'U';

  return L.divIcon({
    className: 'custom-office-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${fill};border:2.5px solid ${stroke};color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${isPrimary ? 11 : 9}px;box-shadow:0 3px 10px rgba(0,0,0,0.28);cursor:pointer;">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createEmployeePinIcon(withinRadius: boolean): L.DivIcon {
  const bg = withinRadius ? '#0284c7' : '#e11d48';
  return L.divIcon({
    className: 'custom-employee-pin',
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:${bg};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export const AttendanceLocationMap: React.FC<AttendanceLocationMapProps> = ({
  mode,
  targetLatitude,
  targetLongitude,
  radiusMeters,
  targetLabel,
  userLatitude,
  userLongitude,
  withinRadius = true,
  allLocations = [],
  selectedLocationId,
  onSelectLocation,
  onChangeCoordinates,
  heightClassName = 'h-[340px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const dynamicLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const [tileMode, setTileMode] = useState<TileLayerMode>('street');
  const [tileError, setTileError] = useState(false);

  const onChangeRef = useRef(onChangeCoordinates);
  onChangeRef.current = onChangeCoordinates;
  const onSelectLocRef = useRef(onSelectLocation);
  onSelectLocRef.current = onSelectLocation;

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = Number.isFinite(targetLatitude) ? targetLatitude : 0.1305;
    const initialLng = Number.isFinite(targetLongitude) ? targetLongitude : 100.167;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: 18,
      zoomControl: true,
      attributionControl: false,
    });

    const layerGroup = L.layerGroup().addTo(map);
    dynamicLayerGroupRef.current = layerGroup;

    if (mode === 'picker') {
      map.on('click', (e: L.LeafletMouseEvent) => {
        if (onChangeRef.current) {
          onChangeRef.current(
            Math.round(e.latlng.lat * 1000000) / 1000000,
            Math.round(e.latlng.lng * 1000000) / 1000000
          );
        }
      });
    }

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      dynamicLayerGroupRef.current = null;
    };
  }, [mode]);

  // Switch tile layer cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    setTileError(false);
    const tileUrl =
      tileMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const layer = L.tileLayer(tileUrl, {
      maxZoom: 20,
      crossOrigin: true,
    });

    layer.on('tileerror', () => {
      setTileError(true);
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileMode]);

  // Update markers, circles, and viewport
  useEffect(() => {
    const map = mapRef.current;
    const group = dynamicLayerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const safeLat = Number.isFinite(targetLatitude) ? targetLatitude : 0.1305;
    const safeLng = Number.isFinite(targetLongitude) ? targetLongitude : 100.167;
    const safeRadius = Math.max(5, radiusMeters || 30);

    // Other locations in picker mode for regional context
    if (mode === 'picker' && allLocations.length > 0) {
      allLocations.forEach((loc) => {
        if (loc.id === selectedLocationId) return;
        const m = L.marker([loc.latitude, loc.longitude], {
          icon: createOfficePinIcon(false, loc.locationType === 'KANTOR_PUSAT'),
        }).addTo(group);
        m.bindTooltip(`${loc.name} (${loc.radiusMeters}m)`, { direction: 'top' });
        m.on('click', () => {
          if (onSelectLocRef.current) onSelectLocRef.current(loc.id);
        });
      });
    }

    // Target geofence circle (default 30m)
    const circleColor =
      mode === 'checkin' && userLatitude !== null && userLatitude !== undefined
        ? withinRadius
          ? '#059669'
          : '#e11d48'
        : '#047857';

    L.circle([safeLat, safeLng], {
      radius: safeRadius,
      color: circleColor,
      weight: 2,
      fillColor: circleColor,
      fillOpacity: 0.16,
    }).addTo(group);

    // Primary target marker
    const isHeadOffice = targetLabel.toLowerCase().includes('pusat');
    const targetMarker = L.marker([safeLat, safeLng], {
      icon: createOfficePinIcon(true, isHeadOffice),
      draggable: mode === 'picker',
    }).addTo(group);

    targetMarker.bindTooltip(
      `${targetLabel} (Toleransi ${safeRadius} m)`,
      { direction: 'top' }
    );

    if (mode === 'picker') {
      targetMarker.on('dragend', () => {
        const pos = targetMarker.getLatLng();
        if (onChangeRef.current) {
          onChangeRef.current(
            Math.round(pos.lat * 1000000) / 1000000,
            Math.round(pos.lng * 1000000) / 1000000
          );
        }
      });
    }

    // User current GPS marker & connecting line in checkin mode
    if (
      mode === 'checkin' &&
      typeof userLatitude === 'number' &&
      typeof userLongitude === 'number' &&
      Number.isFinite(userLatitude) &&
      Number.isFinite(userLongitude)
    ) {
      const userMarker = L.marker([userLatitude, userLongitude], {
        icon: createEmployeePinIcon(withinRadius),
      }).addTo(group);
      userMarker.bindTooltip('Posisi GPS Anda Sekarang', { direction: 'top' });

      L.polyline(
        [
          [safeLat, safeLng],
          [userLatitude, userLongitude],
        ],
        {
          color: withinRadius ? '#0284c7' : '#e11d48',
          weight: 2,
          dashArray: '5, 6',
        }
      ).addTo(group);

      const bounds = L.latLngBounds([
        [safeLat, safeLng],
        [userLatitude, userLongitude],
      ]);
      map.fitBounds(bounds.pad(0.45), { maxZoom: 19, animate: true });
    } else {
      map.setView([safeLat, safeLng], Math.max(map.getZoom(), 18), { animate: true });
    }
  }, [
    mode,
    targetLatitude,
    targetLongitude,
    radiusMeters,
    targetLabel,
    userLatitude,
    userLongitude,
    withinRadius,
    allLocations,
    selectedLocationId,
  ]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([targetLatitude, targetLongitude], 18, { animate: true });
  };

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <div ref={containerRef} className={`w-full ${heightClassName} z-10`} />

      {/* Map Controls Overlay */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTileMode((prev) => (prev === 'street' ? 'satellite' : 'street'))}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white/95 hover:bg-white text-slate-800 border border-slate-300 rounded-lg shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          title="Ganti tampilan Peta Jalan atau Citra Satelit"
        >
          <Layers className="w-3.5 h-3.5 text-emerald-700" />
          <span>{tileMode === 'street' ? 'Satelit' : 'Peta Jalan'}</span>
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white/95 hover:bg-white text-slate-800 border border-slate-300 rounded-lg shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          title="Pusatkan peta ke titik koordinat kantor"
        >
          <LocateFixed className="w-3.5 h-3.5 text-emerald-700" />
          <span>Pusatkan</span>
        </button>
      </div>

      {/* Mode Hint Bar */}
      <div className="px-3 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          {mode === 'picker'
            ? 'Klik langsung pada peta atau seret pin KP/U untuk menentukan titik koordinat tepat gedung kantor.'
            : 'Lingkaran menunjukkan zona toleransi koordinat kantor terhadap posisi GPS Anda.'}
        </span>
        {tileError && (
          <span className="text-amber-700 font-medium">
            Tile peta eksternal tidak tersedia; pin &amp; zona radius tetap aktif.
          </span>
        )}
      </div>
    </div>
  );
};
