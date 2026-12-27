import React, {
  Suspense,
  lazy,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  List,
  Map as MapIcon,
  Palette,
  Plus,
  RefreshCw,
  Search,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  CheckInRecord,
  MapFilters,
  OnsenCategory,
  OnsenSpot,
  SpotStatusAlert,
  UserProfile,
} from './types/onsen';
import { CURATED_ONSEN } from './data/curatedOnsen';
import {
  FAMOUS_ONSEN_HUBS,
  PREFECTURES,
  haversineKm,
} from './data/japanMeta';
import { loadJapanOnsenDataset } from './services/onsenLoader';
import { evaluateOpenStatus, getJapanNow, type JapanNow } from './utils/openHours';
import type { ParsedBackupPayload } from './utils/exportFormats';
import {
  consumeGoogleRedirectResult,
  initFirebaseIfConfigured,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeFirebaseAuth,
} from './services/firebase';
import {
  buildPassportNumber,
  clearLocalDemoUser,
  createLocalDemoUser,
  fetchCommunitySpots,
  fetchUserCloudData,
  loadDeletedBookmarkIds,
  loadDeletedCheckInIds,
  loadLocalBookmarks,
  loadLocalCheckIns,
  loadLocalCommunitySpots,
  loadLocalDemoUser,
  mergeCloudAndLocalData,
  persistBookmarkToggle,
  persistCheckIn,
  removeCheckIn,
  reportSpotStatus,
  saveCommunitySpot,
  saveLocalBookmarks,
  saveLocalCheckIns,
} from './services/dataStore';
import { LOCALE_OPTIONS, type Locale } from './i18n/messages';
import { useI18n } from './i18n/I18nContext';
import { OnsenMap, type MapViewport } from './components/OnsenMap';
import { SidebarList, type SortMode } from './components/SidebarList';
import { OnsenDetail } from './components/OnsenDetail';
import { MapHudTop } from './components/MapHudTop';
import { QuickPreviewCard } from './components/QuickPreviewCard';
import { TripRouteBar } from './components/TripRouteBar';
import { ThemeSwatchList } from './components/ThemeSwatchList';
import { useTheme } from './theme/ThemeContext';

// Code-split heavy secondary views & modals for crisp initial load
const OnsenPassport = lazy(() =>
  import('./components/OnsenPassport').then((m) => ({ default: m.OnsenPassport }))
);
const CheckInModal = lazy(() =>
  import('./components/CheckInModal').then((m) => ({ default: m.CheckInModal }))
);
const SpotEditorModal = lazy(() =>
  import('./components/SpotEditorModal').then((m) => ({ default: m.SpotEditorModal }))
);
const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ToastState {
  msg: string;
  actionLabel?: string;
  onAction?: () => void;
}

const DEFAULT_FILTERS: MapFilters = {
  query: '',
  dayTripOnly: true,
  openNowOnly: false,
  categories: [],
  maxFee: null,
  springQuality: 'all',
  gensenOnly: false,
  rotenburoOnly: false,
  saunaOnly: false,
  tattooOkOnly: false,
  onlyBookmarked: false,
  onlyVisited: false,
  prefecture: '',
};

const MAX_TRIP_STOPS = 5;

export function App() {
  const { t, locale, setLocale, prefName, spotTitle } = useI18n();
  const { theme } = useTheme();

  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [filters, setFilters] = useState<MapFilters>(DEFAULT_FILTERS);
  const deferredQuery = useDeferredValue(filters.query);
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [quickPreviewId, setQuickPreviewId] = useState<string | null>(null);
  const [tripRouteIds, setTripRouteIds] = useState<string[]>([]);

  const [drawerCollapsed, setDrawerCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 840px)').matches : false
  );

  // Live JST clock refreshed every 60s & when tab returns to foreground
  const [jstNow, setJstNow] = useState<JapanNow>(() => getJapanNow());

  const [baseSpots, setBaseSpots] = useState<OnsenSpot[]>(CURATED_ONSEN);
  const [datasetLoaded, setDatasetLoaded] = useState(false);
  const [datasetFallback, setDatasetFallback] = useState(false);
  const [datasetGeneratedAt, setDatasetGeneratedAt] = useState<string | null>(null);
  const [retryingDataset, setRetryingDataset] = useState(false);

  const [communitySpots, setCommunitySpots] = useState<OnsenSpot[]>(() =>
    loadLocalCommunitySpots()
  );
  const [viewport, setViewport] = useState<MapViewport | null>(null);

  const fbStatus = useMemo(() => initFirebaseIfConfigured(), []);
  const [user, setUser] = useState<UserProfile | null>(() => loadLocalDemoUser());
  const [authError, setAuthError] = useState<string | null>(null);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>(() => loadLocalCheckIns(null));
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadLocalBookmarks(null));

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [checkInTarget, setCheckInTarget] = useState<OnsenSpot | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    spot: OnsenSpot | null;
  }>({ open: false, mode: 'create', spot: null });
  const [pickingLocation, setPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingDeleteTimersRef = useRef<Map<string, number>>(new Map());
  const touchStartYRef = useRef<number | null>(null);
  const [drawerDragOffset, setDrawerDragOffset] = useState(0);

  const showToast = useCallback(
    (msg: string, options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        msg,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, options?.durationMs ?? 3400);
    },
    []
  );

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      for (const timer of pendingDeleteTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  // Reactive mobile breakpoint listener
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 840px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Keep JST live status fresh every 60s and whenever app regains visibility
  useEffect(() => {
    const tick = () => setJstNow(getJapanNow());
    const id = window.setInterval(tick, 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Load All-Japan dataset + support offline retry & online auto-recovery
  const fetchFullDataset = useCallback(
    async (notifySuccess = false) => {
      setRetryingDataset(true);
      const res = await loadJapanOnsenDataset();
      setBaseSpots(res.spots);
      setDatasetFallback(res.isFallback);
      setDatasetGeneratedAt(res.generatedAt);
      setDatasetLoaded(true);
      setRetryingDataset(false);
      if (notifySuccess && !res.isFallback) {
        showToast(t.toastDatasetRetriedOk(res.spots.length.toLocaleString('ja-JP')));
      }
    },
    [showToast, t]
  );

  useEffect(() => {
    fetchFullDataset(false);
  }, [fetchFullDataset]);

  useEffect(() => {
    if (!datasetFallback) return;
    const onOnline = () => {
      fetchFullDataset(true);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [datasetFallback, fetchFullDataset]);

  // Listen for PWA SW update event from main.tsx
  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ applyUpdate?: () => void }>).detail;
      showToast(t.toastSwUpdateReady, {
        actionLabel: t.reloadNowBtn,
        onAction: () => detail?.applyUpdate?.(),
        durationMs: 12_000,
      });
    };
    window.addEventListener('yucho:sw-update', onSwUpdate);
    return () => window.removeEventListener('yucho:sw-update', onSwUpdate);
  }, [showToast, t]);

  // Layered Escape closing + `/` search focus + `[` desktop drawer toggle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inEditable =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement;

      if (e.key === '/' && !inEditable && activeTab !== 'passport') {
        e.preventDefault();
        setDrawerCollapsed(false);
        setMobileDrawerOpen(true);
        setSelectedSpotId(null);
        setQuickPreviewId(null);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
        return;
      }

      if (inEditable) return;

      if (e.key === '[') {
        setDrawerCollapsed((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (checkInTarget) {
          setCheckInTarget(null);
        } else if (editorState.open) {
          setEditorState({ open: false, mode: 'create', spot: null });
        } else if (accountModalOpen) {
          setAccountModalOpen(false);
        } else if (pickingLocation) {
          setPickingLocation(false);
        } else if (filterPopoverOpen) {
          setFilterPopoverOpen(false);
        } else if (themePopoverOpen) {
          setThemePopoverOpen(false);
        } else if (quickPreviewId) {
          setQuickPreviewId(null);
          setSelectedSpotId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeTab,
    checkInTarget,
    editorState.open,
    accountModalOpen,
    pickingLocation,
    filterPopoverOpen,
    themePopoverOpen,
    quickPreviewId,
  ]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Quota-safe community fetch + Firebase Auth + Redirect Result + Account-Scoped Tombstone Sync
  useEffect(() => {
    let active = true;
    fetchCommunitySpots().then((spots) => {
      if (active) setCommunitySpots(spots);
    });

    consumeGoogleRedirectResult().then(({ error }) => {
      if (active && error) {
        setAuthError(t.toastGoogleFail(error));
        setAccountModalOpen(true);
      }
    });

    const unsubAuth = subscribeFirebaseAuth(async (fbUser) => {
      if (!active) return;
      if (fbUser) {
        const profile: UserProfile = {
          uid: fbUser.uid,
          displayName: fbUser.displayName || 'Traveler',
          email: fbUser.email,
          photoURL: fbUser.photoURL,
          isDemo: false,
          passportNumber: buildPassportNumber(fbUser.uid),
          issuedAt:
            fbUser.metadata.creationTime?.slice(0, 10) ||
            new Date().toISOString().slice(0, 10),
        };
        setUser(profile);

        // Load account-scoped cache immediately
        const uidChecks = loadLocalCheckIns(fbUser.uid);
        const uidMarks = loadLocalBookmarks(fbUser.uid);
        const guestChecks = loadLocalCheckIns(null);
        const guestMarks = loadLocalBookmarks(null);

        // Only carry over guest records if this account has no local cache yet
        const localChecks = uidChecks.length > 0 ? uidChecks : guestChecks;
        const localMarks = uidMarks.length > 0 ? uidMarks : guestMarks;
        const delChecks = loadDeletedCheckInIds(fbUser.uid);
        const delMarks = loadDeletedBookmarkIds(fbUser.uid);

        setCheckIns(localChecks);
        setBookmarks(localMarks);

        try {
          const cloud = await fetchUserCloudData(fbUser.uid);
          if (!active) return;
          const merged = mergeCloudAndLocalData({
            cloudCheckIns: cloud.checkIns,
            localCheckIns: localChecks,
            deletedCheckInIds: delChecks,
            cloudBookmarks: cloud.bookmarks,
            localBookmarks: localMarks,
            deletedBookmarkIds: delMarks,
          });

          setCheckIns(merged.mergedCheckIns);
          setBookmarks(merged.mergedBookmarks);
          saveLocalCheckIns(merged.mergedCheckIns, fbUser.uid);
          saveLocalBookmarks(merged.mergedBookmarks, fbUser.uid);

          // Push missing local items & apply local deletions to cloud in background
          for (const lc of merged.checkInsToPush) {
            persistCheckIn(lc, profile).catch(() => {});
          }
          for (const delId of merged.checkInsToDeleteRemote) {
            removeCheckIn(delId, profile).catch(() => {});
          }
          for (const bm of merged.bookmarksToPush) {
            persistBookmarkToggle(bm, true, profile).catch(() => {});
          }
          for (const delBm of merged.bookmarksToDeleteRemote) {
            persistBookmarkToggle(delBm, false, profile).catch(() => {});
          }
        } catch {
          // Offline fallback already loaded above
        }
      } else {
        const demo = loadLocalDemoUser();
        setUser(demo);
        setCheckIns(loadLocalCheckIns(null));
        setBookmarks(loadLocalBookmarks(null));
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, [t]);

  const allSpots = useMemo(() => {
    if (communitySpots.length === 0) return baseSpots;
    const byId = new Map<string, OnsenSpot>();
    for (const s of baseSpots) byId.set(s.id, s);
    for (const c of communitySpots) byId.set(c.id, c);
    return Array.from(byId.values());
  }, [baseSpots, communitySpots]);

  // Precomputed lowercase search index for instant typing across 7,174+ spots
  const searchIndex = useMemo(() => {
    const map = new Map<string, string>();
    for (const spot of allSpots) {
      const localizedPref = prefName(spot.prefecture);
      map.set(
        spot.id,
        `${spot.nameZh} ${spot.nameJa} ${spot.prefecture} ${localizedPref} ${spot.area} ${spot.springDetail || ''} ${spot.nearestStation || ''}`.toLowerCase()
      );
    }
    return map;
  }, [allSpots, prefName]);

  // Support shareable ?spot=<id> and SEO ?pref=<prefecture> deep-links on load
  useEffect(() => {
    if (deepLinkHandled || !datasetLoaded) return;
    const params = new URLSearchParams(window.location.search);
    const spotParam = params.get('spot');
    const prefParam = params.get('pref');

    if (spotParam) {
      const target = allSpots.find((s) => s.id === spotParam);
      if (target) {
        setSelectedSpotId(target.id);
        setDrawerCollapsed(false);
        setMobileDrawerOpen(true);
        setFlyToTarget({ lat: target.lat, lng: target.lng, zoom: 14, ts: Date.now() });
      }
    } else if (prefParam) {
      const prefObj = PREFECTURES.find(
        (p) => p.nameJa === prefParam || p.shortName === prefParam || p.code === prefParam
      );
      if (prefObj) {
        setFilters((prev) => ({ ...prev, prefecture: prefObj.nameJa }));
        setDrawerCollapsed(false);
        setFlyToTarget({ lat: prefObj.lat, lng: prefObj.lng, zoom: 9, ts: Date.now() });
      }
    }
    setDeepLinkHandled(true);
  }, [deepLinkHandled, datasetLoaded, allSpots]);

  const visitedSpotIds = useMemo(() => new Set(checkIns.map((c) => c.spotId)), [checkIns]);
  const bookmarkedSpotIds = useMemo(() => new Set(bookmarks), [bookmarks]);
  const tripRouteSet = useMemo(() => new Set(tripRouteIds), [tripRouteIds]);

  const matchedHub = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return null;
    return FAMOUS_ONSEN_HUBS.find((h) => h.keys.some((k) => q.includes(k.toLowerCase()))) ?? null;
  }, [deferredQuery]);

  const filteredSpots = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();

    return allSpots.filter((spot) => {
      if (activeTab === 'saved') return bookmarkedSpotIds.has(spot.id);
      if (filters.dayTripOnly && !spot.dayTripAvailable) return false;
      if (filters.openNowOnly) {
        const st = evaluateOpenStatus(spot.dayTripHours, spot.closedDays, jstNow).state;
        if (st !== 'open' && st !== 'closing_soon') return false;
      }
      if (filters.categories.length > 0 && !filters.categories.includes(spot.category)) {
        return false;
      }
      if (filters.maxFee !== null) {
        if (spot.adultFee === null || spot.adultFee > filters.maxFee) return false;
      }
      if (filters.springQuality !== 'all' && spot.springQuality !== filters.springQuality) {
        return false;
      }
      if (filters.gensenOnly && !spot.gensenKakenagashi) return false;
      if (filters.rotenburoOnly && !spot.rotenburo) return false;
      if (filters.saunaOnly && !spot.sauna) return false;
      if (filters.tattooOkOnly && spot.tattooPolicy !== 'ok') return false;
      if (filters.onlyVisited && !visitedSpotIds.has(spot.id)) return false;
      if (filters.prefecture && spot.prefecture !== filters.prefecture) return false;

      if (q) {
        const hay = searchIndex.get(spot.id) ?? '';
        if (hay.includes(q)) return true;
        if (
          matchedHub &&
          haversineKm(spot.lat, spot.lng, matchedHub.lat, matchedHub.lng) <= matchedHub.radiusKm
        ) {
          return true;
        }
        return false;
      }
      return true;
    });
  }, [
    allSpots,
    filters.dayTripOnly,
    filters.openNowOnly,
    filters.categories,
    filters.maxFee,
    filters.springQuality,
    filters.gensenOnly,
    filters.rotenburoOnly,
    filters.saunaOnly,
    filters.tattooOkOnly,
    filters.onlyVisited,
    filters.prefecture,
    deferredQuery,
    activeTab,
    bookmarkedSpotIds,
    visitedSpotIds,
    matchedHub,
    searchIndex,
    jstNow,
  ]);

  const useViewportClip =
    activeTab === 'map' &&
    deferredQuery.trim() === '' &&
    filters.prefecture === '' &&
    viewport !== null;

  const viewportFilteredSpots = useMemo(() => {
    if (!useViewportClip || !viewport) return filteredSpots;
    const { south, west, north, east } = viewport;
    return filteredSpots.filter(
      (s) => s.lat >= south && s.lat <= north && s.lng >= west && s.lng <= east
    );
  }, [filteredSpots, useViewportClip, viewport]);

  const drawerSpots = useMemo(() => {
    const arr = [...viewportFilteredSpots];
    const cLat = viewport?.centerLat ?? 36.2;
    const cLng = viewport?.centerLng ?? 138.0;

    arr.sort((a, b) => {
      if (sortMode === 'distance' && userCoords) {
        return (
          haversineKm(userCoords.lat, userCoords.lng, a.lat, a.lng) -
          haversineKm(userCoords.lat, userCoords.lng, b.lat, b.lng)
        );
      }
      if (sortMode === 'center') {
        return (
          (a.lat - cLat) ** 2 + (a.lng - cLng) ** 2 -
          ((b.lat - cLat) ** 2 + (b.lng - cLng) ** 2)
        );
      }
      if (sortMode === 'fee') {
        const fa = a.adultFee ?? 99999;
        const fb = b.adultFee ?? 99999;
        if (fa !== fb) return fa - fb;
      }
      const scoreA =
        (a.source === 'curated' ? 100 : a.supplemented || a.source === 'community' ? 60 : 0) +
        (a.adultFee !== null ? 20 : 0) +
        (a.website ? 10 : 0);
      const scoreB =
        (b.source === 'curated' ? 100 : b.supplemented || b.source === 'community' ? 60 : 0) +
        (b.adultFee !== null ? 20 : 0) +
        (b.website ? 10 : 0);
      if (scoreA !== scoreB) return scoreB - scoreA;
      return (
        (a.lat - cLat) ** 2 + (a.lng - cLng) ** 2 -
        ((b.lat - cLat) ** 2 + (b.lng - cLng) ** 2)
      );
    });
    return arr;
  }, [viewportFilteredSpots, sortMode, viewport, userCoords]);

  const spotLookup = useMemo(() => {
    const map = new Map<string, OnsenSpot>();
    for (const s of allSpots) map.set(s.id, s);
    return map;
  }, [allSpots]);

  const selectedSpot = selectedSpotId ? spotLookup.get(selectedSpotId) ?? null : null;
  const quickPreviewSpot = quickPreviewId ? spotLookup.get(quickPreviewId) ?? null : null;

  // Dynamic page title, meta description & TouristAttraction JSON-LD for active spot / prefecture
  useEffect(() => {
    const ldId = 'yucho-dynamic-spot-ld';
    const existing = document.getElementById(ldId);
    if (!selectedSpot) {
      document.title = filters.prefecture
        ? `${prefName(filters.prefecture)} — ${t.appFullTitle}`
        : t.appFullTitle;
      if (existing) existing.remove();
      return;
    }

    const titleStr = `${spotTitle(selectedSpot)} (${prefName(selectedSpot.prefecture)}) — ${t.appName}`;
    document.title = titleStr;
    const descStr = `${spotTitle(selectedSpot)} (${selectedSpot.nameJa}) · ${prefName(selectedSpot.prefecture)} · ${t.categories[selectedSpot.category].label}${
      selectedSpot.adultFee !== null ? ` · ¥${selectedSpot.adultFee}` : ''
    }`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', descStr);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', titleStr);

    const ld = {
      '@context': 'https://schema.org',
      '@type': 'TouristAttraction',
      name: spotTitle(selectedSpot),
      alternateName: selectedSpot.nameJa,
      description: selectedSpot.summary,
      geo: {
        '@type': 'GeoCoordinates',
        latitude: selectedSpot.lat,
        longitude: selectedSpot.lng,
      },
      address: {
        '@type': 'PostalAddress',
        addressRegion: selectedSpot.prefecture,
        addressLocality: selectedSpot.area,
        addressCountry: 'JP',
      },
      ...(selectedSpot.adultFee !== null && selectedSpot.adultFee !== undefined
        ? { priceRange: selectedSpot.adultFee === 0 ? 'Free' : `¥${selectedSpot.adultFee}` }
        : {}),
      ...(selectedSpot.website ? { url: selectedSpot.website } : {}),
    };

    const script = existing ?? document.createElement('script');
    script.id = ldId;
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(ld);
    if (!existing) document.head.appendChild(script);
  }, [selectedSpot, filters.prefecture, prefName, spotTitle, t]);

  const bookmarkedSpots = useMemo(
    () => bookmarks.map((id) => spotLookup.get(id)).filter((s): s is OnsenSpot => Boolean(s)),
    [bookmarks, spotLookup]
  );

  const tripRouteSpots = useMemo(
    () => tripRouteIds.map((id) => spotLookup.get(id)).filter((s): s is OnsenSpot => Boolean(s)),
    [tripRouteIds, spotLookup]
  );

  // Nearby day-use baths within 5 km of the currently selected spot
  const nearbySpots = useMemo(() => {
    if (!selectedSpot) return [];
    const results: { spot: OnsenSpot; distKm: number }[] = [];
    for (const s of allSpots) {
      if (s.id === selectedSpot.id || !s.dayTripAvailable) continue;
      if (Math.abs(s.lat - selectedSpot.lat) > 0.06 || Math.abs(s.lng - selectedSpot.lng) > 0.07) {
        continue;
      }
      const d = haversineKm(selectedSpot.lat, selectedSpot.lng, s.lat, s.lng);
      if (d <= 5) results.push({ spot: s, distKm: d });
    }
    results.sort((a, b) => a.distKm - b.distKm);
    return results.slice(0, 5);
  }, [selectedSpot, allSpots]);

  const selectedSpotCheckIns = useMemo(
    () => checkIns.filter((c) => c.spotId === selectedSpotId),
    [checkIns, selectedSpotId]
  );

  const activeAdvancedCount =
    (filters.maxFee === 0 || filters.maxFee === 1000 ? 1 : 0) +
    (filters.gensenOnly ? 1 : 0) +
    (filters.rotenburoOnly ? 1 : 0) +
    (filters.saunaOnly ? 1 : 0) +
    (filters.tattooOkOnly ? 1 : 0) +
    (filters.onlyVisited ? 1 : 0) +
    (filters.springQuality !== 'all' ? 1 : 0) +
    (filters.prefecture !== '' ? 1 : 0);

  const handleSelectSpotFull = useCallback((spot: OnsenSpot) => {
    setSelectedSpotId(spot.id);
    setQuickPreviewId(null);
    setDrawerCollapsed(false);
    setMobileDrawerOpen(true);
    setFilterPopoverOpen(false);
    setFlyToTarget({ lat: spot.lat, lng: spot.lng, zoom: 14, ts: Date.now() });
  }, []);

  const handleSelectSpotFromMap = useCallback(
    (spot: OnsenSpot) => {
      setFilterPopoverOpen(false);
      const drawerHidden = isMobileViewport ? !mobileDrawerOpen : drawerCollapsed;
      if (drawerHidden) {
        setQuickPreviewId(spot.id);
        setSelectedSpotId(spot.id);
        setFlyToTarget({
          lat: spot.lat,
          lng: spot.lng,
          zoom: Math.max(viewport?.zoom ?? 12, 13),
          ts: Date.now(),
        });
      } else {
        handleSelectSpotFull(spot);
      }
    },
    [isMobileViewport, drawerCollapsed, mobileDrawerOpen, viewport?.zoom, handleSelectSpotFull]
  );

  const toggleCategory = useCallback((cat: OnsenCategory) => {
    setFilters((prev) => {
      const exists = prev.categories.includes(cat);
      return {
        ...prev,
        categories: exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat],
      };
    });
  }, []);

  const handleRandomPick = useCallback(() => {
    if (drawerSpots.length === 0) return;
    const pool = drawerSpots.length > 1
      ? drawerSpots.filter((s) => s.id !== selectedSpotId)
      : drawerSpots;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return;
    handleSelectSpotFull(picked);
    showToast(t.toastRandomPicked(spotTitle(picked)));
  }, [drawerSpots, selectedSpotId, handleSelectSpotFull, showToast, t, spotTitle]);

  const handleToggleTripSpot = useCallback(
    (spot: OnsenSpot) => {
      setTripRouteIds((prev) => {
        if (prev.includes(spot.id)) {
          return prev.filter((id) => id !== spot.id);
        }
        if (prev.length >= MAX_TRIP_STOPS) {
          showToast(t.tripLimitToast);
          return prev;
        }
        return [...prev, spot.id];
      });
    },
    [showToast, t.tripLimitToast]
  );

  const handleCopyShareLink = useCallback(
    async (spot: OnsenSpot) => {
      const url = new URL(window.location.href);
      url.searchParams.set('spot', spot.id);
      try {
        await navigator.clipboard.writeText(url.toString());
        showToast(t.toastLinkCopied);
      } catch {
        window.history.replaceState({}, '', url.toString());
        showToast(t.toastLinkCopied);
      }
    },
    [showToast, t.toastLinkCopied]
  );

  const handleToggleBookmark = useCallback(
    async (spotId: string) => {
      const exists = bookmarks.includes(spotId);
      const next = exists ? bookmarks.filter((id) => id !== spotId) : [spotId, ...bookmarks];
      setBookmarks(next);
      await persistBookmarkToggle(spotId, !exists, user);
      showToast(exists ? t.toastSavedRemoved : t.toastSavedAdded);
    },
    [bookmarks, user, showToast, t]
  );

  const handleAddCheckIn = useCallback(
    async (record: CheckInRecord) => {
      let activeUser = user;
      if (!activeUser) {
        activeUser = createLocalDemoUser(t.guestHolderName);
        setUser(activeUser);
      }
      setCheckIns((prev) => [record, ...prev]);
      await persistCheckIn(record, activeUser);
    },
    [user, t]
  );

  // Optimistic Check-In Delete with 5-second Undo window!
  const handleDeleteCheckIn = useCallback(
    async (recordId: string) => {
      const target = checkIns.find((c) => c.id === recordId);
      if (!target) return;

      const snapshotUser = user;
      setCheckIns((prev) => prev.filter((c) => c.id !== recordId));

      const timer = window.setTimeout(() => {
        pendingDeleteTimersRef.current.delete(recordId);
        removeCheckIn(recordId, snapshotUser).catch(() => {});
      }, 5200);
      pendingDeleteTimersRef.current.set(recordId, timer);

      showToast(t.toastRecordDeleted, {
        durationMs: 5000,
        actionLabel: t.undoBtn,
        onAction: () => {
          const tmr = pendingDeleteTimersRef.current.get(recordId);
          if (tmr !== undefined) {
            window.clearTimeout(tmr);
            pendingDeleteTimersRef.current.delete(recordId);
          }
          setCheckIns((prev) =>
            prev.some((c) => c.id === target.id)
              ? prev
              : [target, ...prev].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
          );
          showToast(t.toastUndoRestored);
        },
      });
    },
    [checkIns, user, showToast, t]
  );

  const handleImportBackup = useCallback(
    async (payload: ParsedBackupPayload) => {
      const existingCheckIds = new Set(checkIns.map((c) => c.id));
      const newChecks = payload.checkIns.filter((c) => !existingCheckIds.has(c.id));
      const existingMarks = new Set(bookmarks);
      const newMarks = payload.bookmarks.filter((id) => !existingMarks.has(id));

      if (newChecks.length > 0) {
        const merged = [...newChecks, ...checkIns].sort((a, b) =>
          b.visitedAt.localeCompare(a.visitedAt)
        );
        setCheckIns(merged);
        for (const rec of newChecks) {
          await persistCheckIn(rec, user).catch(() => {});
        }
      }

      if (newMarks.length > 0) {
        const mergedMarks = Array.from(new Set([...newMarks, ...bookmarks]));
        setBookmarks(mergedMarks);
        for (const bm of newMarks) {
          await persistBookmarkToggle(bm, true, user).catch(() => {});
        }
      }

      showToast(t.importSuccessToast(newChecks.length, newMarks.length));
      return { addedChecks: newChecks.length, addedMarks: newMarks.length };
    },
    [checkIns, bookmarks, user, showToast, t]
  );

  const handleSaveSpot = useCallback(
    async (spot: OnsenSpot) => {
      const { savedSpot } = await saveCommunitySpot(spot, user);
      setCommunitySpots((prev) => {
        const idx = prev.findIndex((s) => s.id === savedSpot.id);
        return idx >= 0
          ? prev.map((s) => (s.id === savedSpot.id ? savedSpot : s))
          : [savedSpot, ...prev];
      });
      setSelectedSpotId(savedSpot.id);
      setQuickPreviewId(null);
      setDrawerCollapsed(false);
      setMobileDrawerOpen(true);
      setPickedCoords(null);
      setPickingLocation(false);
      setActiveTab('map');
      setFlyToTarget({ lat: savedSpot.lat, lng: savedSpot.lng, zoom: 14, ts: Date.now() });
      showToast(t.toastSpotSaved(spotTitle(savedSpot)));
    },
    [user, showToast, t, spotTitle]
  );

  const handleReportStatus = useCallback(
    async (spot: OnsenSpot, alert: SpotStatusAlert) => {
      const { savedSpot } = await reportSpotStatus(spot, alert, user);
      setCommunitySpots((prev) => {
        const idx = prev.findIndex((s) => s.id === savedSpot.id);
        return idx >= 0
          ? prev.map((s) => (s.id === savedSpot.id ? savedSpot : s))
          : [savedSpot, ...prev];
      });
      showToast(t.toastReportSaved);
    },
    [user, showToast, t.toastReportSaved]
  );

  const handleStartAddSpot = useCallback(() => {
    setActiveTab('map');
    setPickingLocation(true);
    setQuickPreviewId(null);
    setDrawerCollapsed(true);
    setMobileDrawerOpen(false);
    setFilterPopoverOpen(false);
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogleFirebase();
      setAccountModalOpen(false);
      showToast(t.toastGoogleOk);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error';
      setAuthError(t.toastGoogleFail(msg));
    }
  };

  const handleLocateError = useCallback(
    (code: number) => {
      if (code === 1) showToast(t.toastGpsDenied);
      else if (code === 3) showToast(t.toastGpsTimeout);
      else showToast(t.toastGpsUnavailable);
    },
    [showToast, t]
  );

  const handleMichiError = useCallback(() => {
    showToast(t.toastMichiFailed);
  }, [showToast, t.toastMichiFailed]);

  // Native swipe-down gesture on mobile drawer grip bar
  const handleGripTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
    setDrawerDragOffset(0);
  };
  const handleGripTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const dy = Math.max(0, e.touches[0].clientY - touchStartYRef.current);
    setDrawerDragOffset(dy);
  };
  const handleGripTouchEnd = () => {
    if (drawerDragOffset > 72) {
      setMobileDrawerOpen(false);
    }
    touchStartYRef.current = null;
    setDrawerDragOffset(0);
  };

  return (
    <div className="app-root">
      {/* 1. Full-Bleed Map Canvas */}
      <OnsenMap
        spots={filteredSpots}
        selectedSpotId={selectedSpotId}
        visitedSpotIds={visitedSpotIds}
        bookmarkedSpotIds={bookmarkedSpotIds}
        onSelectSpotFromMap={handleSelectSpotFromMap}
        onViewportChange={setViewport}
        onMapBackgroundClick={() => {
          setFilterPopoverOpen(false);
          setThemePopoverOpen(false);
        }}
        pickingLocation={pickingLocation}
        pickedCoords={pickedCoords}
        onPickLocation={(lat, lng) => {
          setPickedCoords({ lat, lng });
          setPickingLocation(false);
          setEditorState({ open: true, mode: 'create', spot: null });
        }}
        onCancelPickLocation={() => {
          setPickingLocation(false);
          setPickedCoords(null);
        }}
        onUserLocationChange={(coords) => {
          setUserCoords(coords);
          setSortMode('distance');
          showToast(t.toastLocated);
        }}
        onLocateError={handleLocateError}
        onMichiLoadError={handleMichiError}
        flyToTarget={flyToTarget}
        drawerCollapsed={drawerCollapsed}
        isMobileViewport={isMobileViewport}
        viewportSpotCount={viewportFilteredSpots.length}
        totalFilteredCount={filteredSpots.length}
        totalAllCount={allSpots.length}
      />

      {/* 2. Collapsible Left Drawer (Desktop) / Swipe-Dismissible Bottom Sheet (Mobile) */}
      {activeTab !== 'passport' && (
        <aside
          className={`side-drawer ${drawerCollapsed ? 'collapsed' : ''} ${
            mobileDrawerOpen ? '' : 'mobile-closed'
          }`}
          style={
            isMobileViewport && mobileDrawerOpen && drawerDragOffset > 0
              ? { transform: `translateY(${drawerDragOffset}px)`, transition: 'none' }
              : undefined
          }
          aria-label={t.appName}
        >
          <button
            type="button"
            className="drawer-edge-toggle"
            onClick={() => {
              setDrawerCollapsed((v) => !v);
              setQuickPreviewId(null);
            }}
            title={drawerCollapsed ? t.expandSidebar : t.collapseSidebar}
            aria-label={drawerCollapsed ? t.expandSidebar : t.collapseSidebar}
          >
            {drawerCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>

          <div
            className="mobile-drawer-grip"
            onTouchStart={handleGripTouchStart}
            onTouchMove={handleGripTouchMove}
            onTouchEnd={handleGripTouchEnd}
          >
            <div className="mobile-grip-pill-row">
              <span className="mobile-grip-bar" />
            </div>
            <div className="mobile-grip-controls">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <select
                  className="drawer-mobile-lang"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as Locale)}
                  aria-label={t.languageLabel}
                >
                  {LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.short}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="drawer-mobile-theme-btn"
                  onClick={() => setThemePopoverOpen(true)}
                  aria-label={t.themeLabel}
                  title={t.themeLabel}
                >
                  <Palette size={13} />
                  <span>{t.themes[theme].name}</span>
                </button>
              </div>
              <button
                type="button"
                className="icon-ghost-btn"
                style={{ fontSize: 12, gap: 2, padding: '3px 6px', flexShrink: 0 }}
                onClick={() => setMobileDrawerOpen(false)}
              >
                <span>{t.collapseShort}</span>
                <X size={14} />
              </button>
            </div>
          </div>

          {datasetFallback && (
            <div className="dataset-fallback-bar" role="status">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <WifiOff size={12.5} />
                <span>{t.offlineFallbackBanner(baseSpots.length)}</span>
              </span>
              <button
                type="button"
                className="dataset-retry-btn"
                disabled={retryingDataset}
                onClick={() => fetchFullDataset(true)}
              >
                <RefreshCw size={11.5} className={retryingDataset ? 'spin-icon' : ''} />
                <span>{t.retryLoadBtn}</span>
              </button>
            </div>
          )}

          {selectedSpot && !quickPreviewId ? (
            <OnsenDetail
              spot={selectedSpot}
              jstNow={jstNow}
              datasetGeneratedAt={datasetGeneratedAt}
              nearbySpots={nearbySpots}
              isBookmarked={bookmarkedSpotIds.has(selectedSpot.id)}
              inTripRoute={tripRouteSet.has(selectedSpot.id)}
              spotCheckIns={selectedSpotCheckIns}
              userCoords={userCoords}
              onBack={() => setSelectedSpotId(null)}
              onCloseDrawer={() => {
                setDrawerCollapsed(true);
                setMobileDrawerOpen(false);
              }}
              onSelectSpot={handleSelectSpotFull}
              onToggleBookmark={handleToggleBookmark}
              onToggleTripSpot={handleToggleTripSpot}
              onOpenCheckIn={(spot) => setCheckInTarget(spot)}
              onOpenEditSpot={(spot) => setEditorState({ open: true, mode: 'edit', spot })}
              onReportStatus={handleReportStatus}
              onCopyShareLink={handleCopyShareLink}
            />
          ) : (
            <>
              <div className="drawer-top">
                <div className="brand-row">
                  <div className="brand-mark">
                    <img
                      src={`${import.meta.env.BASE_URL}favicon.svg`}
                      alt="YUCHŌ"
                      width={24}
                      height={24}
                      style={{ borderRadius: 5 }}
                    />
                    <div className="brand-title">
                      {activeTab === 'saved' ? t.savedBtn : t.appName}
                    </div>
                  </div>
                  <span className="brand-sub tabular-nums">
                    {datasetLoaded
                      ? t.totalSpotsBadge(allSpots.length.toLocaleString('ja-JP'))
                      : t.loadingData}
                  </span>
                </div>

                {activeTab !== 'saved' && (
                  <div className="search-field">
                    <Search size={14} className="search-field-icon" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder={t.searchPlaceholder}
                      value={filters.query}
                      onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (matchedHub) {
                            setFlyToTarget({
                              lat: matchedHub.lat,
                              lng: matchedHub.lng,
                              zoom: 12,
                              ts: Date.now(),
                            });
                          } else if (filteredSpots.length > 0) {
                            const first = filteredSpots[0];
                            setFlyToTarget({
                              lat: first.lat,
                              lng: first.lng,
                              zoom: 13,
                              ts: Date.now(),
                            });
                          }
                        }
                      }}
                    />
                    {filters.query && (
                      <button
                        type="button"
                        className="search-field-clear"
                        onClick={() => setFilters({ ...filters, query: '' })}
                        aria-label={t.clearSearch}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <SidebarList
                spots={drawerSpots}
                totalMatchedCount={filteredSpots.length}
                inViewportMode={useViewportClip}
                sortMode={sortMode}
                onChangeSortMode={setSortMode}
                selectedSpotId={selectedSpotId}
                visitedSpotIds={visitedSpotIds}
                bookmarkedSpotIds={bookmarkedSpotIds}
                userCoords={userCoords}
                jstNow={jstNow}
                onSelectSpot={handleSelectSpotFull}
                onRandomPick={activeTab === 'map' ? handleRandomPick : undefined}
                emptyTitle={activeTab === 'saved' ? t.emptySavedTitle : undefined}
                emptySub={activeTab === 'saved' ? t.emptySavedSub : undefined}
                onResetFilters={
                  activeTab === 'map' ? () => setFilters(DEFAULT_FILTERS) : undefined
                }
              />
            </>
          )}
        </aside>
      )}

      {/* 3. Floating Minimal Monochrome Map HUD */}
      {activeTab !== 'passport' && (
        <MapHudTop
          drawerCollapsed={drawerCollapsed}
          viewportSpotCount={viewportFilteredSpots.length}
          filters={filters}
          activeAdvancedCount={activeAdvancedCount}
          filterPopoverOpen={filterPopoverOpen}
          themePopoverOpen={themePopoverOpen}
          activeTab={activeTab}
          pickingLocation={pickingLocation}
          checkInsCount={checkIns.length}
          bookmarksCount={bookmarks.length}
          user={user}
          onUpdateFilters={setFilters}
          onResetFilters={() => setFilters(DEFAULT_FILTERS)}
          onToggleCategory={toggleCategory}
          onToggleFilterPopover={() => {
            setFilterPopoverOpen((v) => !v);
            setThemePopoverOpen(false);
          }}
          onCloseFilterPopover={() => setFilterPopoverOpen(false)}
          onToggleThemePopover={() => {
            setThemePopoverOpen((v) => !v);
            setFilterPopoverOpen(false);
          }}
          onCloseThemePopover={() => setThemePopoverOpen(false)}
          onOpenMobileSearch={() => {
            setSelectedSpotId(null);
            setQuickPreviewId(null);
            setMobileDrawerOpen(true);
            window.setTimeout(() => searchInputRef.current?.focus(), 80);
          }}
          onExpandDesktopDrawer={() => {
            setDrawerCollapsed(false);
            setQuickPreviewId(null);
          }}
          onJumpToCoords={(lat, lng, zoom) =>
            setFlyToTarget({ lat, lng, zoom, ts: Date.now() })
          }
          onOpenPassport={() => {
            setActiveTab('passport');
            setFilterPopoverOpen(false);
            setQuickPreviewId(null);
          }}
          onToggleSavedTab={() => {
            const nextTab = activeTab === 'saved' ? 'map' : 'saved';
            setActiveTab(nextTab);
            setSelectedSpotId(null);
            setQuickPreviewId(null);
            setDrawerCollapsed(false);
          }}
          onStartAddSpot={handleStartAddSpot}
          onOpenAccount={() => setAccountModalOpen(true)}
        />
      )}

      {/* Native Mobile Bottom-Sheet Theme Picker (click-outside backdrop, zero overlap!) */}
      {isMobileViewport && themePopoverOpen && activeTab !== 'passport' && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 320 }}
          onClick={() => setThemePopoverOpen(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            aria-label={t.themeLabel}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t.themeLabel}</h2>
              <button
                type="button"
                className="icon-ghost-btn"
                onClick={() => setThemePopoverOpen(false)}
                aria-label={t.closeLabel}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ paddingBottom: 'calc(16px + var(--safe-bottom))' }}>
              <ThemeSwatchList layout="list" onPicked={() => setThemePopoverOpen(false)} />
            </div>
          </div>
        </div>
      )}

      {/* Bath-Hopping Multi-Stop Route Strip (only shown when user adds stops) */}
      {activeTab !== 'passport' && !pickingLocation && !quickPreviewSpot && (
        <TripRouteBar
          spots={tripRouteSpots}
          drawerCollapsed={drawerCollapsed}
          onRemoveSpot={(id) => setTripRouteIds((prev) => prev.filter((x) => x !== id))}
          onClearAll={() => setTripRouteIds([])}
          onSelectSpot={handleSelectSpotFull}
        />
      )}

      {/* Quick Map Preview Card */}
      {activeTab !== 'passport' && quickPreviewSpot && !pickingLocation && (
        <QuickPreviewCard
          spot={quickPreviewSpot}
          jstNow={jstNow}
          inTripRoute={tripRouteSet.has(quickPreviewSpot.id)}
          onClose={() => {
            setQuickPreviewId(null);
            setSelectedSpotId(null);
          }}
          onOpenDetails={handleSelectSpotFull}
          onOpenCheckIn={(spot) => setCheckInTarget(spot)}
          onToggleTripSpot={handleToggleTripSpot}
        />
      )}

      {/* Mobile Floating List Trigger */}
      {activeTab !== 'passport' && !mobileDrawerOpen && !quickPreviewSpot && !pickingLocation && (
        <button
          type="button"
          className="mobile-floating-list-pill"
          onClick={() => setMobileDrawerOpen(true)}
        >
          <List size={15} />
          <span className="tabular-nums">
            {t.mobileViewList(viewportFilteredSpots.length.toLocaleString('ja-JP'))}
          </span>
        </button>
      )}

      {/* Toast with Optional Undo / Reload Action */}
      {toast && (
        <div className="map-toast" role="status">
          <span>{toast.msg}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="map-toast-action"
              onClick={() => {
                const fn = toast.onAction;
                setToast(null);
                if (toastTimerRef.current !== null) {
                  window.clearTimeout(toastTimerRef.current);
                  toastTimerRef.current = null;
                }
                fn?.();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* 4. Lazy-Loaded Onsen Passport */}
      {activeTab === 'passport' && (
        <Suspense fallback={null}>
          <OnsenPassport
            user={user}
            checkIns={checkIns}
            onDeleteCheckIn={handleDeleteCheckIn}
            onJumpToSpot={(spotId) => {
              const target = spotLookup.get(spotId);
              setActiveTab('map');
              if (target) handleSelectSpotFull(target);
            }}
            onFilterByPrefecture={(pref) => {
              setFilters({ ...DEFAULT_FILTERS, prefecture: pref });
              setSelectedSpotId(null);
              setQuickPreviewId(null);
              setActiveTab('map');
              setDrawerCollapsed(false);
              const p = PREFECTURES.find((x) => x.nameJa === pref);
              if (p) setFlyToTarget({ lat: p.lat, lng: p.lng, zoom: 9, ts: Date.now() });
              showToast(t.toastFilteredPref(prefName(pref)));
            }}
            onFilterBySpring={(spring) => {
              setFilters({ ...DEFAULT_FILTERS, springQuality: spring });
              setSelectedSpotId(null);
              setQuickPreviewId(null);
              setActiveTab('map');
              setDrawerCollapsed(false);
            }}
            onOpenAccount={() => setAccountModalOpen(true)}
            onBackToMap={() => setActiveTab('map')}
          />
        </Suspense>
      )}

      {/* 5. Mobile Clean Bottom Tab Bar */}
      <nav className="mobile-nav" aria-label={t.appName}>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'map' && !pickingLocation ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('map');
            setPickingLocation(false);
          }}
        >
          <MapIcon size={18} />
          <span>{t.mapTab}</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'passport' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('passport');
            setQuickPreviewId(null);
            setPickingLocation(false);
          }}
        >
          <BookOpen size={18} />
          <span>{t.passportBtn}</span>
          {checkIns.length > 0 && <span className="mobile-nav-badge">{checkIns.length}</span>}
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'saved' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('saved');
            setSelectedSpotId(null);
            setQuickPreviewId(null);
            setMobileDrawerOpen(true);
            setPickingLocation(false);
          }}
        >
          <Bookmark size={18} />
          <span>{t.savedBtn}</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${pickingLocation ? 'active' : ''}`}
          onClick={handleStartAddSpot}
        >
          <Plus size={18} />
          <span>{t.addSpotBtn}</span>
        </button>

        <button
          type="button"
          className="mobile-nav-btn"
          onClick={() => setAccountModalOpen(true)}
        >
          <User size={18} />
          <span>{t.accountBtn}</span>
        </button>
      </nav>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {checkInTarget && (
          <CheckInModal
            spot={checkInTarget}
            userCoords={userCoords}
            onClose={() => setCheckInTarget(null)}
            onSubmit={handleAddCheckIn}
            onGoToPassport={() => {
              setQuickPreviewId(null);
              setActiveTab('passport');
            }}
          />
        )}

        {editorState.open && (
          <SpotEditorModal
            mode={editorState.mode}
            initialSpot={editorState.spot}
            pickedCoords={pickedCoords}
            userCoords={userCoords}
            onStartPickOnMap={() => {
              setEditorState((prev) => ({ ...prev, open: false }));
              setPickingLocation(true);
              setDrawerCollapsed(true);
              setMobileDrawerOpen(false);
            }}
            onClose={() => {
              setEditorState({ open: false, mode: 'create', spot: null });
              setPickedCoords(null);
            }}
            onSave={handleSaveSpot}
          />
        )}

        {accountModalOpen && (
          <AccountModal
            user={user}
            checkIns={checkIns}
            bookmarks={bookmarks}
            bookmarkedSpots={bookmarkedSpots}
            firebaseReady={fbStatus.configured}
            firebaseProjectId={fbStatus.projectId}
            authError={authError}
            canInstallPwa={Boolean(deferredPrompt)}
            onInstallPwa={async () => {
              if (!deferredPrompt) return;
              await deferredPrompt.prompt();
              setDeferredPrompt(null);
            }}
            onGoogleSignIn={handleGoogleSignIn}
            onDemoSignIn={(name) => {
              const p = createLocalDemoUser(name);
              setUser(p);
              setAccountModalOpen(false);
              showToast(t.toastLocalIssued(p.displayName));
            }}
            onSignOut={async () => {
              await signOutFirebase();
              clearLocalDemoUser();
              setUser(null);
              setCheckIns(loadLocalCheckIns(null));
              setBookmarks(loadLocalBookmarks(null));
              showToast(t.toastSignedOut);
            }}
            onImportBackup={handleImportBackup}
            onConfigSaved={() => window.location.reload()}
            onClose={() => setAccountModalOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
