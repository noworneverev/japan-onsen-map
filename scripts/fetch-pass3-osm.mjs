import fs from 'node:fs';
import path from 'node:path';

/**
 * Pass 3 Fast Indexed Harvester:
 * Captures Japan bathhouses & onsen mapped under:
 * - leisure=sauna / amenity=sauna (super sento & onsen saunas)
 * - tourism=ryokan (Japanese inns)
 * - tourism=attraction / leisure=park with 温泉|足湯|共同浴場|露天|野湯 in name
 * - amenity=public_bath with bath:type=thermal / bath:open_air=yes
 */
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const REGIONS = [
  { id: 'p3_north', name: '北海道・東北', bbox: [36.8, 139.1, 45.6, 146.0] },
  { id: 'p3_east', name: '關東・甲信越・北陸', bbox: [34.8, 135.4, 38.6, 141.0] },
  { id: 'p3_west', name: '東海・近畿', bbox: [33.4, 134.2, 36.5, 139.2] },
  { id: 'p3_south', name: '中國・四國・九州・沖繩', bbox: [24.0, 122.8, 36.4, 134.8] },
];

const RAW_DIR = path.resolve('scripts/raw-osm');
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
[out:json][timeout:50];
(
  node["leisure"="sauna"](${bbox});
  way["leisure"="sauna"](${bbox});
  node["amenity"="sauna"](${bbox});
  way["amenity"="sauna"](${bbox});
  node["tourism"="ryokan"](${bbox});
  way["tourism"="ryokan"](${bbox});
  node["tourism"="attraction"]["name"~"足湯|共同浴場|外湯|野湯|露天風呂|秘湯|公衆浴場|温泉"](${bbox});
  way["tourism"="attraction"]["name"~"足湯|共同浴場|外湯|野湯|露天風呂|秘湯|公衆浴場|温泉"](${bbox});
  node["amenity"="spa"](${bbox});
  way["amenity"="spa"](${bbox});
);
out center tags;
`.trim();

  for (let attempt = 0; attempt < 5; attempt++) {
    const endpoint = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      console.log(`[P3] ${region.name} via ${new URL(endpoint).hostname} (try ${attempt + 1})...`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 55000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'YuchoJapanOnsenMap/2.0' },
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
      await sleep(1800);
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
  console.log(`\nPASS 3 TOTAL: ${total}`);
}

main();
