import { useState } from 'react';
import { MapPin, Menu, RefreshCw, Search } from 'lucide-react';
import type { MonitoredLocation, PageId } from '../../types/disaster';
import { PRESET_LOCATIONS } from '../../data/referenceDatasets';
import { searchOpenMeteoLocations } from '../../services/openMeteoService';

interface TopBarProps {
  activePage: PageId;
  location: MonitoredLocation;
  onSelectLocation: (loc: MonitoredLocation) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenMobileMenu: () => void;
}

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Command Dashboard',
  'gis-map': 'GIS Spatial Intelligence',
  'remote-sensing': 'Remote Sensing Lab',
  'ai-assistant': 'AI Disaster Assistant',
  community: 'Community Support & Shelters',
  analytics: 'Hazard & Rainfall Analytics',
};

export function TopBar({
  activePage,
  location,
  onSelectLocation,
  onRefresh,
  isRefreshing,
  onOpenMobileMenu,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MonitoredLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const isPreset = PRESET_LOCATIONS.some((p) => p.id === location.id);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    setDropdownOpen(true);
    try {
      const found = await searchOpenMeteoLocations(query);
      setResults(found);
      if (found.length === 0) {
        setSearchError('No matching locations found.');
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Geocoding failed');
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#060B16]/95 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-md p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate font-display text-base font-semibold text-slate-100 sm:text-lg">
          {PAGE_TITLES[activePage]}
        </h1>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* High-Risk Indian & TN-AP Border Flood Region Selector */}
        <div className="relative flex items-center">
          <MapPin
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-cyan-400"
            aria-hidden="true"
          />
          <select
            aria-label="Select monitored flood risk region"
            value={location.id}
            onChange={(e) => {
              const selected = PRESET_LOCATIONS.find((p) => p.id === e.target.value);
              if (selected) onSelectLocation(selected);
            }}
            className="max-w-[205px] sm:max-w-[270px] truncate rounded-md border border-slate-800 bg-[#0B1324] py-1.5 pl-8 pr-6 text-xs font-medium text-slate-100 focus:border-cyan-500/60 focus:outline-none cursor-pointer"
          >
            {!isPreset && (
              <option value={location.id}>
                {location.name} ({location.region})
              </option>
            )}
            {PRESET_LOCATIONS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative hidden xl:block">
          <form onSubmit={handleSearchSubmit} className="flex items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setDropdownOpen(false);
                  }
                }}
                onFocus={() => setDropdownOpen(true)}
                placeholder="Search Indian city or district..."
                aria-label="Search monitored region"
                className="w-48 rounded-md border border-slate-800 bg-[#0B1324] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
          </form>

          {dropdownOpen && (
            <div className="absolute right-0 mt-1.5 w-72 rounded-lg border border-slate-800 bg-[#0B1324] p-2 shadow-xl z-40">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {results.length > 0 ? 'Search Results' : 'High-Risk Flood Zones'}
                </span>
                <button
                  type="button"
                  onClick={() => setDropdownOpen(false)}
                  className="text-[11px] text-slate-500 hover:text-slate-300"
                >
                  Close
                </button>
              </div>
              {searching && (
                <p className="px-2 py-2 text-xs text-slate-400">Searching Open-Meteo geocoder...</p>
              )}
              {searchError && !searching && (
                <p className="px-2 py-2 text-xs text-amber-400">{searchError}</p>
              )}
              <div className="mt-1 max-h-56 overflow-y-auto space-y-0.5">
                {(results.length > 0 ? results : PRESET_LOCATIONS).map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      onSelectLocation(loc);
                      setDropdownOpen(false);
                      setQuery('');
                      setResults([]);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                      loc.id === location.id
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-200 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate font-medium">{loc.name}</span>
                    <span className="ml-2 shrink-0 text-[11px] text-slate-400">{loc.country}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{isRefreshing ? 'Syncing' : 'Refresh Feeds'}</span>
        </button>
      </div>
    </header>
  );
}
