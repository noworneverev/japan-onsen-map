import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  List,
  Map as MapIcon,
  Plus,
  Search,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  CheckInRecord,
  MapFilters,
  OnsenCategory,
  OnsenSpot,
  SpringQuality,
  UserProfile,
} from './types/onsen';
import { CURATED_ONSEN } from './data/curatedOnsen';
import {
  CATEGORY_LIST,
  FAMOUS_ONSEN_HUBS,
  JAPAN_REGIONS_QUICK,
  PREFECTURES,
  SPRING_QUALITIES,
  haversineKm,
} from './data/japanMeta';
import { loadJapanOnsenDataset } from './services/onsenLoader';
import {
  initFirebaseIfConfigured,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeFirebaseAuth,
} from './services/firebase';
import {
  buildPassportNumber,
  clearLocalDemoUser,
  createLocalDemoUser,
  fetchUserCloudData,
  loadLocalBookmarks,
  loadLocalCheckIns,
  loadLocalCommunitySpots,
  loadLocalDemoUser,
  persistBookmarkToggle,
  persistCheckIn,
  removeCheckIn,
  saveCommunitySpot,
  subscribeCommunitySpots,
} from './services/dataStore';
import { LOCALE_OPTIONS, type Locale } from './i18n/messages';
import { useI18n } from './i18n/I18nContext';
import { OnsenMap, type MapViewport } from './components/OnsenMap';
import { SidebarList, type SortMode } from './components/SidebarList';
import { OnsenDetail } from './components/OnsenDetail';
import { CheckInModal } from './components/CheckInModal';
import { SpotEditorModal } from './components/SpotEditorModal';
import { OnsenPassport } from './components/OnsenPassport';
import { AccountModal } from './components/AccountModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_FILTERS: MapFilters = {
  query: '',
  dayTripOnly: true,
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

export function App() {
  const { t, locale, setLocale, prefName, spotTitle } = useI18n();

  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [filters, setFilters] = useState<MapFilters>(DEFAULT_FILTERS);
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);

  const [drawerCollapsed, setDrawerCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);

  const [baseSpots, setBaseSpots] = useState<OnsenSpot[]>(CURATED_ONSEN);
  const [datasetLoaded, setDatasetLoaded] = useState(false);
  const [communitySpots, setCommunitySpots] = useState<OnsenSpot[]>(() =>
    loadLocalCommunitySpots()
  );
  const [viewport, setViewport] = useState<MapViewport | null>(null);

  const fbStatus = useMemo(() => initFirebaseIfConfigured(), []);
  const [user, setUser] = useState<UserProfile | null>(() => loadLocalDemoUser());
  const [authError, setAuthError] = useState<string | null>(null);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>(() => loadLocalCheckIns());
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadLocalBookmarks());

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    loadJapanOnsenDataset().then((spots) => {
      if (!active) return;
      setBaseSpots(spots);
      setDatasetLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '[') setDrawerCollapsed((v) => !v);
      if (e.key === 'Escape') {
        setFilterPopoverOpen(false);
        setCheckInTarget(null);
        setAccountModalOpen(false);
        setEditorState((prev) => (prev.open ? { ...prev, open: false } : prev));
        if (pickingLocation) setPickingLocation(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickingLocation]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const unsubCommunity = subscribeCommunitySpots((spots) => setCommunitySpots(spots));
    const unsubAuth = subscribeFirebaseAuth(async (fbUser) => {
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
        try {
          const cloud = await fetchUserCloudData(fbUser.uid);
          const localChecks = loadLocalCheckIns();
          const cloudIds = new Set(cloud.checkIns.map((c) => c.id));
          for (const lc of localChecks) {
            if (!cloudIds.has(lc.id)) persistCheckIn(lc, profile).catch(() => {});
          }
          const mergedMap = new Map<string, CheckInRecord>();
          for (const c of localChecks) mergedMap.set(c.id, c);
          for (const c of cloud.checkIns) mergedMap.set(c.id, c);
          setCheckIns(
            Array.from(mergedMap.values()).sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
          );
          setBookmarks(Array.from(new Set([...cloud.bookmarks, ...loadLocalBookmarks()])));
        } catch {
          // Offline fallback
        }
      } else {
        setUser(loadLocalDemoUser());
      }
    });
    return () => {
      unsubCommunity();
      unsubAuth();
    };
  }, []);

  const allSpots = useMemo(() => {
    if (communitySpots.length === 0) return baseSpots;
    const byId = new Map<string, OnsenSpot>();
    for (const s of baseSpots) byId.set(s.id, s);
    for (const c of communitySpots) byId.set(c.id, c);
    return Array.from(byId.values());
  }, [baseSpots, communitySpots]);

  const visitedSpotIds = useMemo(() => new Set(checkIns.map((c) => c.spotId)), [checkIns]);
  const bookmarkedSpotIds = useMemo(() => new Set(bookmarks), [bookmarks]);

  const matchedHub = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    if (!q) return null;
    return FAMOUS_ONSEN_HUBS.find((h) => h.keys.some((k) => q.includes(k.toLowerCase()))) ?? null;
  }, [filters.query]);

  const filteredSpots = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return allSpots.filter((spot) => {
      if (activeTab === 'saved') return bookmarkedSpotIds.has(spot.id);
      if (filters.dayTripOnly && !spot.dayTripAvailable) return false;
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
        const localizedPref = prefName(spot.prefecture);
        const hay = `${spot.nameZh} ${spot.nameJa} ${spot.prefecture} ${localizedPref} ${spot.area} ${spot.springDetail || ''} ${spot.nearestStation || ''}`.toLowerCase();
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
  }, [allSpots, filters, activeTab, bookmarkedSpotIds, visitedSpotIds, matchedHub, prefName]);

  const useViewportClip =
    activeTab === 'map' &&
    filters.query.trim() === '' &&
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

  const selectedSpot = useMemo(
    () => allSpots.find((s) => s.id === selectedSpotId) ?? null,
    [allSpots, selectedSpotId]
  );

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

  const handleSelectSpot = useCallback((spot: OnsenSpot) => {
    setSelectedSpotId(spot.id);
    setDrawerCollapsed(false);
    setMobileDrawerOpen(true);
    setFilterPopoverOpen(false);
    setFlyToTarget({ lat: spot.lat, lng: spot.lng, zoom: 14, ts: Date.now() });
  }, []);

  const toggleCategory = (cat: OnsenCategory) => {
    setFilters((prev) => {
      const exists = prev.categories.includes(cat);
      return {
        ...prev,
        categories: exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat],
      };
    });
  };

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

  const handleDeleteCheckIn = useCallback(
    async (recordId: string) => {
      setCheckIns((prev) => prev.filter((c) => c.id !== recordId));
      await removeCheckIn(recordId, user);
      showToast(t.toastRecordDeleted);
    },
    [user, showToast, t]
  );

  const handleSaveSpot = useCallback(
    async (spot: OnsenSpot) => {
      await saveCommunitySpot(spot, user);
      setCommunitySpots((prev) => {
        const idx = prev.findIndex((s) => s.id === spot.id);
        return idx >= 0 ? prev.map((s) => (s.id === spot.id ? spot : s)) : [spot, ...prev];
      });
      setSelectedSpotId(spot.id);
      setDrawerCollapsed(false);
      setMobileDrawerOpen(true);
      setPickedCoords(null);
      setPickingLocation(false);
      setActiveTab('map');
      setFlyToTarget({ lat: spot.lat, lng: spot.lng, zoom: 14, ts: Date.now() });
      showToast(t.toastSpotSaved(spotTitle(spot)));
    },
    [user, showToast, t, spotTitle]
  );

  const handleStartAddSpot = () => {
    setActiveTab('map');
    setPickingLocation(true);
    setDrawerCollapsed(true);
    setMobileDrawerOpen(false);
    setFilterPopoverOpen(false);
  };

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

  return (
    <div className="app-root">
      {/* 1. Full-Bleed Map Canvas */}
      <OnsenMap
        spots={filteredSpots}
        selectedSpotId={selectedSpotId}
        visitedSpotIds={visitedSpotIds}
        bookmarkedSpotIds={bookmarkedSpotIds}
        onSelectSpot={handleSelectSpot}
        onViewportChange={setViewport}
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
        flyToTarget={flyToTarget}
        drawerCollapsed={drawerCollapsed}
        viewportSpotCount={viewportFilteredSpots.length}
        totalFilteredCount={filteredSpots.length}
        totalAllCount={allSpots.length}
      />

      {/* 2. Collapsible Left Drawer (Desktop) / Hideable Bottom Sheet (Mobile) */}
      {activeTab !== 'passport' && (
        <aside
          className={`side-drawer ${drawerCollapsed ? 'collapsed' : ''} ${
            mobileDrawerOpen ? '' : 'mobile-closed'
          }`}
          aria-label={t.appName}
        >
          <button
            type="button"
            className="drawer-edge-toggle"
            onClick={() => setDrawerCollapsed((v) => !v)}
            title={drawerCollapsed ? t.expandSidebar : t.collapseSidebar}
            aria-label={drawerCollapsed ? t.expandSidebar : t.collapseSidebar}
          >
            {drawerCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>

          <div className="mobile-drawer-grip">
            <span style={{ width: 42 }} />
            <span className="mobile-grip-bar" />
            <button
              type="button"
              className="icon-ghost-btn"
              style={{ fontSize: 12, gap: 2, padding: '2px 6px' }}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <span>{t.collapseShort}</span>
              <X size={14} />
            </button>
          </div>

          {selectedSpot ? (
            <OnsenDetail
              spot={selectedSpot}
              isBookmarked={bookmarkedSpotIds.has(selectedSpot.id)}
              spotCheckIns={selectedSpotCheckIns}
              userCoords={userCoords}
              onBack={() => setSelectedSpotId(null)}
              onCloseDrawer={() => {
                setDrawerCollapsed(true);
                setMobileDrawerOpen(false);
              }}
              onToggleBookmark={handleToggleBookmark}
              onOpenCheckIn={(spot) => setCheckInTarget(spot)}
              onOpenEditSpot={(spot) => setEditorState({ open: true, mode: 'edit', spot })}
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
                onSelectSpot={handleSelectSpot}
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
        <div className={`map-hud-top ${drawerCollapsed ? 'drawer-collapsed' : ''}`}>
          <div className="hud-left-cluster">
            <button
              type="button"
              className="hud-pill mobile-search-chip"
              onClick={() => {
                setSelectedSpotId(null);
                setMobileDrawerOpen(true);
              }}
            >
              <Search size={13} />
              <span>{t.searchShort}</span>
            </button>

            {drawerCollapsed && (
              <button
                type="button"
                className="collapsed-search-trigger"
                onClick={() => setDrawerCollapsed(false)}
              >
                <Search size={14} />
                <span>{t.appName}</span>
                <span className="tabular-nums" style={{ color: 'var(--ink-3)', fontWeight: 400 }}>
                  {viewportFilteredSpots.length.toLocaleString('ja-JP')}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`hud-pill ${filters.dayTripOnly ? 'active' : ''}`}
              onClick={() =>
                setFilters((prev) => ({ ...prev, dayTripOnly: !prev.dayTripOnly }))
              }
            >
              <span>{t.dayTripOnly}</span>
            </button>

            <button
              type="button"
              className={`hud-pill ${activeAdvancedCount > 0 || filterPopoverOpen ? 'active' : ''}`}
              onClick={() => setFilterPopoverOpen((v) => !v)}
            >
              <SlidersHorizontal size={13} />
              <span>
                {t.filterBtn}
                {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              className={`hud-pill tabular-nums ${filters.maxFee === 500 ? 'active' : ''}`}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  maxFee: prev.maxFee === 500 ? null : 500,
                }))
              }
            >
              <span>≤¥500</span>
            </button>

            {CATEGORY_LIST.filter((c) => !(c.id === 'ryokan_stay' && filters.dayTripOnly)).map(
              (cat) => {
                const active = filters.categories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`hud-pill ${active ? 'active' : ''}`}
                    onClick={() => toggleCategory(cat.id)}
                  >
                    <span className="hud-pill-dot" style={{ background: cat.color }} />
                    <span>{t.categories[cat.id].short}</span>
                  </button>
                );
              }
            )}
          </div>

          {/* Filter Popover anchored cleanly OUTSIDE horizontal scroll strip so it NEVER clips */}
          {filterPopoverOpen && (
            <div className="filter-popover">
              <div>
                <p className="pop-section-label">{t.feeLimitLabel}</p>
                <div className="pop-chip-wrap">
                  {[
                    { label: t.feeAny, val: null },
                    { label: t.feeFree, val: 0 },
                    { label: '≤¥500', val: 500 },
                    { label: '≤¥1000', val: 1000 },
                  ].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      className={`clean-chip tabular-nums ${filters.maxFee === b.val ? 'active' : ''}`}
                      onClick={() => setFilters({ ...filters, maxFee: b.val })}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="pop-section-label">{t.featuresLabel}</p>
                <div className="pop-chip-wrap">
                  <button
                    type="button"
                    className={`clean-chip ${filters.gensenOnly ? 'active' : ''}`}
                    onClick={() => setFilters({ ...filters, gensenOnly: !filters.gensenOnly })}
                  >
                    {t.gensenLabel}
                  </button>
                  <button
                    type="button"
                    className={`clean-chip ${filters.rotenburoOnly ? 'active' : ''}`}
                    onClick={() => setFilters({ ...filters, rotenburoOnly: !filters.rotenburoOnly })}
                  >
                    {t.rotenburoLabel}
                  </button>
                  <button
                    type="button"
                    className={`clean-chip ${filters.saunaOnly ? 'active' : ''}`}
                    onClick={() => setFilters({ ...filters, saunaOnly: !filters.saunaOnly })}
                  >
                    {t.saunaLabel}
                  </button>
                  <button
                    type="button"
                    className={`clean-chip ${filters.tattooOkOnly ? 'active' : ''}`}
                    onClick={() => setFilters({ ...filters, tattooOkOnly: !filters.tattooOkOnly })}
                  >
                    {t.tattooOkLabel}
                  </button>
                  <button
                    type="button"
                    className={`clean-chip ${filters.onlyVisited ? 'active' : ''}`}
                    onClick={() => setFilters({ ...filters, onlyVisited: !filters.onlyVisited })}
                  >
                    {t.visitedOnlyLabel}
                  </button>
                </div>
              </div>

              <div className="field-row-2 keep-2">
                <div className="field-group">
                  <label className="pop-section-label">{t.prefectureLabel}</label>
                  <select
                    className="field-select"
                    style={{ padding: '5px 8px', fontSize: 12 }}
                    value={filters.prefecture}
                    onChange={(e) => {
                      const p = e.target.value;
                      setFilters({ ...filters, prefecture: p });
                      const prefObj = PREFECTURES.find((x) => x.nameJa === p);
                      if (prefObj) {
                        setFlyToTarget({ lat: prefObj.lat, lng: prefObj.lng, zoom: 9, ts: Date.now() });
                      }
                    }}
                  >
                    <option value="">{t.allPrefectures}</option>
                    {PREFECTURES.map((p) => (
                      <option key={p.code} value={p.nameJa}>
                        {prefName(p.nameJa)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label className="pop-section-label">{t.springQualityLabel}</label>
                  <select
                    className="field-select"
                    style={{ padding: '5px 8px', fontSize: 12 }}
                    value={filters.springQuality}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        springQuality: e.target.value as SpringQuality | 'all',
                      })
                    }
                  >
                    <option value="all">{t.allSprings}</option>
                    {SPRING_QUALITIES.filter((s) => s.id !== 'unknown').map((sq) => (
                      <option key={sq.id} value={sq.id}>
                        {t.springs[sq.id].name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="pop-section-label">{t.quickRegionsLabel}</p>
                <div className="pop-chip-wrap">
                  {JAPAN_REGIONS_QUICK.map((r, i) => (
                    <button
                      key={r.name}
                      type="button"
                      className="clean-chip"
                      onClick={() => {
                        setFlyToTarget({ lat: r.lat, lng: r.lng, zoom: r.zoom, ts: Date.now() });
                        setFilterPopoverOpen(false);
                      }}
                    >
                      {t.regionsQuick[i] ?? r.name}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: 6,
                  borderTop: '1px solid var(--line-1)',
                }}
              >
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                >
                  {t.resetAll}
                </button>
                <button
                  type="button"
                  className="clean-chip active"
                  onClick={() => setFilterPopoverOpen(false)}
                >
                  {t.done}
                </button>
              </div>
            </div>
          )}

          {/* Top-Right Desktop Actions + Language Switcher */}
          <div className="hud-right-cluster">
            <select
              className="lang-select-pill"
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
              className="hud-pill passport-pill"
              onClick={() => {
                setActiveTab('passport');
                setFilterPopoverOpen(false);
              }}
            >
              <BookOpen size={14} />
              <span>{t.passportBtn}</span>
              {checkIns.length > 0 && <span className="hud-count-badge">{checkIns.length}</span>}
            </button>

            <button
              type="button"
              className={`hud-pill ${activeTab === 'saved' ? 'active' : ''}`}
              onClick={() => {
                const nextTab = activeTab === 'saved' ? 'map' : 'saved';
                setActiveTab(nextTab);
                setSelectedSpotId(null);
                setDrawerCollapsed(false);
              }}
            >
              <Bookmark size={14} />
              <span>{t.savedBtn}</span>
              {bookmarks.length > 0 && <span className="hud-count-badge">{bookmarks.length}</span>}
            </button>

            <button
              type="button"
              className={`hud-pill ${pickingLocation ? 'active' : ''}`}
              onClick={handleStartAddSpot}
              title={t.addSpotBtn}
            >
              <Plus size={14} />
              <span>{t.addSpotBtn}</span>
            </button>

            <button
              type="button"
              className="hud-avatar-btn"
              onClick={() => setAccountModalOpen(true)}
              title={user ? user.displayName : t.accountBtn}
              aria-label={t.accountBtn}
            >
              {user?.photoURL ? (
                <img src={user.photoURL} alt={user.displayName} />
              ) : (
                <User size={16} />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Floating List Trigger when Bottom Sheet is Closed */}
      {activeTab !== 'passport' && !mobileDrawerOpen && !pickingLocation && (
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

      {toast && <div className="map-toast" role="status">{toast}</div>}

      {/* 4. Onsen Passport */}
      {activeTab === 'passport' && (
        <OnsenPassport
          user={user}
          checkIns={checkIns}
          onDeleteCheckIn={handleDeleteCheckIn}
          onJumpToSpot={(spotId) => {
            const target = allSpots.find((s) => s.id === spotId);
            setActiveTab('map');
            if (target) handleSelectSpot(target);
          }}
          onFilterByPrefecture={(pref) => {
            setFilters({ ...DEFAULT_FILTERS, prefecture: pref });
            setSelectedSpotId(null);
            setActiveTab('map');
            setDrawerCollapsed(false);
            const p = PREFECTURES.find((x) => x.nameJa === pref);
            if (p) setFlyToTarget({ lat: p.lat, lng: p.lng, zoom: 9, ts: Date.now() });
            showToast(t.toastFilteredPref(prefName(pref)));
          }}
          onFilterBySpring={(spring) => {
            setFilters({ ...DEFAULT_FILTERS, springQuality: spring });
            setSelectedSpotId(null);
            setActiveTab('map');
            setDrawerCollapsed(false);
          }}
          onOpenAccount={() => setAccountModalOpen(true)}
          onBackToMap={() => setActiveTab('map')}
        />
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

      {/* Modals */}
      {checkInTarget && (
        <CheckInModal
          spot={checkInTarget}
          userCoords={userCoords}
          onClose={() => setCheckInTarget(null)}
          onSubmit={handleAddCheckIn}
          onGoToPassport={() => setActiveTab('passport')}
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
            showToast(t.toastSignedOut);
          }}
          onConfigSaved={() => window.location.reload()}
          onClose={() => setAccountModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
