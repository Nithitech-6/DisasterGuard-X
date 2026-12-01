import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CloudRain,
  ExternalLink,
  Flame,
  Navigation,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import { ErrorPanel, LoadingPanel } from '../components/common/StateFeedback';
import { VoiceBriefingButton } from '../components/common/VoiceBriefingButton';
import { OFFICIAL_AGENCY_LINKS } from '../data/referenceDatasets';
import type {
  EonetEvent,
  EonetFeedResult,
  MonitoredLocation,
  OfficialAlertsResult,
  PageId,
  WeatherFeedResult,
} from '../types/disaster';

interface DashboardPageProps {
  location: MonitoredLocation;
  eonetFeed: EonetFeedResult | null;
  eonetLoading: boolean;
  eonetError: string | null;
  weatherFeed: WeatherFeedResult | null;
  weatherLoading: boolean;
  weatherError: string | null;
  officialAlerts: OfficialAlertsResult | null;
  onRetryAll: () => void;
  onNavigate: (page: PageId) => void;
  onInspectEventOnMap: (event: EonetEvent) => void;
}

export function DashboardPage({
  location,
  eonetFeed,
  eonetLoading,
  eonetError,
  weatherFeed,
  weatherLoading,
  weatherError,
  officialAlerts,
  onRetryAll,
  onNavigate,
  onInspectEventOnMap,
}: DashboardPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const events = eonetFeed?.events ?? [];

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      counts.set(ev.categoryTitle, (counts.get(ev.categoryTitle) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [events]);

  const categories = useMemo(() => {
    return ['ALL', ...categoryBreakdown.map((c) => c.category)];
  }, [categoryBreakdown]);

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'ALL') return events.slice(0, 12);
    return events.filter((e) => e.categoryTitle === categoryFilter).slice(0, 12);
  }, [events, categoryFilter]);

  const indiaRegionEventsCount = useMemo(() => {
    return events.filter(
      (ev) =>
        ev.latitude >= 5 &&
        ev.latitude <= 38 &&
        ev.longitude >= 65 &&
        ev.longitude <= 100
    ).length;
  }, [events]);

  const next24hRainfall = useMemo(() => {
    if (!weatherFeed) return 0;
    return weatherFeed.hourly.reduce((sum, pt) => sum + pt.precipitationMm, 0);
  }, [weatherFeed]);

  const dashboardVoiceScript = useMemo(() => {
    const weatherPart = weatherFeed
      ? `Current conditions at ${location.name}: ${weatherFeed.current.weatherLabel}, temperature ${weatherFeed.current.temperatureC.toFixed(
          1
        )} degrees Celsius, wind ${weatherFeed.current.windSpeedKmh.toFixed(
          1
        )} kilometres per hour from ${weatherFeed.current.windCardinal} at ${
          weatherFeed.current.windDirectionDeg
        } degrees, and ${next24hRainfall.toFixed(1)} millimetres projected over 24 hours.`
      : `Weather telemetry for ${location.name} is still synchronizing.`;
    const focusPart = location.hazardFocus
      ? `Geospatial hazard focus: ${location.hazardFocus}.`
      : '';
    return `DISASTERGUARD India command briefing. ${weatherPart} ${focusPart} ${events.length} active NASA EONET global events tracked, including ${indiaRegionEventsCount} across South Asia. Always check NDMA SACHET and IMD Mausam for official emergency warnings.`;
  }, [location, weatherFeed, next24hRainfall, events.length, indiaRegionEventsCount]);

  return (
    <div className="space-y-6">
      <DataProvenanceBanner
        mode="live"
        sourceLabel="NASA EONET v3 · Open-Meteo India Telemetry · NDMA SACHET / IMD / INCOIS Links"
        updatedAt={weatherFeed?.fetchedAt || eonetFeed?.fetchedAt}
        sourceUrl="https://sachet.ndma.gov.in/"
        detailNote="Active emergency warnings are never fabricated; verify official bulletins via NDMA SACHET & IMD"
      />

      {/* Selected High-Risk Geospatial Corridor Summary + Gemini Voice-Over */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-blue-500/25 bg-[#0B1324] px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-display font-semibold text-slate-100">{location.name}</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-cyan-400">
              {location.latitude.toFixed(2)}°N, {location.longitude.toFixed(2)}°E
            </span>
          </div>
          {location.hazardFocus && (
            <p className="mt-0.5 text-xs text-slate-400">{location.hazardFocus}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('remote-sensing')}
            className="rounded-md border border-slate-700 bg-[#060B16] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/50 hover:text-cyan-300 transition-colors"
          >
            Inspect AOI &amp; SAR
          </button>
          <VoiceBriefingButton script={dashboardVoiceScript} label="Gemini Live Brief" />
        </div>
      </div>

      {(eonetError || weatherError) && (
        <ErrorPanel
          title="One or more live telemetry feeds reported an error"
          message={[eonetError, weatherError].filter(Boolean).join(' · ')}
          onRetry={onRetryAll}
        />
      )}

      {eonetLoading && weatherLoading ? (
        <LoadingPanel label="Synchronizing NASA EONET and Open-Meteo telemetry..." />
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Monitored Hazards (EONET)</span>
                <Flame className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
                  {events.length}
                </span>
                <span className="text-xs text-slate-400">
                  global ({indiaRegionEventsCount} South Asia)
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Top class: {categoryBreakdown[0]?.category ?? 'Loading...'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Local Conditions &amp; Wind</span>
                <Thermometer className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
                  {weatherFeed ? `${weatherFeed.current.temperatureC.toFixed(1)}°C` : '--'}
                </span>
                <span className="truncate text-xs text-slate-400">
                  {weatherFeed?.current.weatherLabel ?? 'Pending'}
                </span>
              </div>
              <p className="mt-2 font-mono text-xs tabular-nums text-cyan-300/90">
                Wind{' '}
                {weatherFeed
                  ? `${weatherFeed.current.windSpeedKmh.toFixed(1)} km/h (${weatherFeed.current.windDirectionDeg}° ${weatherFeed.current.windCardinal})`
                  : '--'}{' '}
                · {weatherFeed ? `${weatherFeed.current.pressureHpa.toFixed(0)} hPa` : '--'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>24h Cumulative Rainfall</span>
                <CloudRain className="h-4 w-4 text-blue-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
                  {weatherFeed ? next24hRainfall.toFixed(1) : '--'}
                </span>
                <span className="font-mono text-xs text-slate-400">mm / 24h</span>
              </div>
              <p className="mt-2 font-mono text-xs tabular-nums text-slate-500">
                Current rate:{' '}
                {weatherFeed ? `${weatherFeed.current.precipitationMm.toFixed(2)} mm/h` : '--'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Official Alert Portals</span>
                <AlertCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
                  {officialAlerts ? officialAlerts.alerts.length : 0}
                </span>
                <span className="text-xs text-slate-400">
                  {officialAlerts?.coverageSupported ? 'Active CAP bulletins' : 'SACHET / IMD linked'}
                </span>
              </div>
              <p className="mt-2 truncate text-xs text-slate-500">
                {officialAlerts?.coverageSupported
                  ? 'Live CAP feed active'
                  : 'Use NDMA SACHET & IMD portals'}
              </p>
            </div>
          </div>

          {/* Primary Charts + Alerts Grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Rainfall & Wind 24h Chart */}
            <section className="xl:col-span-2 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    24-Hour Rainfall &amp; Wind Forecast
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {weatherFeed
                      ? `${weatherFeed.location.name} (${weatherFeed.timezone}) · Open-Meteo Hourly Model`
                      : 'Waiting for Open-Meteo location telemetry'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Open 7-Day Analytics →
                </button>
              </div>

              <div className="mt-4 h-72 w-full">
                {weatherFeed && weatherFeed.hourly.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={weatherFeed.hourly}
                      margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: '#1e293b' }}
                        interval={3}
                      />
                      <YAxis
                        yAxisId="rain"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        unit="mm"
                      />
                      <YAxis
                        yAxisId="wind"
                        orientation="right"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        unit="km/h"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#060B16',
                          borderColor: '#1e293b',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#e2e8f0',
                        }}
                      />
                      <Bar
                        yAxisId="rain"
                        dataKey="precipitationMm"
                        name="Precipitation (mm)"
                        fill="#06B6D4"
                        radius={[3, 3, 0, 0]}
                        barSize={14}
                      />
                      <Line
                        yAxisId="wind"
                        type="monotone"
                        dataKey="windSpeedKmh"
                        name="Wind Speed (km/h)"
                        stroke="#3B82F6"
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    Hourly precipitation data unavailable.
                  </div>
                )}
              </div>
            </section>

            {/* Active Official Alerts */}
            <section className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Active Official Alerts
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {officialAlerts?.sourceName ?? 'Official CAP Bulletin Feed'}
                </p>

                <div className="mt-4 space-y-3">
                  {officialAlerts && officialAlerts.alerts.length > 0 ? (
                    officialAlerts.alerts.slice(0, 4).map((alert) => (
                      <div
                        key={alert.id}
                        className="rounded-md border border-amber-500/30 bg-amber-950/20 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-amber-300">
                            {alert.event}
                          </span>
                          <span className="font-mono text-[11px] text-amber-200/80">
                            {alert.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-200 line-clamp-2">{alert.headline}</p>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="truncate">{alert.senderName}</span>
                          <a
                            href={alert.webUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 shrink-0 ml-2"
                          >
                            <span>Bulletin</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-md border border-slate-800 bg-[#060B16]/70 p-3.5 text-xs text-slate-300 leading-relaxed">
                      {officialAlerts?.statusNote ??
                        'Checking regional official alert feeds...'}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t border-slate-800/80 pt-4">
                <p className="text-xs font-medium text-slate-300">Official Monitoring Agencies</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {OFFICIAL_AGENCY_LINKS.slice(0, 4).map((agency) => (
                    <a
                      key={agency.name}
                      href={agency.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#060B16]/60 px-2.5 py-2 text-xs text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 transition-colors"
                    >
                      <span className="truncate">{agency.name}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 ml-1 text-slate-500" />
                    </a>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Disaster Statistics & Recent Global Activity */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Disaster Category Statistics */}
            <section className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Active Hazard Distribution
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Live category counts from NASA EONET open events
              </p>

              <div className="mt-4 h-64 w-full">
                {categoryBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={categoryBreakdown}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        axisLine={{ stroke: '#1e293b' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={110}
                        tick={{ fill: '#cbd5e1', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#060B16',
                          borderColor: '#1e293b',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#e2e8f0',
                        }}
                      />
                      <Bar dataKey="count" name="Events" fill="#2563EB" radius={[0, 4, 4, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    No category statistics loaded.
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                <div className="flex items-center gap-2 text-slate-400">
                  <Wind className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Gusts: {weatherFeed ? `${weatherFeed.current.windGustsKmh} km/h` : '--'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-400">
                  <Waves className="h-3.5 w-3.5 text-blue-400" />
                  <span>Humidity: {weatherFeed ? `${weatherFeed.current.humidityPct}%` : '--'}</span>
                </div>
              </div>
            </section>

            {/* Recent Global EONET Activity */}
            <section className="xl:col-span-2 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Recent Global Natural Events
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Click any event to inspect coordinates on the GIS Map
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#060B16] p-1 border border-slate-800/80">
                  {categories.slice(0, 5).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat === 'ALL' ? 'All' : cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-2.5 font-medium">Event Title</th>
                      <th className="pb-2.5 font-medium">Category</th>
                      <th className="pb-2.5 font-medium">Coordinates</th>
                      <th className="pb-2.5 font-medium">Observed</th>
                      <th className="pb-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 pr-3 font-medium text-slate-200 max-w-xs truncate">
                          {ev.title}
                        </td>
                        <td className="py-2.5 pr-3 text-cyan-300 whitespace-nowrap">
                          {ev.categoryTitle}
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {ev.latitude.toFixed(2)}, {ev.longitude.toFixed(2)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {new Date(ev.date).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onInspectEventOnMap(ev)}
                              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                            >
                              <Navigation className="h-3 w-3" />
                              <span>Locate</span>
                            </button>
                            <a
                              href={ev.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-slate-200"
                            >
                              EONET ↗
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredEvents.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No events matched the selected category filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
