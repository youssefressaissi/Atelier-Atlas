import React, { FormEvent, useCallback, useState } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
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
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [resolving, setResolving] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(inputValue);

  const handleInput = useCallback((event: FormEvent<HTMLInputElement>) => {
    setInputValue(event.currentTarget.value);
    setIsOpen(true);
  }, []);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const prediction = suggestion.placePrediction;
      setResolving(true);
      setIsOpen(false);

      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'addressComponents',
          ],
        });

        const loc = place.location;
        if (!loc) {
          throw new Error('Selected location has no coordinates.');
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);

        let city = '';
        let country = '';
        for (const comp of place.addressComponents ?? []) {
          if (comp.types?.includes('locality') && !city) {
            city = comp.longText ?? comp.shortText ?? '';
          } else if (
            comp.types?.includes('administrative_area_level_1') &&
            !city
          ) {
            city = comp.longText ?? comp.shortText ?? '';
          }
          if (comp.types?.includes('country') && !country) {
            country = comp.longText ?? comp.shortText ?? '';
          }
        }

        const formatted = place.formattedAddress || prediction.text.text;
        const resolvedCity = city || place.displayName || prediction.mainText?.text || formatted.split(',')[0].trim();
        const resolvedCountry = country || formatted.split(',').pop()?.trim() || 'Unknown';

        setInputValue(variant === 'map-overlay' ? '' : formatted);
        resetSession();

        onPlaceResolved({
          addressLabel: formatted.slice(0, 200),
          city: resolvedCity.slice(0, 80),
          country: resolvedCountry.slice(0, 80),
          region: inferRegionFromCoords(lat, lng),
          lat,
          lng,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place detail fetch halted:', err);
      } finally {
        setResolving(false);
      }
    },
    [placesLib, onPlaceResolved, resetSession, variant]
  );

  return (
    <div className="relative w-full">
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
        {(isLoading || resolving) && (
          <Loader2 className="absolute right-3 h-3.5 w-3.5 animate-spin text-[#C9A96E]" />
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-1.5 flex items-center justify-between border border-amber-400/30 bg-[#1A1610] px-3 py-2 text-xs text-amber-200"
        >
          <span>Location search unavailable right now.</span>
          <button
            type="button"
            onClick={retry}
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
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => {
                    void handleSelect(suggestion);
                  }}
                  className="flex w-full items-start gap-2.5 border-b border-white/[0.06] px-3.5 py-2.5 text-left text-xs text-[#F4F2EE] transition-colors last:border-b-0 hover:bg-[#1D1D20]"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A96E]" />
                  <span className="truncate">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
