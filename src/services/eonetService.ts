import type { EonetEvent, EonetFeedResult } from '../types/disaster';

interface RawEonetGeometry {
  date: string;
  type: string;
  coordinates: number[] | number[][][];
  magnitudeValue?: number | null;
  magnitudeUnit?: string | null;
}

interface RawEonetEvent {
  id: string;
  title: string;
  description: string | null;
  link: string;
  categories: Array<{ id: string; title: string }>;
  sources: Array<{ id: string; url: string }>;
  geometry: RawEonetGeometry[];
}

function extractPointCoordinates(geom: RawEonetGeometry): [number, number] | null {
  if (!geom || !Array.isArray(geom.coordinates)) return null;
  if (geom.type === 'Point' && typeof geom.coordinates[0] === 'number' && typeof geom.coordinates[1] === 'number') {
    return [geom.coordinates[1], geom.coordinates[0]];
  }
  if (geom.type === 'Polygon' && Array.isArray(geom.coordinates[0])) {
    const ring = geom.coordinates[0] as unknown as number[][];
    if (ring.length > 0 && Array.isArray(ring[0])) {
      return [ring[0][1], ring[0][0]];
    }
  }
  return null;
}

export async function fetchLiveEonetEvents(limit = 60): Promise<EonetFeedResult> {
  const url = `https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=${limit}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`NASA EONET API returned HTTP ${response.status}`);
  }

  const data = (await response.json()) as { events?: RawEonetEvent[] };
  const rawEvents = Array.isArray(data.events) ? data.events : [];

  const events: EonetEvent[] = [];
  for (const item of rawEvents) {
    const latestGeom = item.geometry?.[item.geometry.length - 1];
    if (!latestGeom) continue;
    const coords = extractPointCoordinates(latestGeom);
    if (!coords) continue;

    events.push({
      id: item.id,
      title: item.title,
      description: item.description,
      link: item.link,
      categoryId: item.categories?.[0]?.id ?? 'other',
      categoryTitle: item.categories?.[0]?.title ?? 'Natural Event',
      latitude: coords[0],
      longitude: coords[1],
      date: latestGeom.date,
      magnitudeValue: latestGeom.magnitudeValue ?? null,
      magnitudeUnit: latestGeom.magnitudeUnit ?? null,
      sourceId: item.sources?.[0]?.id,
      sourceUrl: item.sources?.[0]?.url,
    });
  }

  return {
    events,
    fetchedAt: new Date().toISOString(),
    sourceName: 'NASA EONET v3 (Earth Observatory Natural Event Tracker)',
    sourceUrl: 'https://eonet.gsfc.nasa.gov/docs/v3',
  };
}
