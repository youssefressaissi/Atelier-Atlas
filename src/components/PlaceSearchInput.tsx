import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';
import { inferRegionFromCoords } from '../lib/firestoreService';
import { WorldRegion } from '../types';

export interface ResolvedPlaceLocation {
  addressLabel: string;
  city: string;
  country: string;
  region: WorldRegion;
  lat: number;
  lng: number;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    state?: string;
    county?: string;
    country?: string;
  };
}

interface PlaceSearchInputProps {
  placeholder?: string;
  initialValue?: string;
  onPlaceResolved: (location: ResolvedPlaceLocation) => void;
  variant?: 'form' | 'map-overlay';
}

export function PlaceSearchInput({
  placeholder = 'Search city, neighborhood, or street address',
  initialValue = '',
  onPlaceResolved,
  variant = 'form',
}: PlaceSearchInputProps) {
  const [inputValue, setInputValue] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextSearchRef = useRef(Boolean(initialValue));

  // Sync external initialValue changes (e.g., opening Edit Project drawer)
  useEffect(() => {
    skipNextSearchRef.current = true;
    setInputValue(initialValue);
  }, [initialValue]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced OpenStreetMap Nominatim lookup (free, no API key or card required)
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const trimmed = inputValue.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      setIsLoading(true);
      setError(null);

      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(
        trimmed
      )}`;

      fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      })
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`Search service returned ${res.status}`);
          }
          const data = (await res.json()) as NominatimResult[];
          setSuggestions(Array.isArray(data) ? data : []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          console.error('Location search failed:', err);
          setSuggestions([]);
          setIsLoading(false);
          setError('Location search unavailable right now.');
        });
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timerId);
    };
  }, [inputValue, retryCount]);

  const handleInput = useCallback((event: FormEvent<HTMLInputElement>) => {
    setInputValue(event.currentTarget.value);
    setIsOpen(true);
  }, []);

  const handleSelect = useCallback(
    (item: NominatimResult) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const addr = item.address ?? {};
      const resolvedCity =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.state ||
        addr.county ||
        item.display_name.split(',')[0].trim();
      const resolvedCountry =
        addr.country || item.display_name.split(',').pop()?.trim() || 'Unknown';

      skipNextSearchRef.current = true;
      setInputValue(variant === 'map-overlay' ? '' : item.display_name);
      setSuggestions([]);
      setIsOpen(false);
      setError(null);

      onPlaceResolved({
        addressLabel: item.display_name.slice(0, 200),
        city: resolvedCity.slice(0, 80),
        country: resolvedCountry.slice(0, 80),
        region: inferRegionFromCoords(lat, lng),
        lat,
        lng,
      });
    },
    [onPlaceResolved, variant]
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-[#9A968F]"
          strokeWidth={1.6}
        />
        <input
          type="text"
          value={inputValue}
          onInput={handleInput}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={
            variant === 'map-overlay'
              ? 'w-full border border-white/[0.14] bg-[#0B0B0D]/90 py-2.5 pr-9 pl-9 text-xs text-[#F4F2EE] placeholder-[#9A968F] backdrop-blur-md transition-colors focus:border-[#C9A96E] focus:outline-none'
              : 'w-full border border-white/[0.14] bg-[#0F0F11] py-2.5 pr-9 pl-9 text-sm text-[#F4F2EE] placeholder-[#9A968F] transition-colors focus:border-[#C9A96E] focus:outline-none'
          }
        />
        {isLoading && (
          <Loader2 className="absolute right-3 h-3.5 w-3.5 animate-spin text-[#C9A96E]" />
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-1.5 flex items-center justify-between border border-amber-400/30 bg-[#1A1610] px-3 py-2 text-xs text-amber-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="underline hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-1 max-h-60 overflow-y-auto border border-white/[0.14] bg-[#121214] shadow-2xl"
        >
          {suggestions.map((item) => (
            <li key={item.place_id}>
              <button
                type="button"
                onClick={() => handleSelect(item)}
                className="flex w-full items-start gap-2.5 border-b border-white/[0.06] px-3.5 py-2.5 text-left text-xs text-[#F4F2EE] transition-colors last:border-b-0 hover:bg-[#1D1D20]"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A96E]" />
                <span className="truncate">{item.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
