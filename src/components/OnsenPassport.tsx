import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import type { CheckInRecord, SpringQuality, UserProfile } from '../types/onsen';
import {
  PREFECTURES,
  SPRING_MAP,
  SPRING_QUALITIES,
  getOnsenRank,
} from '../data/japanMeta';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { HankoStamp } from './HankoStamp';

interface OnsenPassportProps {
  user: UserProfile | null;
  checkIns: CheckInRecord[];
  onDeleteCheckIn: (id: string) => Promise<void>;
  onJumpToSpot: (spotId: string) => void;
  onFilterByPrefecture: (prefecture: string) => void;
  onFilterBySpring: (spring: SpringQuality) => void;
  onOpenAccount: () => void;
  onBackToMap: () => void;
}

const STAMPS_PER_PAGE = 6;

export const OnsenPassport: React.FC<OnsenPassportProps> = ({
  user,
  checkIns,
  onDeleteCheckIn,
  onJumpToSpot,
  onFilterByPrefecture,
  onFilterBySpring,
  onOpenAccount,
  onBackToMap,
}) => {
  const { t, locale, prefName, prefShort } = useI18n();
  const { themeMeta } = useTheme();
  const [subTab, setSubTab] = useState<'stamps' | 'prefectures' | 'springs'>('stamps');
  const [pageIdx, setPageIdx] = useState(0);
  const [activeRecord, setActiveRecord] = useState<CheckInRecord | null>(null);
  const cartogramScrollRef = useRef<HTMLDivElement | null>(null);

  // Auto-focus Honshu/Kanto/Hokkaido instead of blank top-left ocean when opening cartogram on narrow screens
  useEffect(() => {
    if (subTab !== 'prefectures') return;
    const el = cartogramScrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) * 0.72);
    }
  }, [subTab]);

  useEffect(() => {
    if (!activeRecord) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setActiveRecord(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeRecord]);

  const stats = useMemo(() => {
    const uniqueSpots = new Set(checkIns.map((c) => c.spotId));
    const prefCounts = new Map<string, number>();
    const springCounts = new Map<SpringQuality, number>();
    let totalYen = 0;

    for (const rec of checkIns) {
      prefCounts.set(rec.prefecture, (prefCounts.get(rec.prefecture) ?? 0) + 1);
      if (rec.springQuality !== 'unknown') {
        springCounts.set(rec.springQuality, (springCounts.get(rec.springQuality) ?? 0) + 1);
      }
      if (typeof rec.feePaid === 'number' && rec.feePaid > 0) {
        totalYen += rec.feePaid;
      }
    }

    return {
      totalCheckIns: checkIns.length,
      uniqueSpotCount: uniqueSpots.size,
      prefCount: prefCounts.size,
      prefCounts,
      springCounts,
      totalYen,
    };
  }, [checkIns]);

  const { current: rank, next: nextRank } = getOnsenRank(stats.uniqueSpotCount);
  const rankMeta = t.ranks[rank.level] ?? t.ranks[0];
  const nextRankMeta = nextRank ? t.ranks[nextRank.level] : null;
  const progressPct = nextRank
    ? Math.min(
        100,
        Math.round(
          ((stats.uniqueSpotCount - rank.minUniqueSpots) /
            Math.max(1, nextRank.minUniqueSpots - rank.minUniqueSpots)) *
            100
        )
      )
    : 100;

  const chronological = useMemo(
    () => [...checkIns].sort((a, b) => a.visitedAt.localeCompare(b.visitedAt)),
    [checkIns]
  );

  const totalPages = Math.max(1, Math.ceil((chronological.length + 1) / STAMPS_PER_PAGE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const pageSlots = Array.from({ length: STAMPS_PER_PAGE }, (_, i) => {
    const absIdx = safePage * STAMPS_PER_PAGE + i;
    return { slotNo: absIdx + 1, record: chronological[absIdx] ?? null };
  });

  const recDisplayName = (rec: CheckInRecord) =>
    locale === 'zh-Hant' ? rec.spotNameZh || rec.spotNameJa : rec.spotNameJa;

  const holderDisplayName =
    !user || (user.isDemo && user.displayName === '日歸湯旅人' && locale !== 'zh-Hant')
      ? t.guestHolderName
      : user.displayName;

  const handleExportCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = themeMeta.passportCover;
    ctx.fillRect(0, 0, 380, 640);
    ctx.strokeStyle = themeMeta.passportFoil;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(24, 24, 332, 592);

    ctx.fillStyle = themeMeta.passportFoil;
    ctx.textAlign = 'center';
    ctx.font = '700 32px serif';
    ctx.fillText(t.passportCoverTitle, 190, 120);
    ctx.font = '500 15px sans-serif';
    ctx.fillText(t.passportCoverSub, 190, 150);

    ctx.beginPath();
    ctx.arc(190, 305, 82, 0, Math.PI * 2);
    ctx.fillStyle = themeMeta.passportPaper;
    ctx.fill();
    ctx.strokeStyle = themeMeta.previewAccent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = themeMeta.previewAccent;
    ctx.font = '700 70px serif';
    ctx.fillText('♨', 190, 330);

    ctx.fillStyle = themeMeta.passportFoil;
    ctx.font = '700 25px serif';
    ctx.fillText(rankMeta.title, 190, 470);
    ctx.font = '500 16px sans-serif';
    ctx.fillText(rankMeta.subtitle, 190, 502);

    ctx.fillStyle = themeMeta.passportPaper;
    ctx.fillRect(380, 0, 700, 640);

    ctx.fillStyle = themeMeta.previewInk;
    ctx.textAlign = 'left';
    ctx.font = '700 28px serif';
    ctx.fillText(holderDisplayName, 430, 96);

    ctx.fillStyle = '#8C8880';
    ctx.font = '500 16px monospace';
    ctx.fillText(
      `${t.passportNoPrefix} ${user?.passportNumber || 'JP-LOCAL-001'}  ${t.issuedPrefix} ${
        user?.issuedAt || new Date().toISOString().slice(0, 10)
      }`,
      430,
      128
    );

    ctx.strokeStyle = '#D2CEC4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(430, 152);
    ctx.lineTo(1030, 152);
    ctx.stroke();

    const kpis = [
      { label: t.statUniqueSpots(stats.totalCheckIns), val: `${stats.uniqueSpotCount}${t.statUnitSpot ? ` ${t.statUnitSpot}` : ''}` },
      { label: t.statPrefectures, val: `${stats.prefCount} / 47` },
      { label: t.statSprings, val: `${stats.springCounts.size} / 10` },
      { label: t.statTotalYen, val: `¥${stats.totalYen.toLocaleString('ja-JP')}` },
    ];
    kpis.forEach((k, idx) => {
      const bx = 430 + (idx % 2) * 305;
      const by = 185 + Math.floor(idx / 2) * 110;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx, by, 285, 90);
      ctx.strokeStyle = '#E6E3DC';
      ctx.strokeRect(bx, by, 285, 90);
      ctx.fillStyle = '#8C8880';
      ctx.font = '500 14px sans-serif';
      ctx.fillText(k.label, bx + 18, by + 30);
      ctx.fillStyle = '#1C1B19';
      ctx.font = '700 28px serif';
      ctx.fillText(k.val, bx + 18, by + 68);
    });

    const recent = [...checkIns].slice(0, 4);
    recent.forEach((rec, i) => {
      ctx.fillStyle = '#B83B28';
      ctx.font = '700 14px serif';
      ctx.fillText('●', 430, 466 + i * 31);
      ctx.fillStyle = '#1C1B19';
      ctx.font = '500 16px sans-serif';
      ctx.fillText(
        `${rec.visitedAt}  ${recDisplayName(rec)} (${prefName(rec.prefecture)})`,
        452,
        466 + i * 31
      );
    });

    ctx.fillStyle = '#8C8880';
    ctx.font = '500 13px sans-serif';
    ctx.fillText(t.appFullTitle, 430, 608);

    const link = document.createElement('a');
    link.download = `yucho-passport-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="passport-overlay">
      <div className="passport-inner">
        <div className="passport-nav-bar">
          <button type="button" className="btn-outline" style={{ height: 36 }} onClick={onBackToMap}>
            <ArrowLeft size={15} />
            <span>{t.backToMap}</span>
          </button>

          <button type="button" className="btn-outline" style={{ height: 36 }} onClick={handleExportCard}>
            <Download size={14} />
            <span>{t.exportCardBtn}</span>
          </button>
        </div>

        <section className="passport-book">
          <div className="passport-cover">
            <div className="passport-cover-inner">
              <div>
                <div className="passport-cover-title">{t.passportCoverTitle}</div>
                <div className="passport-cover-sub">{t.passportCoverSub}</div>
              </div>

              <svg width="74" height="74" viewBox="0 0 128 128" aria-hidden="true">
                <circle cx="64" cy="64" r="56" fill="var(--bg-passport)" />
                <circle cx="64" cy="64" r="49" fill="none" stroke="var(--accent)" strokeWidth="3" />
                <path d="M46 58c0-7 4.5-10 4.5-16s-4.5-9-4.5-16" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
                <path d="M64 55c0-7 4.5-10 4.5-17s-4.5-10-4.5-17" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
                <path d="M82 58c0-7 4.5-10 4.5-16s-4.5-9-4.5-16" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
                <path d="M34 75c0 10 13 17 30 17s30-7 30-17c0-5-5-10-14-12.5" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
                <path d="M48 62.5C39 65 34 70 34 75" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
              </svg>

              <div>
                <div className="passport-rank-tag">{rankMeta.title}</div>
                <div style={{ fontSize: 11, marginTop: 5, opacity: 0.78 }}>{rankMeta.subtitle}</div>
              </div>
            </div>
          </div>

          <div className="passport-info-page">
            <div className="holder-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 200px' }}>
                <div className="holder-avatar">
                  {user?.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName} />
                  ) : (
                    <span>{(user?.displayName || '湯').slice(0, 1)}</span>
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <h1 className="font-serif" style={{ fontSize: 17.5, margin: 0, lineHeight: 1.3 }}>
                    {holderDisplayName}
                  </h1>
                  <div className="holder-meta-line tabular-nums">
                    <span>
                      {t.passportNoPrefix} {user?.passportNumber || 'JP-LOCAL-001'}
                    </span>
                    <span>
                      {t.issuedPrefix} {user?.issuedAt || new Date().toISOString().slice(0, 10)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="text-link-btn"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={onOpenAccount}
              >
                {user && !user.isDemo ? t.googleSynced : t.accountSyncBtn}
              </button>
            </div>

            <div className="passport-stats">
              <div className="p-stat">
                <div className="p-stat-val">
                  {stats.uniqueSpotCount}
                  {t.statUnitSpot && <small> {t.statUnitSpot}</small>}
                </div>
                <div className="p-stat-lbl">{t.statUniqueSpots(stats.totalCheckIns)}</div>
              </div>
              <div className="p-stat">
                <div className="p-stat-val">
                  {stats.prefCount} <small>/ 47</small>
                </div>
                <div className="p-stat-lbl">{t.statPrefectures}</div>
              </div>
              <div className="p-stat">
                <div className="p-stat-val">
                  {stats.springCounts.size} <small>/ 10</small>
                </div>
                <div className="p-stat-lbl">{t.statSprings}</div>
              </div>
              <div className="p-stat">
                <div className="p-stat-val">¥{stats.totalYen.toLocaleString('ja-JP')}</div>
                <div className="p-stat-lbl">{t.statTotalYen}</div>
              </div>
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: 'var(--ink-2)',
                  marginBottom: 5,
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  {t.currentRankLabel}: <strong>{rankMeta.title}</strong>
                </span>
                <span className="tabular-nums">
                  {nextRank && nextRankMeta
                    ? t.nextRankRemaining(
                        nextRankMeta.title,
                        Math.max(0, nextRank.minUniqueSpots - stats.uniqueSpotCount)
                      )
                    : t.maxRankReached}
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-bar" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <div className="tab-bar">
          <button
            type="button"
            className={`tab-btn ${subTab === 'stamps' ? 'active' : ''}`}
            onClick={() => setSubTab('stamps')}
          >
            {t.tabStamps(checkIns.length)}
          </button>
          <button
            type="button"
            className={`tab-btn ${subTab === 'prefectures' ? 'active' : ''}`}
            onClick={() => setSubTab('prefectures')}
          >
            {t.tabPrefectures(stats.prefCount)}
          </button>
          <button
            type="button"
            className={`tab-btn ${subTab === 'springs' ? 'active' : ''}`}
            onClick={() => setSubTab('springs')}
          >
            {t.tabSprings(stats.springCounts.size)}
          </button>
        </div>

        {subTab === 'stamps' && (
          <div className="booklet-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 12,
                marginBottom: 16,
                borderBottom: '1px solid var(--line-1)',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span className="font-serif" style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: '0.04em' }}>
                {t.bookletPageTitle(safePage + 1, totalPages)}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="text-link-btn"
                  disabled={safePage === 0}
                  style={{ opacity: safePage === 0 ? 0.35 : 1 }}
                  onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft size={14} />
                  <span>{t.prevPage}</span>
                </button>
                <button
                  type="button"
                  className="text-link-btn"
                  disabled={safePage >= totalPages - 1}
                  style={{ opacity: safePage >= totalPages - 1 ? 0.35 : 1 }}
                  onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
                >
                  <span>{t.nextPage}</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="stamp-grid">
              {pageSlots.map(({ slotNo, record }) =>
                record ? (
                  <button
                    key={record.id}
                    type="button"
                    className="stamp-cell filled"
                    onClick={() => setActiveRecord(record)}
                  >
                    <span className="stamp-cell-no">No.{String(slotNo).padStart(2, '0')}</span>
                    <HankoStamp
                      nameJa={record.spotNameJa}
                      prefecture={record.prefecture}
                      visitedAt={record.visitedAt}
                      springLabel={
                        record.springQuality !== 'unknown'
                          ? SPRING_MAP[record.springQuality].nameJa
                          : undefined
                      }
                      shape={record.stampShape}
                      seed={record.stampSeed}
                      size={114}
                    />
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {recDisplayName(record)}
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                      {prefName(record.prefecture)} · {record.visitedAt}
                    </div>
                  </button>
                ) : (
                  <div key={slotNo} className="stamp-cell">
                    <span className="stamp-cell-no">No.{String(slotNo).padStart(2, '0')}</span>
                    <span
                      className="font-serif"
                      style={{ fontSize: 13, color: 'var(--ink-3)', letterSpacing: '0.08em' }}
                    >
                      {t.stampEmpty}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {subTab === 'prefectures' && (
          <div className="cartogram-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2 className="font-serif" style={{ margin: 0, fontSize: 16 }}>
                  {t.prefMapTitle}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ink-3)' }}>
                  {t.prefMapSub}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--ink-3)' }}>
                <span>{t.legendUnvisited}</span>
                <span style={{ width: 12, height: 12, borderRadius: 2, background: '#F2C8BE', display: 'inline-block' }} />
                <span>{t.legend1}</span>
                <span style={{ width: 12, height: 12, borderRadius: 2, background: '#D16852', display: 'inline-block' }} />
                <span>{t.legend23}</span>
                <span style={{ width: 12, height: 12, borderRadius: 2, background: '#962E1E', display: 'inline-block' }} />
                <span>{t.legend4}</span>
              </div>
            </div>

            <div ref={cartogramScrollRef} className="cartogram-scroll">
              <div className="cartogram-grid">
                {PREFECTURES.map((pref) => {
                  const count = stats.prefCounts.get(pref.nameJa) ?? 0;
                  const lv = count >= 4 ? 'lv3' : count >= 2 ? 'lv2' : count === 1 ? 'lv1' : '';
                  const shortLbl = prefShort(pref.nameJa);
                  return (
                    <button
                      key={pref.code}
                      type="button"
                      className={`pref-tile ${lv}`}
                      style={{ gridRow: pref.row + 1, gridColumn: pref.col + 1 }}
                      title={`${prefName(pref.nameJa)} (${count})`}
                      onClick={() => onFilterByPrefecture(pref.nameJa)}
                    >
                      <span style={shortLbl.length >= 3 ? { fontSize: 9.5 } : undefined}>
                        {shortLbl}
                      </span>
                      {count > 0 && (
                        <span className="tabular-nums" style={{ fontSize: 9, opacity: 0.9 }}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {subTab === 'springs' && (
          <div className="spring-grid">
            {SPRING_QUALITIES.filter((sq) => sq.id !== 'unknown').map((sq) => {
              const sqL = t.springs[sq.id];
              const count = stats.springCounts.get(sq.id) ?? 0;
              const collected = count > 0;
              return (
                <div key={sq.id} className={`spring-card ${collected ? 'collected' : ''}`}>
                  <div className="spring-seal">
                    {collected ? t.springCollected : t.springUncollected}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                      <strong className="font-serif" style={{ fontSize: 14.5 }}>
                        {sqL.name}
                        <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--ink-3)', marginLeft: 6 }}>
                          {sqL.nickname}
                        </span>
                      </strong>
                      {collected ? (
                        <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                          {t.visitsSuffix(count)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--ink-2)',
                            fontSize: 11.5,
                            textDecoration: 'underline',
                            padding: 0,
                          }}
                          onClick={() => onFilterBySpring(sq.id)}
                        >
                          {t.findOnMap}
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-3)', margin: '2px 0 3px' }}>
                      {sqL.look}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.5 }}>
                      {sqL.feeling}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {activeRecord && (
        <div className="modal-backdrop" onClick={() => setActiveRecord(null)}>
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t.recordDetailTitle}</h2>
              <button
                type="button"
                className="icon-ghost-btn"
                onClick={() => setActiveRecord(null)}
                aria-label={t.closeLabel}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ alignItems: 'center', textAlign: 'center' }}>
              <HankoStamp
                nameJa={activeRecord.spotNameJa}
                prefecture={activeRecord.prefecture}
                visitedAt={activeRecord.visitedAt}
                springLabel={
                  activeRecord.springQuality !== 'unknown'
                    ? SPRING_MAP[activeRecord.springQuality].nameJa
                    : undefined
                }
                shape={activeRecord.stampShape}
                seed={activeRecord.stampSeed}
                size={150}
              />
              <div>
                <h3 className="font-serif" style={{ margin: '4px 0 2px', fontSize: 18 }}>
                  {recDisplayName(activeRecord)}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                  {activeRecord.spotNameJa} · {prefName(activeRecord.prefecture)}
                </div>
              </div>

              <dl className="spec-dl" style={{ width: '100%', textAlign: 'left', marginBottom: 0 }}>
                <div className="spec-dl-row">
                  <dt>{t.recordDate}</dt>
                  <dd className="tabular-nums">
                    {activeRecord.visitedAt}
                    {activeRecord.gpsVerified ? ` (${t.gpsVerified})` : ''}
                  </dd>
                </div>
                <div className="spec-dl-row">
                  <dt>{t.recordFee}</dt>
                  <dd className="tabular-nums">
                    {activeRecord.feePaid !== null && activeRecord.feePaid !== undefined
                      ? activeRecord.feePaid === 0
                        ? t.freeLabel
                        : `¥${activeRecord.feePaid.toLocaleString('ja-JP')}`
                      : t.valUnlisted}
                  </dd>
                </div>
                <div className="spec-dl-row">
                  <dt>{t.recordTempCrowd}</dt>
                  <dd>
                    {t.waterTemps[activeRecord.waterTempFeel]} · {t.crowdLevels[activeRecord.crowdLevel]}
                  </dd>
                </div>
                {activeRecord.tags.length > 0 && (
                  <div className="spec-dl-row">
                    <dt>{t.recordTags}</dt>
                    <dd>{activeRecord.tags.join(' · ')}</dd>
                  </div>
                )}
                {activeRecord.memo && (
                  <div className="spec-dl-row">
                    <dt>{t.recordMemo}</dt>
                    <dd>{activeRecord.memo}</dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="text-link-btn"
                style={{ color: 'var(--accent)' }}
                onClick={async () => {
                  const id = activeRecord.id;
                  setActiveRecord(null);
                  await onDeleteCheckIn(id);
                }}
              >
                <Trash2 size={13} />
                <span>{t.deleteBtn}</span>
              </button>
              <button
                type="button"
                className="btn-vermilion"
                style={{ height: 36, fontSize: 13 }}
                onClick={() => {
                  const spotId = activeRecord.spotId;
                  setActiveRecord(null);
                  onJumpToSpot(spotId);
                }}
              >
                <MapPin size={14} />
                <span>{t.viewOnMapBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
