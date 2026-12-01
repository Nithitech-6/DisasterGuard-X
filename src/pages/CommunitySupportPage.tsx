import { useMemo, useState } from 'react';
import { CheckSquare, ExternalLink, MapPin, Navigation, Phone, Search, Square } from 'lucide-react';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import {
  EMERGENCY_CONTACTS,
  OFFICIAL_AGENCY_LINKS,
  PREPAREDNESS_CHECKLISTS,
  SAMPLE_SHELTERS,
} from '../data/referenceDatasets';
import type { ShelterRecord } from '../types/disaster';

interface CommunitySupportPageProps {
  onLocateCoordinates: (coords: [number, number]) => void;
  onNavigateShelter: (shelter: ShelterRecord) => void;
}

type HazardGuideTab = keyof typeof PREPAREDNESS_CHECKLISTS;

export function CommunitySupportPage({
  onLocateCoordinates,
  onNavigateShelter,
}: CommunitySupportPageProps) {
  const [shelterSearch, setShelterSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Standby' | 'Open (Drill)' | 'Open (Support)'>('ALL');
  const [activeGuide, setActiveGuide] = useState<HazardGuideTab>('Monsoon Flood');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  const filteredShelters = useMemo(() => {
    const q = shelterSearch.trim().toLowerCase();
    return SAMPLE_SHELTERS.filter((s) => {
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [shelterSearch, statusFilter]);

  const checklistSteps = PREPAREDNESS_CHECKLISTS[activeGuide];
  const completedCount = checklistSteps.filter(
    (_, idx) => checkedItems[`${activeGuide}-${idx}`]
  ).length;

  function toggleStep(idx: number) {
    const key = `${activeGuide}-${idx}`;
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="space-y-6">
      <DataProvenanceBanner
        mode="hybrid"
        sourceLabel="Sample Community Shelter Directory (Simulated) · Real Public Emergency Helplines & Official Links"
        detailNote="Verify real-time shelter activation with municipal civil defense authorities before travel"
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Shelter Directory */}
        <section className="xl:col-span-7 rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Emergency Shelter Directory (Sample Dataset)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Demonstration shelter capacity and accessibility records
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={shelterSearch}
                onChange={(e) => setShelterSearch(e.target.value)}
                placeholder="Filter by district or name..."
                className="w-52 rounded-md border border-slate-800 bg-[#060B16] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(['ALL', 'Standby', 'Open (Drill)', 'Open (Support)'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-cyan-500 text-slate-950'
                    : 'border border-slate-800 bg-[#060B16] text-slate-400 hover:text-slate-200'
                }`}
              >
                {status === 'ALL' ? 'All Facilities' : status}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            {filteredShelters.map((shelter) => {
              const occupancyPct = Math.round((shelter.currentOccupancy / shelter.capacity) * 100);
              return (
                <div
                  key={shelter.id}
                  className="rounded-md border border-slate-800 bg-[#060B16] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{shelter.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {shelter.district} · {shelter.address}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-cyan-400">{shelter.status}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-slate-400">
                      Facilities: {shelter.facilities.join(' · ')}
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {shelter.currentOccupancy} / {shelter.capacity} ({occupancyPct}%)
                    </span>
                  </div>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-cyan-500"
                      style={{ width: `${occupancyPct}%` }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-slate-400">
                      Tel: {shelter.contactPhone}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onLocateCoordinates([shelter.latitude, shelter.longitude])}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>Locate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateShelter(shelter)}
                        className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-medium text-cyan-300 hover:bg-cyan-500/20"
                      >
                        <Navigation className="h-3 w-3" />
                        <span>Navigate (NavIC)</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredShelters.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                No shelters match the active search or status filter.
              </p>
            )}
          </div>
        </section>

        {/* Preparedness Instructions & Emergency Contacts */}
        <div className="xl:col-span-5 space-y-6">
          {/* Preparedness Checklist */}
          <section className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Preparedness Instructions
              </h2>
              <span className="font-mono text-xs tabular-nums text-cyan-400">
                {completedCount}/{checklistSteps.length} ready
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1 rounded-md border border-slate-800 bg-[#060B16] p-1 sm:grid-cols-4">
              {(['Monsoon Flood', 'Cyclone', 'Landslide & Seismic', 'Heatwave & Fire'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveGuide(tab)}
                  className={`rounded px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    activeGuide === tab
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              {checklistSteps.map((step, idx) => {
                const isDone = Boolean(checkedItems[`${activeGuide}-${idx}`]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleStep(idx)}
                    className={`flex w-full items-start gap-3 rounded-md border p-3 text-left text-xs transition-colors ${
                      isDone
                        ? 'border-cyan-500/40 bg-cyan-500/10 text-slate-200'
                        : 'border-slate-800 bg-[#060B16] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {isDone ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span className="leading-relaxed">{step}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Emergency Contacts */}
          <section className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Emergency Contact Helplines
            </h2>
            <div className="mt-3 space-y-2.5">
              {EMERGENCY_CONTACTS.map((contact) => (
                <div
                  key={contact.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-[#060B16] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-100">{contact.agency}</p>
                    <p className="truncate text-slate-400">
                      {contact.service} · {contact.region}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-cyan-400 shrink-0">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{contact.phone}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Official Information Links */}
          <section className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Official Information Portals
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {OFFICIAL_AGENCY_LINKS.map((link) => (
                <a
                  key={link.name}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-md border border-slate-800 bg-[#060B16] px-3 py-2.5 text-xs hover:border-cyan-500/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-200">{link.name}</p>
                    <p className="truncate text-[11px] text-slate-400">{link.scope}</p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 ml-2 text-cyan-400" />
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
