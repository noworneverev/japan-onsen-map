import React from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ExternalLink,
  Navigation,
  PencilLine,
  Stamp,
  X,
} from 'lucide-react';
import type { CheckInRecord, OnsenSpot } from '../types/onsen';
import { CATEGORY_MAP, haversineKm } from '../data/japanMeta';
import { useI18n } from '../i18n/I18nContext';
import { HankoStamp } from './HankoStamp';

interface OnsenDetailProps {
  spot: OnsenSpot;
  isBookmarked: boolean;
  spotCheckIns: CheckInRecord[];
  userCoords: { lat: number; lng: number } | null;
  onBack: () => void;
  onCloseDrawer?: () => void;
  onToggleBookmark: (spotId: string) => void;
  onOpenCheckIn: (spot: OnsenSpot) => void;
  onOpenEditSpot: (spot: OnsenSpot) => void;
}

export const OnsenDetail: React.FC<OnsenDetailProps> = ({
  spot,
  isBookmarked,
  spotCheckIns,
  userCoords,
  onBack,
  onCloseDrawer,
  onToggleBookmark,
  onOpenCheckIn,
  onOpenEditSpot,
}) => {
  const { t, locale, spotTitle, spotSubtitle, formatSpotFee, spotSummary } = useI18n();
  const cat = CATEGORY_MAP[spot.category];
  const catL = t.categories[spot.category];
  const springL = t.springs[spot.springQuality];

  const distKm = userCoords
    ? haversineKm(userCoords.lat, userCoords.lng, spot.lat, spot.lng)
    : null;

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${spot.nameJa} ${spot.prefecture}`
  )}`;

  const towelKey = spot.towelPolicy ?? 'unknown';
  const tattooKey = spot.tattooPolicy ?? 'unknown';

  const sourceLabel =
    spot.source === 'curated'
      ? t.sourceCurated
      : spot.source === 'community'
        ? t.sourceCommunity
        : spot.supplemented
          ? t.sourceSupplemented
          : spot.source === 'wikidata'
            ? t.sourceWikidata
            : t.sourceOsm;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="detail-topbar">
        <button type="button" className="detail-back-link" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>{t.backToList}</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="text-link-btn"
            style={{ padding: '4px 8px' }}
            onClick={() => onOpenEditSpot(spot)}
          >
            <PencilLine size={12.5} />
            <span>{t.editSpotBtn}</span>
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              className="icon-ghost-btn"
              onClick={onCloseDrawer}
              title={t.collapseShort}
              aria-label={t.collapseShort}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="detail-body">
        <div className="detail-kicker">
          <span className="detail-cat-inline">
            <span className="onsen-cat-dot" style={{ background: cat.color }} />
            <span>{catL.label}</span>
            <span style={{ color: 'var(--ink-3)', fontWeight: 400 }}>
              · {spot.dayTripAvailable ? t.dayTripOk : t.stayOnly}
            </span>
          </span>
          <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>{sourceLabel}</span>
        </div>

        <h1 className="detail-h1">{spotTitle(spot)}</h1>
        <p className="detail-ja-sub">
          {spotSubtitle(spot)}
          {distKm !== null && (
            <span className="tabular-nums">
              {' '}
              · {distKm < 10 ? `${distKm.toFixed(1)} km` : `${Math.round(distKm)} km`}
            </span>
          )}
        </p>

        <div className="detail-cta-row">
          <button type="button" className="btn-vermilion" onClick={() => onOpenCheckIn(spot)}>
            <Stamp size={15} />
            <span>
              {spotCheckIns.length > 0 ? t.checkInAgainCta(spotCheckIns.length) : t.checkInCta}
            </span>
          </button>

          <button
            type="button"
            className={`btn-outline ${isBookmarked ? 'active' : ''}`}
            onClick={() => onToggleBookmark(spot.id)}
            title={t.wantToGo}
          >
            <Bookmark size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
            <span>{isBookmarked ? t.savedWantToGo : t.wantToGo}</span>
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline"
            title={t.openGoogleMaps}
            aria-label={t.openGoogleMaps}
          >
            <Navigation size={14} />
          </a>
        </div>

        <div className="spec-kpi-row">
          <div className="spec-kpi-item">
            <div className="spec-kpi-k">{t.kpiAdultFee}</div>
            <div
              className="spec-kpi-v"
              style={{ color: spot.dayTripAvailable ? 'var(--ink-1)' : 'var(--ink-3)' }}
            >
              {spot.dayTripAvailable ? formatSpotFee(spot.adultFee, spot.feeNote) : t.stayOnly}
            </div>
          </div>
          <div className="spec-kpi-item">
            <div className="spec-kpi-k">{t.kpiSpringQuality}</div>
            <div className="spec-kpi-v" style={{ fontSize: 13 }}>
              {spot.springQuality !== 'unknown' ? springL.name : t.tbd}
            </div>
          </div>
          <div className="spec-kpi-item">
            <div className="spec-kpi-k">{t.kpiTempPh}</div>
            <div className="spec-kpi-v" style={{ fontSize: 13 }}>
              {spot.temperature ? `${spot.temperature}℃` : '—'}
              {spot.ph ? ` · pH ${spot.ph}` : ''}
            </div>
          </div>
        </div>

        <div className="checklist-grid">
          <div className="checklist-item">
            <span>{t.chkWaterFlow}</span>
            <span className={`checklist-val ${spot.gensenKakenagashi ? '' : 'muted'}`}>
              {spot.gensenKakenagashi ? t.valGensen : t.valCirculated}
            </span>
          </div>
          <div className="checklist-item">
            <span>{t.chkRotenburo}</span>
            <span className={`checklist-val ${spot.rotenburo ? '' : 'muted'}`}>
              {spot.rotenburo ? t.valYes : t.valIndoorUnknown}
            </span>
          </div>
          <div className="checklist-item">
            <span>{t.chkSauna}</span>
            <span className={`checklist-val ${spot.sauna ? '' : 'muted'}`}>
              {spot.sauna ? t.valYes : t.valNoUnknown}
            </span>
          </div>
          <div className="checklist-item">
            <span>{t.chkSoap}</span>
            <span
              className={`checklist-val ${
                spot.soapProvided === false ? 'warn' : spot.soapProvided === null ? 'muted' : ''
              }`}
            >
              {spot.soapProvided === true
                ? t.valProvided
                : spot.soapProvided === false
                  ? t.valBringOwn
                  : t.valUnlisted}
            </span>
          </div>
          <div className="checklist-item">
            <span>{t.chkTowel}</span>
            <span
              className={`checklist-val ${
                towelKey === 'bring_own' ? 'warn' : towelKey === 'unknown' ? 'muted' : ''
              }`}
            >
              {t.towelPolicies[towelKey]}
            </span>
          </div>
          <div className="checklist-item">
            <span>{t.chkTattoo}</span>
            <span
              className={`checklist-val ${
                tattooKey === 'no' ? 'warn' : tattooKey === 'unknown' ? 'muted' : ''
              }`}
            >
              {t.tattooPolicies[tattooKey]}
            </span>
          </div>
        </div>

        <dl className="spec-dl">
          {spot.feeNote && (
            <div className="spec-dl-row">
              <dt>{t.rowFeeNote}</dt>
              <dd>{spot.feeNote}</dd>
            </div>
          )}
          <div className="spec-dl-row">
            <dt>{t.rowHours}</dt>
            <dd className="tabular-nums">{spot.dayTripHours || t.rowHoursEmpty}</dd>
          </div>
          {spot.closedDays && (
            <div className="spec-dl-row">
              <dt>{t.rowClosed}</dt>
              <dd>{spot.closedDays}</dd>
            </div>
          )}
          {spot.nearestStation && (
            <div className="spec-dl-row">
              <dt>{t.rowAccess}</dt>
              <dd>{spot.nearestStation}</dd>
            </div>
          )}
          {spot.springDetail && (
            <div className="spec-dl-row">
              <dt>{t.rowSpringDetail}</dt>
              <dd>{spot.springDetail}</dd>
            </div>
          )}
          {spot.address && (
            <div className="spec-dl-row">
              <dt>{t.rowAddress}</dt>
              <dd>{spot.address}</dd>
            </div>
          )}
          <div className="spec-dl-row">
            <dt>{t.rowCoords}</dt>
            <dd className="tabular-nums" style={{ color: 'var(--ink-3)' }}>
              {spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}
            </dd>
          </div>
        </dl>

        <p className="editorial-prose">{spotSummary(spot)}</p>

        {spot.batherTips && locale === 'zh-Hant' && (
          <div className="editorial-tip">
            <strong>{t.batherTipHeading}</strong>
            {spot.batherTips}
          </div>
        )}

        {spotCheckIns.length > 0 && (
          <div
            style={{
              marginTop: 14,
              padding: 12,
              background: 'var(--bg-passport)',
              border: '1px solid var(--line-2)',
              borderRadius: 'var(--r-sm)',
            }}
          >
            <p
              className="font-serif"
              style={{ margin: '0 0 10px', fontSize: 13.5, fontWeight: 700, color: 'var(--accent)' }}
            >
              {t.myCheckInsTitle(spotCheckIns.length)}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {spotCheckIns.map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    paddingBottom: 8,
                    borderBottom: '1px dashed var(--line-1)',
                  }}
                >
                  <HankoStamp
                    nameJa={rec.spotNameJa}
                    prefecture={rec.prefecture}
                    visitedAt={rec.visitedAt}
                    shape={rec.stampShape}
                    seed={rec.stampSeed}
                    size={62}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="tabular-nums" style={{ fontSize: 12, fontWeight: 600 }}>
                      {rec.visitedAt}
                      {rec.feePaid !== null && rec.feePaid !== undefined && (
                        <span style={{ color: 'var(--ink-3)', fontWeight: 400 }}>
                          {' '}
                          · {rec.feePaid === 0 ? t.freeLabel : `¥${rec.feePaid}`}
                        </span>
                      )}
                    </div>
                    {rec.tags.length > 0 && (
                      <div style={{ fontSize: 11.5, color: 'var(--ink-2)', marginTop: 2 }}>
                        {rec.tags.join(' · ')}
                      </div>
                    )}
                    {rec.memo && (
                      <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--ink-2)' }}>
                        {rec.memo}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="detail-links-row">
          <a href={googleMapsUrl} target="_blank" rel="noreferrer" className="text-link-btn">
            <Navigation size={12.5} />
            <span>{t.googleMapsFull}</span>
          </a>

          {spot.website && (
            <a href={spot.website} target="_blank" rel="noreferrer" className="text-link-btn">
              <ExternalLink size={12.5} />
              <span>{t.officialSite}</span>
            </a>
          )}

          {spot.wikipedia && (
            <a href={spot.wikipedia} target="_blank" rel="noreferrer" className="text-link-btn">
              <BookOpen size={12.5} />
              <span>{t.wikipediaLink}</span>
            </a>
          )}

          <button type="button" className="text-link-btn" onClick={() => onOpenEditSpot(spot)}>
            <PencilLine size={12.5} />
            <span>{t.supplementPromptBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
