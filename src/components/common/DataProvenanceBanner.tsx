import { ExternalLink, Info, Radio } from 'lucide-react';

interface DataProvenanceBannerProps {
  mode: 'live' | 'simulated' | 'hybrid';
  sourceLabel: string;
  updatedAt?: string | null;
  sourceUrl?: string;
  detailNote?: string;
}

export function DataProvenanceBanner({
  mode,
  sourceLabel,
  updatedAt,
  sourceUrl,
  detailNote,
}: DataProvenanceBannerProps) {
  const modeLabel =
    mode === 'live'
      ? 'Live Public Telemetry'
      : mode === 'simulated'
      ? 'Simulated Reference Dataset (Not Real-Time Telemetry)'
      : 'Hybrid View: Live Telemetry + Reference Simulation';

  const modeTone =
    mode === 'live'
      ? 'text-cyan-400'
      : mode === 'simulated'
      ? 'text-amber-400'
      : 'text-sky-400';

  const formattedTime = updatedAt
    ? new Date(updatedAt).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Static Reference';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#0B1324] px-4 py-2.5 text-xs text-slate-300">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`inline-flex items-center gap-1.5 font-medium ${modeTone}`}>
          {mode === 'live' ? (
            <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{modeLabel}</span>
        </span>
        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="text-slate-300">{sourceLabel}</span>
        {detailNote && (
          <>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400">{detailNote}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 font-mono tabular-nums text-slate-400">
        <span>Updated: {formattedTime}</span>
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap"
          >
            <span>Source</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
