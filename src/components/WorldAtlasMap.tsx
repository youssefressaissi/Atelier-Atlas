import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import { ArrowUpRight, Globe, RotateCcw, X } from 'lucide-react';
import { ProjectRecord } from '../types';
import { ArchImage } from './ArchImage';
import { PlaceSearchInput, ResolvedPlaceLocation } from './PlaceSearchInput';

interface WorldAtlasMapProps {
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  onOpenMonograph: (project: ProjectRecord) => void;
  className?: string;
}

const DEFAULT_CENTER = { lat: 29.0, lng: 14.0 };
const DEFAULT_ZOOM = 2.4;

function MapCameraController({
  selectedProject,
  jumpLocation,
  resetCounter,
}: {
  selectedProject: ProjectRecord | null;
  jumpLocation: ResolvedPlaceLocation | null;
  resetCounter: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !selectedProject) return;
    map.panTo({ lat: selectedProject.lat, lng: selectedProject.lng });
    const currentZoom = map.getZoom() ?? DEFAULT_ZOOM;
    if (currentZoom < 5.5) {
      map.setZoom(6);
    }
  }, [map, selectedProject?.id, selectedProject?.lat, selectedProject?.lng]);

  useEffect(() => {
    if (!map || !jumpLocation) return;
    map.panTo({ lat: jumpLocation.lat, lng: jumpLocation.lng });
    map.setZoom(9);
  }, [map, jumpLocation?.lat, jumpLocation?.lng]);

  useEffect(() => {
    if (!map || resetCounter === 0) return;
    map.panTo(DEFAULT_CENTER);
    map.setZoom(DEFAULT_ZOOM);
  }, [map, resetCounter]);

  return null;
}

export function WorldAtlasMap({
  projects,
  selectedProjectId,
  onSelectProject,
  onOpenMonograph,
  className = 'h-[580px]',
}: WorldAtlasMapProps) {
  const [jumpLocation, setJumpLocation] =
    useState<ResolvedPlaceLocation | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  const handleReset = useCallback(() => {
    onSelectProject(null);
    setJumpLocation(null);
    setResetCounter((c) => c + 1);
  }, [onSelectProject]);

  if (!hasApiKey) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center border border-white/[0.09] bg-[#0D0D0F] p-8 text-center ${className}`}
      >
        <Globe className="mb-3 h-7 w-7 text-[#C9A96E]" strokeWidth={1.25} />
        <h3 className="font-display text-2xl text-[#F4F2EE]">
          Map key not configured
        </h3>
        <p className="mt-2 max-w-sm text-sm text-[#9A968F]">
          Configure your Google Maps API key to explore architectural pins across the interactive world map.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden border border-white/[0.09] bg-[#0B0B0D] ${className}`}
    >
      {/* Top map toolbar: Places search jump + reset globe */}
      <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-3">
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

      {/* Explicit sized map container to avoid 0x0 collapse */}
      <div className="h-full w-full">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          colorScheme="DARK"
          defaultCenter={DEFAULT_CENTER}
          defaultZoom={DEFAULT_ZOOM}
          minZoom={2}
          gestureHandling="greedy"
          disableDefaultUI
          zoomControl
          clickableIcons={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={() => onSelectProject(null)}
          style={{ width: '100%', height: '100%' }}
        >
          <MapCameraController
            selectedProject={selectedProject}
            jumpLocation={jumpLocation}
            resetCounter={resetCounter}
          />

          {projects.map((project) => {
            const isSelected = project.id === selectedProjectId;
            return (
              <AdvancedMarker
                key={project.id}
                position={{ lat: project.lat, lng: project.lng }}
                title={`${project.title} — ${project.city}, ${project.country}`}
                zIndex={isSelected ? 40 : 10}
                onClick={() => onSelectProject(project.id)}
              >
                <button
                  type="button"
                  aria-label={`Select ${project.title} in ${project.city}`}
                  className="group relative flex -translate-y-1/2 flex-col items-center focus:outline-none"
                >
                  <span
                    className={`flex items-center justify-center rounded-full border transition-transform duration-200 ease-atelier ${
                      isSelected
                        ? 'h-5 w-5 scale-125 border-[#F4F2EE] bg-[#C9A96E] shadow-[0_0_24px_rgba(201,169,110,0.65)]'
                        : 'h-3.5 w-3.5 border-[#C9A96E] bg-[#0E0E10] group-hover:scale-125 group-hover:bg-[#C9A96E]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected
                          ? 'bg-[#080808]'
                          : 'bg-[#C9A96E] group-hover:bg-[#080808]'
                      }`}
                    />
                  </span>
                  {isSelected && (
                    <span className="mt-1.5 border border-[#C9A96E]/50 bg-[#0B0B0D]/95 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F2EE] whitespace-nowrap shadow-xl">
                      {project.city}
                    </span>
                  )}
                </button>
              </AdvancedMarker>
            );
          })}
        </GoogleMap>
      </div>

      {/* Anchored dark floating preview card for selected pin */}
      {selectedProject && (
        <aside
          aria-label={`Preview of ${selectedProject.title}`}
          className="absolute right-4 bottom-4 left-4 z-20 max-w-sm border border-white/[0.14] bg-[#0E0E10]/95 backdrop-blur-md shadow-2xl sm:left-4 sm:right-auto"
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
                  {selectedProject.studioName} · {selectedProject.city}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenMonograph(selectedProject)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#C9A96E] transition-colors hover:text-[#F4F2EE] whitespace-nowrap"
              >
                Open Monograph
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
