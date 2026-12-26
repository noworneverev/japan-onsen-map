import React, { useState } from 'react';
import { Crosshair, MapPin, Save, X } from 'lucide-react';
import type {
  OnsenCategory,
  OnsenSpot,
  SpringQuality,
  TattooPolicy,
  TowelPolicy,
} from '../types/onsen';
import { CATEGORY_LIST, PREFECTURES, SPRING_QUALITIES } from '../data/japanMeta';
import { isValidJapanCoord, sanitizeExternalUrl } from '../utils/url';
import { useI18n } from '../i18n/I18nContext';

interface SpotEditorModalProps {
  mode: 'create' | 'edit';
  initialSpot?: OnsenSpot | null;
  pickedCoords: { lat: number; lng: number } | null;
  userCoords: { lat: number; lng: number } | null;
  onStartPickOnMap: () => void;
  onClose: () => void;
  onSave: (spot: OnsenSpot) => Promise<void>;
}

export const SpotEditorModal: React.FC<SpotEditorModalProps> = ({
  mode,
  initialSpot,
  pickedCoords,
  userCoords,
  onStartPickOnMap,
  onClose,
  onSave,
}) => {
  const { t, prefName } = useI18n();
  const [nameJa, setNameJa] = useState(initialSpot?.nameJa ?? '');
  const [nameZh, setNameZh] = useState(initialSpot?.nameZh ?? '');
  const [prefecture, setPrefecture] = useState(initialSpot?.prefecture ?? '群馬県');
  const [area, setArea] = useState(initialSpot?.area ?? '');
  const [address, setAddress] = useState(initialSpot?.address ?? '');
  const [lat, setLat] = useState(String(pickedCoords?.lat ?? initialSpot?.lat ?? 36.623));
  const [lng, setLng] = useState(String(pickedCoords?.lng ?? initialSpot?.lng ?? 138.596));
  const [category, setCategory] = useState<OnsenCategory>(initialSpot?.category ?? 'day_onsen');
  const [dayTripAvailable, setDayTripAvailable] = useState(initialSpot?.dayTripAvailable ?? true);
  const [adultFee, setAdultFee] = useState(
    initialSpot?.adultFee !== null && initialSpot?.adultFee !== undefined
      ? String(initialSpot.adultFee)
      : ''
  );
  const [feeNote, setFeeNote] = useState(initialSpot?.feeNote ?? '');
  const [springQuality, setSpringQuality] = useState<SpringQuality>(
    initialSpot?.springQuality ?? 'unknown'
  );
  const [springDetail, setSpringDetail] = useState(initialSpot?.springDetail ?? '');
  const [ph, setPh] = useState(initialSpot?.ph ? String(initialSpot.ph) : '');
  const [temperature, setTemperature] = useState(
    initialSpot?.temperature ? String(initialSpot.temperature) : ''
  );
  const [gensenKakenagashi, setGensenKakenagashi] = useState(
    initialSpot?.gensenKakenagashi ?? false
  );
  const [rotenburo, setRotenburo] = useState(initialSpot?.rotenburo ?? false);
  const [sauna, setSauna] = useState(initialSpot?.sauna ?? false);
  const [soapProvided, setSoapProvided] = useState<'yes' | 'no' | 'unknown'>(
    initialSpot?.soapProvided === true
      ? 'yes'
      : initialSpot?.soapProvided === false
        ? 'no'
        : 'unknown'
  );
  const [towelPolicy, setTowelPolicy] = useState<TowelPolicy>(
    initialSpot?.towelPolicy ?? 'unknown'
  );
  const [tattooPolicy, setTattooPolicy] = useState<TattooPolicy>(
    initialSpot?.tattooPolicy ?? 'unknown'
  );
  const [dayTripHours, setDayTripHours] = useState(initialSpot?.dayTripHours ?? '');
  const [closedDays, setClosedDays] = useState(initialSpot?.closedDays ?? '');
  const [nearestStation, setNearestStation] = useState(initialSpot?.nearestStation ?? '');
  const [website, setWebsite] = useState(initialSpot?.website ?? '');
  const [summary, setSummary] = useState(initialSpot?.summary ?? '');
  const [batherTips, setBatherTips] = useState(initialSpot?.batherTips ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (pickedCoords) {
      setLat(pickedCoords.lat.toFixed(5));
      setLng(pickedCoords.lng.toFixed(5));
      setFormError(null);
    }
  }, [pickedCoords]);

  const handleCategoryChange = (nextCat: OnsenCategory) => {
    setCategory(nextCat);
    setDayTripAvailable(nextCat !== 'ryokan_stay');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    const numLat = parseFloat(lat);
    const numLng = parseFloat(lng);
    if (!isValidJapanCoord(numLat, numLng)) {
      setFormError(t.errInvalidCoords);
      return;
    }

    let safeWebsite: string | undefined;
    if (website.trim()) {
      const cleaned = sanitizeExternalUrl(website);
      if (!cleaned) {
        setFormError(t.errInvalidUrl);
        return;
      }
      safeWebsite = cleaned;
    }

    setSaving(true);
    try {
      const parsedFee = adultFee.trim() === '' ? null : Math.max(0, Math.min(50000, parseInt(adultFee, 10)));
      const parsedPh = ph.trim() === '' ? undefined : parseFloat(ph);
      const parsedTemp = temperature.trim() === '' ? undefined : parseFloat(temperature);

      const spot: OnsenSpot = {
        ...(initialSpot ?? {}),
        id:
          mode === 'edit' && initialSpot
            ? initialSpot.id
            : `com-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        nameJa: (nameJa.trim() || nameZh.trim()).slice(0, 120),
        nameZh: (nameZh.trim() || nameJa.trim()).slice(0, 120),
        prefecture,
        area: (area.trim() || prefecture).slice(0, 80),
        address: address.trim().slice(0, 200) || undefined,
        lat: numLat,
        lng: numLng,
        category,
        dayTripAvailable,
        adultFee: parsedFee !== null && Number.isFinite(parsedFee) ? parsedFee : null,
        feeNote: feeNote.trim().slice(0, 160) || undefined,
        springQuality,
        springDetail: springDetail.trim().slice(0, 240) || undefined,
        ph: parsedPh && Number.isFinite(parsedPh) ? parsedPh : undefined,
        temperature: parsedTemp && Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        gensenKakenagashi,
        rotenburo,
        sauna,
        soapProvided: soapProvided === 'yes' ? true : soapProvided === 'no' ? false : null,
        towelPolicy,
        tattooPolicy,
        dayTripHours: dayTripHours.trim().slice(0, 160) || undefined,
        closedDays: closedDays.trim().slice(0, 120) || undefined,
        nearestStation: nearestStation.trim().slice(0, 160) || undefined,
        website: safeWebsite,
        summary: (summary.trim() || t.communityDefaultSummary).slice(0, 800),
        batherTips: batherTips.trim().slice(0, 500) || undefined,
        source: mode === 'edit' && initialSpot ? initialSpot.source : 'community',
        supplemented: mode === 'edit' ? true : undefined,
        // Clear any previous status alert once someone actively updates the record
        statusAlert: mode === 'edit' ? undefined : initialSpot?.statusAlert,
        statusReportedAt: mode === 'edit' ? undefined : initialSpot?.statusReportedAt,
        statusReportedBy: mode === 'edit' ? undefined : initialSpot?.statusReportedBy,
      };
      await onSave(spot);
      onClose();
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
        style={{ maxWidth: 560 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{mode === 'create' ? t.createSpotTitle : t.editSpotTitle}</h2>
          <button type="button" className="icon-ghost-btn" onClick={onClose} aria-label={t.closeLabel}>
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            {formError && (
              <div className="form-inline-error" role="alert">
                {formError}
              </div>
            )}

            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.namePrimaryLabel}</label>
                <input
                  className="field-input"
                  required
                  maxLength={120}
                  value={nameZh}
                  onChange={(e) => setNameZh(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.nameJaLabel}</label>
                <input
                  className="field-input"
                  required
                  maxLength={120}
                  value={nameJa}
                  onChange={(e) => setNameJa(e.target.value)}
                />
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.prefectureLabel} *</label>
                <select
                  className="field-select"
                  value={prefecture}
                  onChange={(e) => setPrefecture(e.target.value)}
                >
                  {PREFECTURES.map((p) => (
                    <option key={p.code} value={p.nameJa}>
                      {prefName(p.nameJa)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">{t.areaLabel}</label>
                <input
                  className="field-input"
                  maxLength={80}
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <label className="field-label">{t.coordsLabel}</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="text-link-btn"
                    style={{ padding: '3px 8px', fontSize: 11.5 }}
                    onClick={onStartPickOnMap}
                  >
                    <MapPin size={12} />
                    <span>{t.pickOnMapBtn}</span>
                  </button>
                  {userCoords && (
                    <button
                      type="button"
                      className="text-link-btn"
                      style={{ padding: '3px 8px', fontSize: 11.5 }}
                      onClick={() => {
                        setLat(userCoords.lat.toFixed(5));
                        setLng(userCoords.lng.toFixed(5));
                        setFormError(null);
                      }}
                    >
                      <Crosshair size={12} />
                      <span>{t.useGpsBtn}</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="field-row-2 keep-2">
                <input
                  className="field-input tabular-nums"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                />
                <input
                  className="field-input tabular-nums"
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.categoryLabel}</label>
              <div className="pop-chip-wrap">
                {CATEGORY_LIST.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`clean-chip ${category === cat.id ? 'active' : ''}`}
                    onClick={() => handleCategoryChange(cat.id)}
                  >
                    {t.categories[cat.id].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-row-3">
              <div className="field-group">
                <label className="field-label">{t.feeInputLabel}</label>
                <input
                  type="number"
                  min="0"
                  max="50000"
                  step="10"
                  className="field-input tabular-nums"
                  placeholder={t.actualFeePlaceholder}
                  value={adultFee}
                  onChange={(e) => setAdultFee(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.springQualityLabel}</label>
                <select
                  className="field-select"
                  value={springQuality}
                  onChange={(e) => setSpringQuality(e.target.value as SpringQuality)}
                >
                  {SPRING_QUALITIES.map((sq) => (
                    <option key={sq.id} value={sq.id}>
                      {t.springs[sq.id].name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">{t.tempPhLabel}</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    type="number"
                    step="0.1"
                    className="field-input tabular-nums"
                    placeholder="℃"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.1"
                    className="field-input tabular-nums"
                    placeholder="pH"
                    value={ph}
                    onChange={(e) => setPh(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.amenitiesLabel}</label>
              <div className="pop-chip-wrap">
                <button
                  type="button"
                  className={`clean-chip ${dayTripAvailable ? 'active' : ''}`}
                  onClick={() => setDayTripAvailable((v) => !v)}
                >
                  {t.dayTripCheck}
                </button>
                <button
                  type="button"
                  className={`clean-chip ${gensenKakenagashi ? 'active' : ''}`}
                  onClick={() => setGensenKakenagashi((v) => !v)}
                >
                  {t.gensenLabel}
                </button>
                <button
                  type="button"
                  className={`clean-chip ${rotenburo ? 'active' : ''}`}
                  onClick={() => setRotenburo((v) => !v)}
                >
                  {t.rotenburoLabel}
                </button>
                <button
                  type="button"
                  className={`clean-chip ${sauna ? 'active' : ''}`}
                  onClick={() => setSauna((v) => !v)}
                >
                  {t.saunaLabel}
                </button>
              </div>
            </div>

            <div className="field-row-3">
              <div className="field-group">
                <label className="field-label">{t.chkSoap}</label>
                <select
                  className="field-select"
                  value={soapProvided}
                  onChange={(e) => setSoapProvided(e.target.value as 'yes' | 'no' | 'unknown')}
                >
                  <option value="unknown">{t.valUnlisted}</option>
                  <option value="yes">{t.valProvided}</option>
                  <option value="no">{t.valBringOwn}</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">{t.chkTowel}</label>
                <select
                  className="field-select"
                  value={towelPolicy}
                  onChange={(e) => setTowelPolicy(e.target.value as TowelPolicy)}
                >
                  <option value="unknown">{t.towelPolicies.unknown}</option>
                  <option value="bring_own">{t.towelPolicies.bring_own}</option>
                  <option value="rental">{t.towelPolicies.rental}</option>
                  <option value="included">{t.towelPolicies.included}</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">{t.chkTattoo}</label>
                <select
                  className="field-select"
                  value={tattooPolicy}
                  onChange={(e) => setTattooPolicy(e.target.value as TattooPolicy)}
                >
                  <option value="unknown">{t.tattooPolicies.unknown}</option>
                  <option value="ok">{t.tattooPolicies.ok}</option>
                  <option value="cover_sticker">{t.tattooPolicies.cover_sticker}</option>
                  <option value="no">{t.tattooPolicies.no}</option>
                </select>
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.hoursLabel}</label>
                <input
                  className="field-input"
                  maxLength={160}
                  placeholder="07:00–21:00"
                  value={dayTripHours}
                  onChange={(e) => setDayTripHours(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.closedLabel}</label>
                <input
                  className="field-input"
                  maxLength={120}
                  value={closedDays}
                  onChange={(e) => setClosedDays(e.target.value)}
                />
              </div>
            </div>

            {/* 4 independent fields (fixes previous feeNote/website & springDetail/address state collision!) */}
            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.feeNoteLabel}</label>
                <input
                  className="field-input"
                  maxLength={160}
                  value={feeNote}
                  onChange={(e) => setFeeNote(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.websiteLabel}</label>
                <input
                  type="url"
                  className="field-input"
                  maxLength={300}
                  placeholder="https://"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.accessLabel}</label>
                <input
                  className="field-input"
                  maxLength={160}
                  value={nearestStation}
                  onChange={(e) => setNearestStation(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.addressLabel}</label>
                <input
                  className="field-input"
                  maxLength={200}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.summaryLabel}</label>
              <textarea
                className="field-textarea"
                rows={2}
                maxLength={800}
                placeholder={t.summaryPlaceholder}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label className="field-label">{t.tipsLabel}</label>
                <input
                  className="field-input"
                  maxLength={500}
                  placeholder={t.tipsPlaceholder}
                  value={batherTips}
                  onChange={(e) => setBatherTips(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label">{t.springDetailLabel}</label>
                <input
                  className="field-input"
                  maxLength={240}
                  value={springDetail}
                  onChange={(e) => setSpringDetail(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn-outline" onClick={onClose}>
              {t.cancel}
            </button>
            <button type="submit" className="btn-vermilion" disabled={saving}>
              <Save size={14} />
              <span>
                {saving ? t.savingBusy : mode === 'create' ? t.publishSpotBtn : t.saveEditBtn}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
