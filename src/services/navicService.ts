import type {
  NavicFix,
  NavicRouteResult,
  NavicRouteStep,
  ShelterRecord,
} from '../types/disaster';

/**
 * ISRO NavIC (IRNSS) Primary Service Area bounds:
 * Covers India and ~1,500 km beyond borders: 30°S to 50°N, 30°E to 130°E.
 */
export const NAVIC_PRIMARY_BOUNDS: [[number, number], [number, number]] = [
  [-30, 30],
  [50, 130],
];

export function isInsideNavicCoverage(latitude: number, longitude: number): boolean {
  return latitude >= -30 && latitude <= 50 && longitude >= 30 && longitude <= 130;
}

export function createOriginFixFromCoords(
  latitude: number,
  longitude: number,
  source: 'device-gnss' | 'region-origin',
  accuracyMeters: number | null = null
): NavicFix {
  const inZone = isInsideNavicCoverage(latitude, longitude);
  return {
    latitude,
    longitude,
    accuracyMeters,
    source,
    inNavicServiceZone: inZone,
    constellationNote: inZone
      ? source === 'device-gnss'
        ? 'Inside ISRO NavIC Primary Footprint (L5/S-Band/L1). Browser OS GNSS fuses NavIC on supported chipsets.'
        : 'Coordinates lie inside ISRO NavIC Primary Footprint (30°S–50°N, 30°E–130°E) using Monitored Region origin.'
      : 'Outside ISRO NavIC Primary Footprint — standard global GNSS coordinates used.',
    acquiredAt: new Date().toISOString(),
  };
}

export function acquireBrowserGnssFix(): Promise<NavicFix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Browser Geolocation API is unavailable in this environment.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve(
          createOriginFixFromCoords(
            position.coords.latitude,
            position.coords.longitude,
            'device-gnss',
            Math.round(position.coords.accuracy)
          )
        );
      },
      (err) => {
        reject(new Error(err.message || 'Unable to acquire device GNSS fix.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 15000,
      }
    );
  });
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function calculateGeodesicMetrics(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): { distanceKm: number; bearingDeg: number; cardinal: string } {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = R * c;

  const y = Math.sin(dLon) * Math.cos(toRadians(lat2));
  const x =
    Math.cos(toRadians(lat1)) * Math.sin(toRadians(lat2)) -
    Math.sin(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.cos(dLon);
  const bearingDeg = (toDegrees(Math.atan2(y, x)) + 360) % 360;

  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = cardinals[Math.round(bearingDeg / 45) % 8];

  return { distanceKm, bearingDeg, cardinal };
}

export function findNearestShelter(
  latitude: number,
  longitude: number,
  shelters: ShelterRecord[]
): { shelter: ShelterRecord; distanceKm: number } | null {
  if (shelters.length === 0) return null;
  let best = shelters[0];
  let minDistance = calculateGeodesicMetrics(
    latitude,
    longitude,
    best.latitude,
    best.longitude
  ).distanceKm;

  for (let i = 1; i < shelters.length; i++) {
    const candidate = shelters[i];
    const dist = calculateGeodesicMetrics(
      latitude,
      longitude,
      candidate.latitude,
      candidate.longitude
    ).distanceKm;
    if (dist < minDistance) {
      minDistance = dist;
      best = candidate;
    }
  }

  return { shelter: best, distanceKm: minDistance };
}

function formatOsrmStep(step: {
  maneuver?: { type?: string; modifier?: string };
  name?: string;
  distance?: number;
  duration?: number;
}): NavicRouteStep {
  const type = step.maneuver?.type ?? 'continue';
  const modifier = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  let action = `${type}${modifier}${road}`;
  if (type === 'depart') action = `Depart${road || ' along corridor'}`;
  if (type === 'arrive') action = 'Arrive at safe shelter destination';
  return {
    instruction: action.charAt(0).toUpperCase() + action.slice(1),
    distanceMeters: Math.round(step.distance ?? 0),
    durationSeconds: Math.round(step.duration ?? 0),
  };
}

export async function computeNavicEvacuationRoute(
  origin: NavicFix,
  destLat: number,
  destLon: number,
  destName: string
): Promise<NavicRouteResult> {
  const geo = calculateGeodesicMetrics(origin.latitude, origin.longitude, destLat, destLon);

  // Use OSRM OpenStreetMap routing when points are within reasonable regional driving range (< 800 km)
  if (geo.distanceKm <= 800) {
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destLon},${destLat}?overview=full&geometries=geojson&steps=true`;
      const res = await fetch(osrmUrl, { headers: { Accept: 'application/json' } });

      if (res.ok) {
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry: { coordinates: Array<[number, number]> };
            legs: Array<{
              steps: Array<{
                maneuver?: { type?: string; modifier?: string };
                name?: string;
                distance?: number;
                duration?: number;
              }>;
            }>;
          }>;
        };

        const route = data.routes?.[0];
        if (data.code === 'Ok' && route && route.geometry?.coordinates?.length > 1) {
          const geometryCoords: Array<[number, number]> = route.geometry.coordinates.map(
            ([lon, lat]) => [lat, lon]
          );
          const steps = (route.legs?.[0]?.steps ?? []).map(formatOsrmStep);
          return {
            origin,
            destinationName: destName,
            destinationLat: destLat,
            destinationLon: destLon,
            distanceKm: route.distance / 1000,
            durationMinutes: Math.max(1, Math.round(route.duration / 60)),
            initialBearingDeg: Math.round(geo.bearingDeg),
            cardinalDirection: geo.cardinal,
            mode: 'osrm-road',
            geometryCoords,
            steps,
            computedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback transparently to geodesic NavIC bearing corridor
    }
  }

  return {
    origin,
    destinationName: destName,
    destinationLat: destLat,
    destinationLon: destLon,
    distanceKm: geo.distanceKm,
    durationMinutes: Math.max(1, Math.round((geo.distanceKm / 35) * 60)),
    initialBearingDeg: Math.round(geo.bearingDeg),
    cardinalDirection: geo.cardinal,
    mode: 'geodesic-corridor',
    geometryCoords: [
      [origin.latitude, origin.longitude],
      [destLat, destLon],
    ],
    steps: [
      {
        instruction: `Proceed on bearing ${Math.round(geo.bearingDeg)}° (${geo.cardinal}) toward ${destName}`,
        distanceMeters: Math.round(geo.distanceKm * 1000),
        durationSeconds: Math.round((geo.distanceKm / 35) * 3600),
      },
    ],
    computedAt: new Date().toISOString(),
  };
}
