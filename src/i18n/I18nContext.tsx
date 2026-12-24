import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { LOCALE_OPTIONS, MESSAGES, type Locale, type Messages } from './messages';
import type { OnsenSpot } from '../types/onsen';

const LS_LOCALE_KEY = 'yucho_locale_v1';

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LS_LOCALE_KEY) as Locale | null;
    if (saved && saved in MESSAGES) return saved;
  } catch {
    // Ignore storage errors
  }
  const nav = (navigator.language || 'zh-Hant').toLowerCase();
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('ko')) return 'ko';
  if (nav.startsWith('en')) return 'en';
  return 'zh-Hant';
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: Messages;
  spotTitle: (spot: OnsenSpot) => string;
  spotSubtitle: (spot: OnsenSpot) => string;
  prefName: (prefJa: string) => string;
  prefShort: (prefJa: string) => string;
  formatSpotFee: (fee: number | null, feeNote?: string) => string;
  spotSummary: (spot: OnsenSpot) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LS_LOCALE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const t = MESSAGES[locale];

  useEffect(() => {
    const meta = LOCALE_OPTIONS.find((l) => l.code === locale);
    document.documentElement.lang = meta?.htmlLang || 'zh-Hant';
    document.title = t.appFullTitle;
  }, [locale, t.appFullTitle]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      spotTitle: (spot: OnsenSpot) => {
        if (locale === 'ja') return spot.nameJa;
        if (locale === 'zh-Hant') return spot.nameZh || spot.nameJa;
        // For EN/KO, show Japanese name cleanly (canonical Japanese bathhouse name)
        return spot.nameJa;
      },
      spotSubtitle: (spot: OnsenSpot) => {
        const pref = t.prefectures[spot.prefecture]?.name ?? spot.prefecture;
        if (locale === 'zh-Hant' && spot.nameJa && spot.nameJa !== spot.nameZh) {
          return `${spot.nameJa} · ${pref}${spot.area && spot.area !== spot.prefecture ? ` ${spot.area}` : ''}`;
        }
        return `${pref}${spot.area && spot.area !== spot.prefecture ? ` ${spot.area}` : ''}`;
      },
      prefName: (prefJa: string) => t.prefectures[prefJa]?.name ?? prefJa,
      prefShort: (prefJa: string) =>
        t.prefectures[prefJa]?.short ?? prefJa.replace(/[都道府県]$/, '').slice(0, 2),
      formatSpotFee: (fee: number | null, feeNote?: string) => {
        if (fee === null || fee === undefined) return t.tbd;
        if (fee === 0) return feeNote ? t.freeDonationLabel : t.freeLabel;
        return `¥${fee.toLocaleString('ja-JP')}`;
      },
      spotSummary: (spot: OnsenSpot) => {
        if (spot.source === 'osm' && !spot.supplemented) return t.osmDefaultSummary;
        if (spot.source === 'wikidata' && !spot.supplemented) return t.wikidataDefaultSummary;
        if (spot.source === 'community' && !spot.summary) return t.communityDefaultSummary;
        if (locale === 'zh-Hant') return spot.summary;
        // Generate natural localized editorial overview for curated spots in ja / en / ko
        const pref = t.prefectures[spot.prefecture]?.name ?? spot.prefecture;
        const cat = t.categories[spot.category].label;
        const spr = spot.springQuality !== 'unknown' ? t.springs[spot.springQuality].name : '';
        const traits = [
          spot.gensenKakenagashi ? t.gensenLabel : '',
          spot.rotenburo ? t.rotenburoLabel : '',
          spot.sauna ? t.saunaLabel : '',
          spot.tattooPolicy === 'ok' ? t.tattooOkLabel : '',
        ].filter(Boolean);
        if (locale === 'ja') {
          return `${pref}（${spot.area}）の${cat}。${spr ? `泉質は${spr}。` : ''}${
            traits.length > 0 ? `${traits.join('・')}対応。` : ''
          }${spot.dayTripAvailable ? '日帰り入浴に対応しています。' : '宿泊者専用の温泉旅館です。'}`;
        }
        if (locale === 'ko') {
          return `${pref}(${spot.area})의 ${cat}입니다.${spr ? ` 수질은 ${spr}이며,` : ''} ${
            traits.length > 0 ? `${traits.join(' · ')} 특징을 갖추고 있습니다.` : ''
          }`;
        }
        return `Featured ${cat.toLowerCase()} in ${spot.area}, ${pref}.${
          spr ? ` Mineral type: ${spr}.` : ''
        }${traits.length > 0 ? ` Highlights: ${traits.join(', ')}.` : ''}`;
      },
    }),
    [locale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
