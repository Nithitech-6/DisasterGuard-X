import {
  REFERENCE_FLOOD_RISK_GEOJSON,
  SATELLITE_SCENARIOS,
} from '../data/referenceDatasets';
import type {
  AssistantEvidenceLink,
  EonetEvent,
  MonitoredLocation,
  OfficialAlertsResult,
  WeatherFeedResult,
} from '../types/disaster';

export interface AssistantResponsePayload {
  summary: string;
  availableEvidence: string[];
  sources: AssistantEvidenceLink[];
  timestamp: string;
  uncertainty: string;
  recommendedPreparedness: string[];
  model: string;
  generatedAt: string;
}

export async function queryDisasterAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  includeLiveContext: boolean;
  location: MonitoredLocation;
  weather: WeatherFeedResult | null;
  events: EonetEvent[];
  officialAlerts: OfficialAlertsResult | null;
}): Promise<AssistantResponsePayload> {
  const { message, history, includeLiveContext, location, weather, events, officialAlerts } = params;

  const rainfall24hMm = weather
    ? Number(weather.hourly.reduce((sum, pt) => sum + pt.precipitationMm, 0).toFixed(2))
    : undefined;

  const indiaRegionEventsCount = events.filter(
    (ev) =>
      ev.latitude >= 5 &&
      ev.latitude <= 38 &&
      ev.longitude >= 65 &&
      ev.longitude <= 100
  ).length;

  const floodRiskDatasets = REFERENCE_FLOOD_RISK_GEOJSON.features.map((f) => {
    const p = (f.properties || {}) as Record<string, string>;
    return {
      zoneName: p.zoneName || 'Flood Zone',
      riskTier: p.riskTier || 'Unknown',
      elevationM: p.elevationM || 'N/A',
      datasetType: 'Simulated Reference GeoJSON (Not Live Warning)',
    };
  });

  const satelliteScenarios = SATELLITE_SCENARIOS.map((s) => ({
    title: s.title,
    sensor: s.sensor,
    floodedAreaKm2: s.floodedAreaKm2,
    baselineWaterKm2: s.baselineWaterKm2,
    affectedCroplandPct: s.affectedCroplandPct,
    affectedRoadKm: s.affectedRoadKm,
    methodologyNote: s.methodologyNote,
    datasetType: 'Simulated Reference Satellite Analysis (Not Live Downlink)',
  }));

  const context = includeLiveContext
    ? {
        locationName: `${location.name}, ${location.region}, ${location.country}`,
        latitude: location.latitude,
        longitude: location.longitude,
        weatherFetchedAt: weather?.fetchedAt ?? 'Unavailable',
        weatherSummary: weather
          ? `${weather.current.weatherLabel}, ${weather.current.temperatureC}°C, current precipitation ${weather.current.precipitationMm} mm/h, 24h forecast rainfall ${rainfall24hMm} mm, wind ${weather.current.windSpeedKmh} km/h (gusts ${weather.current.windGustsKmh} km/h), surface pressure ${weather.current.pressureHpa} hPa`
          : 'Live Open-Meteo weather feed currently unavailable or not loaded.',
        rainfall24hMm,
        eonetFetchedAt: events.length > 0 ? new Date().toISOString() : 'Unavailable',
        activeEventsCount: events.length,
        indiaRegionEventsCount,
        sampleEvents: events.slice(0, 12).map((e) => ({
          id: e.id,
          title: e.title,
          category: e.categoryTitle,
          date: e.date,
          link: e.link,
        })),
        officialAlertsStatus:
          officialAlerts?.statusNote ?? 'Official CAP feed status unavailable.',
        officialAlertsSource: officialAlerts?.sourceName ?? 'NDMA SACHET / IMD',
        officialAlertsCount: officialAlerts?.alerts.length ?? 0,
        officialAlerts: officialAlerts?.alerts.slice(0, 5) ?? [],
        floodRiskDatasets,
        satelliteScenarios,
      }
    : undefined;

  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      history,
      context,
    }),
  });

  const payload = (await response.json()) as AssistantResponsePayload & { error?: string };

  if (!response.ok) {
    throw new Error(payload?.error || `AI Assistant request failed (HTTP ${response.status})`);
  }

  return payload;
}
