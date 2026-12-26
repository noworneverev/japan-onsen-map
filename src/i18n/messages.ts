import { ZH_HANT_MESSAGES } from './locales/zhHant';
import type { Locale, Messages } from './types';

export { LOCALE_OPTIONS } from './types';
export type { Locale, Messages } from './types';

const LOCALE_CACHE: Partial<Record<Locale, Messages>> = {
  'zh-Hant': ZH_HANT_MESSAGES,
};

export function getCachedMessages(locale: Locale): Messages | null {
  return LOCALE_CACHE[locale] ?? null;
}

export function getDefaultMessages(): Messages {
  return ZH_HANT_MESSAGES;
}

/**
 * Dynamically imports non-default locale dictionaries so initial JS bundle
 * only carries one language instead of all four (~58 KB savings!).
 */
export async function loadLocaleMessages(locale: Locale): Promise<Messages> {
  const cached = LOCALE_CACHE[locale];
  if (cached) return cached;

  let loaded: Messages;
  switch (locale) {
    case 'ja': {
      const mod = await import('./locales/ja');
      loaded = mod.JA_MESSAGES;
      break;
    }
    case 'en': {
      const mod = await import('./locales/en');
      loaded = mod.EN_MESSAGES;
      break;
    }
    case 'ko': {
      const mod = await import('./locales/ko');
      loaded = mod.KO_MESSAGES;
      break;
    }
    case 'zh-Hant':
    default:
      loaded = ZH_HANT_MESSAGES;
      break;
  }

  LOCALE_CACHE[locale] = loaded;
  return loaded;
}
