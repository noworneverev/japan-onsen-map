import type { MichiNoEki, OnsenCategory, OnsenSpot, SpringQuality } from '../types/onsen';
import { CURATED_ONSEN } from '../data/curatedOnsen';
import { haversineKm } from '../data/japanMeta';

let cachedMichiNoEki: MichiNoEki[] | null = null;

export async function loadMichiNoEkiDataset(): Promise<MichiNoEki[]> {
  if (cachedMichiNoEki) return cachedMichiNoEki;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/japan-michinoeki.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      stations: [string, number, number, number, string][];
    };
    cachedMichiNoEki = data.stations.map(([name, lat, lng, bathFlag, website]) => ({
      name,
      lat,
      lng,
      bathFlag,
      website,
    }));
    return cachedMichiNoEki;
  } catch {
    return [];
  }
}

interface CompactDataset {
  v: number;
  generatedAt: string;
  prefs: string[];
  cats: OnsenCategory[];
  springs: SpringQuality[];
  // [id, nameJa, nameZhOrEmpty, prefIdx, area, lat, lng, catIdx, dayTrip(0|1), fee, springIdx, flags, hours, website, wiki]
  spots: [
    string,
    string,
    string,
    number,
    string,
    number,
    number,
    number,
    number,
    number | null,
    number,
    number,
    string,
    string,
    string,
  ][];
}

let cachedDataset: OnsenSpot[] | null = null;

/**
 * Loads the complete 7,200+ All-Japan Onsen dataset from /data/japan-onsen.json
 * and merges our deeply curated 47-prefecture editorial guide cleanly on top.
 */
export async function loadJapanOnsenDataset(): Promise<OnsenSpot[]> {
  if (cachedDataset) return cachedDataset;

  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/japan-onsen.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CompactDataset;

    // Spatial hash of curated spots so we don't duplicate an OSM spot sitting on top of a curated one
    const curatedGrid = new Map<string, OnsenSpot[]>();
    for (const c of CURATED_ONSEN) {
      const key = `${Math.floor(c.lng / 0.01)},${Math.floor(c.lat / 0.01)}`;
      const arr = curatedGrid.get(key) ?? [];
      arr.push(c);
      curatedGrid.set(key, arr);
    }

    const result: OnsenSpot[] = [...CURATED_ONSEN];

    for (const row of data.spots) {
      const [
        id,
        nameJa,
        nameZhRaw,
        prefIdx,
        area,
        lat,
        lng,
        catIdx,
        dayTrip,
        fee,
        springIdx,
        flags,
        hours,
        website,
        wiki,
      ] = row;

      // Skip OSM/Wikidata spot if it overlaps within 150m of a curated editorial entry
      const gx = Math.floor(lng / 0.01);
      const gy = Math.floor(lat / 0.01);
      let overlapsCurated = false;
      for (let dx = -1; dx <= 1 && !overlapsCurated; dx++) {
        for (let dy = -1; dy <= 1 && !overlapsCurated; dy++) {
          const bucket = curatedGrid.get(`${gx + dx},${gy + dy}`);
          if (!bucket) continue;
          for (const c of bucket) {
            if (haversineKm(lat, lng, c.lat, c.lng) < 0.14) {
              overlapsCurated = true;
              break;
            }
          }
        }
      }
      if (overlapsCurated) continue;

      const prefecture = data.prefs[prefIdx] || '';
      const category = data.cats[catIdx] || 'day_onsen';
      const springQuality = data.springs[springIdx] || 'unknown';
      const isWikidata = (flags & 128) !== 0;

      result.push({
        id,
        nameJa,
        nameZh: nameZhRaw || nameJa,
        prefecture,
        area: area || prefecture,
        lat,
        lng,
        category,
        dayTripAvailable: dayTrip === 1,
        adultFee: fee,
        springQuality,
        gensenKakenagashi: (flags & 1) !== 0,
        rotenburo: (flags & 2) !== 0,
        sauna: (flags & 4) !== 0,
        soapProvided: (flags & 8) !== 0 ? true : (flags & 16) !== 0 ? false : null,
        towelPolicy: 'unknown',
        tattooPolicy: (flags & 32) !== 0 ? 'ok' : 'unknown',
        dayTripHours: hours || undefined,
        website: website || undefined,
        wikipedia: wiki || undefined,
        summary: isWikidata
          ? '收錄自日本開放地理資料與維基數據的溫泉設施。歡迎造訪後補充實際入浴料、泉質與備品情報。'
          : '收錄自 OpenStreetMap 全日本溫泉圖資。歡迎實際泡湯後點擊「補充資料」，分享最新料金、泉質與備品資訊。',
        source: isWikidata ? 'wikidata' : 'osm',
      });
    }

    cachedDataset = result;
    return result;
  } catch (err) {
    console.warn('Failed to load full dataset, falling back to curated:', err);
    return CURATED_ONSEN;
  }
}
