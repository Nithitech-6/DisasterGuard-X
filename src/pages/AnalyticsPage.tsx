import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import {
  HISTORICAL_DISASTER_TRENDS,
  REGIONAL_RISK_MATRIX,
} from '../data/referenceDatasets';
import type { EonetFeedResult, WeatherFeedResult } from '../types/disaster';

interface AnalyticsPageProps {
  eonetFeed: EonetFeedResult | null;
  weatherFeed: WeatherFeedResult | null;
}

export function AnalyticsPage({ eonetFeed, weatherFeed }: AnalyticsPageProps) {
  const [selectedMetric, setSelectedMetric] = useState<'counts' | 'affected'>('counts');

  const eonetCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of eonetFeed?.events ?? []) {
      map.set(ev.categoryTitle, (map.get(ev.categoryTitle) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [eonetFeed]);

  const weeklyRainTotal = useMemo(() => {
    if (!weatherFeed) return 0;
    return weatherFeed.daily.reduce((sum, d) => sum + d.precipitationSumMm, 0);
  }, [weatherFeed]);

  return (
    <div className="space-y-6">
      <DataProvenanceBanner
        mode="hybrid"
        sourceLabel="Live Open-Meteo 7-Day Forecast & NASA EONET · Historical Reference Benchmarks (2019–2024)"
        updatedAt={weatherFeed?.fetchedAt || eonetFeed?.fetchedAt}
        detailNote="Multi-year global disaster counts and regional risk indices represent historical reference benchmarks"
      />

      {/* Live 7-Day Rainfall & Live EONET Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                7-Day Rainfall Forecast (Live Open-Meteo)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {weatherFeed
                  ? `${weatherFeed.location.name} · 7-day projected accumulation: ${weeklyRainTotal.toFixed(1)} mm`
                  : 'Waiting for Open-Meteo location forecast'}
              </p>
            </div>
          </div>

          <div className="mt-4 h-72 w-full">
            {weatherFeed && weatherFeed.daily.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={weatherFeed.daily}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="rainAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#1e293b' }}
                  />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    unit="mm"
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
                  <Area
                    type="monotone"
                    dataKey="precipitationSumMm"
                    name="Daily Rainfall (mm)"
                    stroke="#06B6D4"
                    strokeWidth={2}
                    fill="url(#rainAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Forecast series unavailable.
              </div>
            )}
          </div>
        </section>

        <section className="xl:col-span-5 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Live Global Hazard Breakdown (NASA EONET)
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Current open events grouped by Earth Observatory category
          </p>

          <div className="mt-4 h-72 w-full">
            {eonetCategories.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={eonetCategories}
                  margin={{ top: 10, right: 12, left: -16, bottom: 16 }}
                >
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: '#1e293b' }}
                  />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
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
                  <Bar dataKey="count" name="Open Events" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No EONET category records loaded.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Historical Trends + Geographic Risk Matrix (Explicitly Labeled Reference Benchmarks) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-6 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                India Multi-Hazard Trends (2019–2024 Reference)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Reference multi-year Indian flood, cyclone, landslide, and exposure benchmark
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#060B16] p-1">
              <button
                type="button"
                onClick={() => setSelectedMetric('counts')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedMetric === 'counts'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                By Hazard
              </button>
              <button
                type="button"
                onClick={() => setSelectedMetric('affected')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedMetric === 'affected'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Population Exposure
              </button>
            </div>
          </div>

          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {selectedMetric === 'counts' ? (
                <ComposedChart
                  data={HISTORICAL_DISASTER_TRENDS}
                  margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#060B16',
                      borderColor: '#1e293b',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#e2e8f0',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="floods" name="Floods" fill="#06B6D4" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="cyclones" name="Cyclones" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="landslides"
                    name="Landslides"
                    stroke="#F59E0B"
                    strokeWidth={2}
                  />
                </ComposedChart>
              ) : (
                <AreaChart
                  data={HISTORICAL_DISASTER_TRENDS}
                  margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    unit="M"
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
                  <Area
                    type="monotone"
                    dataKey="affectedMillions"
                    name="Affected Population (Millions)"
                    stroke="#3B82F6"
                    fill="#3B82F6"
                    fillOpacity={0.22}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </section>

        <section className="xl:col-span-6 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Indian Geo-Hazard Risk Matrix (Reference)
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Comparative multi-hazard exposure index (0–100) across major Indian physiographic belts
          </p>

          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={REGIONAL_RISK_MATRIX}
                layout="vertical"
                margin={{ top: 6, right: 16, left: 20, bottom: 6 }}
              >
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="region"
                  width={175}
                  tick={{ fill: '#cbd5e1', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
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
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="floodIndex" name="Flood" fill="#06B6D4" barSize={8} />
                <Bar dataKey="cycloneIndex" name="Cyclone" fill="#3B82F6" barSize={8} />
                <Bar dataKey="landslideIndex" name="Landslide" fill="#F59E0B" barSize={8} />
                <Bar dataKey="seismicIndex" name="Seismic" fill="#EF4444" barSize={8} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
