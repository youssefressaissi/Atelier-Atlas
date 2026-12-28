import React from 'react';
import { Search, X } from 'lucide-react';
import {
  ProjectFilters,
  ProjectTypology,
  REGION_OPTIONS,
  TYPOLOGY_OPTIONS,
  WorldRegion,
} from '../types';

interface FilterBarProps {
  filters: ProjectFilters;
  totalCount: number;
  onChange: (next: ProjectFilters) => void;
}

export function FilterBar({ filters, totalCount, onChange }: FilterBarProps) {
  const hasActiveFilters =
    filters.typology !== 'All' ||
    filters.region !== 'All' ||
    filters.searchQuery.trim() !== '';

  return (
    <div className="flex flex-col gap-4 border-b border-white/[0.09] pb-5 lg:flex-row lg:items-center lg:justify-between">
      {/* Interactive typology segmented controls */}
      <div
        role="tablist"
        aria-label="Filter projects by typology"
        className="no-scrollbar flex items-center gap-1 overflow-x-auto"
      >
        {(['All', ...TYPOLOGY_OPTIONS] as (ProjectTypology | 'All')[]).map(
          (type) => {
            const active = filters.typology === type;
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ ...filters, typology: type })}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A96E] ${
                  active
                    ? 'bg-[#C9A96E] text-[#080808]'
                    : 'text-[#9A968F] hover:bg-white/[0.05] hover:text-[#F4F2EE]'
                }`}
              >
                {type === 'All' ? 'All Works' : type}
              </button>
            );
          }
        )}
      </div>

      {/* Region selector + search + count */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[190px] sm:flex-initial">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9A968F]"
            strokeWidth={1.6}
          />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) =>
              onChange({ ...filters, searchQuery: e.target.value })
            }
            placeholder="Search city, creator, material"
            aria-label="Search projects"
            className="w-full border border-white/[0.12] bg-[#0F0F11] py-2 pr-8 pl-8 text-xs text-[#F4F2EE] placeholder-[#9A968F] transition-colors focus:border-[#C9A96E] focus:outline-none sm:w-56"
          />
          {filters.searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onChange({ ...filters, searchQuery: '' })}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#9A968F] hover:text-[#F4F2EE]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by region"
          value={filters.region}
          onChange={(e) =>
            onChange({
              ...filters,
              region: e.target.value as WorldRegion | 'All',
            })
          }
          className="border border-white/[0.12] bg-[#0F0F11] px-3 py-2 text-xs text-[#F4F2EE] transition-colors focus:border-[#C9A96E] focus:outline-none"
        >
          <option value="All">All Regions</option>
          {REGION_OPTIONS.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() =>
              onChange({ typology: 'All', region: 'All', searchQuery: '' })
            }
            className="text-xs text-[#C9A96E] underline underline-offset-4 hover:text-[#F4F2EE] whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        )}

        <span className="font-mono text-xs tabular-nums text-[#9A968F] whitespace-nowrap shrink-0">
          {totalCount} {totalCount === 1 ? 'space' : 'spaces'}
        </span>
      </div>
    </div>
  );
}
