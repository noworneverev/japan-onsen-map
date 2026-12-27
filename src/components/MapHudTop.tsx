import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Bookmark,
  Clock,
  Palette,
  Plus,
  Search,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import type {
  ActiveTab,
  MapFilters,
  OnsenCategory,
  SpringQuality,
  UserProfile,
} from '../types/onsen';
import {
  CATEGORY_LIST,
  JAPAN_REGIONS_QUICK,
  PREFECTURES,
  SPRING_QUALITIES,
} from '../data/japanMeta';
import { LOCALE_OPTIONS, type Locale } from '../i18n/messages';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { ThemeSwatchList } from './ThemeSwatchList';

interface MapHudTopProps {
  drawerCollapsed: boolean;
  viewportSpotCount: number;
  filters: MapFilters;
  activeAdvancedCount: number;
  filterPopoverOpen: boolean;
  themePopoverOpen: boolean;
  activeTab: ActiveTab;
  pickingLocation: boolean;
  checkInsCount: number;
  bookmarksCount: number;
  user: UserProfile | null;
  onUpdateFilters: (updater: (prev: MapFilters) => MapFilters) => void;
  onResetFilters: () => void;
  onToggleCategory: (cat: OnsenCategory) => void;
  onToggleFilterPopover: () => void;
  onCloseFilterPopover: () => void;
  onToggleThemePopover: () => void;
  onCloseThemePopover: () => void;
  onOpenMobileSearch: () => void;
  onExpandDesktopDrawer: () => void;
  onJumpToCoords: (lat: number, lng: number, zoom: number) => void;
  onOpenPassport: () => void;
  onToggleSavedTab: () => void;
  onStartAddSpot: () => void;
  onOpenAccount: () => void;
}

export const MapHudTop: React.FC<MapHudTopProps> = ({
  drawerCollapsed,
  viewportSpotCount,
  filters,
  activeAdvancedCount,
  filterPopoverOpen,
  themePopoverOpen,
  activeTab,
  pickingLocation,
  checkInsCount,
  bookmarksCount,
  user,
  onUpdateFilters,
  onResetFilters,
  onToggleCategory,
  onToggleFilterPopover,
  onCloseFilterPopover,
  onToggleThemePopover,
  onCloseThemePopover,
  onOpenMobileSearch,
  onExpandDesktopDrawer,
  onJumpToCoords,
  onOpenPassport,
  onToggleSavedTab,
  onStartAddSpot,
  onOpenAccount,
}) => {
  const { t, locale, setLocale, prefName } = useI18n();
  const { theme } = useTheme();
  const hudRef = useRef<HTMLDivElement | null>(null);

  // Dismiss desktop filter/theme popovers cleanly when clicking anywhere outside the HUD
  useEffect(() => {
    if (!filterPopoverOpen && !themePopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest?.('.modal-backdrop')) return;
      if (hudRef.current && !hudRef.current.contains(target)) {
        if (filterPopoverOpen) onCloseFilterPopover();
        if (themePopoverOpen) onCloseThemePopover();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [filterPopoverOpen, themePopoverOpen, onCloseFilterPopover, onCloseThemePopover]);

  return (
    <div ref={hudRef} className={`map-hud-top ${drawerCollapsed ? 'drawer-collapsed' : ''}`}>
      <div className="hud-left-cluster">
        <button
          type="button"
          className="hud-pill mobile-search-chip"
          onClick={onOpenMobileSearch}
        >
          <Search size={13} />
          <span>{t.searchShort}</span>
        </button>

        <button
          type="button"
          className={`hud-pill mobile-theme-chip ${themePopoverOpen || theme !== 'washi' ? 'active' : ''}`}
          onClick={onToggleThemePopover}
          title={t.themeLabel}
          aria-label={t.themeLabel}
        >
          <Palette size={13.5} />
        </button>

        {drawerCollapsed && (
          <button
            type="button"
            className="collapsed-search-trigger"
            onClick={onExpandDesktopDrawer}
          >
            <Search size={14} />
            <span>{t.appName}</span>
            <span className="tabular-nums" style={{ color: 'var(--ink-3)', fontWeight: 400 }}>
              {viewportSpotCount.toLocaleString('ja-JP')}
            </span>
          </button>
        )}

        <button
          type="button"
          className={`hud-pill ${filters.dayTripOnly ? 'active' : ''}`}
          onClick={() =>
            onUpdateFilters((prev) => ({ ...prev, dayTripOnly: !prev.dayTripOnly }))
          }
        >
          <span>{t.dayTripOnly}</span>
        </button>

        <button
          type="button"
          className={`hud-pill ${filters.openNowOnly ? 'active' : ''}`}
          onClick={() =>
            onUpdateFilters((prev) => ({ ...prev, openNowOnly: !prev.openNowOnly }))
          }
        >
          <Clock size={12.5} />
          <span>{t.openNowBtn}</span>
        </button>

        <button
          type="button"
          className={`hud-pill ${activeAdvancedCount > 0 || filterPopoverOpen ? 'active' : ''}`}
          onClick={onToggleFilterPopover}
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
            onUpdateFilters((prev) => ({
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
                onClick={() => onToggleCategory(cat.id)}
              >
                <span className="hud-pill-dot" style={{ background: cat.color }} />
                <span>{t.categories[cat.id].short}</span>
              </button>
            );
          }
        )}
      </div>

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
                  onClick={() => onUpdateFilters((prev) => ({ ...prev, maxFee: b.val }))}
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
                className={`clean-chip ${filters.openNowOnly ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, openNowOnly: !prev.openNowOnly }))
                }
              >
                {t.openNowBtn}
              </button>
              <button
                type="button"
                className={`clean-chip ${filters.gensenOnly ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, gensenOnly: !prev.gensenOnly }))
                }
              >
                {t.gensenLabel}
              </button>
              <button
                type="button"
                className={`clean-chip ${filters.rotenburoOnly ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, rotenburoOnly: !prev.rotenburoOnly }))
                }
              >
                {t.rotenburoLabel}
              </button>
              <button
                type="button"
                className={`clean-chip ${filters.saunaOnly ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, saunaOnly: !prev.saunaOnly }))
                }
              >
                {t.saunaLabel}
              </button>
              <button
                type="button"
                className={`clean-chip ${filters.tattooOkOnly ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, tattooOkOnly: !prev.tattooOkOnly }))
                }
              >
                {t.tattooOkLabel}
              </button>
              <button
                type="button"
                className={`clean-chip ${filters.onlyVisited ? 'active' : ''}`}
                onClick={() =>
                  onUpdateFilters((prev) => ({ ...prev, onlyVisited: !prev.onlyVisited }))
                }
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
                  onUpdateFilters((prev) => ({ ...prev, prefecture: p }));
                  const prefObj = PREFECTURES.find((x) => x.nameJa === p);
                  if (prefObj) onJumpToCoords(prefObj.lat, prefObj.lng, 9);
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
                  onUpdateFilters((prev) => ({
                    ...prev,
                    springQuality: e.target.value as SpringQuality | 'all',
                  }))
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
                    onJumpToCoords(r.lat, r.lng, r.zoom);
                    onCloseFilterPopover();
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
            <button type="button" className="text-link-btn" onClick={onResetFilters}>
              {t.resetAll}
            </button>
            <button
              type="button"
              className="clean-chip active"
              onClick={onCloseFilterPopover}
            >
              {t.done}
            </button>
          </div>
        </div>
      )}

      {/* Top-Right Desktop Actions + Theme Switcher + Language Selector */}
      <div className="hud-right-cluster">
        <div className="theme-trigger-wrap">
          <button
            type="button"
            className={`hud-pill ${themePopoverOpen || theme !== 'washi' ? 'active' : ''}`}
            onClick={onToggleThemePopover}
            title={t.themeLabel}
            aria-label={t.themeLabel}
            aria-expanded={themePopoverOpen}
          >
            <Palette size={13.5} />
            <span>{t.themes[theme].name}</span>
          </button>

          {themePopoverOpen && (
            <div className="theme-popover" role="region" aria-label={t.themeLabel}>
              <p className="pop-section-label" style={{ margin: '2px 2px 4px' }}>
                {t.themeLabel}
              </p>
              <ThemeSwatchList layout="list" onPicked={() => onCloseThemePopover()} />
            </div>
          )}
        </div>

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

        <button type="button" className="hud-pill passport-pill" onClick={onOpenPassport}>
          <BookOpen size={14} />
          <span>{t.passportBtn}</span>
          {checkInsCount > 0 && <span className="hud-count-badge">{checkInsCount}</span>}
        </button>

        <button
          type="button"
          className={`hud-pill ${activeTab === 'saved' ? 'active' : ''}`}
          onClick={onToggleSavedTab}
          title={t.savedBtn}
          aria-label={t.savedBtn}
        >
          <Bookmark size={14} />
          <span className="hud-compact-label">{t.savedBtn}</span>
          {bookmarksCount > 0 && <span className="hud-count-badge">{bookmarksCount}</span>}
        </button>

        <button
          type="button"
          className={`hud-pill ${pickingLocation ? 'active' : ''}`}
          onClick={onStartAddSpot}
          title={t.addSpotBtn}
          aria-label={t.addSpotBtn}
        >
          <Plus size={14} />
          <span className="hud-compact-label">{t.addSpotBtn}</span>
        </button>

        <button
          type="button"
          className="hud-avatar-btn"
          onClick={onOpenAccount}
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
  );
};
