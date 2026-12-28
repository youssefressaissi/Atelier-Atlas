import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowUpRight, RotateCcw, X } from 'lucide-react';
import { ProjectRecord } from '../types';
import { ArchImage } from './ArchImage';
import { PlaceSearchInput, ResolvedPlaceLocation } from './PlaceSearchInput';

interface WorldAtlasMapProps {
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  focusScopeKey?: string;
  onSelectProject: (projectId: string | null) => void;
  onOpenMonograph: (project: ProjectRecord) => void;
  onSelectCreator?: (userId: string) => void;
  className?: string;
}

const DEFAULT_CENTER: [number, number] = [29.0, 14.0];
const DEFAULT_ZOOM = 2.4;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(project: ProjectRecord, isSelected: boolean): L.DivIcon {
  const safeCity = escapeHtml(project.city);
  const labelHtml = isSelected
    ? `<span style="margin-top:6px;border:1px solid rgba(201,169,110,0.55);background:rgba(11,11,13,0.95);padding:2px 9px;font-size:11px;font-weight:500;color:#F4F2EE;white-space:nowrap;box-shadow:0 10px 24px rgba(0,0,0,0.65);">${safeCity}</span>`
    : '';

  const ringStyle = isSelected
    ? 'width:20px;height:20px;border:1.5px solid #F4F2EE;background:#C9A96E;box-shadow:0 0 24px rgba(201,169,110,0.7);transform:scale(1.15);'
    : 'width:14px;height:14px;border:1.5px solid #C9A96E;background:#0E0E10;';

  const coreStyle = isSelected
    ? 'width:6px;height:6px;border-radius:9999px;background:#080808;'
    : 'width:5px;height:5px;border-radius:9999px;background:#C9A96E;';

  return L.divIcon({
    className: 'atlas-marker-wrapper',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;">
      <span style="display:flex;align-items:center;justify-content:center;border-radius:9999px;transition:transform 180ms cubic-bezier(0.16,1,0.3,1);${ringStyle}">
        <span style="${coreStyle}"></span>
      </span>
      ${labelHtml}
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function WorldAtlasMap({
  projects,
  selectedProjectId,
  focusScopeKey = 'all',
  onSelectProject,
  onOpenMonograph,
  onSelectCreator,
  className = 'h-[580px]',
}: WorldAtlasMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectProject);

  const [jumpLocation, setJumpLocation] =
    useState<ResolvedPlaceLocation | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  useEffect(() => {
    onSelectRef.current = onSelectProject;
  });

  // Initialize Leaflet map once with free key-less Esri World Dark Gray Base tiles
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 2,
      maxZoom: 18,
      zoomControl: false,
      worldCopyJump: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution:
          'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Esri, DeLorme, NAVTEQ, OpenStreetMap contributors',
        maxNativeZoom: 16,
        maxZoom: 18,
      }
    ).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', () => {
      onSelectRef.current(null);
    });

    mapRef.current = map;

    // Ensure proper layout when switching tabs/views
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Re-measure map container on window resize
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleResize = () => map.invalidateSize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Render custom brass pins whenever projects or selection change
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const project of projects) {
      if (!Number.isFinite(project.lat) || !Number.isFinite(project.lng)) {
        continue;
      }
      const isSelected = project.id === selectedProjectId;
      const marker = L.marker([project.lat, project.lng], {
        icon: createPinIcon(project, isSelected),
        zIndexOffset: isSelected ? 500 : 100,
        title: `${project.title} — ${project.city}, ${project.country}`,
        alt: `${project.title} in ${project.city}`,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectRef.current(project.id);
      });

      marker.addTo(layer);
    }
  }, [projects, selectedProjectId]);

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  // Smooth fly-to when selecting a project from list or pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedProject) return;
    const nextZoom = Math.max(map.getZoom(), 5.5);
    map.flyTo([selectedProject.lat, selectedProject.lng], nextZoom, {
      duration: 0.9,
    });
  }, [selectedProject?.id, selectedProject?.lat, selectedProject?.lng]);

  // Fly to city/address resolved via Nominatim search
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !jumpLocation) return;
    map.flyTo([jumpLocation.lat, jumpLocation.lng], 9, {
      duration: 0.9,
    });
  }, [jumpLocation?.lat, jumpLocation?.lng]);

  // Fit map bounds smoothly whenever the active creator/scope changes
  const prevScopeRef = useRef<string>(focusScopeKey);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevScopeRef.current === focusScopeKey) return;
    prevScopeRef.current = focusScopeKey;

    if (focusScopeKey === 'all') {
      map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.85 });
      return;
    }

    const valid = projects.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
    );
    if (valid.length === 1) {
      map.flyTo([valid[0].lat, valid[0].lng], 6.5, { duration: 0.9 });
    } else if (valid.length > 1) {
      const bounds = L.latLngBounds(valid.map((p) => [p.lat, p.lng]));
      map.flyToBounds(bounds, { padding: [70, 70], maxZoom: 10, duration: 0.9 });
    }
  }, [focusScopeKey, projects]);

  // Reset global view
  useEffect(() => {
    const map = mapRef.current;
    if (!map || resetCounter === 0) return;
    if (focusScopeKey !== 'all' && projects.length > 0) {
      if (projects.length === 1) {
        map.flyTo([projects[0].lat, projects[0].lng], 6.5, { duration: 0.8 });
      } else {
        const bounds = L.latLngBounds(projects.map((p) => [p.lat, p.lng]));
        map.flyToBounds(bounds, { padding: [70, 70], maxZoom: 10, duration: 0.8 });
      }
      return;
    }
    map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.8 });
  }, [resetCounter, focusScopeKey, projects]);

  const handleReset = useCallback(() => {
    onSelectProject(null);
    setJumpLocation(null);
    setResetCounter((c) => c + 1);
  }, [onSelectProject]);

  return (
    <div
      className={`relative isolate z-0 overflow-hidden border border-white/[0.09] bg-[#0B0B0D] ${className}`}
    >
      {/* Top map toolbar: Nominatim city search + reset view */}
      <div className="pointer-events-none absolute top-4 right-4 left-4 z-[450] flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto w-full max-w-xs">
          <PlaceSearchInput
            variant="map-overlay"
            placeholder="Jump to city or neighborhood..."
            onPlaceResolved={(loc) => {
              onSelectProject(null);
              setJumpLocation(loc);
            }}
          />
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="pointer-events-auto inline-flex items-center gap-1.5 border border-white/[0.14] bg-[#0B0B0D]/90 px-3.5 py-2 text-xs text-[#F4F2EE] backdrop-blur-md transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset View
        </button>
      </div>

      {/* Explicit sized Leaflet canvas */}
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Anchored dark floating preview card for selected pin */}
      {selectedProject && (
        <aside
          aria-label={`Preview of ${selectedProject.title}`}
          className="absolute right-4 bottom-4 left-4 z-[450] max-w-sm border border-white/[0.14] bg-[#0E0E10]/95 backdrop-blur-md shadow-2xl sm:left-4 sm:right-auto"
        >
          <button
            type="button"
            aria-label="Close project preview"
            onClick={() => onSelectProject(null)}
            className="absolute top-2.5 right-2.5 z-10 flex h-7 w-7 items-center justify-center bg-[#080808]/80 text-[#F4F2EE] transition-colors hover:text-[#C9A96E]"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <div className="grid grid-cols-[120px_1fr] items-stretch">
            <ArchImage
              src={selectedProject.coverImageUrl}
              alt={selectedProject.title}
              fallbackTitle={selectedProject.city}
              className="h-full min-h-[124px] w-full"
            />
            <div className="flex flex-col justify-between p-4 pr-8">
              <div>
                <p className="text-[11px] text-[#9A968F]">
                  {selectedProject.typology} · {selectedProject.year}
                </p>
                <h3 className="mt-1 font-display text-xl leading-tight text-[#F4F2EE]">
                  {selectedProject.title}
                </h3>
                <p className="mt-1 text-xs text-[#9A968F]">
                  {onSelectCreator ? (
                    <button
                      type="button"
                      onClick={() => onSelectCreator(selectedProject.userId)}
                      className="text-[#F4F2EE]/90 underline decoration-white/20 underline-offset-2 transition-colors hover:text-[#C9A96E] hover:decoration-[#C9A96E]"
                    >
                      {selectedProject.authorName}
                    </button>
                  ) : (
                    selectedProject.authorName
                  )}{' '}
                  · {selectedProject.city}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenMonograph(selectedProject)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#C9A96E] transition-colors hover:text-[#F4F2EE] whitespace-nowrap"
              >
                View Project
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
