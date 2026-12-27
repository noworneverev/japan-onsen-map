import React from 'react';
import { Navigation, Route, Stamp, X } from 'lucide-react';
import type { OnsenSpot } from '../types/onsen';
import { CATEGORY_MAP } from '../data/japanMeta';
import { evaluateOpenStatus, type JapanNow } from '../utils/openHours';
import { useI18n } from '../i18n/I18nContext';

interface QuickPreviewCardProps {
  spot: OnsenSpot;
  jstNow: JapanNow;
  inTripRoute: boolean;
  onClose: () => void;
  onOpenDetails: (spot: OnsenSpot) => void;
  onOpenCheckIn: (spot: OnsenSpot) => void;
  onToggleTripSpot: (spot: OnsenSpot) => void;
}

export const QuickPreviewCard: React.FC<QuickPreviewCardProps> = ({
  spot,
  jstNow,
  inTripRoute,
  onClose,
  onOpenDetails,
  onOpenCheckIn,
  onToggleTripSpot,
}) => {
  const { t, prefName, spotTitle, formatSpotFee } = useI18n();
  const openInfo = evaluateOpenStatus(spot.dayTripHours, spot.closedDays, jstNow);

  return (
    <div className="quick-preview-card" role="region" aria-label={spotTitle(spot)}>
      <div className="qp-top">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2, flexWrap: 'wrap' }}>
            <span
              className="onsen-cat-dot"
              style={{ background: CATEGORY_MAP[spot.category].color }}
            />
            <span style={{ fontSize: 11.5, color: 'var(--ink-2)', fontWeight: 600 }}>
              {t.categories[spot.category].short}
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
              · {prefName(spot.prefecture)}
            </span>
            {spot.springQuality !== 'unknown' && (
              <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                · {t.springs[spot.springQuality].name}
              </span>
            )}
          </div>
          <h3 className="qp-title">{spotTitle(spot)}</h3>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <span className="onsen-row-fee">
            {spot.dayTripAvailable
              ? formatSpotFee(spot.adultFee, spot.feeNote)
              : t.stayOnly}
          </span>
          <button
            type="button"
            className="icon-ghost-btn"
            onClick={onClose}
            aria-label={t.closeLabel}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="qp-meta">
        {openInfo.state !== 'unknown' && (
          <span
            className={
              openInfo.state === 'open'
                ? 'open-status-open'
                : openInfo.state === 'closing_soon'
                  ? 'open-status-soon'
                  : 'open-status-closed'
            }
          >
            {openInfo.state === 'open'
              ? t.statusOpen(openInfo.closesAt)
              : openInfo.state === 'closing_soon'
                ? t.statusClosingSoon(openInfo.minsLeft ?? 30)
                : t.statusClosed}
          </span>
        )}
        {spot.dayTripHours && (
          <span className="tabular-nums" style={{ color: 'var(--ink-3)' }}>
            {spot.dayTripHours}
          </span>
        )}
        {spot.gensenKakenagashi && <span>· {t.gensenLabel}</span>}
        {spot.soapProvided === false && (
          <span style={{ color: 'var(--accent)' }}>
            · {t.chkSoap}: {t.valBringOwn}
          </span>
        )}
      </div>

      <div className="qp-actions">
        <button
          type="button"
          className="btn-outline"
          style={{ height: 36, fontSize: 13 }}
          onClick={() => onOpenDetails(spot)}
        >
          <span>{t.viewDetailsBtn}</span>
        </button>
        <button
          type="button"
          className="btn-vermilion"
          style={{ height: 36, fontSize: 13 }}
          onClick={() => onOpenCheckIn(spot)}
        >
          <Stamp size={14} />
          <span>{t.quickCheckInBtn}</span>
        </button>
        <button
          type="button"
          className={`btn-outline ${inTripRoute ? 'active' : ''}`}
          style={{ height: 36, fontSize: 12.5, padding: '0 10px' }}
          onClick={() => onToggleTripSpot(spot)}
          title={inTripRoute ? t.tripAddedBtn : t.tripAddBtn}
          aria-label={inTripRoute ? t.tripAddedBtn : t.tripAddBtn}
        >
          <Route size={14} />
          <span className="qp-hop-label">{inTripRoute ? t.tripAddedBtn : t.tripAddBtn}</span>
        </button>
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}&travelmode=transit`}
          target="_blank"
          rel="noreferrer"
          className="btn-outline"
          style={{ height: 36, fontSize: 13 }}
          title={t.routeTransit}
        >
          <Navigation size={14} />
          <span>{t.quickRouteBtn}</span>
        </a>
      </div>
    </div>
  );
};
