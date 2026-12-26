import fs from 'node:fs';
import path from 'node:path';

/**
 * Compiles ALL harvested OpenStreetMap (Pass 1 + Pass 2) + Wikidata Japan Onsen
 * + exact 47-prefecture polygon point-in-polygon classification into
 * public/data/japan-onsen.json (compact columnar format for instant load & offline PWA).
 */

const RAW_DIR = path.resolve('scripts/raw-osm');
const OUT_FILE = path.resolve('public/data/japan-onsen.json');

const PREF_LIST = [
  '北海道',
  '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県',
  '岐阜県', '静岡県', '愛知県', '三重県',
  '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
  '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県',
  '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];
const PREF_IDX = Object.fromEntries(PREF_LIST.map((p, i) => [p, i]));

const CAT_LIST = [
  'day_onsen',
  'public_bath',
  'sento',
  'ryokan_day',
  'ashiyu',
  'noten',
  'ryokan_stay',
];
const CAT_IDX = Object.fromEntries(CAT_LIST.map((c, i) => [c, i]));

const SPRING_LIST = [
  'simple',
  'chloride',
  'bicarbonate',
  'sulfate',
  'carbon_dioxide',
  'iron',
  'acidic',
  'iodine',
  'sulfur',
  'radioactive',
  'unknown',
];
const SPRING_IDX = Object.fromEntries(SPRING_LIST.map((s, i) => [s, i]));

// ---------- Exact Point-in-Polygon over Japan 47 Prefectures ----------
function buildPrefPolygons() {
  const geo = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'japan-prefectures.geojson'), 'utf8'));
  const items = [];
  for (const feat of geo.features) {
    const nameJa = feat.properties.nam_ja;
    const prefIdx = PREF_IDX[nameJa];
    if (prefIdx === undefined) continue;

    const geom = feat.geometry;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    const compiledPolys = [];
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;

    for (const poly of polys) {
      const outer = poly[0];
      let pMinLng = Infinity, pMaxLng = -Infinity, pMinLat = Infinity, pMaxLat = -Infinity;
      for (const [x, y] of outer) {
        if (x < pMinLng) pMinLng = x;
        if (x > pMaxLng) pMaxLng = x;
        if (y < pMinLat) pMinLat = y;
        if (y > pMaxLat) pMaxLat = y;
      }
      if (pMinLng < minLng) minLng = pMinLng;
      if (pMaxLng > maxLng) maxLng = pMaxLng;
      if (pMinLat < minLat) minLat = pMinLat;
      if (pMaxLat > maxLat) maxLat = pMaxLat;
      compiledPolys.push({ rings: poly, bbox: [pMinLng, pMinLat, pMaxLng, pMaxLat] });
    }
    items.push({ prefIdx, nameJa, bbox: [minLng, minLat, maxLng, maxLat], polys: compiledPolys });
  }
  return items;
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function findPrefectureIdx(lat, lng, prefPolys) {
  for (const item of prefPolys) {
    const [minX, minY, maxX, maxY] = item.bbox;
    if (lng < minX || lng > maxX || lat < minY || lat > maxY) continue;
    for (const poly of item.polys) {
      const [px1, py1, px2, py2] = poly.bbox;
      if (lng < px1 || lng > px2 || lat < py1 || lat > py2) continue;
      if (pointInRing(lng, lat, poly.rings[0])) {
        let inHole = false;
        for (let h = 1; h < poly.rings.length; h++) {
          if (pointInRing(lng, lat, poly.rings[h])) {
            inHole = true;
            break;
          }
        }
        if (!inHole) return item.prefIdx;
      }
    }
  }
  // Coastal buffer: some seaside onsen (like Furofushi, Sakinoyu) sit 50-300m past simplified shoreline
  for (const item of prefPolys) {
    const [minX, minY, maxX, maxY] = item.bbox;
    if (lng < minX - 0.04 || lng > maxX + 0.04 || lat < minY - 0.04 || lat > maxY + 0.04) continue;
    for (const poly of item.polys) {
      const [px1, py1, px2, py2] = poly.bbox;
      if (lng < px1 - 0.03 || lng > px2 + 0.03 || lat < py1 - 0.03 || lat > py2 + 0.03) continue;
      for (const [rx, ry] of poly.rings[0]) {
        if (Math.abs(rx - lng) < 0.035 && Math.abs(ry - lat) < 0.035) {
          return item.prefIdx;
        }
      }
    }
  }
  return -1;
}

// ---------- Normalization & Classification ----------
const NOISE_SPA_RE =
  /エステ|ネイル|まつげ|マツエク|脱毛|整体|マッサージ|接骨|整骨|鍼灸|カイロ|リラク|ヨガ|フィットネス|ジム|美容室|理容|ヘア|ヘッドスパ|犬|ペット|トリミング|洗車|カーウォッシュ|コインランドリー|beauty|salon|nail|massage|clinic|pet|gym/i;

const CLOSED_RE = /廃業|閉店|閉館|閉鎖|跡地|解体済|営業終了|休止中|休業中/;

function cleanUrl(raw) {
  const first = (raw || '').trim().split(/[\s,;]+/)[0] || '';
  if (!first) return '';
  if (/^https?:\/\/[^\s]+$/i.test(first)) return first.slice(0, 140);
  if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\/[^\s]*)?$/i.test(first)) return `https://${first}`.slice(0, 140);
  return '';
}

function cleanDisplayName(raw) {
  return raw
    .replace(/\s*[;；]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isNoiseElement(tags, name) {
  if (tags.disused || tags['disused:amenity'] || tags.abandoned || CLOSED_RE.test(name)) return true;
  if (tags.shop || tags.office || tags.healthcare || tags.amenity === 'veterinary') return true;
  if (tags.leisure === 'spa' && !tags.amenity && !tags['bath:type'] && !tags.onsen) {
    if (NOISE_SPA_RE.test(name)) return true;
    if (!/温泉|湯|浴|風呂|スパ|銭湯|サウナ|onsen|spa|bath|sento|yu/i.test(name)) return true;
  }
  if (tags.tourism === 'attraction' && !tags.amenity && !tags['bath:type'] && !tags.natural) {
    if (!/足湯|手湯|共同浴場|外湯|総湯|野湯|露天風呂|秘湯|公衆浴場|の湯|乃湯|温泉館|湯屋|砂湯|むし湯|蒸し湯/.test(name)) {
      return true;
    }
  }
  if (/駐車場|バス停|駅$|案内所|交番|神社|寺$|郵便局|コンビニ|セブン|ローソン|ファミリーマート|美術館|資料館|記念館|公園$|橋$|トンネル|インター|パーキング|源泉塔|配湯|貯湯|ポンプ/.test(name)) {
    if (tags.amenity !== 'public_bath' && tags.amenity !== 'foot_bath' && !tags['bath:type']) {
      return true;
    }
  }
  return false;
}

const URBAN_SENTO_PREFS = new Set([
  '東京都', '神奈川県', '埼玉県', '千葉県', '大阪府', '京都府', '兵庫県', '愛知県', '北海道', '福岡県',
]);

function classifyOsm(tags, name, prefName) {
  const bathType = (tags['bath:type'] || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();
  const natural = (tags.natural || '').toLowerCase();
  const tourism = (tags.tourism || '').toLowerCase();

  // 1. Footbath / Handbath
  if (
    amenity === 'foot_bath' ||
    bathType.includes('foot_bath') ||
    /足湯|手湯|あしゆ|足浴/.test(name)
  ) {
    return { cat: 'ashiyu', dayTrip: 1 };
  }

  // 2. Public Bath / Community Bath / Sotoyu / Soyu
  if (
    /共同浴場|外湯|総湯|町営|村営|市営.*浴場|市営.*温泉|区営|地区.*浴場|ジモ泉|元湯|大湯|番湯|共同湯|区民浴場|住民浴場/.test(name)
  ) {
    return { cat: 'public_bath', dayTrip: 1 };
  }

  // 3. Sento (urban public bathhouse)
  if (
    bathType.includes('sento') ||
    (/銭湯|セントー/.test(name) && !/スーパー銭湯/.test(name)) ||
    (/公衆浴場/.test(name) && !/温泉/.test(name))
  ) {
    return { cat: 'sento', dayTrip: 1 };
  }

  // 4. Wild / Natural hot spring (野湯 / 秘湯 / 源泉)
  if (
    (natural === 'hot_spring' && amenity !== 'public_bath' && !tourism) ||
    /野湯|河原風呂|露天の湯|仙人風呂|隠れ湯/.test(name)
  ) {
    return { cat: 'noten', dayTrip: 1 };
  }

  // 5. Ryokan / Hotel with Onsen
  const isLodging =
    tourism === 'hotel' ||
    tourism === 'guest_house' ||
    tourism === 'resort' ||
    tourism === 'ryokan' ||
    tourism === 'motel' ||
    /旅館|ホテル|荘$|湯宿|別邸|グランドホテル|プリンス|ドーミーイン|ルートイン|共立リゾート|星野リゾート|湯快リゾート|大江戸温泉物語|亀の井ホテル/.test(name);

  if (isLodging) {
    if (
      amenity === 'public_bath' ||
      /日帰り|立寄|立ち寄り|入浴施設/.test(name) ||
      tags['day_use'] === 'yes'
    ) {
      return { cat: 'ryokan_day', dayTrip: 1 };
    }
    return { cat: 'ryokan_stay', dayTrip: 0 };
  }

  // 6. Short 〇〇湯 / 〇〇浴場 without 温泉: Sento in urban metro prefectures, Public Bath in rural onsen regions
  if (
    amenity === 'public_bath' &&
    !bathType.includes('onsen') &&
    /(湯|浴場)$/.test(name) &&
    !/温泉|スパ|センター|ランド/.test(name) &&
    name.length <= 8
  ) {
    if (URBAN_SENTO_PREFS.has(prefName)) {
      return { cat: 'sento', dayTrip: 1 };
    }
    return { cat: 'public_bath', dayTrip: 1 };
  }

  // 7. Dedicated Day-Use Onsen / Super Sento / Spa / Sauna
  return { cat: 'day_onsen', dayTrip: 1 };
}

function inferSpring(tags, name) {
  const hay = `${tags.water_characteristic || ''} ${tags.description || ''} ${tags.note || ''} ${name}`.toLowerCase();
  if (/硫黄|sulfur/.test(hay)) return 'sulfur';
  if (/酸性|acid/.test(hay)) return 'acidic';
  if (/含鉄|金泉|赤湯|iron/.test(hay)) return 'iron';
  if (/炭酸水素|黒湯|美肌|bicarbonate/.test(hay)) return 'bicarbonate';
  if (/二酸化炭素|炭酸泉|ラムネ|carbon/.test(hay)) return 'carbon_dioxide';
  if (/硫酸塩|sulfate/.test(hay)) return 'sulfate';
  if (/放射能|ラジウム|ラドン|radon/.test(hay)) return 'radioactive';
  if (/よう素|ヨウ素|iodine/.test(hay)) return 'iodine';
  if (/塩化物|強塩|塩泉|chloride/.test(hay)) return 'chloride';
  if (/単純温泉|単純泉|アルカリ性単純/.test(hay)) return 'simple';
  return 'unknown';
}

function parseFee(tags, cat) {
  if (tags.fee === 'no' || cat === 'ashiyu') return 0;
  const raw = tags.charge || tags['fee:amount'] || '';
  const m = raw.match(/(\d{2,5})/);
  if (m) {
    const val = parseInt(m[1], 10);
    if (val >= 0 && val <= 15000) return val;
  }
  return null;
}

function normName(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[\s・\-‐－―（）()「」『』]/g, '')
    .replace(/温泉$|の湯$|乃湯$|之湯$|共同浴場$|公衆浴場$/, '');
}

function haversineM(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function main() {
  console.log('Loading Japan 47-prefecture polygons...');
  const prefPolys = buildPrefPolygons();
  console.log(`Loaded ${prefPolys.length} prefecture polygons.`);

  // Load Wikidata lookup
  const wikiPath = path.join(RAW_DIR, 'wikidata-onsen.json');
  const wikiRows = fs.existsSync(wikiPath) ? JSON.parse(fs.readFileSync(wikiPath, 'utf8')) : [];
  console.log(`Loaded ${wikiRows.length} Wikidata rows.`);

  // Index Wikidata by spatial grid cell (0.05 deg ~ 5km)
  const wikiGrid = new Map();
  for (const w of wikiRows) {
    const gx = Math.floor(w.lng / 0.05);
    const gy = Math.floor(w.lat / 0.05);
    const k = `${gx},${gy}`;
    if (!wikiGrid.has(k)) wikiGrid.set(k, []);
    wikiGrid.get(k).push({ ...w, norm: normName(w.ja), used: false });
  }

  // Read all OSM raw files
  const files = fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'wikidata-onsen.json');

  const rawByOsmKey = new Map();
  for (const f of files) {
    const content = JSON.parse(fs.readFileSync(path.join(RAW_DIR, f), 'utf8'));
    const els = content.elements || [];
    for (const el of els) {
      const osmKey = `${el.type}/${el.id}`;
      // Prefer richer tags if seen in both Pass 1 and Pass 2
      const prev = rawByOsmKey.get(osmKey);
      if (!prev || Object.keys(el.tags || {}).length > Object.keys(prev.tags || {}).length) {
        rawByOsmKey.set(osmKey, el);
      }
    }
  }
  console.log(`Unique raw OSM elements across all files: ${rawByOsmKey.size}`);

  // Process OSM elements
  const spatialDedup = new Map(); // 0.01 deg grid
  const compiled = [];
  let rejectedOutside = 0;
  let rejectedNoise = 0;
  let rejectedUnnamed = 0;
  let dedupSkipped = 0;

  for (const [osmKey, el] of rawByOsmKey.entries()) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const tags = el.tags || {};
    const rawName = (tags.name || tags['name:ja'] || tags.official_name || '').trim();
    const nameJa = cleanDisplayName(rawName);
    if (!lat || !lng || !nameJa) {
      rejectedUnnamed++;
      continue;
    }
    if (isNoiseElement(tags, nameJa)) {
      rejectedNoise++;
      continue;
    }

    const prefIdx = findPrefectureIdx(lat, lng, prefPolys);
    if (prefIdx < 0) {
      rejectedOutside++;
      continue;
    }

    // Deduplicate nearby identical names (e.g. node + building way both tagged)
    const gx = Math.floor(lng / 0.01);
    const gy = Math.floor(lat / 0.01);
    const nn = normName(nameJa);
    let isDup = false;
    for (let dx = -1; dx <= 1 && !isDup; dx++) {
      for (let dy = -1; dy <= 1 && !isDup; dy++) {
        const bucket = spatialDedup.get(`${gx + dx},${gy + dy}`);
        if (!bucket) continue;
        for (const existing of bucket) {
          const dist = haversineM(lat, lng, existing.lat, existing.lng);
          if (dist < 110 && (existing.norm === nn || dist < 28)) {
            // Merge any missing metadata into existing
            if (!existing.hours && tags.opening_hours) existing.hours = tags.opening_hours;
            if (!existing.website && (tags.website || tags['contact:website'])) {
              existing.website = tags.website || tags['contact:website'];
            }
            if (existing.fee === null) {
              const f2 = parseFee(tags, existing.cat);
              if (f2 !== null) existing.fee = f2;
            }
            isDup = true;
            dedupSkipped++;
            break;
          }
        }
      }
    }
    if (isDup) continue;

    const { cat, dayTrip } = classifyOsm(tags, nameJa, PREF_LIST[prefIdx]);
    const spring = inferSpring(tags, nameJa);
    const fee = parseFee(tags, cat);
    const area =
      tags['addr:city'] ||
      tags['addr:town'] ||
      tags['addr:village'] ||
      tags['addr:suburb'] ||
      tags['addr:quarter'] ||
      '';

    let nameZh = (tags['name:zh-Hant'] || tags['name:zh'] || '').trim();
    let website = (tags.website || tags['contact:website'] || '').trim();
    let wiki = tags.wikipedia
      ? tags.wikipedia.startsWith('http')
        ? tags.wikipedia
        : `https://ja.wikipedia.org/wiki/${encodeURIComponent(tags.wikipedia.replace(/^ja:/, ''))}`
      : '';

    // Cross-enrich with Wikidata
    const wgx = Math.floor(lng / 0.05);
    const wgy = Math.floor(lat / 0.05);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const wBucket = wikiGrid.get(`${wgx + dx},${wgy + dy}`);
        if (!wBucket) continue;
        for (const w of wBucket) {
          const d = haversineM(lat, lng, w.lat, w.lng);
          if (d < 450 && w.norm && nn && (w.norm === nn || w.ja.includes(nameJa) || nameJa.includes(w.ja))) {
            w.used = true;
            if (!nameZh && w.zh) nameZh = w.zh;
            if (!website && w.website) website = w.website;
            if (!wiki && w.wiki) wiki = w.wiki;
          }
        }
      }
    }

    let flags = 0;
    if (/源泉|掛流|かけ流/.test(`${tags.description || ''} ${tags.note || ''}`)) flags |= 1;
    if (tags['bath:open_air'] === 'yes' || /露天/.test(nameJa) || cat === 'noten' || cat === 'ashiyu') flags |= 2;
    if (tags.sauna === 'yes' || tags.leisure === 'sauna' || tags.amenity === 'sauna' || /サウナ/.test(nameJa)) flags |= 4;
    if (tags.tattoo === 'yes' || cat === 'ashiyu' || cat === 'noten') flags |= 32;

    const rec = {
      id: `osm-${el.type[0]}${el.id}`,
      nameJa,
      nameZh: nameZh || nameJa,
      prefIdx,
      area,
      lat: Math.round(lat * 10000) / 10000,
      lng: Math.round(lng * 10000) / 10000,
      cat,
      dayTrip,
      fee,
      spring,
      flags,
      hours: (tags.opening_hours || '').trim().slice(0, 64),
      website: cleanUrl(website),
      wiki: cleanUrl(wiki),
      norm: nn,
    };

    const bk = `${gx},${gy}`;
    if (!spatialDedup.has(bk)) spatialDedup.set(bk, []);
    spatialDedup.get(bk).push(rec);
    compiled.push(rec);
  }

  // Also add unmatched legitimate Wikidata Japanese onsen/bathhouses (skip broad "XX温泉郷" districts if >2km duplicates)
  let wikiAdded = 0;
  for (const bucket of wikiGrid.values()) {
    for (const w of bucket) {
      if (w.used) continue;
      if (!w.ja || /温泉郷$|温泉街$|温泉地$|駅$|村$|町$|市$/.test(w.ja)) continue;
      if (!/温泉|湯|浴場|風呂|銭湯|スパ/.test(w.ja)) continue;
      const prefIdx = findPrefectureIdx(w.lat, w.lng, prefPolys);
      if (prefIdx < 0) continue;

      const gx = Math.floor(w.lng / 0.01);
      const gy = Math.floor(w.lat / 0.01);
      let nearDup = false;
      for (let dx = -1; dx <= 1 && !nearDup; dx++) {
        for (let dy = -1; dy <= 1 && !nearDup; dy++) {
          const b = spatialDedup.get(`${gx + dx},${gy + dy}`);
          if (!b) continue;
          for (const ex of b) {
            if (haversineM(w.lat, w.lng, ex.lat, ex.lng) < 250 && (ex.norm === w.norm || ex.nameJa.includes(w.ja))) {
              nearDup = true;
              break;
            }
          }
        }
      }
      if (nearDup) continue;

      const { cat, dayTrip } = classifyOsm({}, w.ja, PREF_LIST[prefIdx]);
      const rec = {
        id: `wd-${wikiAdded + 1}`,
        nameJa: w.ja,
        nameZh: w.zh || w.ja,
        prefIdx,
        area: '',
        lat: Math.round(w.lat * 10000) / 10000,
        lng: Math.round(w.lng * 10000) / 10000,
        cat,
        dayTrip,
        fee: cat === 'ashiyu' ? 0 : null,
        spring: inferSpring({}, w.ja),
        flags: 128 | (cat === 'noten' || cat === 'ashiyu' ? 2 : 0),
        hours: '',
        website: cleanUrl(w.website),
        wiki: cleanUrl(w.wiki),
        norm: w.norm,
      };
      const bk = `${gx},${gy}`;
      if (!spatialDedup.has(bk)) spatialDedup.set(bk, []);
      spatialDedup.get(bk).push(rec);
      compiled.push(rec);
      wikiAdded++;
    }
  }

  // Convert to compact tuple array
  const tuples = compiled.map((r) => [
    r.id,
    r.nameJa,
    r.nameZh === r.nameJa ? '' : r.nameZh, // omit duplicate string to shrink payload!
    r.prefIdx,
    r.area,
    r.lat,
    r.lng,
    CAT_IDX[r.cat],
    r.dayTrip,
    r.fee,
    SPRING_IDX[r.spring],
    r.flags,
    r.hours,
    r.website,
    r.wiki,
  ]);

  // Stats breakdown
  const byCat = {};
  const byPref = {};
  for (const r of compiled) {
    byCat[r.cat] = (byCat[r.cat] || 0) + 1;
    const p = PREF_LIST[r.prefIdx];
    byPref[p] = (byPref[p] || 0) + 1;
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const payload = {
    v: 2,
    generatedAt: new Date().toISOString().slice(0, 10),
    prefs: PREF_LIST,
    cats: CAT_LIST,
    springs: SPRING_LIST,
    spots: tuples,
  };
  const jsonStr = JSON.stringify(payload);
  fs.writeFileSync(OUT_FILE, jsonStr);

  console.log('\n================ BUILD SUMMARY ================');
  console.log(`Total compiled Japan Onsen spots: ${compiled.length} (Wikidata added: ${wikiAdded})`);
  console.log(`Filtered: unnamed=${rejectedUnnamed}, noise=${rejectedNoise}, outsideJP=${rejectedOutside}, dedup=${dedupSkipped}`);
  console.log(`Prefectures covered: ${Object.keys(byPref).length} / 47`);
  console.log('Category breakdown:', byCat);
  console.log(`Output size: ${(jsonStr.length / 1024).toFixed(1)} KB uncompressed -> ${OUT_FILE}`);
}

main();
