import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, Wind } from 'lucide-react';
import {
  fetchOpenMeteoWeather,
  getCachedWeatherForLocation,
  getWeatherCoordKey,
} from '../../services/openMeteoService';
import type { MonitoredLocation, WeatherFeedResult } from '../../types/disaster';

interface MapLeafletProps {
  location: MonitoredLocation;
  externalWeatherFeed?: WeatherFeedResult | null;
  heightClassName?: string;
}

function getAoiPolygonCoords(loc: MonitoredLocation): Array<[number, number]> {
  if (loc.aoiPolygon && loc.aoiPolygon.length >= 3) {
    return loc.aoiPolygon;
  }
  const dLat = 0.16;
  const dLon = 0.18;
  return [
    [loc.latitude + dLat, loc.longitude - dLon],
    [loc.latitude + dLat, loc.longitude + dLon],
    [loc.latitude - dLat, loc.longitude + dLon],
    [loc.latitude - dLat, loc.longitude - dLon],
  ];
}

export function MapLeaflet({
  location,
  externalWeatherFeed,
  heightClassName = 'h-56',
}: MapLeafletProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const aoiLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const [regionWeather, setRegionWeather] = useState<WeatherFeedResult | null>(() => {
    if (
      externalWeatherFeed &&
      getWeatherCoordKey(externalWeatherFeed.location.latitude, externalWeatherFeed.location.longitude) ===
        getWeatherCoordKey(location.latitude, location.longitude)
    ) {
      return externalWeatherFeed;
    }
    return getCachedWeatherForLocation(location);
  });
  const [loading, setLoading] = useState(false);
  const [fromCache, setFromCache] = useState(false);

  // Sync instantly from parent weatherFeed if coordinates match
  useEffect(() => {
    if (
      externalWeatherFeed &&
      getWeatherCoordKey(externalWeatherFeed.location.latitude, externalWeatherFeed.location.longitude) ===
        getWeatherCoordKey(location.latitude, location.longitude)
    ) {
      setRegionWeather(externalWeatherFeed);
      setLoading(false);
    }
  }, [externalWeatherFeed, location.latitude, location.longitude]);

  // Request caching (10 minutes in sessionStorage + state) & 300ms debouncing for Open-Meteo API calls
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const cached = getCachedWeatherForLocation(location);
    if (cached) {
      setRegionWeather(cached);
      setFromCache(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setFromCache(false);
    setLoading(true);

    debounceTimerRef.current = window.setTimeout(() => {
      fetchOpenMeteoWeather(location)
        .then((result) => {
          if (!cancelled) {
            setRegionWeather(result);
            setFromCache(false);
          }
        })
        .catch(() => {
          // Handled cleanly; keep last rendered state or '--'
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [location]);

  // Initialize Leaflet Map with Esri World Dark Gray Canvas (No API Key required)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [location.latitude, location.longitude],
      zoom: 10,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 16,
      }
    ).addTo(map);

    aoiLayerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      aoiLayerGroupRef.current = null;
    };
  }, []);

  // Update Blue AOI Footprint Polygon, Center Marker, Wind Vector, and Smooth Pan on region/weather change
  useEffect(() => {
    const map = mapRef.current;
    const group = aoiLayerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const polygonCoords = getAoiPolygonCoords(location);
    const aoiPolygon = L.polygon(polygonCoords, {
      color: '#3b82f6',
      weight: 2.5,
      fillColor: '#2563eb',
      fillOpacity: 0.22,
    }).addTo(group);

    aoiPolygon.bindPopup(
      `<div style="font-family:Public Sans,sans-serif;min-width:190px">
        <div style="font-size:11px;font-weight:600;color:#60a5fa">Geospatial Flood AOI Footprint</div>
        <div style="font-size:13px;font-weight:600;color:#f1f5f9;margin-top:2px">${location.name}</div>
        <div style="font-size:11px;color:#cbd5e1;margin-top:4px">${
          location.hazardFocus || 'Monitored geospatial flood corridor'
        }</div>
      </div>`
    );

    const centerMarker = L.circleMarker([location.latitude, location.longitude], {
      radius: 6,
      color: '#93c5fd',
      weight: 2,
      fillColor: '#3b82f6',
      fillOpacity: 0.9,
    }).addTo(group);

    if (regionWeather) {
      const deg = regionWeather.current.windDirectionDeg;
      const flowRad = (((deg + 180) % 360) * Math.PI) / 180;
      const vectorLenDeg = 0.09;
      const endLat = location.latitude + Math.cos(flowRad) * vectorLenDeg;
      const endLon = location.longitude + Math.sin(flowRad) * vectorLenDeg;

      L.polyline(
        [
          [location.latitude, location.longitude],
          [endLat, endLon],
        ],
        {
          color: '#22d3ee',
          weight: 2.5,
          dashArray: '4 4',
        }
      ).addTo(group);

      L.circleMarker([endLat, endLon], {
        radius: 4,
        color: '#22d3ee',
        weight: 1.5,
        fillColor: '#06b6d4',
        fillOpacity: 0.95,
      }).addTo(group);

      centerMarker.bindPopup(
        `<div style="font-family:JetBrains Mono,monospace;font-size:11px;color:#e2e8f0">
          <div style="color:#22d3ee;font-weight:600">${location.name}</div>
          <div>Wind: ${regionWeather.current.windSpeedKmh.toFixed(1)} km/h (${deg}° ${regionWeather.current.windCardinal})</div>
          <div>Rain: ${regionWeather.current.precipitationMm.toFixed(2)} mm/h</div>
        </div>`
      );
    }

    const bounds = aoiPolygon.getBounds();
    if (bounds.isValid()) {
      map.flyToBounds(bounds, { padding: [22, 22], duration: 0.75, maxZoom: 11 });
    } else {
      map.flyTo([location.latitude, location.longitude], 10, { duration: 0.75 });
    }
  }, [location, regionWeather]);

  return (
    <div>
      <div
        ref={mapContainerRef}
        className={`w-full overflow-hidden rounded-md border border-slate-800 z-10 ${heightClassName}`}
      />

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-md border border-slate-800 bg-[#060B16] p-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Live Wind Speed</span>
            <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-base font-semibold tabular-nums text-cyan-300">
            {loading && !regionWeather
              ? '...'
              : regionWeather
              ? `${regionWeather.current.windSpeedKmh.toFixed(1)} km/h`
              : '--'}
          </p>
        </div>

        <div className="rounded-md border border-slate-800 bg-[#060B16] p-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Wind Direction</span>
            <Compass className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-100">
            {loading && !regionWeather
              ? '...'
              : regionWeather
              ? `${regionWeather.current.windDirectionDeg}° ${regionWeather.current.windCardinal}`
              : '--'}
          </p>
        </div>
      </div>

      <p className="mt-2 text-[10px] text-slate-500 font-mono">
        Tiles &copy; Esri · Blue AOI · Cyan Wind Vector{fromCache ? ' · 10m Cache Hit' : ''}
      </p>
    </div>
  );
}
