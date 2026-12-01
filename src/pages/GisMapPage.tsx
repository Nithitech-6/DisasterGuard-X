import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Compass,
  Crosshair,
  Globe,
  Layers,
  LocateFixed,
  Minus,
  Navigation,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import { MapLegend } from '../components/gis/MapLegend';
import {
  PRESET_LOCATIONS,
  REFERENCE_CYCLONE_TRACK,
  REFERENCE_FLOOD_RISK_GEOJSON,
  REFERENCE_INDIA_BOUNDARY_GEOJSON,
  SAMPLE_SHELTERS,
} from '../data/referenceDatasets';
import {
  NAVIC_PRIMARY_BOUNDS,
  acquireBrowserGnssFix,
  computeNavicEvacuationRoute,
  createOriginFixFromCoords,
  findNearestShelter,
  isInsideNavicCoverage,
} from '../services/navicService';
import {
  fetchIndiaRainfallStations,
  fetchPointWeatherPopup,
  searchOpenMeteoLocations,
  type RainfallStationPoint,
} from '../services/openMeteoService';
import type {
  EonetEvent,
  EonetFeedResult,
  MonitoredLocation,
  NavicFix,
  NavicRouteResult,
  ShelterRecord,
  WeatherFeedResult,
} from '../types/disaster';

interface GisMapPageProps {
  location: MonitoredLocation;
  onSelectLocation: (loc: MonitoredLocation) => void;
  eonetFeed: EonetFeedResult | null;
  weatherFeed: WeatherFeedResult | null;
  focusedCoordinates: [number, number] | null;
  navigationTarget: ShelterRecord | null;
  onClearNavigationTarget: () => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  wildfires: '#f97316',
  severeStorms: '#06b6d4',
  floods: '#3b82f6',
  volcanoes: '#ef4444',
  seaLakeIce: '#a5f3fc',
  landslides: '#eab308',
};

const INDIA_CENTER: [number, number] = [21.1458, 79.0882];

function buildSafePopupElement(
  kicker: string,
  kickerColor: string,
  title: string,
  rows: Array<{ label: string; value: string }>,
  link?: { label: string; url: string }
): HTMLElement {
  const root = document.createElement('div');
  root.style.minWidth = '210px';
  root.style.fontFamily = 'Public Sans, sans-serif';

  const kickerEl = document.createElement('div');
  kickerEl.style.fontSize = '11px';
  kickerEl.style.fontWeight = '600';
  kickerEl.style.color = kickerColor;
  kickerEl.textContent = kicker;
  root.appendChild(kickerEl);

  const titleEl = document.createElement('div');
  titleEl.style.fontSize = '13px';
  titleEl.style.fontWeight = '600';
  titleEl.style.color = '#f1f5f9';
  titleEl.style.marginTop = '3px';
  titleEl.textContent = title;
  root.appendChild(titleEl);

  rows.forEach((row) => {
    const rowEl = document.createElement('div');
    rowEl.style.fontSize = '11px';
    rowEl.style.color = '#cbd5e1';
    rowEl.style.marginTop = '3px';
    rowEl.style.fontFamily = 'JetBrains Mono, monospace';
    rowEl.textContent = `${row.label}: ${row.value}`;
    root.appendChild(rowEl);
  });

  if (link) {
    const a = document.createElement('a');
    a.href = link.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'inline-block';
    a.style.marginTop = '6px';
    a.style.fontSize = '11px';
    a.style.color = '#22d3ee';
    a.style.textDecoration = 'underline';
    a.textContent = link.label;
    root.appendChild(a);
  }

  return root;
}

export function GisMapPage({
  location,
  onSelectLocation,
  eonetFeed,
  weatherFeed,
  focusedCoordinates,
  navigationTarget,
  onClearNavigationTarget,
}: GisMapPageProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);

  const eonetLayerRef = useRef<L.LayerGroup | null>(null);
  const rainfallLayerRef = useRef<L.LayerGroup | null>(null);
  const floodLayerRef = useRef<L.LayerGroup | null>(null);
  const cycloneLayerRef = useRef<L.LayerGroup | null>(null);
  const geoBoundaryLayerRef = useRef<L.LayerGroup | null>(null);
  const navicCoverageLayerRef = useRef<L.LayerGroup | null>(null);
  const navicRouteLayerRef = useRef<L.LayerGroup | null>(null);
  const aoiPolygonLayerRef = useRef<L.LayerGroup | null>(null);
  const customGeoJsonLayerRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<'osm' | 'dark'>('osm');
  const [layers, setLayers] = useState({
    eonet: true,
    rainfall: true,
    floodRisk: true,
    cycloneTrack: true,
    geoBoundary: true,
    navicCoverage: true,
  });

  const [cursorCoords, setCursorCoords] = useState<[number, number]>([
    location.latitude,
    location.longitude,
  ]);
  const [currentZoom, setCurrentZoom] = useState<number>(5);
  const [rainfallStations, setRainfallStations] = useState<RainfallStationPoint[]>([]);
  const [rainfallLoading, setRainfallLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MonitoredLocation[]>([]);
  const [searchStatus, setSearchStatus] = useState<string | null>(null);

  const [geoJsonText, setGeoJsonText] = useState('');
  const [geoJsonStatus, setGeoJsonStatus] = useState<string | null>(null);

  // NavIC Positioning & Evacuation Routing state
  const [navicFix, setNavicFix] = useState<NavicFix>(() =>
    createOriginFixFromCoords(location.latitude, location.longitude, 'region-origin')
  );
  const [gnssLoading, setGnssLoading] = useState(false);
  const [gnssError, setGnssError] = useState<string | null>(null);
  const [selectedShelterId, setSelectedShelterId] = useState<string>(SAMPLE_SHELTERS[0].id);
  const [activeRoute, setActiveRoute] = useState<NavicRouteResult | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);

  // Keep default origin synced with Monitored Region unless user acquired a live device GNSS fix
  useEffect(() => {
    setNavicFix((prev) => {
      if (prev.source === 'device-gnss') return prev;
      return createOriginFixFromCoords(location.latitude, location.longitude, 'region-origin');
    });
  }, [location]);

  // Fetch Live Multi-Station India Rainfall Grid from Open-Meteo (debounced + 10-min cached)
  useEffect(() => {
    let cancelled = false;
    setRainfallLoading(true);
    const timer = window.setTimeout(() => {
      fetchIndiaRainfallStations(PRESET_LOCATIONS)
        .then((stations) => {
          if (!cancelled) setRainfallStations(stations);
        })
        .catch(() => {
          // Handled cleanly by fallback to single active weatherFeed
        })
        .finally(() => {
          if (!cancelled) setRainfallLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [weatherFeed?.fetchedAt]);

  // Initialize Leaflet Map with interactive zoom, pan, cursor tracking, and click-for-popup
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [location.latitude, location.longitude],
      zoom: 5,
      minZoom: 2,
      maxZoom: 18,
      zoomControl: false,
      scrollWheelZoom: true,
      dragging: true,
      doubleClickZoom: true,
    });

    const osmTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    });
    osmTiles.addTo(map);
    baseLayerRef.current = osmTiles;

    geoBoundaryLayerRef.current = L.layerGroup().addTo(map);
    navicCoverageLayerRef.current = L.layerGroup().addTo(map);
    aoiPolygonLayerRef.current = L.layerGroup().addTo(map);
    floodLayerRef.current = L.layerGroup().addTo(map);
    rainfallLayerRef.current = L.layerGroup().addTo(map);
    cycloneLayerRef.current = L.layerGroup().addTo(map);
    eonetLayerRef.current = L.layerGroup().addTo(map);
    navicRouteLayerRef.current = L.layerGroup().addTo(map);
    customGeoJsonLayerRef.current = L.layerGroup().addTo(map);

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords([ev.latlng.lat, ev.latlng.lng]);
    });

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    // Click anywhere on the map for a live Open-Meteo Location Information Popup
    map.on('click', async (ev: L.LeafletMouseEvent) => {
      const { lat, lng } = ev.latlng;
      const loadingPopup = L.popup()
        .setLatLng([lat, lng])
        .setContent(
          buildSafePopupElement('Location Telemetry Lookup', '#22d3ee', 'Fetching live weather...', [
            { label: 'Coordinates', value: `${lat.toFixed(4)}, ${lng.toFixed(4)}` },
          ])
        )
        .openOn(map);

      try {
        const pointData = await fetchPointWeatherPopup(lat, lng);
        const navicStatus = isInsideNavicCoverage(lat, lng)
          ? 'Inside ISRO NavIC Zone'
          : 'Outside NavIC Zone';
        loadingPopup.setContent(
          buildSafePopupElement(
            'Open-Meteo Live Point Telemetry',
            '#22d3ee',
            `${pointData.weatherLabel} (${pointData.temperatureC.toFixed(1)}°C)`,
            [
              { label: 'Coordinates', value: `${lat.toFixed(4)}, ${lng.toFixed(4)}` },
              { label: 'Current Rain', value: `${pointData.precipitationMm.toFixed(2)} mm/h` },
              { label: '24h Forecast', value: `${pointData.dailyRainMm.toFixed(1)} mm` },
              {
                label: 'Wind',
                value: `${pointData.windSpeedKmh.toFixed(1)} km/h (${pointData.windDirectionDeg}° ${pointData.windCardinal})`,
              },
              { label: 'GNSS Footprint', value: navicStatus },
            ]
          )
        );
      } catch {
        loadingPopup.setContent(
          buildSafePopupElement('Location Coordinates', '#f59e0b', 'Telemetry lookup unavailable', [
            { label: 'Coordinates', value: `${lat.toFixed(4)}, ${lng.toFixed(4)}` },
          ])
        );
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch Basemap (OpenStreetMap Standard vs Esri World Dark Gray Canvas)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }

    const tileUrl =
      basemap === 'osm'
        ? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';

    const attribution =
      basemap === 'osm'
        ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
        : 'Tiles &copy; Esri';

    const nextBase = L.tileLayer(tileUrl, { attribution, maxZoom: basemap === 'osm' ? 19 : 16 });
    nextBase.addTo(map);
    nextBase.bringToBack();
    baseLayerRef.current = nextBase;
  }, [basemap]);

  // Render Blue AOI Footprint Polygon for the Selected Flood Region
  useEffect(() => {
    const group = aoiPolygonLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const coords: Array<[number, number]> =
      location.aoiPolygon && location.aoiPolygon.length >= 3
        ? location.aoiPolygon
        : [
            [location.latitude + 0.16, location.longitude - 0.18],
            [location.latitude + 0.16, location.longitude + 0.18],
            [location.latitude - 0.16, location.longitude + 0.18],
            [location.latitude - 0.16, location.longitude - 0.18],
          ];

    const polygon = L.polygon(coords, {
      color: '#3b82f6',
      weight: 2.5,
      fillColor: '#2563eb',
      fillOpacity: 0.18,
    });

    const windRow = weatherFeed
      ? `${weatherFeed.current.windSpeedKmh.toFixed(1)} km/h (${weatherFeed.current.windDirectionDeg}° ${weatherFeed.current.windCardinal})`
      : 'Syncing...';

    polygon.bindPopup(
      buildSafePopupElement('Active Region AOI Footprint', '#60a5fa', location.name, [
        { label: 'Focus', value: location.hazardFocus || location.region },
        { label: 'Live Wind', value: windRow },
        {
          label: 'Coordinates',
          value: `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}`,
        },
      ])
    );

    polygon.addTo(group);
  }, [location, weatherFeed]);

  // Pan/Fly map when location or focusedCoordinates changes (when no route overrides bounds)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeRoute) return;
    if (focusedCoordinates) {
      map.flyTo(focusedCoordinates, 10, { duration: 0.7 });
    } else {
      map.flyTo([location.latitude, location.longitude], 10, { duration: 0.7 });
    }
  }, [location, focusedCoordinates, activeRoute]);

  // Trigger routing automatically if user clicked "Navigate (NavIC)" from Community Support
  useEffect(() => {
    if (!navigationTarget) return;
    setSelectedShelterId(navigationTarget.id);
    void runRouteToShelter(navigationTarget, navicFix);
    onClearNavigationTarget();
  }, [navigationTarget]);

  // Render GeoJSON Boundary Layer (India & Bay of Bengal Monitoring Corridor)
  useEffect(() => {
    const group = geoBoundaryLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.geoBoundary) return;

    const boundaryLayer = L.geoJSON(REFERENCE_INDIA_BOUNDARY_GEOJSON, {
      style: {
        color: '#2dd4bf',
        weight: 1.8,
        dashArray: '4 4',
        fillColor: '#14b8a6',
        fillOpacity: 0.04,
      },
      onEachFeature: (feature, layer) => {
        const props = (feature.properties || {}) as Record<string, string>;
        layer.bindPopup(
          buildSafePopupElement(
            'GeoJSON Boundary (Reference)',
            '#2dd4bf',
            props.boundaryName || 'Monitoring Boundary',
            [
              { label: 'Classification', value: props.type || 'Operational Sector' },
              { label: 'Authority', value: props.primaryAuthority || 'NDMA / IMD' },
            ]
          )
        );
      },
    });
    boundaryLayer.addTo(group);
  }, [layers.geoBoundary]);

  // Render NASA EONET Live Event Markers
  useEffect(() => {
    const group = eonetLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.eonet || !eonetFeed) return;

    eonetFeed.events.forEach((ev: EonetEvent) => {
      const color = CATEGORY_COLORS[ev.categoryId] || '#38bdf8';
      const marker = L.circleMarker([ev.latitude, ev.longitude], {
        radius: 7,
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.5,
      });

      marker.bindPopup(
        buildSafePopupElement(
          `NASA EONET · ${ev.categoryTitle}`,
          color,
          ev.title,
          [
            { label: 'Coordinates', value: `${ev.latitude.toFixed(3)}, ${ev.longitude.toFixed(3)}` },
            { label: 'Observed', value: new Date(ev.date).toLocaleDateString() },
          ],
          { label: 'Open NASA EONET Record ↗', url: ev.link }
        )
      );

      marker.addTo(group);
    });
  }, [eonetFeed, layers.eonet]);

  // Render Live Open-Meteo Rainfall Layer (Multi-Station India Grid + Selected Location)
  useEffect(() => {
    const group = rainfallLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.rainfall) return;

    const points: RainfallStationPoint[] = [...rainfallStations];
    if (weatherFeed && !points.some((p) => p.id === weatherFeed.location.id)) {
      const total24h = weatherFeed.hourly.reduce((acc, h) => acc + h.precipitationMm, 0);
      points.push({
        id: weatherFeed.location.id,
        name: weatherFeed.location.name,
        region: weatherFeed.location.region,
        latitude: weatherFeed.location.latitude,
        longitude: weatherFeed.location.longitude,
        currentRainMm: weatherFeed.current.precipitationMm,
        dailyRainMm: total24h,
        temperatureC: weatherFeed.current.temperatureC,
        windSpeedKmh: weatherFeed.current.windSpeedKmh,
        windDirectionDeg: weatherFeed.current.windDirectionDeg,
        windCardinal: weatherFeed.current.windCardinal,
        weatherLabel: weatherFeed.current.weatherLabel,
      });
    }

    points.forEach((pt) => {
      const isHeavy = pt.dailyRainMm >= 5 || pt.currentRainMm >= 1;
      const strokeColor = isHeavy ? '#3b82f6' : '#06b6d4';
      const fillOpacity = isHeavy ? 0.36 : 0.16;

      const circle = L.circle([pt.latitude, pt.longitude], {
        radius: 36000,
        color: strokeColor,
        weight: 1.5,
        fillColor: strokeColor,
        fillOpacity,
      });

      circle.bindPopup(
        buildSafePopupElement(
          'Live Rainfall Station (Open-Meteo)',
          '#22d3ee',
          `${pt.name} (${pt.region})`,
          [
            { label: 'Sky', value: `${pt.weatherLabel} · ${pt.temperatureC.toFixed(1)}°C` },
            { label: 'Current Rain', value: `${pt.currentRainMm.toFixed(2)} mm/h` },
            { label: '24h Projected', value: `${pt.dailyRainMm.toFixed(1)} mm` },
            {
              label: 'Wind',
              value: `${pt.windSpeedKmh.toFixed(1)} km/h (${pt.windDirectionDeg}° ${pt.windCardinal})`,
            },
          ]
        )
      );

      circle.addTo(group);
    });
  }, [rainfallStations, weatherFeed, layers.rainfall]);

  // Render Sample Flood-Risk GeoJSON Polygons
  useEffect(() => {
    const group = floodLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.floodRisk) return;

    const geoLayer = L.geoJSON(REFERENCE_FLOOD_RISK_GEOJSON, {
      style: (feature) => {
        const color = (feature?.properties?.color as string) || '#ef4444';
        return {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.24,
        };
      },
      onEachFeature: (feature, layer) => {
        const props = (feature.properties || {}) as {
          zoneName?: string;
          riskTier?: string;
          elevationM?: string;
        };
        layer.bindPopup(
          buildSafePopupElement(
            'Flood Layer (Sample GeoJSON)',
            '#f59e0b',
            props.zoneName ?? 'Flood Zone',
            [
              { label: 'Susceptibility', value: props.riskTier ?? 'N/A' },
              { label: 'Elevation', value: props.elevationM ?? 'N/A' },
            ]
          )
        );
      },
    });

    geoLayer.addTo(group);
  }, [layers.floodRisk]);

  // Render Sample Bay of Bengal Cyclone Track Layer
  useEffect(() => {
    const group = cycloneLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.cycloneTrack) return;

    const latLngs: L.LatLngExpression[] = REFERENCE_CYCLONE_TRACK.map((pt) => [pt.lat, pt.lon]);
    L.polyline(latLngs, {
      color: '#38bdf8',
      weight: 2.5,
      dashArray: '6 5',
    }).addTo(group);

    REFERENCE_CYCLONE_TRACK.forEach((pt) => {
      L.circle([pt.lat, pt.lon], {
        radius: pt.radiusKm * 450,
        color: '#0284c7',
        weight: 1,
        fillColor: '#0ea5e9',
        fillOpacity: 0.08,
      }).addTo(group);

      const dot = L.circleMarker([pt.lat, pt.lon], {
        radius: 5,
        color: '#e0f2fe',
        weight: 1.5,
        fillColor: '#0284c7',
        fillOpacity: 0.9,
      });
      dot.bindPopup(
        buildSafePopupElement(
          'Cyclone Track Layer (Sample Simulation)',
          '#38bdf8',
          pt.step,
          [
            { label: 'Coordinates', value: `${pt.lat.toFixed(2)}, ${pt.lon.toFixed(2)}` },
            { label: 'Max Sustained Wind', value: `${pt.windKmh} km/h` },
            { label: 'Central Pressure', value: `${pt.pressureHpa} hPa` },
          ]
        )
      );
      dot.addTo(group);
    });
  }, [layers.cycloneTrack]);

  // Render ISRO NavIC Primary Coverage Zone Overlay
  useEffect(() => {
    const group = navicCoverageLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!layers.navicCoverage) return;

    const rect = L.rectangle(NAVIC_PRIMARY_BOUNDS, {
      color: '#818cf8',
      weight: 1.8,
      dashArray: '8 6',
      fillColor: '#6366f1',
      fillOpacity: 0.03,
    });
    rect.bindPopup(
      buildSafePopupElement(
        'ISRO NavIC Primary Service Footprint',
        '#818cf8',
        '30°S–50°N · 30°E–130°E',
        [
          { label: 'Coverage', value: 'India + ~1,500 km border zone' },
          { label: 'Signals', value: 'L5 / S-Band / L1 SPS' },
        ]
      )
    );
    rect.addTo(group);
  }, [layers.navicCoverage]);

  // Render NavIC Origin + Evacuation Route Polyline
  useEffect(() => {
    const group = navicRouteLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const originMarker = L.circleMarker([navicFix.latitude, navicFix.longitude], {
      radius: 8,
      color: '#10b981',
      weight: 2.5,
      fillColor: '#34d399',
      fillOpacity: 0.85,
    });
    originMarker.bindPopup(
      buildSafePopupElement(
        navicFix.source === 'device-gnss' ? 'Device GNSS Origin' : 'Monitored Region Origin',
        '#34d399',
        navicFix.inNavicServiceZone ? 'Inside ISRO NavIC Zone' : 'Outside NavIC Zone',
        [
          { label: 'Coordinates', value: `${navicFix.latitude.toFixed(4)}, ${navicFix.longitude.toFixed(4)}` },
          {
            label: 'Accuracy',
            value: navicFix.accuracyMeters ? `±${navicFix.accuracyMeters} m` : 'Region Center',
          },
        ]
      )
    );
    originMarker.addTo(group);

    if (!activeRoute) return;

    const polyline = L.polyline(activeRoute.geometryCoords, {
      color: '#22d3ee',
      weight: 4,
      opacity: 0.9,
      dashArray: activeRoute.mode === 'geodesic-corridor' ? '8 6' : undefined,
    });
    polyline.addTo(group);

    const destMarker = L.circleMarker(
      [activeRoute.destinationLat, activeRoute.destinationLon],
      {
        radius: 8,
        color: '#f59e0b',
        weight: 2.5,
        fillColor: '#fbbf24',
        fillOpacity: 0.85,
      }
    );
    destMarker.bindPopup(
      buildSafePopupElement(
        'Evacuation Shelter Destination',
        '#fbbf24',
        activeRoute.destinationName,
        [
          { label: 'Distance', value: `${activeRoute.distanceKm.toFixed(2)} km` },
          { label: 'Est. Transit', value: `${activeRoute.durationMinutes} min` },
        ]
      )
    );
    destMarker.addTo(group);

    const bounds = L.latLngBounds(activeRoute.geometryCoords);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [45, 45] });
    }
  }, [navicFix, activeRoute]);

  async function handleAcquireGnss() {
    setGnssLoading(true);
    setGnssError(null);
    try {
      const fix = await acquireBrowserGnssFix();
      setNavicFix(fix);
      mapRef.current?.flyTo([fix.latitude, fix.longitude], 12, { duration: 0.7 });
      if (activeRoute) {
        const target = SAMPLE_SHELTERS.find((s) => s.id === selectedShelterId);
        if (target) {
          await runRouteToShelter(target, fix);
        }
      }
    } catch (err) {
      setGnssError(
        err instanceof Error
          ? `${err.message} Using monitored region coordinates as navigation origin.`
          : 'GNSS unavailable.'
      );
    } finally {
      setGnssLoading(false);
    }
  }

  async function runRouteToShelter(shelter: ShelterRecord, originFix: NavicFix) {
    setRoutingLoading(true);
    try {
      const result = await computeNavicEvacuationRoute(
        originFix,
        shelter.latitude,
        shelter.longitude,
        shelter.name
      );
      setActiveRoute(result);
    } finally {
      setRoutingLoading(false);
    }
  }

  function handleNavigateNearest() {
    const nearest = findNearestShelter(navicFix.latitude, navicFix.longitude, SAMPLE_SHELTERS);
    if (!nearest) return;
    setSelectedShelterId(nearest.shelter.id);
    void runRouteToShelter(nearest.shelter, navicFix);
  }

  function handleNavigateSelected() {
    const target = SAMPLE_SHELTERS.find((s) => s.id === selectedShelterId);
    if (!target) return;
    void runRouteToShelter(target, navicFix);
  }

  async function handleMapSearch(e: React.FormEvent) {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearchStatus('Searching Open-Meteo geocoder...');
    try {
      const results = await searchOpenMeteoLocations(searchQuery);
      setSearchResults(results);
      setSearchStatus(results.length === 0 ? 'No locations matched.' : null);
    } catch (err) {
      setSearchStatus(err instanceof Error ? err.message : 'Search failed.');
    }
  }

  function handleSelectSearchedLocation(loc: MonitoredLocation) {
    setActiveRoute(null);
    onSelectLocation(loc);
    setSearchResults([]);
    const map = mapRef.current;
    if (map) {
      map.flyTo([loc.latitude, loc.longitude], 10, { duration: 0.7 });
      L.popup()
        .setLatLng([loc.latitude, loc.longitude])
        .setContent(
          buildSafePopupElement('Monitored Location Selected', '#22d3ee', loc.name, [
            { label: 'Region', value: `${loc.region}${loc.country ? `, ${loc.country}` : ''}` },
            { label: 'Coordinates', value: `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}` },
            {
              label: 'NavIC Zone',
              value: isInsideNavicCoverage(loc.latitude, loc.longitude) ? 'Covered' : 'Outside',
            },
          ])
        )
        .openOn(map);
    }
  }

  function renderCustomGeoJson(rawJson: string) {
    const group = customGeoJsonLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    try {
      const parsed = JSON.parse(rawJson) as GeoJSON.GeoJsonObject;
      group.clearLayers();
      const added = L.geoJSON(parsed, {
        style: {
          color: '#22d3ee',
          weight: 2.5,
          fillColor: '#06b6d4',
          fillOpacity: 0.25,
        },
        onEachFeature: (feature, layer) => {
          const props = (feature.properties || {}) as Record<string, unknown>;
          const rows = Object.entries(props)
            .slice(0, 5)
            .map(([k, v]) => ({ label: k, value: String(v) }));
          layer.bindPopup(
            buildSafePopupElement(
              'Custom GeoJSON Boundary',
              '#22d3ee',
              String(props.name || props.title || props.district || 'GeoJSON Feature'),
              rows.length > 0 ? rows : [{ label: 'Geometry', value: feature.geometry.type }]
            )
          );
        },
      }).addTo(group);
      const bounds = added.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [30, 30] });
      }
      setGeoJsonStatus('Custom GeoJSON boundary rendered with feature popups.');
    } catch {
      setGeoJsonStatus('Invalid GeoJSON payload. Provide valid FeatureCollection or Feature JSON.');
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setGeoJsonText(content);
      renderCustomGeoJson(content);
    };
    reader.readAsText(file);
  }

  function zoomToLayer(target: 'flood' | 'cyclone' | 'boundary') {
    const map = mapRef.current;
    if (!map) return;
    if (target === 'flood') {
      const bounds = L.geoJSON(REFERENCE_FLOOD_RISK_GEOJSON).getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });
    } else if (target === 'cyclone') {
      const bounds = L.latLngBounds(REFERENCE_CYCLONE_TRACK.map((p) => [p.lat, p.lon]));
      map.fitBounds(bounds, { padding: [40, 40] });
    } else {
      const bounds = L.geoJSON(REFERENCE_INDIA_BOUNDARY_GEOJSON).getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24] });
    }
  }

  return (
    <div className="space-y-4">
      <DataProvenanceBanner
        mode="hybrid"
        sourceLabel="OpenStreetMap (© OSM Contributors) · Live NASA EONET & Open-Meteo Rainfall · Sample Flood/Cyclone/Boundary GeoJSON"
        updatedAt={eonetFeed?.fetchedAt || weatherFeed?.fetchedAt}
        sourceUrl="https://www.openstreetmap.org/copyright"
        detailNote="Click any point on the map for live Open-Meteo weather popups; flood polygons and cyclone track are clearly labeled sample layers"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left GIS + NavIC Control Rail */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-4 rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
          {/* Location Search */}
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Geographical Location Search
            </h2>
            <form onSubmit={handleMapSearch} className="mt-2 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Indian city or district..."
                  className="w-full rounded-md border border-slate-800 bg-[#060B16] py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
              >
                Go
              </button>
            </form>
            {searchStatus && <p className="mt-1.5 text-[11px] text-amber-400">{searchStatus}</p>}
            {searchResults.length > 0 && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-md border border-slate-800 bg-[#060B16] divide-y divide-slate-800/70">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleSelectSearchedLocation(res)}
                    className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-slate-800/60"
                  >
                    <span className="truncate font-medium">{res.name}</span>
                    <span className="ml-2 shrink-0 text-[11px] text-slate-400">
                      {res.region}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {PRESET_LOCATIONS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectSearchedLocation(preset)}
                  className={`rounded px-2 py-1 text-[11px] transition-colors ${
                    preset.id === location.id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'bg-[#060B16] text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {preset.name.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Layer Visibility Controls */}
          <div className="border-t border-slate-800/80 pt-3">
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              <h3 className="text-xs font-semibold text-slate-200">Layer Visibility Controls</h3>
            </div>
            <div className="mt-2.5 space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-300">
                  Rainfall Layer <span className="text-[10px] text-cyan-400">· Live</span>
                </span>
                <input
                  type="checkbox"
                  checked={layers.rainfall}
                  onChange={(e) => setLayers((prev) => ({ ...prev, rainfall: e.target.checked }))}
                  className="accent-cyan-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-300">
                  NASA EONET Hazards <span className="text-[10px] text-cyan-400">· Live</span>
                </span>
                <input
                  type="checkbox"
                  checked={layers.eonet}
                  onChange={(e) => setLayers((prev) => ({ ...prev, eonet: e.target.checked }))}
                  className="accent-cyan-500"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={layers.floodRisk}
                    onChange={(e) => setLayers((prev) => ({ ...prev, floodRisk: e.target.checked }))}
                    className="accent-cyan-500"
                  />
                  <span className="text-slate-300">
                    Flood Layer <span className="text-[10px] text-amber-400">· Sample</span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => zoomToLayer('flood')}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Fit
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={layers.cycloneTrack}
                    onChange={(e) =>
                      setLayers((prev) => ({ ...prev, cycloneTrack: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span className="text-slate-300">
                    Cyclone Track <span className="text-[10px] text-amber-400">· Sample</span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => zoomToLayer('cyclone')}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Fit
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={layers.geoBoundary}
                    onChange={(e) =>
                      setLayers((prev) => ({ ...prev, geoBoundary: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span className="text-slate-300">
                    GeoJSON Boundaries <span className="text-[10px] text-slate-400">· Ref</span>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => zoomToLayer('boundary')}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Fit
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-300">
                  ISRO NavIC Footprint <span className="text-[10px] text-slate-400">· Ref</span>
                </span>
                <input
                  type="checkbox"
                  checked={layers.navicCoverage}
                  onChange={(e) =>
                    setLayers((prev) => ({ ...prev, navicCoverage: e.target.checked }))
                  }
                  className="accent-cyan-500"
                />
              </label>
            </div>
          </div>

          {/* Basemap Switcher */}
          <div className="border-t border-slate-800/80 pt-3">
            <p className="text-xs font-medium text-slate-300">OpenStreetMap Base Layer</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-md bg-[#060B16] p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setBasemap('osm')}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  basemap === 'osm' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                OSM Standard
              </button>
              <button
                type="button"
                onClick={() => setBasemap('dark')}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  basemap === 'dark' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Esri Dark Canvas
              </button>
            </div>
          </div>

          {/* GeoJSON Boundary Rendering */}
          <div className="border-t border-slate-800/80 pt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Custom GeoJSON Boundaries</h3>
              <label className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer">
                <Upload className="h-3 w-3" />
                <span>Upload</span>
                <input
                  type="file"
                  accept=".json,.geojson,application/geo+json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              value={geoJsonText}
              onChange={(e) => setGeoJsonText(e.target.value)}
              rows={2}
              placeholder='Paste GeoJSON FeatureCollection...'
              className="mt-2 w-full rounded-md border border-slate-800 bg-[#060B16] p-2 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => renderCustomGeoJson(geoJsonText)}
                className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
              >
                Render GeoJSON
              </button>
              <button
                type="button"
                onClick={() => {
                  customGeoJsonLayerRef.current?.clearLayers();
                  setGeoJsonText('');
                  setGeoJsonStatus(null);
                }}
                className="text-[11px] text-slate-400 hover:text-slate-200"
              >
                Clear
              </button>
            </div>
            {geoJsonStatus && (
              <p className="mt-1.5 text-[11px] text-cyan-300">{geoJsonStatus}</p>
            )}
          </div>

          {/* NavIC Navigation Panel */}
          <div className="border-t border-slate-800/80 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h2 className="font-display text-xs font-semibold text-slate-100">
                  NavIC Evacuation Routing
                </h2>
              </div>
              <span className="font-mono text-[10px] text-cyan-400">
                {navicFix.inNavicServiceZone ? 'NavIC Zone' : 'Global GNSS'}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleAcquireGnss}
                disabled={gnssLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-1.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
              >
                <Crosshair className="h-3 w-3" />
                <span>{gnssLoading ? 'Locking...' : 'Acquire GNSS'}</span>
              </button>
              <button
                type="button"
                onClick={handleNavigateNearest}
                disabled={routingLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Navigation className="h-3 w-3" />
                <span>Nearest Shelter</span>
              </button>
            </div>
            {gnssError && <p className="mt-1.5 text-[11px] text-amber-400">{gnssError}</p>}

            <div className="mt-2 flex gap-1.5">
              <select
                aria-label="Evacuation shelter target"
                value={selectedShelterId}
                onChange={(e) => setSelectedShelterId(e.target.value)}
                className="flex-1 min-w-0 rounded-md border border-slate-800 bg-[#060B16] px-2 py-1.5 text-[11px] text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              >
                {SAMPLE_SHELTERS.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleNavigateSelected}
                disabled={routingLoading}
                className="rounded-md bg-cyan-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400 shrink-0"
              >
                Route
              </button>
            </div>
          </div>
        </aside>

        {/* Main Leaflet Map Viewport + Legend + Zoom Controls */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-200">{location.name}</span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  Cursor: {cursorCoords[0].toFixed(4)}, {cursorCoords[1].toFixed(4)}
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[11px] text-cyan-400">
                  Z{currentZoom}
                </span>
              </div>

              <span className="text-[11px] text-slate-400">
                {rainfallLoading
                  ? 'Updating live rainfall...'
                  : `${rainfallStations.length} live rainfall stations · Click map for popup`}
              </span>
            </div>

            <div className="relative">
              <div ref={mapContainerRef} className="h-[580px] w-full z-10" />

              {/* Top-Right Interactive Zoom & Pan Controls */}
              <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomIn()}
                  title="Zoom in"
                  aria-label="Zoom in"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#060B16]/90 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 shadow"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.zoomOut()}
                  title="Zoom out"
                  aria-label="Zoom out"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#060B16]/90 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 shadow"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.flyTo([location.latitude, location.longitude], 9)}
                  title="Focus active region"
                  aria-label="Focus active region"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#060B16]/90 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 shadow"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.flyTo(INDIA_CENTER, 5)}
                  title="Reset view to India"
                  aria-label="Reset view to India"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#060B16]/90 text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 shadow"
                >
                  <Globe className="h-4 w-4" />
                </button>
              </div>

              {/* Bottom-Left Map Legend */}
              <div className="absolute bottom-6 left-3 z-20">
                <MapLegend layers={layers} />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#060B16] px-4 py-2 text-[11px] text-slate-400">
              <span>
                Map Tiles &amp; Attribution:{' '}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:underline"
                >
                  © OpenStreetMap contributors
                </a>
                {basemap === 'dark' ? ' · Tiles © Esri Dark Gray Canvas' : ''}
              </span>
              <span>
                Live Telemetry: NASA EONET v3 · Open-Meteo · Sample Layers: Flood, Cyclone, Shelters
              </span>
            </div>
          </div>

          {activeRoute && (
            <section className="rounded-lg border border-cyan-500/30 bg-[#0B1324] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex items-center gap-2">
                    <Navigation className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      NavIC Evacuation Route → {activeRoute.destinationName}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {activeRoute.mode === 'osrm-road'
                      ? 'OpenStreetMap OSRM Road Corridor anchored to NavIC-zone GNSS origin'
                      : 'Direct NavIC Geodesic Bearing Corridor (long-range / offline road fallback)'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveRoute(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#060B16] px-2.5 py-1 text-xs text-slate-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear Route</span>
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                  <p className="text-[11px] text-slate-400">Distance</p>
                  <p className="mt-1 font-mono text-base font-semibold tabular-nums text-cyan-400">
                    {activeRoute.distanceKm.toFixed(2)} km
                  </p>
                </div>
                <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                  <p className="text-[11px] text-slate-400">Est. Transit</p>
                  <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-100">
                    {activeRoute.durationMinutes} min
                  </p>
                </div>
                <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                  <p className="text-[11px] text-slate-400">Initial Bearing</p>
                  <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-100">
                    {activeRoute.initialBearingDeg}° {activeRoute.cardinalDirection}
                  </p>
                </div>
                <div className="rounded-md border border-slate-800 bg-[#060B16] p-3">
                  <p className="text-[11px] text-slate-400">NavIC Footprint</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-emerald-400">
                    {activeRoute.origin.inNavicServiceZone ? 'Covered (L5/S)' : 'Outside Zone'}
                  </p>
                </div>
              </div>

              {activeRoute.steps.length > 0 && (
                <div className="mt-4 max-h-44 overflow-y-auto rounded-md border border-slate-800 bg-[#060B16] divide-y divide-slate-800/70">
                  {activeRoute.steps.map((step, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        <span className="mr-2 font-mono text-cyan-400">{idx + 1}.</span>
                        {step.instruction}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-slate-400">
                        {step.distanceMeters >= 1000
                          ? `${(step.distanceMeters / 1000).toFixed(1)} km`
                          : `${step.distanceMeters} m`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
