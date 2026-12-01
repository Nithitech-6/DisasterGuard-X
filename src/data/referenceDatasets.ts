import type {
  EmergencyContact,
  MonitoredLocation,
  SatelliteComparisonScenario,
  ShelterRecord,
} from '../types/disaster';

export const PRESET_LOCATIONS: MonitoredLocation[] = [
  {
    id: 'loc-pulicat',
    name: 'Pulicat Lake & Sriharikota (TN–AP Border)',
    region: 'Tamil Nadu – Andhra Pradesh Border',
    country: 'India',
    latitude: 13.56,
    longitude: 80.17,
    hazardFocus: 'Coastal wind surge, Buckingham Canal overflow, and TN–AP border exposure',
    aoiPolygon: [
      [13.76, 80.06],
      [13.76, 80.30],
      [13.38, 80.30],
      [13.38, 80.06],
    ],
  },
  {
    id: 'loc-chembarambakkam',
    name: 'Chembarambakkam & Adyar Basin (Chennai, TN)',
    region: 'Tamil Nadu',
    country: 'India',
    latitude: 13.01,
    longitude: 80.06,
    hazardFocus: 'Reservoir surplus discharge, Adyar River overflow, and peri-urban flooding',
    aoiPolygon: [
      [13.12, 79.96],
      [13.12, 80.22],
      [12.92, 80.22],
      [12.92, 79.96],
    ],
  },
  {
    id: 'loc-cauvery',
    name: 'Cauvery Delta / Cuddalore (TN)',
    region: 'Tamil Nadu',
    country: 'India',
    latitude: 11.75,
    longitude: 79.77,
    hazardFocus: 'Northeast monsoon delta flooding, Coleroon overflow, and cyclonic wind surge',
    aoiPolygon: [
      [11.92, 79.58],
      [11.92, 79.94],
      [11.55, 79.94],
      [11.55, 79.58],
    ],
  },
  {
    id: 'loc-godavari',
    name: 'Godavari & Krishna Delta (Andhra Pradesh)',
    region: 'Andhra Pradesh',
    country: 'India',
    latitude: 16.5,
    longitude: 81.8,
    hazardFocus: 'Bay of Bengal cyclone landfall zone, deltaic flooding, and tidal surge',
    aoiPolygon: [
      [16.75, 81.48],
      [16.75, 82.12],
      [16.22, 82.12],
      [16.22, 81.48],
    ],
  },
  {
    id: 'loc-brahmaputra',
    name: 'Brahmaputra Valley / Kaziranga (Assam)',
    region: 'Assam',
    country: 'India',
    latitude: 26.58,
    longitude: 93.17,
    hazardFocus: 'Monsoon overbank riverine inundation, channel erosion, and wildlife corridor flood',
    aoiPolygon: [
      [26.76, 92.90],
      [26.76, 93.48],
      [26.42, 93.48],
      [26.42, 92.90],
    ],
  },
  {
    id: 'loc-mumbai',
    name: 'Mumbai Metropolitan Coast',
    region: 'Maharashtra',
    country: 'India',
    latitude: 19.076,
    longitude: 72.8777,
    hazardFocus: 'Southwest monsoon extreme rain bursts and Mithi River high-tide backwater',
    aoiPolygon: [
      [19.22, 72.78],
      [19.22, 72.99],
      [18.92, 72.99],
      [18.92, 72.78],
    ],
  },
];

export const OFFICIAL_AGENCY_LINKS = [
  {
    name: 'NDMA SACHET (CAP Alerts)',
    scope: 'Official National Common Alerting Protocol Portal',
    url: 'https://sachet.ndma.gov.in/',
  },
  {
    name: 'IMD (India Meteorological Dept)',
    scope: 'Cyclone, Monsoon Rainfall & Doppler Radar Warnings',
    url: 'https://mausam.imd.gov.in/',
  },
  {
    name: 'ISRO Bhuvan & NRSC',
    scope: 'Satellite Flood Inundation & Geohazard Mapping',
    url: 'https://bhuvan.nrsc.gov.in/',
  },
  {
    name: 'INCOIS',
    scope: 'Indian Ocean Tsunami & Storm Surge Warnings',
    url: 'https://incois.gov.in/',
  },
  {
    name: 'CWC Flood Forecast',
    scope: 'Central Water Commission River Gauge Bulletins',
    url: 'https://ffs.india-water.gov.in/',
  },
  {
    name: 'NCS (Seismology)',
    scope: 'National Center for Seismology Earthquake Catalog',
    url: 'https://seismo.gov.in/',
  },
];

/**
 * Simulated / Reference Satellite Scenarios tailored to Indian river basins.
 * Explicitly labeled in UI as Reference Demonstration Scenarios (not live satellite downlinks).
 */
export const SATELLITE_SCENARIOS: SatelliteComparisonScenario[] = [
  {
    id: 'sat-s1-sar-mahanadi',
    title: 'Mahanadi–Brahmani Delta Flood Mask (Odisha · C-Band SAR)',
    sensor: 'Sentinel-1 SAR',
    missionDetails: 'IW GRD · VV+VH Dual-Pol · ISRO Bhuvan / Copernicus Reference AOI',
    locationLabel: 'Kendrapara–Puri Coastal Corridor, Odisha (Reference AOI)',
    coordinates: [20.32, 86.25],
    aoiBounds: [
      [20.12, 85.95],
      [20.52, 86.55],
    ],
    beforeDate: 'Pre-Monsoon Dry Pass · 12 Oct (Ref)',
    afterDate: 'Peak Flood Inundation Pass · 04 Nov (Ref)',
    beforeImage: '/src/assets/images/sentinel1_sar_before_1796099792414.jpg',
    afterImage: '/src/assets/images/sentinel1_sar_after_1796099792992.jpg',
    cloudCoverPct: 0,
    spatialResolutionM: 10,
    floodedAreaKm2: 164.2,
    baselineWaterKm2: 21.6,
    affectedCroplandPct: 41.8,
    affectedRoadKm: 72.4,
    methodologyNote:
      'Reference demonstration using Otsu adaptive thresholding on Sentinel-1 VV backscatter (<-15.5 dB) to map monsoon flood extent through dense cyclone cloud cover, aligned with NRSC Bhuvan workflows.',
  },
  {
    id: 'sat-s2-optical-cauvery',
    title: 'Cauvery–Coleroon Agricultural Delta (Tamil Nadu · Optical L2A)',
    sensor: 'Sentinel-2 Optical',
    missionDetails: 'L2A Surface Reflectance · Bands B4/B3/B2 · NDWI Water Extraction',
    locationLabel: 'Nagapattinam–Thanjavur Lower Delta, Tamil Nadu (Reference AOI)',
    coordinates: [11.12, 79.68],
    aoiBounds: [
      [10.95, 79.48],
      [11.31, 79.88],
    ],
    beforeDate: 'Pre-Northeast Monsoon Pass · 08 Oct (Ref)',
    afterDate: 'Post-Flood Clear Window · 18 Nov (Ref)',
    beforeImage: '/src/assets/images/sentinel2_optical_before_1796099791970.jpg',
    afterImage: '/src/assets/images/sentinel2_optical_after_1796099792334.jpg',
    cloudCoverPct: 9.8,
    spatialResolutionM: 10,
    floodedAreaKm2: 128.4,
    baselineWaterKm2: 17.2,
    affectedCroplandPct: 46.5,
    affectedRoadKm: 54.0,
    methodologyNote:
      'Reference demonstration comparing true-color Sentinel-2 passes and NDWI spectral water masking across irrigated paddy plains and coastal drainage canals.',
  },
];

/**
 * Reference GeoJSON Flood-Risk polygons across Indian basins.
 * Clearly labeled in the GIS Layer Selector as Reference Hazard Layers (not live emergency warnings).
 */
export const REFERENCE_FLOOD_RISK_GEOJSON: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        zoneName: 'Pulicat Lake & Buckingham Canal (TN–AP Border, Ref)',
        riskTier: 'High Susceptibility · Coastal Surge & Canal Overflow',
        elevationM: '0.4m - 2.6m ASL',
        color: '#ef4444',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [80.06, 13.38],
            [80.30, 13.38],
            [80.30, 13.76],
            [80.06, 13.76],
            [80.06, 13.38],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        zoneName: 'Chembarambakkam & Adyar Basin, Chennai (Ref)',
        riskTier: 'High Susceptibility',
        elevationM: '1.2m - 4.5m ASL',
        color: '#ef4444',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [79.96, 12.92],
            [80.28, 12.92],
            [80.29, 13.12],
            [79.96, 13.12],
            [79.96, 12.92],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        zoneName: 'Godavari & Krishna Coastal Delta, AP (Ref)',
        riskTier: 'High Susceptibility · Cyclonic Surge',
        elevationM: '1.0m - 3.9m ASL',
        color: '#ef4444',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [81.48, 16.22],
            [82.12, 16.22],
            [82.12, 16.75],
            [81.48, 16.75],
            [81.48, 16.22],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        zoneName: 'Mithi River & Kurla Lowland Basin, Mumbai (Ref)',
        riskTier: 'High Susceptibility',
        elevationM: '1.0m - 4.2m ASL',
        color: '#ef4444',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [72.83, 19.04],
            [72.90, 19.04],
            [72.91, 19.12],
            [72.84, 19.12],
            [72.83, 19.04],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        zoneName: 'Brahmaputra South Bank Floodplain, Guwahati (Ref)',
        riskTier: 'High Susceptibility',
        elevationM: '48m - 54m ASL',
        color: '#f59e0b',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [91.65, 26.13],
            [91.81, 26.13],
            [91.82, 26.21],
            [91.66, 26.21],
            [91.65, 26.13],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        zoneName: 'Mahanadi Lower Delta Surge Zone, Odisha (Ref)',
        riskTier: 'Moderate Susceptibility',
        elevationM: '2.0m - 6.5m ASL',
        color: '#f59e0b',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [85.85, 20.15],
            [86.35, 20.15],
            [86.40, 20.48],
            [85.90, 20.48],
            [85.85, 20.15],
          ],
        ],
      },
    },
  ],
};

/**
 * Simplified Reference GeoJSON Boundaries for Indian Disaster Monitoring Corridors.
 * Users can also upload or paste full official administrative GeoJSON boundaries directly in the GIS Map.
 */
export const REFERENCE_INDIA_BOUNDARY_GEOJSON: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        boundaryName: 'India Mainland Reference Envelope (Simplified)',
        type: 'National Operational Boundary (Ref)',
        primaryAuthority: 'NDMA / IMD / ISRO Bhuvan',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [68.18, 23.6],
            [70.8, 28.0],
            [74.5, 32.5],
            [76.8, 35.5],
            [79.0, 34.0],
            [81.0, 30.2],
            [88.1, 27.9],
            [92.0, 27.7],
            [97.1, 28.1],
            [94.8, 24.5],
            [92.8, 22.0],
            [89.0, 21.6],
            [86.9, 20.4],
            [83.3, 17.7],
            [80.3, 13.1],
            [79.8, 10.2],
            [77.55, 8.08],
            [76.2, 10.0],
            [74.8, 13.0],
            [72.8, 19.0],
            [70.0, 21.0],
            [68.18, 23.6],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        boundaryName: 'Bay of Bengal Coastal Monitoring Corridor (Ref)',
        type: 'Cyclone & Storm Surge Sector',
        primaryAuthority: 'IMD Cyclone Warning Division / INCOIS',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [79.5, 8.5],
            [87.5, 19.5],
            [88.8, 21.8],
            [86.5, 22.0],
            [78.8, 10.5],
            [79.5, 8.5],
          ],
        ],
      },
    },
  ],
};

/**
 * Bay of Bengal Reference Cyclone Track for GIS visualization (Simulation Only).
 */
export const REFERENCE_CYCLONE_TRACK: Array<{
  step: string;
  lat: number;
  lon: number;
  windKmh: number;
  pressureHpa: number;
  radiusKm: number;
}> = [
  { step: 'T-36h BoB Depression (Ref)', lat: 10.2, lon: 84.8, windKmh: 72, pressureHpa: 996, radiusKm: 45 },
  { step: 'T-24h Cyclonic Storm (Ref)', lat: 11.1, lon: 83.5, windKmh: 95, pressureHpa: 988, radiusKm: 55 },
  { step: 'T-12h Severe Cyclone (Ref)', lat: 12.0, lon: 82.2, windKmh: 118, pressureHpa: 978, radiusKm: 65 },
  { step: 'T+00h Near Coast (Ref)', lat: 12.7, lon: 81.1, windKmh: 132, pressureHpa: 970, radiusKm: 75 },
  { step: 'T+12h Landfall Corridor (Ref)', lat: 13.15, lon: 80.25, windKmh: 108, pressureHpa: 982, radiusKm: 85 },
  { step: 'T+24h Inland Weakening (Ref)', lat: 13.8, lon: 79.3, windKmh: 68, pressureHpa: 994, radiusKm: 95 },
];

/**
 * Sample Indian Relief Shelters (Demonstration Directory for NavIC Evacuation Routing)
 */
export const SAMPLE_SHELTERS: ShelterRecord[] = [
  {
    id: 'sh-in-01',
    name: 'Anna Nagar Civic Multipurpose Cyclone Shelter (Sample)',
    district: 'Chennai, Tamil Nadu',
    address: '2nd Avenue Relief Complex, Anna Nagar West',
    latitude: 13.085,
    longitude: 80.2101,
    capacity: 900,
    currentOccupancy: 140,
    status: 'Standby',
    facilities: ['DG Backup Power', 'RO Drinking Water', 'Primary Medical Aid', 'Accessible Ramp'],
    contactPhone: '1077 / 044-25619206',
  },
  {
    id: 'sh-in-02',
    name: 'Guindy Elevated Relief & Command Hub (Sample)',
    district: 'Chennai, Tamil Nadu',
    address: 'Sardar Patel Road High-Ground Block, Guindy',
    latitude: 13.0067,
    longitude: 80.2206,
    capacity: 650,
    currentOccupancy: 60,
    status: 'Standby',
    facilities: ['Elevated Plinth (+11m)', 'VHF Comms Relay', 'Community Kitchen'],
    contactPhone: '1077 / 044-25619208',
  },
  {
    id: 'sh-in-03',
    name: 'Bandra-Kurla Transit Relief Center (Sample)',
    district: 'Mumbai, Maharashtra',
    address: 'G-Block Civic Ground, Bandra East',
    latitude: 19.0652,
    longitude: 72.8648,
    capacity: 1200,
    currentOccupancy: 95,
    status: 'Open (Drill)',
    facilities: ['Flood-Pumped Basement', 'Medical Triage', 'Women & Child Safe Bay'],
    contactPhone: '1916 / 1077',
  },
  {
    id: 'sh-in-04',
    name: 'Dispur Highland Relief Auditorium (Sample)',
    district: 'Guwahati, Assam',
    address: 'GS Road Elevated Campus, Dispur',
    latitude: 26.1408,
    longitude: 91.7905,
    capacity: 800,
    currentOccupancy: 110,
    status: 'Open (Support)',
    facilities: ['Boat Staging Point', 'Potable Water Tanks', 'Solar Microgrid'],
    contactPhone: '1070 / 1077',
  },
  {
    id: 'sh-in-05',
    name: 'OSDMA Unit-9 Multipurpose Shelter (Sample)',
    district: 'Bhubaneswar, Odisha',
    address: 'Janpath Civic Safety Complex, Unit-9',
    latitude: 20.2869,
    longitude: 85.8371,
    capacity: 1050,
    currentOccupancy: 50,
    status: 'Standby',
    facilities: ['Cyclone-Rated Roof', 'Ham Radio Station', 'First Aid'],
    contactPhone: '1070 / 0674-2534177',
  },
  {
    id: 'sh-in-06',
    name: 'Ernakulam Elevated School Relief Camp (Sample)',
    district: 'Kochi, Kerala',
    address: 'MG Road Higher Ground Campus, Ernakulam',
    latitude: 9.972,
    longitude: 76.2865,
    capacity: 700,
    currentOccupancy: 35,
    status: 'Standby',
    facilities: ['Sanitation Wing', 'Backup Inverter', 'Medical Kits'],
    contactPhone: '1077 / 0484-2423513',
  },
];

export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'ec-in-1',
    agency: 'National Emergency Response (ERSS)',
    service: 'Unified Police, Fire & Disaster Dispatch',
    phone: '112',
    region: 'All India',
    availability: '24/7 Toll-Free',
  },
  {
    id: 'ec-in-2',
    agency: 'NDMA Disaster Management Helpline',
    service: 'National Disaster Guidance & Relief',
    phone: '1078',
    region: 'All India',
    availability: '24/7 Helpline',
  },
  {
    id: 'ec-in-3',
    agency: 'State / District Emergency Ops (SEOC / DEOC)',
    service: 'State & District Flood / Cyclone Control Rooms',
    phone: '1070 / 1077',
    region: 'All States & UTs',
    availability: '24/7 Control Room',
  },
  {
    id: 'ec-in-4',
    agency: 'NDRF Control Room (New Delhi)',
    service: 'National Disaster Response Force Operations',
    phone: '011-24363260',
    region: 'National HQ',
    availability: '24/7 Operations',
  },
  {
    id: 'ec-in-5',
    agency: 'Emergency Medical & Ambulance Service',
    service: 'Trauma & Evacuation Ambulance',
    phone: '108',
    region: 'All India',
    availability: '24/7 Dispatch',
  },
];

export const PREPAREDNESS_CHECKLISTS: Record<
  'Monsoon Flood' | 'Cyclone' | 'Landslide & Seismic' | 'Heatwave & Fire',
  string[]
> = {
  'Monsoon Flood': [
    'Store clean drinking water (at least 4 litres per person per day) and chlorine/ORS packets for 72 hours.',
    'Keep Aadhaar, land deeds, medical prescriptions, and emergency cash in waterproof sealed pouches.',
    'Switch off main MCB electrical breakers if water enters ground-floor rooms or submerges wall sockets.',
    'Avoid walking through flooded streets with open storm drains, manholes, or fallen live power lines.',
    'Track Central Water Commission (CWC) river danger levels and move early to elevated DEOC relief shelters.',
  ],
  Cyclone: [
    'Monitor IMD Cyclone Bulletins and NDMA SACHET alerts; disregard unverified social media rumours.',
    'Secure tin roofing, loose hoardings, and exterior water tanks before sustained winds exceed 60 km/h.',
    'Keep mobile power banks charged and store a battery/FM radio for All India Radio emergency broadcasts.',
    'Never step outdoors during the calm "eye" of a cyclone—destructive winds reverse immediately afterward.',
  ],
  'Landslide & Seismic': [
    'During shaking, perform Drop, Cover, and Hold On away from masonry walls, glass, and overhead tanks.',
    'In Himalayan or Western Ghats slopes, watch for muddy spring water, leaning trees, or fresh road cracks during heavy rain.',
    'Keep sturdy closed-toe footwear, torchlight, and whistle beside beds for nighttime evacuations.',
    'If coastal shaking exceeds 20 seconds, move inland/uphill immediately and check INCOIS tsunami bulletins.',
  ],
  'Heatwave & Fire': [
    'Follow IMD Heatwave Colour Codes (Yellow/Orange/Red); avoid peak sun exposure between 12:00 and 15:30 IST.',
    'Carry ORS / salted buttermilk and wear breathable cotton clothing to prevent heat stroke.',
    'Keep dry crop residue and pine needles cleared around rural structures during peak summer forest-fire windows.',
    'Verify local N95 respirator and water-reserve readiness during dry-season smoke events.',
  ],
};

/**
 * India Multi-Hazard Reference Trends (2019–2024 Reference Model — Explicitly Labeled Simulated/Historical)
 */
export const HISTORICAL_DISASTER_TRENDS = [
  { year: '2019', floods: 42, cyclones: 8, landslides: 19, heatwaves: 14, affectedMillions: 24.5 },
  { year: '2020', floods: 48, cyclones: 5, landslides: 22, heatwaves: 11, affectedMillions: 21.8 },
  { year: '2021', floods: 53, cyclones: 6, landslides: 27, heatwaves: 13, affectedMillions: 26.2 },
  { year: '2022', floods: 46, cyclones: 3, landslides: 25, heatwaves: 19, affectedMillions: 19.4 },
  { year: '2023', floods: 51, cyclones: 6, landslides: 31, heatwaves: 21, affectedMillions: 23.7 },
  { year: '2024', floods: 56, cyclones: 4, landslides: 34, heatwaves: 24, affectedMillions: 27.1 },
];

export const REGIONAL_RISK_MATRIX = [
  {
    region: 'Eastern Coast (Odisha · AP · TN)',
    floodIndex: 82,
    cycloneIndex: 94,
    landslideIndex: 16,
    seismicIndex: 38,
  },
  {
    region: 'Brahmaputra & Ganga Plains',
    floodIndex: 95,
    cycloneIndex: 28,
    landslideIndex: 42,
    seismicIndex: 86,
  },
  {
    region: 'Western Coast & Sahyadri Ghats',
    floodIndex: 84,
    cycloneIndex: 64,
    landslideIndex: 81,
    seismicIndex: 49,
  },
  {
    region: 'Himalayan Belt (Zone IV/V)',
    floodIndex: 68,
    cycloneIndex: 8,
    landslideIndex: 96,
    seismicIndex: 95,
  },
  {
    region: 'Deccan & Central Plateau',
    floodIndex: 41,
    cycloneIndex: 14,
    landslideIndex: 18,
    seismicIndex: 34,
  },
];
