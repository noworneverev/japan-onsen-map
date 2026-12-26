import React from 'react';
import { ExternalLink, Route, X } from 'lucide-react';
import type { OnsenSpot } from '../types/onsen';
import { buildMultiStopRouteUrl } from '../utils/exportFormats';
import { useI18n } from '../i18n/I18nContext';

interface TripRouteBarProps {
  spots: OnsenSpot[];
  drawerCollapsed: boolean;
  onRemoveSpot: (spotId: string) => void;
  onClearAll: () => void;
  onSelectSpot: (spot: OnsenSpot) => void;
}

export const TripRouteBar: React.FC<TripRouteBarProps> = ({
  spots,
  drawerCollapsed,
  onRemoveSpot,
  onClearAll,
  onSelectSpot,
}) => {
  const { t, spotTitle } = useI18n();
  if (spots.length === 0) return null;

  const routeUrl = buildMultiStopRouteUrl(spots, 'driving');

  return (
    <div
      className={`trip-route-bar ${drawerCollapsed ? 'drawer-collapsed' : ''}`}
      role="region"
      aria-label={t.tripBarTitle(spots.length)}
    >
      <div className="trip-route-head">
        <span className="trip-route-title">
          <Route size={13.5} />
          <span className="tabular-nums">{t.tripBarTitle(spots.length)}</span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <a
            href={routeUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-vermilion"
            style={{ height: 28, fontSize: 11.5, padding: '0 10px' }}
          >
            <span>{t.tripOpenRouteBtn}</span>
            <ExternalLink size={11.5} />
          </a>
          <button
            type="button"
            className="icon-ghost-btn"
            style={{ fontSize: 11.5, padding: '2px 5px' }}
            onClick={onClearAll}
            title={t.tripClearBtn}
          >
            {t.tripClearBtn}
          </button>
        </div>
      </div>

      <div className="trip-route-stops">
        {spots.map((s, idx) => (
          <span key={s.id} className="trip-stop-chip">
            <button
              type="button"
              className="trip-stop-name"
              onClick={() => onSelectSpot(s)}
            >
              <span className="tabular-nums" style={{ color: 'var(--ink-3)', marginRight: 3 }}>
                {idx + 1}.
              </span>
              {spotTitle(s)}
            </button>
            <button
              type="button"
              className="trip-stop-rm"
              onClick={() => onRemoveSpot(s.id)}
              aria-label={t.closeLabel}
            >
              <X size={11} />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
};
