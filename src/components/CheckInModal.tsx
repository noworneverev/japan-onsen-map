import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, MapPin, Stamp, X } from 'lucide-react';
import type {
  CheckInRecord,
  CrowdLevel,
  OnsenSpot,
  StampShape,
  WaterTempFeel,
} from '../types/onsen';
import { SPRING_MAP, haversineKm } from '../data/japanMeta';
import { formatLocalDate } from '../utils/url';
import { useI18n } from '../i18n/I18nContext';
import { HankoStamp } from './HankoStamp';

interface CheckInModalProps {
  spot: OnsenSpot;
  userCoords: { lat: number; lng: number } | null;
  onClose: () => void;
  onSubmit: (record: CheckInRecord) => Promise<void>;
  onGoToPassport: () => void;
}

const STAMP_SHAPE_IDS: StampShape[] = ['circle', 'square', 'octagon', 'gourd', 'oval'];
const TEMP_IDS: WaterTempFeel[] = ['lukewarm', 'just_right', 'hot', 'scalding'];
const CROWD_IDS: CrowdLevel[] = ['empty', 'moderate', 'busy'];

export const CheckInModal: React.FC<CheckInModalProps> = ({
  spot,
  userCoords,
  onClose,
  onSubmit,
  onGoToPassport,
}) => {
  const { t, spotTitle, prefName } = useI18n();
  const today = formatLocalDate();
  const [visitedAt, setVisitedAt] = useState(today);
  const [feePaid, setFeePaid] = useState(
    spot.adultFee !== null && spot.adultFee !== undefined ? String(spot.adultFee) : ''
  );
  const [waterTempFeel, setWaterTempFeel] = useState<WaterTempFeel>('just_right');
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>('moderate');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [memo, setMemo] = useState('');
  const [stampShape, setStampShape] = useState<StampShape>(() => {
    let h = 0;
    for (let i = 0; i < spot.id.length; i++) h = (h * 31 + spot.id.charCodeAt(i)) >>> 0;
    return STAMP_SHAPE_IDS[h % STAMP_SHAPE_IDS.length];
  });
  const [saving, setSaving] = useState(false);
  const [completedRecord, setCompletedRecord] = useState<CheckInRecord | null>(null);

  const distKm = useMemo(() => {
    if (!userCoords) return null;
    return haversineKm(userCoords.lat, userCoords.lng, spot.lat, spot.lng);
  }, [userCoords, spot.lat, spot.lng]);

  const gpsVerified = distKm !== null && distKm <= 1.5;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const seed = Math.floor(Date.now() % 100000);
    const parsedFee = feePaid.trim() === '' ? spot.adultFee : Number(feePaid);

    const record: CheckInRecord = {
      id: `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      spotId: spot.id,
      spotNameJa: spot.nameJa,
      spotNameZh: spot.nameZh,
      prefecture: spot.prefecture,
      area: spot.area,
      category: spot.category,
      springQuality: spot.springQuality,
      visitedAt,
      createdAt: new Date().toISOString(),
      feePaid: Number.isFinite(parsedFee) ? parsedFee : null,
      waterTempFeel,
      crowdLevel,
      tags: selectedTags,
      memo: memo.trim(),
      gpsVerified,
      stampSeed: seed,
      stampShape,
    };

    try {
      await onSubmit(record);
      setCompletedRecord(record);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{completedRecord ? t.checkInDoneTitle : t.checkInModalTitle}</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose} aria-label={t.closeLabel}>
            <X size={18} />
          </button>
        </div>

        {completedRecord ? (
          <>
            <div
              className="modal-body"
              style={{ alignItems: 'center', textAlign: 'center', padding: '26px 20px' }}
            >
              <div className="stamp-celebration-seal">
                <HankoStamp
                  nameJa={completedRecord.spotNameJa}
                  prefecture={completedRecord.prefecture}
                  visitedAt={completedRecord.visitedAt}
                  springLabel={
                    completedRecord.springQuality !== 'unknown'
                      ? SPRING_MAP[completedRecord.springQuality].nameJa
                      : undefined
                  }
                  shape={completedRecord.stampShape}
                  seed={completedRecord.stampSeed}
                  size={164}
                />
              </div>
              <h3 className="font-serif" style={{ fontSize: 19, margin: '8px 0 2px' }}>
                {spotTitle(spot)}
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-3)' }}>
                {t.checkInDoneSub(prefName(completedRecord.prefecture))}
              </p>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn-outline" onClick={onClose}>
                {t.continueMap}
              </button>
              <button
                type="button"
                className="btn-vermilion"
                onClick={() => {
                  onClose();
                  onGoToPassport();
                }}
              >
                <BookOpen size={15} />
                <span>{t.openPassportBtn}</span>
              </button>
            </div>
          </>
        ) : (
          <form className="modal-form" onSubmit={handleConfirm}>
            <div className="modal-body">
              <div
                style={{
                  padding: '10px 12px',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--line-1)',
                  borderRadius: 'var(--r-xs)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div className="font-serif" style={{ fontSize: 15.5, fontWeight: 700 }}>
                    {spotTitle(spot)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                    {spot.nameJa} · {prefName(spot.prefecture)}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 11.5,
                    color: gpsVerified ? 'var(--ink-1)' : 'var(--ink-3)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    flexShrink: 0,
                  }}
                >
                  {gpsVerified ? <CheckCircle2 size={13} /> : <MapPin size={13} />}
                  <span>{gpsVerified ? t.gpsVerified : t.manualLog}</span>
                </span>
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label className="field-label">{t.visitDateLabel}</label>
                  <input
                    type="date"
                    className="field-input tabular-nums"
                    value={visitedAt}
                    max={today}
                    onChange={(e) => setVisitedAt(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">{t.actualFeeLabel}</label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    className="field-input tabular-nums"
                    placeholder={t.actualFeePlaceholder}
                    value={feePaid}
                    onChange={(e) => setFeePaid(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.waterTempLabel}</label>
                <div className="seg-group">
                  {TEMP_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-item ${waterTempFeel === id ? 'active' : ''}`}
                      onClick={() => setWaterTempFeel(id)}
                    >
                      {t.waterTemps[id]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.crowdLabel}</label>
                <div className="seg-group">
                  {CROWD_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-item ${crowdLevel === id ? 'active' : ''}`}
                      onClick={() => setCrowdLevel(id)}
                    >
                      {t.crowdLevels[id]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.quickTagsLabel}</label>
                <div className="pop-chip-wrap">
                  {t.presetTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`clean-chip ${active ? 'active' : ''}`}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.stampShapeLabel}</label>
                <div className="seg-group">
                  {STAMP_SHAPE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-item ${stampShape === id ? 'active' : ''}`}
                      onClick={() => setStampShape(id)}
                    >
                      {t.stampShapes[id]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">{t.memoLabel}</label>
                <textarea
                  className="field-textarea"
                  rows={3}
                  placeholder={t.memoPlaceholder}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-foot">
              <button type="button" className="btn-outline" onClick={onClose}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-vermilion" disabled={saving}>
                <Stamp size={15} />
                <span>{saving ? t.stampingBusy : t.confirmStampBtn}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
