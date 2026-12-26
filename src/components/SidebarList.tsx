import React, { useState } from 'react';
import { Dices } from 'lucide-react';
import type { OnsenSpot } from '../types/onsen';
import { CATEGORY_MAP, haversineKm } from '../data/japanMeta';
import { evaluateOpenStatus, type JapanNow } from '../utils/openHours';
import { useI18n } from '../i18n/I18nContext';

export type SortMode = 'recommended' | 'center' | 'fee' | 'distance';

interface SidebarListProps {
  spots: OnsenSpot[];
  totalMatchedCount: number;
  inViewportMode: boolean;
  sortMode: SortMode;
  onChangeSortMode: (mode: SortMode) => void;
  selectedSpotId: string | null;
  visitedSpotIds: Set<string>;
  bookmarkedSpotIds: Set<string>;
  userCoords: { lat: number; lng: number } | null;
  jstNow: JapanNow;
  onSelectSpot: (spot: OnsenSpot) => void;
  onRandomPick?: () => void;
  emptyTitle?: string;
  emptySub?: string;
  onResetFilters?: () => void;
}

const PAGE_SIZE = 60;

export const SidebarList: React.FC<SidebarListProps> = ({
  spots,
  totalMatchedCount,
  inViewportMode,
  sortMode,
  onChangeSortMode,
  selectedSpotId,
  visitedSpotIds,
  bookmarkedSpotIds,
  userCoords,
  jstNow,
  onSelectSpot,
  onRandomPick,
  emptyTitle,
  emptySub,
  onResetFilters,
}) => {
  const { t, spotTitle, prefName, formatSpotFee } = useI18n();
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  React.useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [spots.length, sortMode, inViewportMode]);

  const displayed = spots.slice(0, visibleLimit);
  const remaining = Math.max(0, spots.length - visibleLimit);

  return (
    <>
      <div className="list-meta-bar">
        <span className="tabular-nums">
          {inViewportMode
            ? t.areaListCount(spots.length.toLocaleString('ja-JP'))
            : t.globalListCount(totalMatchedCount.toLocaleString('ja-JP'))}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {onRandomPick && spots.length > 1 && (
            <button
              type="button"
              className="list-random-btn"
              onClick={onRandomPick}
              title={t.randomPickBtn}
            >
              <Dices size={12.5} />
              <span>{t.randomPickBtn}</span>
            </button>
          )}
          <select
            className="sort-select"
            value={sortMode}
            onChange={(e) => onChangeSortMode(e.target.value as SortMode)}
            aria-label={t.sortRecommended}
          >
            <option value="recommended">{t.sortRecommended}</option>
            <option value="center">{t.sortCenter}</option>
            <option value="fee">{t.sortFee}</option>
            {userCoords && <option value="distance">{t.sortDistance}</option>}
          </select>
        </div>
      </div>

      <div className="drawer-scroll">
        {spots.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--ink-3)' }}>
            <p
              className="font-serif"
              style={{ margin: '0 0 6px', fontSize: 15.5, color: 'var(--ink-2)' }}
            >
              {emptyTitle || t.emptyAreaTitle}
            </p>
            <p style={{ margin: '0 0 14px', fontSize: 12.5 }}>{emptySub || t.emptyAreaSub}</p>
            {onResetFilters && (
              <button
                type="button"
                className="btn-outline"
                style={{ height: 34, fontSize: 12.5 }}
                onClick={onResetFilters}
              >
                {t.resetFilters}
              </button>
            )}
          </div>
        ) : (
          <>
            {displayed.map((spot) => {
              const cat = CATEGORY_MAP[spot.category];
              const catL = t.categories[spot.category];
              const springL = t.springs[spot.springQuality];
              const isSelected = spot.id === selectedSpotId;
              const isVisited = visitedSpotIds.has(spot.id);
              const isSaved = bookmarkedSpotIds.has(spot.id);
              const distKm = userCoords
                ? haversineKm(userCoords.lat, userCoords.lng, spot.lat, spot.lng)
                : null;

              const locStr =
                spot.area && spot.area !== spot.prefecture
                  ? `${prefName(spot.prefecture)} ${spot.area}`
                  : prefName(spot.prefecture);

              const subParts = [locStr, catL.short];
              if (spot.springQuality !== 'unknown') subParts.push(springL.name);
              if (distKm !== null) {
                subParts.push(distKm < 10 ? `${distKm.toFixed(1)} km` : `${Math.round(distKm)} km`);
              }

              const openInfo = evaluateOpenStatus(spot.dayTripHours, spot.closedDays, jstNow);
              const noteParts: string[] = [];
              if (openInfo.state === 'open') noteParts.push(t.statusOpen(openInfo.closesAt));
              else if (openInfo.state === 'closing_soon') {
                noteParts.push(t.statusClosingSoon(openInfo.minsLeft ?? 30));
              }
              if (spot.gensenKakenagashi) noteParts.push(t.gensenLabel);
              if (spot.rotenburo) noteParts.push(t.rotenburoLabel);
              if (spot.sauna) noteParts.push(t.saunaLabel);
              if (spot.soapProvided === false) noteParts.push(`${t.chkSoap}: ${t.valBringOwn}`);
              if (spot.tattooPolicy === 'ok') noteParts.push(t.tattooOkLabel);
              if (isSaved) noteParts.push(t.savedWantToGo);
              if (noteParts.length === 0 && spot.dayTripHours) noteParts.push(spot.dayTripHours);

              const feeStr = !spot.dayTripAvailable
                ? t.stayOnly
                : spot.adultFee !== null
                  ? formatSpotFee(spot.adultFee, spot.feeNote)
                  : '—';

              return (
                <button
                  key={spot.id}
                  type="button"
                  className={`onsen-row ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectSpot(spot)}
                >
                  <div className="onsen-row-head">
                    <div className="onsen-row-name-wrap">
                      <span className="onsen-cat-dot" style={{ background: cat.color }} />
                      <h3 className="onsen-row-title">{spotTitle(spot)}</h3>
                      {isVisited && <span className="onsen-row-visited">済</span>}
                    </div>
                    <span
                      className={`onsen-row-fee ${
                        !spot.dayTripAvailable || spot.adultFee === null ? 'muted' : ''
                      }`}
                    >
                      {feeStr}
                    </span>
                  </div>

                  <div className="onsen-row-sub">{subParts.join(' · ')}</div>

                  {noteParts.length > 0 && (
                    <div className="onsen-row-note">{noteParts.join(' · ')}</div>
                  )}
                </button>
              );
            })}

            {remaining > 0 && (
              <div className="load-more-row">
                <button
                  type="button"
                  className="btn-outline"
                  style={{ height: 34, fontSize: 12.5, width: '100%' }}
                  onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                >
                  {t.loadMore(remaining.toLocaleString('ja-JP'))}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};
