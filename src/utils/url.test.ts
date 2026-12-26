import { describe, expect, it } from 'vitest';
import { formatJstDate, formatLocalDate, isValidJapanCoord, sanitizeExternalUrl } from './url';

describe('sanitizeExternalUrl', () => {
  it('blocks javascript:, data:, and vbscript: XSS vectors', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('JAVASCRIPT:alert(document.cookie)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeExternalUrl('file:///etc/passwd')).toBeNull();
  });

  it('accepts valid http/https URLs and upgrades bare domains', () => {
    expect(sanitizeExternalUrl('https://kusatsu-onsen.ne.jp/bath')).toBe(
      'https://kusatsu-onsen.ne.jp/bath'
    );
    expect(sanitizeExternalUrl('http://example.co.jp')).toBe('http://example.co.jp/');
    expect(sanitizeExternalUrl('yumeguri.jp')).toBe('https://yumeguri.jp/');
    expect(sanitizeExternalUrl('town.kanra.gunma.jp/onsen')).toBe(
      'https://town.kanra.gunma.jp/onsen'
    );
  });

  it('rejects whitespace-injected or invalid strings', () => {
    expect(sanitizeExternalUrl('')).toBeNull();
    expect(sanitizeExternalUrl('not a url')).toBeNull();
    expect(sanitizeExternalUrl('https://example.com/foo bar')).toBeNull();
  });
});

describe('date & coordinate helpers', () => {
  it('formats JST date without rolling back to previous UTC day at 01:30 JST', () => {
    // 2026-07-15 16:30 UTC === 2026-07-16 01:30 JST
    const dt = new Date('2026-07-15T16:30:00Z');
    expect(formatJstDate(dt)).toBe('2026-07-16');
    expect(formatLocalDate(new Date(2026, 6, 16, 1, 30))).toBe('2026-07-16');
  });

  it('validates Japan geographic bounding envelope', () => {
    expect(isValidJapanCoord(36.6227, 138.5961)).toBe(true); // Kusatsu
    expect(isValidJapanCoord(26.212, 127.681)).toBe(true);   // Okinawa
    expect(isValidJapanCoord(43.064, 141.347)).toBe(true);   // Sapporo
    expect(isValidJapanCoord(37.7749, -122.4194)).toBe(false); // San Francisco
    expect(isValidJapanCoord(Number.NaN, 138)).toBe(false);
  });
});
