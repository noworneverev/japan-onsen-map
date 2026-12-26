import { describe, expect, it } from 'vitest';
import type { CheckInRecord, OnsenSpot } from '../types/onsen';
import { mergeCloudAndLocalData, mergeCommunitySpotLists } from './dataStore';

function makeCheck(id: string, visitedAt: string): CheckInRecord {
  return {
    id,
    spotId: 'spot-1',
    spotNameJa: '大滝乃湯',
    spotNameZh: '大瀧乃湯',
    prefecture: '群馬県',
    area: '草津温泉',
    category: 'day_onsen',
    springQuality: 'acidic',
    visitedAt,
    createdAt: `${visitedAt}T10:00:00Z`,
    feePaid: 980,
    waterTempFeel: 'hot',
    crowdLevel: 'moderate',
    tags: [],
    memo: '',
    gpsVerified: false,
    stampSeed: 42,
    stampShape: 'circle',
  };
}

function makeSpot(id: string, nameJa: string, updatedAt?: string): OnsenSpot {
  return {
    id,
    nameJa,
    nameZh: nameJa,
    prefecture: '群馬県',
    area: '草津温泉',
    lat: 36.62,
    lng: 138.59,
    category: 'day_onsen',
    dayTripAvailable: true,
    adultFee: 600,
    springQuality: 'acidic',
    gensenKakenagashi: true,
    rotenburo: true,
    sauna: false,
    summary: 'test',
    source: 'community',
    updatedAt,
  };
}

describe('mergeCloudAndLocalData', () => {
  it('prevents tombstone-deleted check-ins and bookmarks from resurrecting', () => {
    const c1 = makeCheck('chk-1', '2026-07-01');
    const c2 = makeCheck('chk-2', '2026-07-05');
    const c3 = makeCheck('chk-3', '2026-07-10');

    const res = mergeCloudAndLocalData({
      cloudCheckIns: [c1, c2],
      localCheckIns: [c2, c3],
      deletedCheckInIds: ['chk-1'],
      cloudBookmarks: ['s-old', 's-keep'],
      localBookmarks: ['s-keep', 's-new'],
      deletedBookmarkIds: ['s-old'],
    });

    expect(res.mergedCheckIns.map((c) => c.id)).toEqual(['chk-3', 'chk-2']);
    expect(res.checkInsToPush.map((c) => c.id)).toEqual(['chk-3']);
    expect(res.checkInsToDeleteRemote).toEqual(['chk-1']);

    expect(res.mergedBookmarks).toEqual(['s-keep', 's-new']);
    expect(res.bookmarksToPush).toEqual(['s-new']);
    expect(res.bookmarksToDeleteRemote).toEqual(['s-old']);
  });
});

describe('mergeCommunitySpotLists', () => {
  it('preserves local drafts even when remote cloud collection is empty', () => {
    const draft = makeSpot('com-local-1', '秘境の湯', '2026-07-10T09:00:00Z');
    const merged = mergeCommunitySpotLists([], [draft]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe('com-local-1');
  });

  it('prefers newer local draft timestamp over older cloud record', () => {
    const cloudOlder = makeSpot('com-1', '旧名称', '2026-07-01T00:00:00Z');
    const localNewer = makeSpot('com-1', '新名称', '2026-07-12T00:00:00Z');
    const merged = mergeCommunitySpotLists([cloudOlder], [localNewer]);
    expect(merged).toHaveLength(1);
    expect(merged[0].nameJa).toBe('新名称');
  });
});
