import {
  BarChart3,
  Bot,
  Globe2,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Satellite,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { MonitoredLocation, PageId } from '../../types/disaster';

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  location: MonitoredLocation;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'gis-map', label: 'GIS Map', icon: Globe2 },
  { id: 'remote-sensing', label: 'Remote Sensing', icon: Satellite },
  { id: 'ai-assistant', label: 'AI Assistant', icon: Bot },
  { id: 'community', label: 'Community', icon: LifeBuoy },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export function Sidebar({
  activePage,
  onSelectPage,
  location,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#080F1E] border-r border-slate-800/80 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-6 border-b border-slate-800/70">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-slate-950">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
              DISASTERGUARD AI
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="mt-5 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800/70 pt-4 px-2">
        <p className="text-xs font-medium text-slate-400">Monitored Region</p>
        <div className="mt-1.5 flex items-start gap-2">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-100">{location.name}</p>
            <p className="truncate text-xs text-slate-400">
              {location.region}
              {location.country ? ` · ${location.country}` : ''}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
              {location.latitude.toFixed(3)}, {location.longitude.toFixed(3)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}
