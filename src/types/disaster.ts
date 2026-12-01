export type PageId =
  | 'dashboard'
  | 'gis-map'
  | 'remote-sensing'
  | 'ai-assistant'
  | 'community'
  | 'analytics';

export interface MonitoredLocation {
  id: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  hazardFocus?: string;
  aoiPolygon?: Array<[number, number]>;
}

export interface EonetEvent {
  id: string;
  title: string;
  description: string | null;
  link: string;
  categoryId: string;
  categoryTitle: string;
  latitude: number;
  longitude: number;
  date: string;
  magnitudeValue?: number | null;
  magnitudeUnit?: string | null;
  sourceId?: string;
  sourceUrl?: string;
}

export interface EonetFeedResult {
  events: EonetEvent[];
  fetchedAt: string;
  sourceName: string;
  sourceUrl: string;
}

export interface WeatherHourlyPoint {
  time: string;
  label: string;
  precipitationMm: number;
  rainMm: number;
  windSpeedKmh: number;
  temperatureC: number;
}

export interface WeatherDailyPoint {
  date: string;
  label: string;
  precipitationSumMm: number;
  precipitationProbMax: number;
  windSpeedMaxKmh: number;
  tempMaxC: number;
  tempMinC: number;
}

export interface WeatherFeedResult {
  location: MonitoredLocation;
  fetchedAt: string;
  timezone: string;
  current: {
    temperatureC: number;
    apparentTempC: number;
    humidityPct: number;
    precipitationMm: number;
    rainMm: number;
    windSpeedKmh: number;
    windDirectionDeg: number;
    windCardinal: string;
    windGustsKmh: number;
    pressureHpa: number;
    weatherCode: number;
    weatherLabel: string;
  };
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  sourceName: string;
  sourceUrl: string;
}

export interface OfficialAlertItem {
  id: string;
  event: string;
  headline: string;
  severity: string;
  urgency: string;
  areaDesc: string;
  effective: string;
  expires: string;
  senderName: string;
  webUrl: string;
}

export interface OfficialAlertsResult {
  alerts: OfficialAlertItem[];
  coverageSupported: boolean;
  statusNote: string;
  fetchedAt: string;
  sourceName: string;
}

export interface SatelliteComparisonScenario {
  id: string;
  title: string;
  sensor: 'Sentinel-1 SAR' | 'Sentinel-2 Optical';
  missionDetails: string;
  locationLabel: string;
  coordinates: [number, number];
  aoiBounds: [[number, number], [number, number]];
  beforeDate: string;
  afterDate: string;
  beforeImage: string;
  afterImage: string;
  cloudCoverPct: number;
  spatialResolutionM: number;
  floodedAreaKm2: number;
  baselineWaterKm2: number;
  affectedCroplandPct: number;
  affectedRoadKm: number;
  methodologyNote: string;
}

export interface ShelterRecord {
  id: string;
  name: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  currentOccupancy: number;
  status: 'Standby' | 'Open (Drill)' | 'Open (Support)';
  facilities: string[];
  contactPhone: string;
}

export interface EmergencyContact {
  id: string;
  agency: string;
  service: string;
  phone: string;
  region: string;
  availability: string;
}

export interface AssistantEvidenceLink {
  label: string;
  url: string;
  sourceType: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  availableEvidence?: string[];
  sources?: AssistantEvidenceLink[];
  observationTimestamp?: string;
  uncertainty?: string;
  recommendedPreparedness?: string[];
  model?: string;
  error?: boolean;
}

export interface NavicFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  source: 'device-gnss' | 'region-origin';
  inNavicServiceZone: boolean;
  constellationNote: string;
  acquiredAt: string;
}

export interface NavicRouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface NavicRouteResult {
  origin: NavicFix;
  destinationName: string;
  destinationLat: number;
  destinationLon: number;
  distanceKm: number;
  durationMinutes: number;
  initialBearingDeg: number;
  cardinalDirection: string;
  mode: 'osrm-road' | 'geodesic-corridor';
  geometryCoords: Array<[number, number]>;
  steps: NavicRouteStep[];
  computedAt: string;
}
