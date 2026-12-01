import { useMemo, useState } from 'react';
import { Layers, MapPin, MoveHorizontal, Satellite } from 'lucide-react';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import { VoiceBriefingButton } from '../components/common/VoiceBriefingButton';
import { MapLeaflet } from '../components/gis/MapLeaflet';
import { PRESET_LOCATIONS, SATELLITE_SCENARIOS } from '../data/referenceDatasets';
import type { MonitoredLocation, WeatherFeedResult } from '../types/disaster';

interface RemoteSensingPageProps {
  location: MonitoredLocation;
  onSelectLocation: (loc: MonitoredLocation) => void;
  weatherFeed: WeatherFeedResult | null;
}

export function RemoteSensingPage({
  location,
  onSelectLocation,
  weatherFeed,
}: RemoteSensingPageProps) {
  const [selectedId, setSelectedId] = useState(SATELLITE_SCENARIOS[0].id);
  const [compareMode, setCompareMode] = useState<'swipe' | 'blend'>('swipe');
  const [sliderValue, setSliderValue] = useState<number>(52);

  const scenario =
    SATELLITE_SCENARIOS.find((s) => s.id === selectedId) ?? SATELLITE_SCENARIOS[0];

  const isPreset = PRESET_LOCATIONS.some((p) => p.id === location.id);
  const netInundationExpansion = scenario.floodedAreaKm2 - scenario.baselineWaterKm2;

  const voiceBriefingScript = useMemo(() => {
    const windText = weatherFeed
      ? `Live Open-Meteo telemetry reports wind speed ${weatherFeed.current.windSpeedKmh.toFixed(
          1
        )} kilometres per hour from ${weatherFeed.current.windCardinal} at ${
          weatherFeed.current.windDirectionDeg
        } degrees, with ${weatherFeed.current.precipitationMm.toFixed(
          1
        )} millimetres per hour current precipitation.`
      : 'Live Open-Meteo wind telemetry is currently syncing.';
    const focusText = location.hazardFocus
      ? `Primary geospatial exposure focus: ${location.hazardFocus}.`
      : '';
    return `Geospatial AOI briefing for ${location.name}. ${focusText} ${windText} In the ${scenario.sensor} reference mask, detected water covers ${scenario.floodedAreaKm2.toFixed(
      1
    )} square kilometres, representing ${netInundationExpansion.toFixed(
      1
    )} square kilometres expansion over baseline. Note that Sentinel masks shown are reference demonstrations, while wind and weather readings are live Open-Meteo observations.`;
  }, [location, weatherFeed, scenario, netInundationExpansion]);

  return (
    <div className="space-y-6">
      <DataProvenanceBanner
        mode="hybrid"
        sourceLabel="Esri World Dark Gray Canvas AOI · Live Open-Meteo Wind & Weather · Copernicus Sentinel-1/2 Reference Masks"
        updatedAt={weatherFeed?.fetchedAt}
        sourceUrl="https://bhuvan.nrsc.gov.in/"
        detailNote="AOI map & wind telemetry update live per selected flood region (10-min cached); Sentinel masks are simulated reference demonstrations"
      />

      {/* Sensor + Geospatial Flood Region Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
        <div className="flex flex-wrap items-center gap-2">
          {SATELLITE_SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                item.id === scenario.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'border border-slate-800 bg-[#060B16] text-slate-300 hover:border-slate-700'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.sensor}</span>
            </button>
          ))}

          <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#060B16] px-2.5 py-1.5">
            <MapPin className="h-3.5 w-3.5 text-blue-400 shrink-0" aria-hidden="true" />
            <label htmlFor="rs-region-select" className="sr-only">
              Geospatial Flood Region
            </label>
            <select
              id="rs-region-select"
              value={location.id}
              onChange={(e) => {
                const picked = PRESET_LOCATIONS.find((p) => p.id === e.target.value);
                if (picked) onSelectLocation(picked);
              }}
              className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer max-w-[230px]"
            >
              {!isPreset && (
                <option value={location.id} className="bg-[#0B1324]">
                  {location.name}
                </option>
              )}
              {PRESET_LOCATIONS.map((preset) => (
                <option key={preset.id} value={preset.id} className="bg-[#0B1324]">
                  {preset.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VoiceBriefingButton script={voiceBriefingScript} label="Voice-Over AOI Brief" />

          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#060B16] p-1">
            <button
              type="button"
              onClick={() => setCompareMode('swipe')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                compareMode === 'swipe'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
              <span>Split Swipe</span>
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('blend')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                compareMode === 'blend'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Opacity Blend</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewer + AOI Footprint & Live Wind Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Before-and-After Satellite Viewer */}
        <section className="xl:col-span-8 rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                {scenario.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">{scenario.missionDetails}</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-cyan-400">
              GSD {scenario.spatialResolutionM}m · Cloud {scenario.cloudCoverPct}%
            </span>
          </div>

          <div className="relative mt-4 aspect-video w-full overflow-hidden rounded-md border border-slate-800 bg-[#060B16] select-none">
            <img
              src={scenario.beforeImage}
              alt={`${scenario.sensor} baseline pre-event pass`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />

            {compareMode === 'swipe' ? (
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 0 0 ${sliderValue}%)` }}
              >
                <img
                  src={scenario.afterImage}
                  alt={`${scenario.sensor} post-event flood pass`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <img
                src={scenario.afterImage}
                alt={`${scenario.sensor} post-event flood overlay`}
                referrerPolicy="no-referrer"
                style={{ opacity: sliderValue / 100 }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            {compareMode === 'swipe' && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.8)]"
                style={{ left: `${sliderValue}%` }}
              />
            )}

            <div className="pointer-events-none absolute left-3 top-3 rounded bg-[#060B16]/85 px-2.5 py-1 font-mono text-[11px] text-slate-200 border border-slate-700/80">
              BEFORE · {scenario.beforeDate}
            </div>
            <div className="pointer-events-none absolute right-3 top-3 rounded bg-[#060B16]/85 px-2.5 py-1 font-mono text-[11px] text-cyan-300 border border-cyan-500/40">
              AFTER · {scenario.afterDate}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label
              htmlFor="sat-compare-slider"
              className="text-xs font-medium text-slate-300 whitespace-nowrap"
            >
              {compareMode === 'swipe' ? 'Swipe Position' : 'Post-Event Opacity'}
            </label>
            <input
              id="sat-compare-slider"
              type="range"
              min={0}
              max={100}
              value={sliderValue}
              onChange={(e) => setSliderValue(Number(e.target.value))}
              className="flex-1 accent-cyan-500 cursor-pointer"
            />
            <span className="w-12 text-right font-mono text-xs tabular-nums text-cyan-400">
              {sliderValue}%
            </span>
          </div>
        </section>

        {/* Geospatial AOI Footprint + Live Open-Meteo Wind + Flood Metrics */}
        <aside className="xl:col-span-4 space-y-4">
          <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                AOI Footprint (Esri Dark Gray)
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-blue-400">
                {location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-cyan-300">{location.name}</p>
            {location.hazardFocus && (
              <p className="mt-0.5 mb-3 text-[11px] leading-relaxed text-slate-400">
                {location.hazardFocus}
              </p>
            )}

            <MapLeaflet location={location} externalWeatherFeed={weatherFeed} />
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Flood Extent Analysis (Reference Mask)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">{scenario.locationLabel}</p>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                <p className="text-[11px] text-slate-400">Detected Water</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-cyan-400">
                  {scenario.floodedAreaKm2.toFixed(1)} km²
                </p>
              </div>
              <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                <p className="text-[11px] text-slate-400">Net Expansion</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-amber-400">
                  +{netInundationExpansion.toFixed(1)} km²
                </p>
              </div>
              <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                <p className="text-[11px] text-slate-400">Cropland Impacted</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-100">
                  {scenario.affectedCroplandPct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                <p className="text-[11px] text-slate-400">Road Network Affected</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-100">
                  {scenario.affectedRoadKm.toFixed(1)} km
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {scenario.methodologyNote}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
