/**
 * Security & date utilities — pure, zero-dependency, unit-tested.
 */

const BARE_DOMAIN_RE = /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\/[^\s]*)?$/i;

/**
 * Sanitizes external URLs to strictly allow only `http:` and `https:`.
 * - Rejects `javascript:`, `data:`, `vbscript:`, `file:`, etc.
 * - Normalizes bare domains from OSM/Wikidata (e.g. `yumeguri.jp`) to `https://yumeguri.jp`.
 * - Returns `null` if invalid or unsafe.
 */
export function sanitizeExternalUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject control chars or whitespace injection
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    if (BARE_DOMAIN_RE.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Formats a Date in the user's LOCAL calendar timezone as YYYY-MM-DD
 * (avoids UTC `toISOString().slice(0, 10)` returning "yesterday" during 00:00–08:59 in UTC+8/UTC+9).
 */
export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date in Japan Standard Time (UTC+9, no DST) as YYYY-MM-DD.
 */
export function formatJstDate(date: Date = new Date()): string {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Validates that coordinates sit within Japan's geographic envelope (including Okinawa & northern islands).
 */
export function isValidJapanCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 20 &&
    lat <= 47 &&
    lng >= 122 &&
    lng <= 154
  );
}
