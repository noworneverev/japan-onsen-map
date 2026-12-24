import fs from 'node:fs';
import path from 'node:path';

/**
 * Fetches Japan's Michi-no-Eki (道の駅 / Roadside Stations) from OpenStreetMap Overpass
 * and cross-references against public/data/japan-onsen.json to flag stations that have
 * an attached day-use onsen or footbath — inspired by yuru-to.net!
 */

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const OUT_FILE = path.resolve('public/data/japan-michinoeki.json');
const ONSEN_FILE = path.resolve('public/data/japan-onsen.json');

function haversineM(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchMichiNoEki() {
  const query = `
[out:json][timeout:60];
(
  node["highway"="services"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  way["highway"="services"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  node["highway"="rest_area"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  way["highway"="rest_area"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  node["amenity"="marketplace"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  way["amenity"="marketplace"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
  node["tourism"="information"]["name"~"道の駅"](24.0,122.8,45.6,146.0);
);
out center tags;
`.trim();

  for (let i = 0; i < ENDPOINTS.length * 2; i++) {
    const ep = ENDPOINTS[i % ENDPOINTS.length];
    try {
      console.log(`[FETCH] Michi-no-Eki via ${new URL(ep).hostname}...`);
      const res = await fetch(ep, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'YuchoJapanOnsenMap/2.1',
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) {
        console.warn(`  HTTP ${res.status}`);
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }
      const data = await res.json();
      return data.elements || [];
    } catch (e) {
      console.warn(`  Err: ${e.message}`);
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
  throw new Error('Failed to fetch Michi-no-Eki');
}

async function main() {
  const elements = await fetchMichiNoEki();
  console.log(`Raw Michi-no-Eki elements: ${elements.length}`);

  // Load our compiled onsen dataset to detect nearby onsen / footbath at each Michi-no-Eki
  const onsenJson = JSON.parse(fs.readFileSync(ONSEN_FILE, 'utf8'));
  const onsenGrid = new Map();
  for (const row of onsenJson.spots) {
    const lat = row[5];
    const lng = row[6];
    const cat = onsenJson.cats[row[7]];
    const gx = Math.floor(lng / 0.02);
    const gy = Math.floor(lat / 0.02);
    const k = `${gx},${gy}`;
    if (!onsenGrid.has(k)) onsenGrid.set(k, []);
    onsenGrid.get(k).push({ lat, lng, cat });
  }

  const dedup = [];
  const seenGrid = new Map();

  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const tags = el.tags || {};
    const name = (tags.name || '').trim();
    if (!lat || !lng || !name || !name.includes('道の駅')) continue;
    if (/駐車場|トイレ|バス停|売店|レストラン|案内所|EV|充電/.test(name)) continue;

    const gx = Math.floor(lng / 0.015);
    const gy = Math.floor(lat / 0.015);
    let dup = false;
    for (let dx = -1; dx <= 1 && !dup; dx++) {
      for (let dy = -1; dy <= 1 && !dup; dy++) {
        const b = seenGrid.get(`${gx + dx},${gy + dy}`);
        if (!b) continue;
        for (const ex of b) {
          if (haversineM(lat, lng, ex.lat, ex.lng) < 400) {
            dup = true;
            break;
          }
        }
      }
    }
    if (dup) continue;

    // Cross-match with onsen / footbath within 450m
    let hasOnsen = 0;
    let hasFootbath = 0;
    const ogx = Math.floor(lng / 0.02);
    const ogy = Math.floor(lat / 0.02);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ob = onsenGrid.get(`${ogx + dx},${ogy + dy}`);
        if (!ob) continue;
        for (const o of ob) {
          if (haversineM(lat, lng, o.lat, o.lng) <= 450) {
            if (o.cat === 'ashiyu') hasFootbath = 1;
            else if (o.cat !== 'ryokan_stay') hasOnsen = 1;
          }
        }
      }
    }

    // Compact tuple: [name, lat, lng, bathFlag(0=none, 1=footbath, 2=onsen, 3=both), website]
    const bathFlag = (hasFootbath ? 1 : 0) | (hasOnsen ? 2 : 0);
    const rec = {
      name,
      lat: Math.round(lat * 10000) / 10000,
      lng: Math.round(lng * 10000) / 10000,
      bathFlag,
      website: (tags.website || tags['contact:website'] || '').slice(0, 120),
    };
    const k = `${gx},${gy}`;
    if (!seenGrid.has(k)) seenGrid.set(k, []);
    seenGrid.get(k).push(rec);
    dedup.push(rec);
  }

  const tuples = dedup.map((r) => [r.name, r.lat, r.lng, r.bathFlag, r.website]);
  const withOnsen = dedup.filter((r) => (r.bathFlag & 2) !== 0).length;
  const withFoot = dedup.filter((r) => (r.bathFlag & 1) !== 0).length;

  fs.writeFileSync(OUT_FILE, JSON.stringify({ v: 1, count: tuples.length, stations: tuples }));
  console.log(
    `Saved ${tuples.length} Michi-no-Eki (with Onsen: ${withOnsen}, with Footbath: ${withFoot}) -> ${OUT_FILE} (${(
      fs.statSync(OUT_FILE).size / 1024
    ).toFixed(1)} KB)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
