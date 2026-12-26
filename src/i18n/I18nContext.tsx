import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  LOCALE_OPTIONS,
  getCachedMessages,
  getDefaultMessages,
  loadLocaleMessages,
  type Locale,
  type Messages,
} from './messages';
import type { OnsenSpot } from '../types/onsen';

const LS_LOCALE_KEY = 'yucho_locale_v1';
const VALID_LOCALES = new Set<string>(LOCALE_OPTIONS.map((o) => o.code));

function detectInitialLocale(): Locale {
  // 1. Honor explicit ?lang= deep link from multilingual SEO guides
  try {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang && VALID_LOCALES.has(urlLang)) return urlLang as Locale;
  } catch {
    // Ignore URL errors
  }
  // 2. Saved user preference
  try {
    const saved = localStorage.getItem(LS_LOCALE_KEY);
    if (saved && VALID_LOCALES.has(saved)) return saved as Locale;
  } catch {
    // Ignore storage errors
  }
  // 3. Browser language detection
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
  const [messages, setMessages] = useState<Messages>(
    () => getCachedMessages(detectInitialLocale()) ?? getDefaultMessages()
  );

  useEffect(() => {
    let active = true;
    const cached = getCachedMessages(locale);
    if (cached) {
      setMessages(cached);
    } else {
      loadLocaleMessages(locale).then((loaded) => {
        if (active) setMessages(loaded);
      });
    }
    return () => {
      active = false;
    };
  }, [locale]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LS_LOCALE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const meta = LOCALE_OPTIONS.find((l) => l.code === locale);
    document.documentElement.lang = meta?.htmlLang || 'zh-Hant';
    document.title = messages.appFullTitle;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', messages.appFullTitle);
  }, [locale, messages.appFullTitle]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: messages,
      spotTitle: (spot: OnsenSpot) => {
        if (locale === 'ja') return spot.nameJa;
        if (locale === 'zh-Hant') return spot.nameZh || spot.nameJa;
        return spot.nameJa;
      },
      spotSubtitle: (spot: OnsenSpot) => {
        const pref = messages.prefectures[spot.prefecture]?.name ?? spot.prefecture;
        if (locale === 'zh-Hant' && spot.nameJa && spot.nameJa !== spot.nameZh) {
          return `${spot.nameJa} · ${pref}${spot.area && spot.area !== spot.prefecture ? ` ${spot.area}` : ''}`;
        }
        return `${pref}${spot.area && spot.area !== spot.prefecture ? ` ${spot.area}` : ''}`;
      },
      prefName: (prefJa: string) => messages.prefectures[prefJa]?.name ?? prefJa,
      prefShort: (prefJa: string) =>
        messages.prefectures[prefJa]?.short ?? prefJa.replace(/[都道府県]$/, '').slice(0, 2),
      formatSpotFee: (fee: number | null, feeNote?: string) => {
        if (fee === null || fee === undefined) return messages.tbd;
        if (fee === 0) return feeNote ? messages.freeDonationLabel : messages.freeLabel;
        return `¥${fee.toLocaleString('ja-JP')}`;
      },
      spotSummary: (spot: OnsenSpot) => {
        if (spot.source === 'osm' && !spot.supplemented) return messages.osmDefaultSummary;
        if (spot.source === 'wikidata' && !spot.supplemented) return messages.wikidataDefaultSummary;
        if (spot.source === 'community' && !spot.summary) return messages.communityDefaultSummary;
        if (locale === 'zh-Hant') return spot.summary;
        const pref = messages.prefectures[spot.prefecture]?.name ?? spot.prefecture;
        const cat = messages.categories[spot.category].label;
        const spr = spot.springQuality !== 'unknown' ? messages.springs[spot.springQuality].name : '';
        const traits = [
          spot.gensenKakenagashi ? messages.gensenLabel : '',
          spot.rotenburo ? messages.rotenburoLabel : '',
          spot.sauna ? messages.saunaLabel : '',
          spot.tattooPolicy === 'ok' ? messages.tattooOkLabel : '',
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
    [locale, messages]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
