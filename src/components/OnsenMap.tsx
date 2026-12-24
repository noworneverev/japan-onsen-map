import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Supercluster, { type PointFeature } from 'supercluster';
import {
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react';
import type {
  BaseMapStyle,
  MarkerColorMode,
  MichiNoEki,
  OnsenSpot,
} from '../types/onsen';
import { CATEGORY_MAP, SPRING_MAP, SPRING_QUALITIES } from '../data/japanMeta';
import { loadMichiNoEkiDataset } from '../services/onsenLoader';
import { useI18n } from '../i18n/I18nContext';

export interface MapViewport {
  south: number;
  west: number;
  north: number;
  east: number;
  centerLat: number;
  centerLng: number;
  zoom: number;
}

interface SpotFeatureProps {
  spotId: string;
}

interface OnsenMapProps {
  spots: OnsenSpot[];
  selectedSpotId: string | null;
  visitedSpotIds: Set<string>;
  bookmarkedSpotIds: Set<string>;
  onSelectSpotFromMap: (spot: OnsenSpot) => void;
  onViewportChange: (vp: MapViewport) => void;
  pickingLocation: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  onPickLocation: (lat: number, lng: number) => void;
  onCancelPickLocation: () => void;
  onUserLocationChange: (coords: { lat: number; lng: number }) => void;
  flyToTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  drawerCollapsed: boolean;
  viewportSpotCount: number;
  totalFilteredCount: number;
  totalAllCount: number;
}

const TILE_CONFIG: Record<
  BaseMapStyle,
  { url: string; attribution: string; minZoom: number; maxZoom: number }
> = {
  gsi_pale: {
    url: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
    attribution:
      '出典：<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">国土地理院</a> ｜ OSM',
    minZoom: 5,
    maxZoom: 18,
  },
  gsi_std: {
    url: 'https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',
    attribution:
      '出典：<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">国土地理院</a> ｜ OSM',
    minZoom: 5,
    maxZoom: 18,
  },
  osm_jp: {
    url: 'https://tile.openstreetmap.jp/styles/osm-bright-ja/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> (OSM Japan)',
    minZoom: 4,
    maxZoom: 18,
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const OnsenMap: React.FC<OnsenMapProps> = ({
  spots,
  selectedSpotId,
  visitedSpotIds,
  bookmarkedSpotIds,
  onSelectSpotFromMap,
  onViewportChange,
  pickingLocation,
  pickedCoords,
  onPickLocation,
  onCancelPickLocation,
  onUserLocationChange,
  flyToTarget,
  drawerCollapsed,
  viewportSpotCount,
  totalFilteredCount,
  totalAllCount,
}) => {
  const { t, spotTitle, formatSpotFee } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const michiLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const pickedMarkerRef = useRef<L.Marker | null>(null);

  const [baseStyle, setBaseStyle] = useState<BaseMapStyle>('gsi_pale');
  const [colorMode, setColorMode] = useState<MarkerColorMode>('category');
  const [showMichiNoEki, setShowMichiNoEki] = useState(false);
  const [michiStations, setMichiStations] = useState<MichiNoEki[]>([]);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [renderTick, setRenderTick] = useState(0);

  const onSelectSpotRef = useRef(onSelectSpotFromMap);
  onSelectSpotRef.current = onSelectSpotFromMap;
  const onViewportRef = useRef(onViewportChange);
  onViewportRef.current = onViewportChange;
  const pickingRef = useRef(pickingLocation);
  pickingRef.current = pickingLocation;
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  // Lazy-load Japan's 1,033 Michi-no-Eki dataset when user enables overlay
  useEffect(() => {
    if (!showMichiNoEki || michiStations.length > 0) return;
    loadMichiNoEkiDataset().then(setMichiStations);
  }, [showMichiNoEki, michiStations.length]);

  const spotById = useMemo(() => {
    const map = new Map<string, OnsenSpot>();
    for (const s of spots) map.set(s.id, s);
    return map;
  }, [spots]);

  const clusterIndex = useMemo(() => {
    const idx = new Supercluster<SpotFeatureProps>({
      radius: 66,
      maxZoom: 14,
      minPoints: 2,
    });
    const features: PointFeature<SpotFeatureProps>[] = spots.map((s) => ({
      type: 'Feature',
      properties: { spotId: s.id },
      geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
    }));
    idx.load(features);
    return idx;
  }, [spots]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [36.2, 137.9],
      zoom: 6,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: false,
      preferCanvas: true,
    });

    L.tileLayer('https://tile.openstreetmap.jp/styles/osm-bright-ja/{z}/{x}/{y}.png', {
      maxZoom: 18,
      opacity: 0.95,
    }).addTo(map);

    const cfg = TILE_CONFIG.gsi_pale;
    baseLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      minZoom: cfg.minZoom,
      maxZoom: cfg.maxZoom,
    }).addTo(map);

    michiLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);

    const notifyViewport = () => {
      if (!mapRef.current) return;
      const b = map.getBounds();
      const c = map.getCenter();
      onViewportRef.current({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
        centerLat: c.lat,
        centerLng: c.lng,
        zoom: map.getZoom(),
      });
      setRenderTick((tk) => tk + 1);
    };

    map.on('moveend', notifyViewport);
    map.on('zoomend', notifyViewport);
    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (pickingRef.current) {
        onPickRef.current(ev.latlng.lat, ev.latlng.lng);
      }
      setLayerMenuOpen(false);
    });

    mapRef.current = map;
    const initTimer = window.setTimeout(notifyViewport, 0);

    return () => {
      window.clearTimeout(initTimer);
      map.off();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (baseLayerRef.current) map.removeLayer(baseLayerRef.current);
    const cfg = TILE_CONFIG[baseStyle];
    baseLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      minZoom: cfg.minZoom,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
  }, [baseStyle]);

  // Render Michi-no-Eki (道の駅) companion layer when toggled ON (yuru-to.net signature feature!)
  useEffect(() => {
    const map = mapRef.current;
    const layer = michiLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showMichiNoEki || michiStations.length === 0) return;

    const zoom = map.getZoom();
    if (zoom < 8) return; // Avoid cluttering country-wide view

    const bounds = map.getBounds().pad(0.1);
    let rendered = 0;

    for (const st of michiStations) {
      if (!bounds.contains([st.lat, st.lng])) continue;
      if (rendered > 140) break;
      rendered++;

      const hasOnsen = (st.bathFlag & 2) !== 0;
      const hasFoot = (st.bathFlag & 1) !== 0;
      const badgeCls = hasOnsen ? 'has-onsen' : hasFoot ? 'has-foot' : '';
      const suffix = hasOnsen && hasFoot ? '♨足' : hasOnsen ? '♨' : hasFoot ? '足' : '';
      const statusText =
        hasOnsen && hasFoot
          ? t.michiBothBadge
          : hasOnsen
            ? t.michiOnsenBadge
            : hasFoot
              ? t.michiFootbathBadge
              : t.michiBasicBadge;

      const icon = L.divIcon({
        className: 'michi-marker-wrap',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `<div class="michi-pin ${badgeCls}"><span>道</span>${suffix ? `<span>${suffix}</span>` : ''}</div>`,
      });

      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lng}`;
      const m = L.marker([st.lat, st.lng], { icon, zIndexOffset: -50 });
      m.bindPopup(
        `<div style="font-size:12.5px;line-height:1.5;min-width:165px;">
          <strong>${escapeHtml(st.name)}</strong><br/>
          <span style="color:#63605A;font-size:11.5px;">${escapeHtml(statusText)}</span><br/>
          <a href="${gmapsUrl}" target="_blank" rel="noreferrer" style="color:#B83B28;font-weight:600;text-decoration:none;">Google Maps →</a>
          ${st.website ? ` · <a href="${escapeHtml(st.website)}" target="_blank" rel="noreferrer" style="color:#1C1B19;text-decoration:none;">Web</a>` : ''}
        </div>`
      );
      m.addTo(layer);
    }
  }, [showMichiNoEki, michiStations, renderTick, t]);

  // Render viewport Onsen Supercluster + Pins
  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = map.getBounds().pad(0.15);
    const zoom = Math.floor(map.getZoom());
    const clusters = clusterIndex.getClusters(
      [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
      zoom
    );

    let selectedRendered = false;

    const addSpotMarker = (spot: OnsenSpot) => {
      const cat = CATEGORY_MAP[spot.category];
      const spring = SPRING_MAP[spot.springQuality];
      const bg = colorMode === 'category' ? cat.color : spring.color;
      const isSelected = spot.id === selectedSpotId;
      const isVisited = visitedSpotIds.has(spot.id);
      const isSaved = bookmarkedSpotIds.has(spot.id);
      const feeText = spot.adultFee !== null ? formatSpotFee(spot.adultFee, spot.feeNote) : '';

      const captionHtml = isSelected
        ? `<div class="yucho-pin-caption"><span>${escapeHtml(spotTitle(spot))}</span>${
            feeText ? `<span class="yucho-pin-caption-fee">${escapeHtml(feeText)}</span>` : ''
          }</div>`
        : '';

      const stampHtml = isVisited ? `<span class="yucho-pin-stamp">済</span>` : '';
      const savedHtml = isSaved && !isVisited ? `<span class="yucho-pin-dot-saved"></span>` : '';

      const icon = L.divIcon({
        className: 'yucho-marker-wrap',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        html: `
          <div class="yucho-pin ${isSelected ? 'selected' : ''} ${spot.source === 'curated' ? 'curated' : ''}">
            ${captionHtml}
            <div class="yucho-pin-body" style="background:${bg}">
              <span class="yucho-pin-kanji">${cat.kanji}</span>
            </div>
            ${stampHtml}
            ${savedHtml}
          </div>
        `,
      });

      const marker = L.marker([spot.lat, spot.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : isVisited ? 300 : spot.source === 'curated' ? 120 : 0,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (pickingRef.current) {
          onPickRef.current(spot.lat, spot.lng);
          return;
        }
        onSelectSpotRef.current(spot);
      });
      marker.addTo(layer);
    };

    for (const feat of clusters) {
      const [lng, lat] = feat.geometry.coordinates;
      const props = feat.properties as {
        cluster?: boolean;
        cluster_id?: number;
        point_count?: number;
        spotId?: string;
      };

      if (props.cluster && props.cluster_id !== undefined) {
        const count = props.point_count ?? 0;
        const sizeClass = count >= 300 ? 'xl' : count >= 60 ? 'lg' : count >= 15 ? 'md' : 'sm';
        const displayCount = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);

        const icon = L.divIcon({
          className: 'yucho-cluster-wrap',
          iconSize: [0, 0],
          iconAnchor: [0, 0],
          html: `<div class="yucho-cluster ${sizeClass}">${displayCount}</div>`,
        });

        const m = L.marker([lat, lng], { icon });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          const nextZoom = Math.min(clusterIndex.getClusterExpansionZoom(props.cluster_id!), 16);
          map.flyTo([lat, lng], nextZoom, { duration: 0.45 });
        });
        m.addTo(layer);
      } else if (props.spotId) {
        const spot = spotById.get(props.spotId);
        if (!spot) continue;
        if (spot.id === selectedSpotId) selectedRendered = true;
        addSpotMarker(spot);
      }
    }

    if (selectedSpotId && !selectedRendered) {
      const sel = spotById.get(selectedSpotId);
      if (sel && bounds.contains([sel.lat, sel.lng])) addSpotMarker(sel);
    }
  }, [
    clusterIndex,
    spotById,
    selectedSpotId,
    visitedSpotIds,
    bookmarkedSpotIds,
    colorMode,
    renderTick,
    spotTitle,
    formatSpotFee,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickedMarkerRef.current) {
      map.removeLayer(pickedMarkerRef.current);
      pickedMarkerRef.current = null;
    }
    if (pickedCoords) {
      pickedMarkerRef.current = L.marker([pickedCoords.lat, pickedCoords.lng], {
        icon: L.divIcon({
          className: 'yucho-marker-wrap',
          iconSize: [0, 0],
          html: `<div class="yucho-pin selected"><div class="yucho-pin-body" style="background:#B83B28"><span class="yucho-pin-kanji">新</span></div></div>`,
        }),
      }).addTo(map);
    }
  }, [pickedCoords]);

  useEffect(() => {
    if (!flyToTarget || !mapRef.current) return;
    const map = mapRef.current;
    map.flyTo([flyToTarget.lat, flyToTarget.lng], flyToTarget.zoom ?? Math.max(map.getZoom(), 13), {
      duration: 0.65,
    });
  }, [flyToTarget]);

  const handleLocateMe = () => {
    if (!navigator.geolocation || !mapRef.current) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        onUserLocationChange({ lat: latitude, lng: longitude });
        const map = mapRef.current;
        if (!map) return;
        if (userMarkerRef.current) map.removeLayer(userMarkerRef.current);
        userMarkerRef.current = L.marker([latitude, longitude], {
          icon: L.divIcon({
            className: '',
            iconSize: [14, 14],
            iconAnchor: [7, 7],
            html: '<div class="user-gps-dot"></div>',
          }),
        }).addTo(map);
        map.flyTo([latitude, longitude], 12, { duration: 0.8 });
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const basemapLabels: Record<BaseMapStyle, string> = {
    gsi_pale: t.basemapGsiPale,
    gsi_std: t.basemapGsiStd,
    osm_jp: t.basemapOsmJp,
  };

  return (
    <div
      className={`map-canvas-wrap basemap-${baseStyle} ${pickingLocation ? 'picking-mode' : ''}`}
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {pickingLocation && (
        <div className="map-pick-banner">
          <MapPin size={15} />
          <span>{t.pickLocationBanner}</span>
          <button type="button" onClick={onCancelPickLocation}>
            {t.cancel}
          </button>
        </div>
      )}

      {/* 10-Spring-Quality Color Legend when user colors map by Spring Quality */}
      {colorMode === 'spring' && (
        <div className={`spring-legend-bar ${drawerCollapsed ? 'drawer-collapsed' : ''}`}>
          {SPRING_QUALITIES.filter((sq) => sq.id !== 'unknown').map((sq) => (
            <span key={sq.id} className="spring-legend-item">
              <span className="onsen-cat-dot" style={{ background: sq.color }} />
              <span>{t.springs[sq.id].name}</span>
            </span>
          ))}
        </div>
      )}

      <div className={`map-status-bl ${drawerCollapsed ? 'drawer-collapsed' : ''}`}>
        <span className="tabular-nums">
          <strong>{t.inViewCount(viewportSpotCount.toLocaleString('ja-JP'))}</strong>
        </span>
        <span style={{ color: 'var(--line-2)' }}>|</span>
        <span className="tabular-nums">
          {t.matchingCount(
            totalFilteredCount.toLocaleString('ja-JP'),
            totalAllCount.toLocaleString('ja-JP')
          )}
        </span>
      </div>

      <div className="map-tools-br">
        <div className="map-tool-stack">
          <button
            type="button"
            className="map-tool-btn"
            onClick={() => mapRef.current?.zoomIn()}
            title={t.zoomIn}
            aria-label={t.zoomIn}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="map-tool-btn"
            onClick={() => mapRef.current?.zoomOut()}
            title={t.zoomOut}
            aria-label={t.zoomOut}
          >
            <Minus size={16} />
          </button>
        </div>

        <div className="map-tool-stack">
          <button
            type="button"
            className="map-tool-btn"
            onClick={handleLocateMe}
            title={t.locateMe}
            aria-label={t.locateMe}
          >
            {locating ? <Loader2 size={16} className="spin-icon" /> : <Crosshair size={16} />}
          </button>
          <button
            type="button"
            className={`map-tool-btn ${layerMenuOpen || showMichiNoEki ? 'active' : ''}`}
            onClick={() => setLayerMenuOpen((v) => !v)}
            title={t.mapLayers}
            aria-label={t.mapLayers}
          >
            <Layers size={16} />
          </button>
        </div>

        {layerMenuOpen && (
          <div className="layer-popover" style={{ width: 236 }}>
            <p className="pop-section-label">{t.basemapHeading}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 12 }}>
              {(Object.keys(TILE_CONFIG) as BaseMapStyle[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`layer-choice ${baseStyle === key ? 'active' : ''}`}
                  onClick={() => setBaseStyle(key)}
                >
                  <span>{basemapLabels[key]}</span>
                </button>
              ))}
            </div>

            <p className="pop-section-label">{t.markerColorHeading}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 12 }}>
              <button
                type="button"
                className={`layer-choice ${colorMode === 'category' ? 'active' : ''}`}
                onClick={() => setColorMode('category')}
              >
                <span>{t.colorByCategory}</span>
              </button>
              <button
                type="button"
                className={`layer-choice ${colorMode === 'spring' ? 'active' : ''}`}
                onClick={() => setColorMode('spring')}
              >
                <span>{t.colorBySpring}</span>
              </button>
            </div>

            <p className="pop-section-label">{t.michiOverlayHeading}</p>
            <button
              type="button"
              className={`layer-choice ${showMichiNoEki ? 'active' : ''}`}
              onClick={() => setShowMichiNoEki((v) => !v)}
            >
              <span>{t.michiToggleLabel}</span>
            </button>
            {showMichiNoEki && (mapRef.current?.getZoom() ?? 6) < 8 && (
              <div style={{ fontSize: 11, color: 'var(--ink-3)', padding: '4px 6px 0' }}>
                {t.michiZoomHint}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
