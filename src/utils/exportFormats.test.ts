import { describe, expect, it } from 'vitest';
import type { OnsenSpot } from '../types/onsen';
import {
  buildMultiStopRouteUrl,
  generateSpotsGpx,
  generateSpotsKml,
  parseBackupJson,
} from './exportFormats';

const SAMPLE_SPOT: OnsenSpot = {
  id: 'cur-kusatsu',
  nameJa: '草津温泉 <大滝乃湯> & 湯畑',
  nameZh: '草津溫泉 大瀧乃湯',
  prefecture: '群馬県',
  area: '草津温泉',
  lat: 36.6231,
  lng: 138.6004,
  category: 'day_onsen',
  dayTripAvailable: true,
  adultFee: 980,
  springQuality: 'acidic',
  gensenKakenagashi: true,
  rotenburo: true,
  sauna: true,
  dayTripHours: '09:00–21:00',
  summary: '名湯',
  source: 'curated',
};

describe('GPX & KML generators', () => {
  it('escapes XML special characters cleanly in GPX and KML outputs', () => {
    const gpx = generateSpotsGpx([SAMPLE_SPOT]);
    expect(gpx).toContain('<wpt lat="36.623100" lon="138.600400">');
    expect(gpx).toContain('&lt;大滝乃湯&gt; &amp; 湯畑');
    expect(gpx).toContain('¥980');

    const kml = generateSpotsKml([SAMPLE_SPOT]);
    expect(kml).toContain('<coordinates>138.600400,36.623100,0</coordinates>');
    expect(kml).toContain('&lt;大滝乃湯&gt; &amp; 湯畑');
  });

  it('builds free multi-stop Google Maps route URLs', () => {
    const second: OnsenSpot = { ...SAMPLE_SPOT, id: 's2', lat: 36.625, lng: 138.595 };
    const url = buildMultiStopRouteUrl([SAMPLE_SPOT, second], 'driving');
    expect(url).toContain('destination=36.625,138.595');
    expect(url).toContain('waypoints=36.6231%2C138.6004');
  });
});

describe('parseBackupJson', () => {
  it('parses valid backup and drops malformed records safely', () => {
    const json = JSON.stringify({
      checkIns: [
        {
          id: 'chk-1',
          spotId: 'cur-kusatsu',
          spotNameJa: '大滝乃湯',
          visitedAt: '2026-07-15',
          feePaid: 980,
        },
        { bad: true },
      ],
      bookmarks: ['cur-kusatsu', 'cur-kusatsu', 123, ''],
    });

    const parsed = parseBackupJson(json);
    expect(parsed.checkIns).toHaveLength(1);
    expect(parsed.checkIns[0].id).toBe('chk-1');
    expect(parsed.bookmarks).toEqual(['cur-kusatsu']);
  });

  it('throws on invalid JSON or unrelated objects', () => {
    expect(() => parseBackupJson('not json')).toThrow();
    expect(() => parseBackupJson('{"foo":"bar"}')).toThrow();
  });
});
