import { useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';

interface MapLegendProps {
  layers: {
    eonet: boolean;
    rainfall: boolean;
    floodRisk: boolean;
    cycloneTrack: boolean;
    geoBoundary: boolean;
    navicCoverage: boolean;
  };
}

export function MapLegend({ layers }: MapLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="rounded-lg border border-slate-800/90 bg-[#060B16]/95 text-xs text-slate-200 shadow-xl backdrop-blur-sm w-64">
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="flex w-full items-center justify-between px-3 py-2 font-display text-xs font-semibold text-slate-100 hover:bg-slate-800/40 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <MapIcon className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          <span>Map Legend</span>
        </span>
        {collapsed ? (
          <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        )}
      </button>

      {!collapsed && (
        <div className="border-t border-slate-800/80 px-3 py-2.5 space-y-2.5 text-[11px]">
          {layers.eonet && (
            <div>
              <p className="font-medium text-slate-400">Live Events (NASA EONET)</p>
              <div className="mt-1 grid grid-cols-2 gap-1 text-slate-300">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-orange-500 shrink-0" />
                  <span>Wildfires</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shrink-0" />
                  <span>Severe Storms</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500 shrink-0" />
                  <span>Floods</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500 shrink-0" />
                  <span>Volcanoes</span>
                </div>
              </div>
            </div>
          )}

          {layers.rainfall && (
            <div>
              <p className="font-medium text-slate-400">Live Rainfall (Open-Meteo)</p>
              <div className="mt-1 space-y-1 text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full border border-cyan-400 bg-cyan-400/25 shrink-0" />
                  <span>Dry / Light (&lt; 5 mm/24h)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full border border-blue-400 bg-blue-500/45 shrink-0" />
                  <span>Moderate / Heavy (&ge; 5 mm/24h)</span>
                </div>
              </div>
            </div>
          )}

          {layers.floodRisk && (
            <div>
              <p className="font-medium text-slate-400">Flood Layer (Sample GeoJSON)</p>
              <div className="mt-1 space-y-1 text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-3.5 rounded-xs border border-red-500 bg-red-500/30 shrink-0" />
                  <span>High Susceptibility Basin</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-3.5 rounded-xs border border-amber-500 bg-amber-500/30 shrink-0" />
                  <span>Moderate Susceptibility</span>
                </div>
              </div>
            </div>
          )}

          {layers.cycloneTrack && (
            <div>
              <p className="font-medium text-slate-400">Cyclone Layer (Sample Track)</p>
              <div className="mt-1 flex items-center gap-2 text-slate-300">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-400 shrink-0" />
                <span>Track Path &amp; Uncertainty Cone</span>
              </div>
            </div>
          )}

          {layers.geoBoundary && (
            <div className="flex items-center gap-2 text-slate-300">
              <span className="h-2.5 w-3.5 rounded-xs border border-teal-400 bg-teal-500/10 shrink-0" />
              <span>GeoJSON Boundary (Ref)</span>
            </div>
          )}

          {layers.navicCoverage && (
            <div className="flex items-center gap-2 text-slate-300">
              <span className="h-2.5 w-3.5 rounded-xs border border-dashed border-indigo-400 shrink-0" />
              <span>ISRO NavIC Footprint</span>
            </div>
          )}

          <div className="border-t border-slate-800/80 pt-1.5 flex items-center justify-between text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Origin</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>Shelter</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 bg-cyan-400" />
              <span>Route</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
