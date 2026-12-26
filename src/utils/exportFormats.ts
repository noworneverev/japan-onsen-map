import type { CheckInRecord, OnsenSpot } from '../types/onsen';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSpotDesc(spot: OnsenSpot): string {
  const parts: string[] = [];
  if (spot.prefecture) parts.push(`${spot.prefecture}${spot.area && spot.area !== spot.prefecture ? ` ${spot.area}` : ''}`);
  if (spot.adultFee !== null && spot.adultFee !== undefined) {
    parts.push(spot.adultFee === 0 ? '無料' : `¥${spot.adultFee}`);
  }
  if (spot.dayTripHours) parts.push(spot.dayTripHours);
  if (spot.gensenKakenagashi) parts.push('源泉掛け流し');
  if (spot.website) parts.push(spot.website);
  return parts.join(' | ');
}

/**
 * Exports a list of OnsenSpots to standard GPX 1.1 waypoints
 * (compatible with YAMAP, Organic Maps, Garmin, OsmAnd, Google Earth).
 */
export function generateSpotsGpx(spots: OnsenSpot[], title = 'YUCHŌ Saved Onsen'): string {
  const now = new Date().toISOString();
  const waypoints = spots
    .map((s) => {
      const name = escapeXml(s.nameJa || s.nameZh);
      const desc = escapeXml(buildSpotDesc(s));
      const cmt = escapeXml(s.nameZh && s.nameZh !== s.nameJa ? s.nameZh : s.prefecture);
      return `  <wpt lat="${s.lat.toFixed(6)}" lon="${s.lng.toFixed(6)}">
    <name>${name}</name>
    <cmt>${cmt}</cmt>
    <desc>${desc}</desc>
    <sym>Hot Spring</sym>
  </wpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="YUCHŌ Japan Onsen Map" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(title)}</name>
    <time>${now}</time>
  </metadata>
${waypoints}
</gpx>
`;
}

/**
 * Exports a list of OnsenSpots to KML 2.2
 * (directly importable into Google My Maps & Google Earth).
 */
export function generateSpotsKml(spots: OnsenSpot[], title = 'YUCHŌ Saved Onsen'): string {
  const placemarks = spots
    .map((s) => {
      const name = escapeXml(s.nameZh && s.nameZh !== s.nameJa ? `${s.nameZh} (${s.nameJa})` : s.nameJa);
      const desc = escapeXml(buildSpotDesc(s));
      return `    <Placemark>
      <name>${name}</name>
      <description>${desc}</description>
      <Point>
        <coordinates>${s.lng.toFixed(6)},${s.lat.toFixed(6)},0</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(title)}</name>
${placemarks}
  </Document>
</kml>
`;
}

export interface ParsedBackupPayload {
  checkIns: CheckInRecord[];
  bookmarks: string[];
}

const VALID_SHAPES = new Set(['circle', 'square', 'oval', 'octagon', 'gourd']);
const VALID_TEMPS = new Set(['lukewarm', 'just_right', 'hot', 'scalding']);
const VALID_CROWDS = new Set(['empty', 'moderate', 'busy']);

/**
 * Parses and validates a YUCHŌ JSON backup file safely, ignoring malformed entries.
 */
export function parseBackupJson(rawText: string): ParsedBackupPayload {
  const parsed = JSON.parse(rawText) as {
    checkIns?: unknown;
    bookmarks?: unknown;
  };
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('INVALID_BACKUP_ROOT');
  }

  const checkIns: CheckInRecord[] = [];
  if (Array.isArray(parsed.checkIns)) {
    for (const item of parsed.checkIns) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.id !== 'string' ||
        typeof r.spotId !== 'string' ||
        typeof r.spotNameJa !== 'string' ||
        typeof r.visitedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.visitedAt)
      ) {
        continue;
      }
      checkIns.push({
        id: r.id.slice(0, 80),
        spotId: r.spotId.slice(0, 80),
        spotNameJa: r.spotNameJa.slice(0, 120),
        spotNameZh: (typeof r.spotNameZh === 'string' ? r.spotNameZh : r.spotNameJa).slice(0, 120),
        prefecture: (typeof r.prefecture === 'string' ? r.prefecture : '').slice(0, 20),
        area: (typeof r.area === 'string' ? r.area : '').slice(0, 80),
        category: (typeof r.category === 'string' ? r.category : 'day_onsen') as CheckInRecord['category'],
        springQuality: (typeof r.springQuality === 'string' ? r.springQuality : 'unknown') as CheckInRecord['springQuality'],
        visitedAt: r.visitedAt,
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
        feePaid: typeof r.feePaid === 'number' && Number.isFinite(r.feePaid) && r.feePaid >= 0 ? r.feePaid : null,
        waterTempFeel: (typeof r.waterTempFeel === 'string' && VALID_TEMPS.has(r.waterTempFeel)
          ? r.waterTempFeel
          : 'just_right') as CheckInRecord['waterTempFeel'],
        crowdLevel: (typeof r.crowdLevel === 'string' && VALID_CROWDS.has(r.crowdLevel)
          ? r.crowdLevel
          : 'moderate') as CheckInRecord['crowdLevel'],
        tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string').slice(0, 12) : [],
        memo: typeof r.memo === 'string' ? r.memo.slice(0, 1000) : '',
        gpsVerified: Boolean(r.gpsVerified),
        stampSeed: typeof r.stampSeed === 'number' && Number.isFinite(r.stampSeed) ? r.stampSeed : 1,
        stampShape: (typeof r.stampShape === 'string' && VALID_SHAPES.has(r.stampShape)
          ? r.stampShape
          : 'circle') as CheckInRecord['stampShape'],
      });
    }
  }

  const bookmarks: string[] = [];
  if (Array.isArray(parsed.bookmarks)) {
    for (const id of parsed.bookmarks) {
      if (typeof id === 'string' && id.trim().length > 0 && id.length <= 80) {
        bookmarks.push(id.trim());
      }
    }
  }

  if (checkIns.length === 0 && bookmarks.length === 0 && !Array.isArray(parsed.checkIns) && !Array.isArray(parsed.bookmarks)) {
    throw new Error('INVALID_BACKUP_SCHEMA');
  }

  return {
    checkIns,
    bookmarks: Array.from(new Set(bookmarks)),
  };
}

/**
 * Generates a free Google Maps multi-stop route URL for bath-hopping (湯めぐり).
 */
export function buildMultiStopRouteUrl(spots: OnsenSpot[], travelmode: 'driving' | 'transit' | 'walking' = 'driving'): string {
  if (spots.length === 0) return 'https://www.google.com/maps';
  if (spots.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&destination=${spots[0].lat},${spots[0].lng}&travelmode=${travelmode}`;
  }
  const dest = spots[spots.length - 1];
  const waypoints = spots
    .slice(0, -1)
    .map((s) => `${s.lat},${s.lng}`)
    .join('|');
  // Google Maps official dir API supports destination + waypoints (note: transit mode doesn't support waypoints, so use driving/walking or slash path)
  if (travelmode === 'transit') {
    const path = spots.map((s) => `${s.lat},${s.lng}`).join('/');
    return `https://www.google.com/maps/dir/${path}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&waypoints=${encodeURIComponent(waypoints)}&travelmode=${travelmode}`;
}
