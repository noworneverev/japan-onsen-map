import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import type { CheckInRecord, OnsenSpot, SpotStatusAlert, UserProfile } from '../types/onsen';
import { initFirebaseIfConfigured } from './firebase';

const LEGACY_LS_CHECKINS = 'yucho_checkins_v1';
const LEGACY_LS_BOOKMARKS = 'yucho_bookmarks_v1';
const LEGACY_LS_COMMUNITY = 'yucho_community_onsen_v1';

const LS_COMMUNITY_CLOUD = 'yucho_community_cloud_v2';
const LS_COMMUNITY_LOCAL = 'yucho_community_local_v2';
const LS_DEMO_USER = 'yucho_demo_user_v1';

// ---------- Safe Storage Helpers (Private Browsing & Quota Resilient) ----------
function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function scopeKey(uid?: string | null): string {
  return uid ? `u_${uid}` : 'guest';
}

function checkInsKey(uid?: string | null): string {
  return `yucho_checkins_v2_${scopeKey(uid)}`;
}

function bookmarksKey(uid?: string | null): string {
  return `yucho_bookmarks_v2_${scopeKey(uid)}`;
}

function deletedCheckInsKey(uid?: string | null): string {
  return `yucho_del_checkins_v2_${scopeKey(uid)}`;
}

function deletedBookmarksKey(uid?: string | null): string {
  return `yucho_del_bookmarks_v2_${scopeKey(uid)}`;
}

export function buildPassportNumber(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const num = String((hash % 899999) + 100000);
  return `JP-${num.slice(0, 3)}-${num.slice(3)}`;
}

export function loadLocalDemoUser(): UserProfile | null {
  try {
    const raw = safeGetItem(LS_DEMO_USER);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function createLocalDemoUser(name = '日歸湯旅人'): UserProfile {
  const existing = loadLocalDemoUser();
  if (existing) return existing;
  const uid = `local-${Date.now().toString(36)}`;
  const profile: UserProfile = {
    uid,
    displayName: name,
    email: null,
    photoURL: null,
    isDemo: true,
    passportNumber: buildPassportNumber(uid),
    issuedAt: new Date().toISOString().slice(0, 10),
  };
  safeSetItem(LS_DEMO_USER, JSON.stringify(profile));
  return profile;
}

export function clearLocalDemoUser(): void {
  safeRemoveItem(LS_DEMO_USER);
}

// ---------- Account-Scoped Local Storage & Tombstones ----------
function readJsonArray<T>(key: string, fallbackLegacyKey?: string): T[] {
  try {
    const raw = safeGetItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    }
    if (fallbackLegacyKey) {
      const legacy = safeGetItem(fallbackLegacyKey);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          safeSetItem(key, legacy);
          return parsed as T[];
        }
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function loadLocalCheckIns(uid?: string | null): CheckInRecord[] {
  // Only migrate legacy v1 unscoped keys into guest scope to avoid leaking into another account
  return readJsonArray<CheckInRecord>(
    checkInsKey(uid),
    !uid ? LEGACY_LS_CHECKINS : undefined
  );
}

export function saveLocalCheckIns(list: CheckInRecord[], uid?: string | null): boolean {
  return safeSetItem(checkInsKey(uid), JSON.stringify(list));
}

export function loadLocalBookmarks(uid?: string | null): string[] {
  return readJsonArray<string>(
    bookmarksKey(uid),
    !uid ? LEGACY_LS_BOOKMARKS : undefined
  );
}

export function saveLocalBookmarks(ids: string[], uid?: string | null): boolean {
  return safeSetItem(bookmarksKey(uid), JSON.stringify(ids));
}

export function loadDeletedCheckInIds(uid?: string | null): string[] {
  return readJsonArray<string>(deletedCheckInsKey(uid));
}

export function saveDeletedCheckInIds(ids: string[], uid?: string | null): boolean {
  // Keep latest 300 tombstones to avoid unbounded growth
  return safeSetItem(deletedCheckInsKey(uid), JSON.stringify(ids.slice(0, 300)));
}

export function loadDeletedBookmarkIds(uid?: string | null): string[] {
  return readJsonArray<string>(deletedBookmarksKey(uid));
}

export function saveDeletedBookmarkIds(ids: string[], uid?: string | null): boolean {
  return safeSetItem(deletedBookmarksKey(uid), JSON.stringify(ids.slice(0, 300)));
}

// ---------- Separate Cloud Cache vs Local Community Drafts ----------
export function loadLocalCommunityDrafts(): OnsenSpot[] {
  return readJsonArray<OnsenSpot>(LS_COMMUNITY_LOCAL, LEGACY_LS_COMMUNITY);
}

export function saveLocalCommunityDrafts(spots: OnsenSpot[]): boolean {
  return safeSetItem(LS_COMMUNITY_LOCAL, JSON.stringify(spots));
}

export function loadCachedCloudCommunitySpots(): OnsenSpot[] {
  return readJsonArray<OnsenSpot>(LS_COMMUNITY_CLOUD);
}

export function saveCachedCloudCommunitySpots(spots: OnsenSpot[]): boolean {
  return safeSetItem(LS_COMMUNITY_CLOUD, JSON.stringify(spots));
}

export function mergeCommunitySpotLists(cloud: OnsenSpot[], localDrafts: OnsenSpot[]): OnsenSpot[] {
  const byId = new Map<string, OnsenSpot>();
  for (const s of cloud) byId.set(s.id, s);
  for (const d of localDrafts) {
    const existing = byId.get(d.id);
    if (!existing || (d.updatedAt ?? '') >= (existing.updatedAt ?? '')) {
      byId.set(d.id, d);
    }
  }
  return Array.from(byId.values());
}

export function loadLocalCommunitySpots(): OnsenSpot[] {
  return mergeCommunitySpotLists(loadCachedCloudCommunitySpots(), loadLocalCommunityDrafts());
}

// ---------- Pure Cloud + Local Merge Logic (Unit-Tested) ----------
export interface SyncMergeInput {
  cloudCheckIns: CheckInRecord[];
  localCheckIns: CheckInRecord[];
  deletedCheckInIds: string[];
  cloudBookmarks: string[];
  localBookmarks: string[];
  deletedBookmarkIds: string[];
}

export interface SyncMergeResult {
  mergedCheckIns: CheckInRecord[];
  checkInsToPush: CheckInRecord[];
  checkInsToDeleteRemote: string[];
  mergedBookmarks: string[];
  bookmarksToPush: string[];
  bookmarksToDeleteRemote: string[];
}

/**
 * Pure conflict-free merge with tombstone awareness:
 * - Respects local deletions so deleted records on Device A are NOT resurrected by Device B or stale caches.
 * - Never pushes records that were deleted locally.
 * - Cloud wins on identical IDs if already synced.
 */
export function mergeCloudAndLocalData(input: SyncMergeInput): SyncMergeResult {
  const deletedChecks = new Set(input.deletedCheckInIds);
  const deletedMarks = new Set(input.deletedBookmarkIds);

  const cloudCheckIds = new Set(input.cloudCheckIns.map((c) => c.id));
  const checkInsToDeleteRemote = input.cloudCheckIns
    .filter((c) => deletedChecks.has(c.id))
    .map((c) => c.id);

  const checkInsToPush = input.localCheckIns.filter(
    (lc) => !cloudCheckIds.has(lc.id) && !deletedChecks.has(lc.id)
  );

  const mergedCheckMap = new Map<string, CheckInRecord>();
  for (const lc of input.localCheckIns) {
    if (!deletedChecks.has(lc.id)) mergedCheckMap.set(lc.id, lc);
  }
  for (const cc of input.cloudCheckIns) {
    if (!deletedChecks.has(cc.id)) mergedCheckMap.set(cc.id, cc);
  }
  const mergedCheckIns = Array.from(mergedCheckMap.values()).sort((a, b) =>
    b.visitedAt.localeCompare(a.visitedAt)
  );

  const cloudMarkSet = new Set(input.cloudBookmarks);
  const bookmarksToDeleteRemote = input.cloudBookmarks.filter((id) => deletedMarks.has(id));
  const bookmarksToPush = input.localBookmarks.filter(
    (id) => !cloudMarkSet.has(id) && !deletedMarks.has(id)
  );
  const mergedBookmarks = Array.from(
    new Set([
      ...input.cloudBookmarks.filter((id) => !deletedMarks.has(id)),
      ...input.localBookmarks.filter((id) => !deletedMarks.has(id)),
    ])
  );

  return {
    mergedCheckIns,
    checkInsToPush,
    checkInsToDeleteRemote,
    mergedBookmarks,
    bookmarksToPush,
    bookmarksToDeleteRemote,
  };
}

// ---------- Firestore Sync Layer ----------
function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * Quota-safe one-shot fetch of community spots (replaces always-on onSnapshot listener).
 * Preserves locally authored offline/demo drafts cleanly without ever wiping them!
 */
export async function fetchCommunitySpots(): Promise<OnsenSpot[]> {
  const localDrafts = loadLocalCommunityDrafts();
  const { configured, db } = initFirebaseIfConfigured();
  if (!configured || !db) {
    return mergeCommunitySpotLists(loadCachedCloudCommunitySpots(), localDrafts);
  }

  try {
    const snap = await getDocs(query(collection(db, 'community_onsen'), limit(500)));
    const remote: OnsenSpot[] = snap.docs.map((d) => d.data() as OnsenSpot);
    saveCachedCloudCommunitySpots(remote);
    return mergeCommunitySpotLists(remote, localDrafts);
  } catch {
    return mergeCommunitySpotLists(loadCachedCloudCommunitySpots(), localDrafts);
  }
}

export async function saveCommunitySpot(
  spot: OnsenSpot,
  user: UserProfile | null
): Promise<{ savedSpot: OnsenSpot; syncedCloud: boolean }> {
  const enriched: OnsenSpot = {
    ...spot,
    updatedAt: new Date().toISOString(),
    updatedBy: user?.displayName || '旅人投稿',
    createdByUid: spot.createdByUid || (user && !user.isDemo ? user.uid : undefined),
  };

  // Save to local drafts immediately so offline / demo edits are never wiped
  const drafts = loadLocalCommunityDrafts();
  const idx = drafts.findIndex((s) => s.id === enriched.id);
  const nextDrafts =
    idx >= 0 ? drafts.map((s) => (s.id === enriched.id ? enriched : s)) : [enriched, ...drafts];
  saveLocalCommunityDrafts(nextDrafts);

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    try {
      const safeDocId = enriched.id.replace(/\//g, '_');
      await setDoc(
        doc(db, 'community_onsen', safeDocId),
        stripUndefined(enriched as unknown as Record<string, unknown>)
      );
      // Promote from draft to cloud cache
      const cached = loadCachedCloudCommunitySpots();
      const cIdx = cached.findIndex((s) => s.id === enriched.id);
      const nextCached =
        cIdx >= 0 ? cached.map((s) => (s.id === enriched.id ? enriched : s)) : [enriched, ...cached];
      saveCachedCloudCommunitySpots(nextCached);
      saveLocalCommunityDrafts(nextDrafts.filter((s) => s.id !== enriched.id));
      return { savedSpot: enriched, syncedCloud: true };
    } catch {
      return { savedSpot: enriched, syncedCloud: false };
    }
  }
  return { savedSpot: enriched, syncedCloud: false };
}

export async function reportSpotStatus(
  spot: OnsenSpot,
  alert: SpotStatusAlert,
  user: UserProfile | null
): Promise<{ savedSpot: OnsenSpot; syncedCloud: boolean }> {
  const updated: OnsenSpot = {
    ...spot,
    statusAlert: alert,
    statusReportedAt: new Date().toISOString().slice(0, 10),
    statusReportedBy: user?.displayName || '旅人回報',
    supplemented: true,
  };
  return saveCommunitySpot(updated, user);
}

export async function fetchUserCloudData(uid: string): Promise<{
  checkIns: CheckInRecord[];
  bookmarks: string[];
}> {
  const { configured, db } = initFirebaseIfConfigured();
  if (!configured || !db) {
    return {
      checkIns: loadLocalCheckIns(uid),
      bookmarks: loadLocalBookmarks(uid),
    };
  }

  const checkInsSnap = await getDocs(
    query(collection(db, 'users', uid, 'checkins'), orderBy('visitedAt', 'desc'))
  );
  const bookmarksSnap = await getDocs(collection(db, 'users', uid, 'bookmarks'));

  const checkIns = checkInsSnap.docs.map((d) => d.data() as CheckInRecord);
  const bookmarks = bookmarksSnap.docs.map((d) => {
    const data = d.data() as { spotId?: string };
    return typeof data.spotId === 'string' && data.spotId ? data.spotId : d.id;
  });
  return { checkIns, bookmarks };
}

export async function persistCheckIn(
  record: CheckInRecord,
  user: UserProfile | null
): Promise<void> {
  const uid = user && !user.isDemo ? user.uid : null;
  const current = loadLocalCheckIns(uid);
  const next = [record, ...current.filter((c) => c.id !== record.id)];
  saveLocalCheckIns(next, uid);

  // If re-adding / restoring a previously deleted record, remove its tombstone
  const tombstones = loadDeletedCheckInIds(uid);
  if (tombstones.includes(record.id)) {
    saveDeletedCheckInIds(
      tombstones.filter((id) => id !== record.id),
      uid
    );
  }

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    await setDoc(
      doc(db, 'users', user.uid, 'checkins', record.id),
      stripUndefined(record as unknown as Record<string, unknown>)
    );
  }
}

export async function removeCheckIn(
  recordId: string,
  user: UserProfile | null
): Promise<void> {
  const uid = user && !user.isDemo ? user.uid : null;
  const current = loadLocalCheckIns(uid);
  saveLocalCheckIns(
    current.filter((c) => c.id !== recordId),
    uid
  );

  // Record deletion tombstone so stale caches cannot resurrect it
  const tombstones = loadDeletedCheckInIds(uid);
  saveDeletedCheckInIds(Array.from(new Set([recordId, ...tombstones])), uid);

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    await deleteDoc(doc(db, 'users', user.uid, 'checkins', recordId));
  }
}

export async function persistBookmarkToggle(
  spotId: string,
  add: boolean,
  user: UserProfile | null
): Promise<void> {
  const uid = user && !user.isDemo ? user.uid : null;
  const current = loadLocalBookmarks(uid);
  const next = add
    ? Array.from(new Set([spotId, ...current]))
    : current.filter((id) => id !== spotId);
  saveLocalBookmarks(next, uid);

  const tombstones = loadDeletedBookmarkIds(uid);
  if (add) {
    if (tombstones.includes(spotId)) {
      saveDeletedBookmarkIds(
        tombstones.filter((id) => id !== spotId),
        uid
      );
    }
  } else {
    saveDeletedBookmarkIds(Array.from(new Set([spotId, ...tombstones])), uid);
  }

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    const safeId = spotId.replace(/\//g, '_');
    const ref = doc(db, 'users', user.uid, 'bookmarks', safeId);
    if (add) {
      await setDoc(ref, { spotId, savedAt: new Date().toISOString() });
    } else {
      await deleteDoc(ref);
    }
  }
}
