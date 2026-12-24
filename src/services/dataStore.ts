import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import type { CheckInRecord, OnsenSpot, UserProfile } from '../types/onsen';
import { initFirebaseIfConfigured } from './firebase';

const LS_CHECKINS = 'yucho_checkins_v1';
const LS_BOOKMARKS = 'yucho_bookmarks_v1';
const LS_COMMUNITY = 'yucho_community_onsen_v1';
const LS_DEMO_USER = 'yucho_demo_user_v1';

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
    const raw = localStorage.getItem(LS_DEMO_USER);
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
  localStorage.setItem(LS_DEMO_USER, JSON.stringify(profile));
  return profile;
}

export function clearLocalDemoUser(): void {
  localStorage.removeItem(LS_DEMO_USER);
}

// ---------- Local Storage helpers ----------
export function loadLocalCheckIns(): CheckInRecord[] {
  try {
    const raw = localStorage.getItem(LS_CHECKINS);
    return raw ? (JSON.parse(raw) as CheckInRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCheckIns(list: CheckInRecord[]): void {
  localStorage.setItem(LS_CHECKINS, JSON.stringify(list));
}

export function loadLocalBookmarks(): string[] {
  try {
    const raw = localStorage.getItem(LS_BOOKMARKS);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalBookmarks(ids: string[]): void {
  localStorage.setItem(LS_BOOKMARKS, JSON.stringify(ids));
}

export function loadLocalCommunitySpots(): OnsenSpot[] {
  try {
    const raw = localStorage.getItem(LS_COMMUNITY);
    return raw ? (JSON.parse(raw) as OnsenSpot[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCommunitySpots(spots: OnsenSpot[]): void {
  localStorage.setItem(LS_COMMUNITY, JSON.stringify(spots));
}

// ---------- Firestore Sync Layer ----------
function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function subscribeCommunitySpots(onUpdate: (spots: OnsenSpot[]) => void): () => void {
  const { configured, db } = initFirebaseIfConfigured();
  if (!configured || !db) {
    onUpdate(loadLocalCommunitySpots());
    return () => {};
  }

  const col = collection(db, 'community_onsen');
  return onSnapshot(
    col,
    (snap) => {
      const remote: OnsenSpot[] = snap.docs.map((d) => d.data() as OnsenSpot);
      onUpdate(remote);
      saveLocalCommunitySpots(remote);
    },
    () => {
      onUpdate(loadLocalCommunitySpots());
    }
  );
}

export async function saveCommunitySpot(spot: OnsenSpot, user: UserProfile | null): Promise<void> {
  const enriched: OnsenSpot = {
    ...spot,
    updatedAt: new Date().toISOString(),
    updatedBy: user?.displayName || '旅人投稿',
    createdByUid: spot.createdByUid || user?.uid,
  };

  // Always update local cache immediately for instant UI responsiveness
  const current = loadLocalCommunitySpots();
  const idx = current.findIndex((s) => s.id === enriched.id);
  const next = idx >= 0 ? current.map((s) => (s.id === enriched.id ? enriched : s)) : [enriched, ...current];
  saveLocalCommunitySpots(next);

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    const safeDocId = enriched.id.replace(/\//g, '_');
    await setDoc(doc(db, 'community_onsen', safeDocId), stripUndefined(enriched as unknown as Record<string, unknown>));
  }
}

export async function fetchUserCloudData(uid: string): Promise<{
  checkIns: CheckInRecord[];
  bookmarks: string[];
}> {
  const { configured, db } = initFirebaseIfConfigured();
  if (!configured || !db) {
    return {
      checkIns: loadLocalCheckIns(),
      bookmarks: loadLocalBookmarks(),
    };
  }

  const checkInsSnap = await getDocs(
    query(collection(db, 'users', uid, 'checkins'), orderBy('visitedAt', 'desc'))
  );
  const bookmarksSnap = await getDocs(collection(db, 'users', uid, 'bookmarks'));

  const checkIns = checkInsSnap.docs.map((d) => d.data() as CheckInRecord);
  const bookmarks = bookmarksSnap.docs.map((d) => d.id);
  return { checkIns, bookmarks };
}

export async function persistCheckIn(record: CheckInRecord, user: UserProfile | null): Promise<void> {
  const current = loadLocalCheckIns();
  const next = [record, ...current.filter((c) => c.id !== record.id)];
  saveLocalCheckIns(next);

  const { configured, db } = initFirebaseIfConfigured();
  if (configured && db && user && !user.isDemo) {
    await setDoc(
      doc(db, 'users', user.uid, 'checkins', record.id),
      stripUndefined(record as unknown as Record<string, unknown>)
    );
  }
}

export async function removeCheckIn(recordId: string, user: UserProfile | null): Promise<void> {
  const current = loadLocalCheckIns();
  saveLocalCheckIns(current.filter((c) => c.id !== recordId));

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
  const current = loadLocalBookmarks();
  const next = add ? Array.from(new Set([spotId, ...current])) : current.filter((id) => id !== spotId);
  saveLocalBookmarks(next);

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
