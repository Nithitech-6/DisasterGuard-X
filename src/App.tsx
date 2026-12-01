import { useCallback, useEffect, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { PRESET_LOCATIONS } from './data/referenceDatasets';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CommunitySupportPage } from './pages/CommunitySupportPage';
import { DashboardPage } from './pages/DashboardPage';
import { GisMapPage } from './pages/GisMapPage';
import { RemoteSensingPage } from './pages/RemoteSensingPage';
import { fetchLiveEonetEvents } from './services/eonetService';
import {
  fetchOfficialAlertsForPoint,
  fetchOpenMeteoWeather,
  getCachedWeatherForLocation,
} from './services/openMeteoService';
import type {
  EonetEvent,
  EonetFeedResult,
  MonitoredLocation,
  OfficialAlertsResult,
  PageId,
  ShelterRecord,
  WeatherFeedResult,
} from './types/disaster';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [location, setLocation] = useState<MonitoredLocation>(PRESET_LOCATIONS[0]);
  const [focusedCoordinates, setFocusedCoordinates] = useState<[number, number] | null>(null);
  const [navigationTarget, setNavigationTarget] = useState<ShelterRecord | null>(null);

  const [eonetFeed, setEonetFeed] = useState<EonetFeedResult | null>(null);
  const [eonetLoading, setEonetLoading] = useState(true);
  const [eonetError, setEonetError] = useState<string | null>(null);

  const [weatherFeed, setWeatherFeed] = useState<WeatherFeedResult | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [officialAlerts, setOfficialAlerts] = useState<OfficialAlertsResult | null>(null);

  const loadEonet = useCallback(async () => {
    setEonetLoading(true);
    setEonetError(null);
    try {
      const data = await fetchLiveEonetEvents(60);
      setEonetFeed(data);
    } catch (err) {
      setEonetError(err instanceof Error ? err.message : 'Failed to load NASA EONET feed.');
    } finally {
      setEonetLoading(false);
    }
  }, []);

  const loadLocationTelemetry = useCallback(
    async (loc: MonitoredLocation, forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = getCachedWeatherForLocation(loc);
        if (cached) {
          setWeatherFeed(cached);
          setWeatherError(null);
          setWeatherLoading(false);
          const alerts = await fetchOfficialAlertsForPoint(loc.latitude, loc.longitude);
          setOfficialAlerts(alerts);
          return;
        }
      }

      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const [weather, alerts] = await Promise.all([
          fetchOpenMeteoWeather(loc, { forceRefresh }),
          fetchOfficialAlertsForPoint(loc.latitude, loc.longitude),
        ]);
        setWeatherFeed(weather);
        setOfficialAlerts(alerts);
      } catch (err) {
        setWeatherError(
          err instanceof Error ? err.message : 'Failed to load Open-Meteo telemetry.'
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadEonet();
  }, [loadEonet]);

  useEffect(() => {
    const cached = getCachedWeatherForLocation(location);
    if (cached) {
      void loadLocationTelemetry(location, false);
      return;
    }
    const timer = window.setTimeout(() => {
      void loadLocationTelemetry(location, false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [location, loadLocationTelemetry]);

  const handleRefreshAll = useCallback(() => {
    void loadEonet();
    void loadLocationTelemetry(location, true);
  }, [loadEonet, loadLocationTelemetry, location]);

  const handleSelectLocation = useCallback((nextLoc: MonitoredLocation) => {
    setFocusedCoordinates(null);
    setLocation(nextLoc);
  }, []);

  const handleInspectEventOnMap = useCallback((event: EonetEvent) => {
    setFocusedCoordinates([event.latitude, event.longitude]);
    setActivePage('gis-map');
  }, []);

  const handleLocateCoordinates = useCallback((coords: [number, number]) => {
    setFocusedCoordinates(coords);
    setActivePage('gis-map');
  }, []);

  const handleNavigateShelter = useCallback((shelter: ShelterRecord) => {
    setNavigationTarget(shelter);
    setActivePage('gis-map');
  }, []);

  return (
    <div className="flex min-h-screen bg-[#060B16] text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        location={location}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          location={location}
          onSelectLocation={handleSelectLocation}
          onRefresh={handleRefreshAll}
          isRefreshing={eonetLoading || weatherLoading}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1440px]">
            {activePage === 'dashboard' && (
              <DashboardPage
                location={location}
                eonetFeed={eonetFeed}
                eonetLoading={eonetLoading}
                eonetError={eonetError}
                weatherFeed={weatherFeed}
                weatherLoading={weatherLoading}
                weatherError={weatherError}
                officialAlerts={officialAlerts}
                onRetryAll={handleRefreshAll}
                onNavigate={setActivePage}
                onInspectEventOnMap={handleInspectEventOnMap}
              />
            )}

            {activePage === 'gis-map' && (
              <GisMapPage
                location={location}
                onSelectLocation={handleSelectLocation}
                eonetFeed={eonetFeed}
                weatherFeed={weatherFeed}
                focusedCoordinates={focusedCoordinates}
                navigationTarget={navigationTarget}
                onClearNavigationTarget={() => setNavigationTarget(null)}
              />
            )}

            {activePage === 'remote-sensing' && (
              <RemoteSensingPage
                location={location}
                onSelectLocation={handleSelectLocation}
                weatherFeed={weatherFeed}
              />
            )}

            {activePage === 'ai-assistant' && (
              <AiAssistantPage
                location={location}
                eonetFeed={eonetFeed}
                weatherFeed={weatherFeed}
                officialAlerts={officialAlerts}
              />
            )}

            {activePage === 'community' && (
              <CommunitySupportPage
                onLocateCoordinates={handleLocateCoordinates}
                onNavigateShelter={handleNavigateShelter}
              />
            )}

            {activePage === 'analytics' && (
              <AnalyticsPage eonetFeed={eonetFeed} weatherFeed={weatherFeed} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
