import type { OnsenCategory, OnsenSpot, SpringQuality } from '../types/onsen';
import { PREFECTURES, haversineKm } from '../data/japanMeta';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const bboxCache = new Map<string, OnsenSpot[]>();

function nearestPrefecture(lat: number, lng: number): string {
  let best = PREFECTURES[0];
  let bestDist = Infinity;
  for (const pref of PREFECTURES) {
    const d = haversineKm(lat, lng, pref.lat, pref.lng);
    if (d < bestDist) {
      bestDist = d;
      best = pref;
    }
  }
  return best.nameJa;
}

function classifyOsmElement(tags: Record<string, string>): {
  category: OnsenCategory;
  dayTripAvailable: boolean;
} {
  const name = (tags['name'] || tags['name:ja'] || '').toLowerCase();
  const bathType = (tags['bath:type'] || '').toLowerCase();
  const amenity = (tags['amenity'] || '').toLowerCase();
  const natural = (tags['natural'] || '').toLowerCase();
  const tourism = (tags['tourism'] || '').toLowerCase();

  if (
    bathType.includes('foot_bath') ||
    amenity === 'foot_bath' ||
    name.includes('足湯') ||
    name.includes('手湯') ||
    name.includes('あしゆ')
  ) {
    return { category: 'ashiyu', dayTripAvailable: true };
  }

  if (
    bathType.includes('sento') ||
    name.includes('銭湯') ||
    name.includes('湯処') === false && /湯$|浴場$/.test(name) && tags['bath:type'] === 'sento'
  ) {
    return { category: 'sento', dayTripAvailable: true };
  }

  if (
    name.includes('共同浴場') ||
    name.includes('外湯') ||
    name.includes('総湯') ||
    name.includes('公衆浴場') ||
    name.includes('町営') ||
    name.includes('村営') ||
    name.includes('区営')
  ) {
    return { category: 'public_bath', dayTripAvailable: true };
  }

  if (
    natural === 'hot_spring' &&
    amenity !== 'public_bath' &&
    !tourism
  ) {
    if (name.includes('野湯') || name.includes('露天') || name.includes('河原')) {
      return { category: 'noten', dayTripAvailable: true };
    }
    return { category: 'noten', dayTripAvailable: true };
  }

  if (
    tourism === 'hotel' ||
    tourism === 'guest_house' ||
    name.includes('旅館') ||
    name.includes('ホテル') ||
    name.includes('荘')
  ) {
    // Check if explicitly tagged as public bath or day trip
    if (amenity === 'public_bath' || name.includes('日帰り') || name.includes('立寄')) {
      return { category: 'ryokan_day', dayTripAvailable: true };
    }
    return { category: 'ryokan_day', dayTripAvailable: true };
  }

  if (
    name.includes('日帰り') ||
    name.includes('センター') ||
    name.includes('スパ') ||
    name.includes('健康ランド') ||
    name.includes('の湯') ||
    name.includes('温泉館')
  ) {
    return { category: 'day_onsen', dayTripAvailable: true };
  }

  return { category: 'day_onsen', dayTripAvailable: true };
}

function inferSpringQuality(tags: Record<string, string>): SpringQuality {
  const combined = `${tags['water_characteristic'] || ''} ${tags['description'] || ''} ${tags['note'] || ''}`.toLowerCase();
  if (combined.includes('sulfur') || combined.includes('硫黄')) return 'sulfur';
  if (combined.includes('acid') || combined.includes('酸性')) return 'acidic';
  if (combined.includes('iron') || combined.includes('含鉄') || combined.includes('金泉')) return 'iron';
  if (combined.includes('chloride') || combined.includes('塩化物')) return 'chloride';
  if (combined.includes('bicarbonate') || combined.includes('炭酸水素')) return 'bicarbonate';
  if (combined.includes('sulfate') || combined.includes('硫酸塩')) return 'sulfate';
  if (combined.includes('carbon') || combined.includes('二酸化炭素') || combined.includes('炭酸泉')) return 'carbon_dioxide';
  if (combined.includes('radon') || combined.includes('放射能')) return 'radioactive';
  if (combined.includes('iodine') || combined.includes('よう素')) return 'iodine';
  return 'unknown';
}

function parseFee(tags: Record<string, string>, category: OnsenCategory): number | null {
  if (tags['fee'] === 'no' || category === 'ashiyu') return 0;
  const charge = tags['charge'] || tags['fee:amount'] || '';
  const match = charge.match(/(\d{2,5})/);
  if (match) return parseInt(match[1], 10);
  return null;
}

export async function fetchOsmOnsenInBounds(bounds: {
  south: number;
  west: number;
  north: number;
  east: number;
}): Promise<OnsenSpot[]> {
  // Clamp bbox to avoid giant Overpass timeouts
  const latSpan = bounds.north - bounds.south;
  const lngSpan = bounds.east - bounds.west;
  if (latSpan > 2.2 || lngSpan > 2.6) {
    throw new Error('ZOOM_TOO_WIDE');
  }

  const key = `${bounds.south.toFixed(2)},${bounds.west.toFixed(2)},${bounds.north.toFixed(2)},${bounds.east.toFixed(2)}`;
  const cached = bboxCache.get(key);
  if (cached) return cached;

  const bbox = `${bounds.south.toFixed(4)},${bounds.west.toFixed(4)},${bounds.north.toFixed(4)},${bounds.east.toFixed(4)}`;
  const query = `
[out:json][timeout:18];
(
  node["amenity"="public_bath"](${bbox});
  way["amenity"="public_bath"](${bbox});
  node["bath:type"~"onsen|hot_spring|sento|foot_bath"](${bbox});
  way["bath:type"~"onsen|hot_spring|sento|foot_bath"](${bbox});
  node["natural"="hot_spring"](${bbox});
);
out center 220;
`.trim();

  let data: { elements?: OverpassElement[] } | null = null;
  let lastError: unknown = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 16000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!data) {
    throw lastError ?? new Error('無法連接 OpenStreetMap Overpass 伺服器');
  }

  const elements = data.elements ?? [];
  const results: OnsenSpot[] = [];
  const seenNames = new Set<string>();

  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const tags = el.tags ?? {};
    const nameJa = tags['name'] || tags['name:ja'] || tags['official_name'];
    if (!lat || !lng || !nameJa) continue;

    // Deduplicate identical names within same fetch
    const dedupeKey = `${nameJa}_${lat.toFixed(3)}_${lng.toFixed(3)}`;
    if (seenNames.has(dedupeKey)) continue;
    seenNames.add(dedupeKey);

    const { category, dayTripAvailable } = classifyOsmElement(tags);
    const nameZh = tags['name:zh-Hant'] || tags['name:zh'] || nameJa;
    const prefecture =
      tags['addr:province'] ||
      tags['addr:prefecture'] ||
      nearestPrefecture(lat, lng);
    const area =
      tags['addr:city'] ||
      tags['addr:town'] ||
      tags['addr:village'] ||
      tags['addr:suburb'] ||
      prefecture;

    const adultFee = parseFee(tags, category);
    const tempVal = tags['temperature'] ? parseFloat(tags['temperature']) : undefined;
    const rotenburo =
      tags['bath:open_air'] === 'yes' ||
      nameJa.includes('露天') ||
      category === 'noten' ||
      category === 'ashiyu';
    const sauna = tags['sauna'] === 'yes';

    results.push({
      id: `osm-${el.type}-${el.id}`,
      osmId: `${el.type}/${el.id}`,
      nameJa,
      nameZh,
      prefecture,
      area,
      address: [tags['addr:province'], tags['addr:city'], tags['addr:suburb'], tags['addr:housenumber']]
        .filter(Boolean)
        .join('') || undefined,
      lat,
      lng,
      category,
      dayTripAvailable,
      adultFee,
      feeNote: tags['fee'] === 'no' ? 'OSM 標記免費' : tags['charge'] || undefined,
      springQuality: inferSpringQuality(tags),
      temperature: Number.isFinite(tempVal) ? tempVal : undefined,
      gensenKakenagashi: false,
      rotenburo,
      sauna,
      soapProvided: null,
      towelPolicy: 'unknown',
      tattooPolicy: 'unknown',
      dayTripHours: tags['opening_hours'] || undefined,
      website: tags['website'] || tags['contact:website'] || undefined,
      summary:
        tags['description'] ||
        `由 OpenStreetMap 開放圖資即時載入的日本溫泉／浴場設施。歡迎實際造訪的旅人點擊「補充溫泉資料」，協助填寫入浴料、泉質、備品與日歸時段！`,
      source: 'osm',
    });
  }

  bboxCache.set(key, results);
  return results;
}
