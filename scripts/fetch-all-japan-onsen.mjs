import fs from 'node:fs';
import path from 'node:path';

/**
 * All-Japan Onsen & Public Bath Harvester (OpenStreetMap Overpass API)
 * Splits Japan into 12 clean regions to politely fetch EVERY mapped:
 * - amenity=public_bath (日帰り温泉、スーパー銭湯、共同浴場、銭湯)
 * - bath:type=onsen / hot_spring / sento / foot_bath
 * - amenity=foot_bath (足湯)
 * - natural=hot_spring (源泉・野湯・秘湯)
 * - tourism=hotel|guest_house with onsen=yes or bath:type=onsen
 */

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const REGIONS = [
  { id: 'hokkaido', name: '北海道', bbox: [41.3, 139.3, 45.6, 146.0] },
  { id: 'tohoku_n', name: '東北北（青森・岩手・秋田）', bbox: [38.9, 139.5, 41.6, 142.2] },
  { id: 'tohoku_s', name: '東北南（宮城・山形・福島）', bbox: [36.8, 139.1, 38.9, 141.7] },
  { id: 'kanto_n', name: '北關東（群馬・栃木・茨城・埼玉）', bbox: [35.8, 138.4, 37.2, 141.0] },
  { id: 'kanto_s', name: '南關東（東京・神奈川・千葉）', bbox: [34.8, 138.9, 35.8, 141.0] },
  { id: 'hokuriku', name: '甲信越・北陸', bbox: [35.4, 135.4, 38.6, 139.5] },
  { id: 'tokai', name: '東海（靜岡・岐阜・愛知・三重）', bbox: [33.7, 135.8, 36.5, 139.2] },
  { id: 'kansai', name: '近畿', bbox: [33.4, 134.2, 35.8, 136.6] },
  { id: 'chugoku', name: '中國', bbox: [33.7, 130.7, 36.4, 134.5] },
  { id: 'shikoku', name: '四國', bbox: [32.6, 132.0, 34.6, 134.8] },
  { id: 'kyushu_n', name: '北九州（福岡・佐賀・長崎・大分・熊本）', bbox: [32.1, 128.5, 34.7, 132.1] },
  { id: 'kyushu_s_okinawa', name: '南九州・沖繩', bbox: [24.0, 122.8, 32.1, 132.0] },
];

const RAW_DIR = path.resolve('scripts/raw-osm');
fs.mkdirSync(RAW_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function queryRegion(region) {
  const cacheFile = path.join(RAW_DIR, `${region.id}.json`);
  if (fs.existsSync(cacheFile)) {
    const existing = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (Array.isArray(existing.elements) && existing.elements.length > 0) {
      console.log(`[CACHE] ${region.name}: ${existing.elements.length} elements`);
      return existing.elements;
    }
  }

  const bbox = region.bbox.join(',');
  const query = `
[out:json][timeout:60];
(
  node["amenity"="public_bath"](${bbox});
  way["amenity"="public_bath"](${bbox});
  relation["amenity"="public_bath"](${bbox});
  node["bath:type"~"onsen|hot_spring|sento|foot_bath"](${bbox});
  way["bath:type"~"onsen|hot_spring|sento|foot_bath"](${bbox});
  node["amenity"="foot_bath"](${bbox});
  way["amenity"="foot_bath"](${bbox});
  node["natural"="hot_spring"](${bbox});
  way["natural"="hot_spring"](${bbox});
  node["onsen"="yes"](${bbox});
  way["onsen"="yes"](${bbox});
);
out center tags;
`.trim();

  for (let attempt = 0; attempt < 6; attempt++) {
    const endpoint = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      console.log(`[FETCH] ${region.name} via ${new URL(endpoint).hostname} (try ${attempt + 1})...`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 70000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'YuchoJapanOnsenMap/2.0 (Educational/Travel Map Dataset Builder)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.warn(`  HTTP ${res.status} on ${region.id}: ${text.slice(0, 120)}`);
        await sleep(3000 + attempt * 2000);
        continue;
      }

      const data = await res.json();
      const elements = data.elements || [];
      fs.writeFileSync(cacheFile, JSON.stringify({ region: region.id, fetchedAt: new Date().toISOString(), elements }));
      console.log(`  OK: ${region.name} -> ${elements.length} elements`);
      await sleep(1800);
      return elements;
    } catch (err) {
      console.warn(`  Error on ${region.id}: ${err.message}`);
      await sleep(3000 + attempt * 2000);
    }
  }
  throw new Error(`Failed to fetch region ${region.id} after retries`);
}

async function main() {
  let total = 0;
  for (const region of REGIONS) {
    const els = await queryRegion(region);
    total += els.length;
  }
  console.log(`\nALL REGIONS HARVESTED! Raw elements across 12 regions: ${total}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
