import { AlertTriangle, RefreshCw } from 'lucide-react';

export function LoadingPanel({ label = 'Loading telemetry feed...' }: { label?: string }) {
  return (
    <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-6">
      <div className="flex items-center gap-3 text-sm text-slate-300">
        <RefreshCw className="h-4 w-4 animate-spin text-cyan-400" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-16 rounded-md bg-slate-800/50 animate-pulse" />
        <div className="h-16 rounded-md bg-slate-800/50 animate-pulse" />
        <div className="h-16 rounded-md bg-slate-800/50 animate-pulse" />
      </div>
    </div>
  );
}

export function ErrorPanel({
  title = 'Telemetry Feed Unavailable',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-rose-500/30 bg-rose-950/20 px-4 py-3 text-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
        <div>
          <p className="font-medium text-rose-200">{title}</p>
          <p className="mt-0.5 text-xs text-rose-300/80">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
