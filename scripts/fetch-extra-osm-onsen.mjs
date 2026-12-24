import fs from 'node:fs';
import path from 'node:path';

/**
 * Fast Indexed Pass 2 Harvester:
 * Uses indexed OSM primary keys only (leisure=spa, tourism=hotel/guest_house + name~温泉/の湯, amenity=bathhouse)
 * so Overpass returns in seconds without scanning full planet names.
 */
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const REGIONS = [
  { id: 'p2_hokkaido', name: '北海道', bbox: [41.3, 139.3, 45.6, 146.0] },
  { id: 'p2_tohoku', name: '東北全區', bbox: [36.8, 139.1, 41.6, 142.2] },
  { id: 'p2_kanto', name: '關東全區', bbox: [34.8, 138.4, 37.2, 141.0] },
  { id: 'p2_chubu', name: '甲信越・北陸・東海', bbox: [33.7, 135.4, 38.6, 139.5] },
  { id: 'p2_kansai', name: '近畿全區', bbox: [33.4, 134.2, 35.8, 136.6] },
  { id: 'p2_chugoku_shikoku', name: '中國・四國', bbox: [32.6, 130.7, 36.4, 134.8] },
  { id: 'p2_kyushu_okinawa', name: '九州・沖繩', bbox: [24.0, 122.8, 34.7, 132.1] },
];

const RAW_DIR = path.resolve('scripts/raw-osm');
fs.mkdirSync(RAW_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function queryRegion(region) {
  const cacheFile = path.join(RAW_DIR, `${region.id}.json`);
  if (fs.existsSync(cacheFile)) {
    const existing = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (Array.isArray(existing.elements) && existing.elements.length > 0) {
      console.log(`[CACHE] ${region.name}: ${existing.elements.length}`);
      return existing.elements;
    }
  }

  const bbox = region.bbox.join(',');
  const query = `
[out:json][timeout:45];
(
  node["leisure"="spa"](${bbox});
  way["leisure"="spa"](${bbox});
  node["amenity"="bathhouse"](${bbox});
  way["amenity"="bathhouse"](${bbox});
  node["tourism"~"hotel|guest_house|resort"]["name"~"温泉|の湯|湯宿|湯元"](${bbox});
  way["tourism"~"hotel|guest_house|resort"]["name"~"温泉|の湯|湯宿|湯元"](${bbox});
);
out center tags;
`.trim();

  for (let attempt = 0; attempt < 5; attempt++) {
    const endpoint = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      console.log(`[P2] ${region.name} via ${new URL(endpoint).hostname} (try ${attempt + 1})...`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 50000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'YuchoJapanOnsenMap/2.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`  HTTP ${res.status}`);
        await sleep(2500 + attempt * 1500);
        continue;
      }
      const data = await res.json();
      const elements = data.elements || [];
      fs.writeFileSync(cacheFile, JSON.stringify({ region: region.id, elements }));
      console.log(`  OK: ${region.name} -> ${elements.length}`);
      await sleep(1600);
      return elements;
    } catch (err) {
      console.warn(`  Err: ${err.message}`);
      await sleep(2500 + attempt * 1500);
    }
  }
  return [];
}

async function main() {
  let total = 0;
  for (const r of REGIONS) {
    total += (await queryRegion(r)).length;
  }
  console.log(`\nPASS 2 TOTAL: ${total}`);
}

main();
