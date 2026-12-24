/**
 * Evaluates Japanese onsen opening hours in Japan Standard Time (JST, UTC+9).
 * Handles both Japanese guidebook notation ("07:00–21:00", "24小時", "09:00–25:00")
 * and OpenStreetMap `opening_hours` syntax ("Mo-Fr 10:00-22:00; Sa,Su 08:00-23:00", "24/7", "Tu-Su 06:30-14:00,15:00-22:30; Mo off").
 */

export type OpenState = 'open' | 'closing_soon' | 'closed' | 'unknown';

export interface OpenStatusInfo {
  state: OpenState;
  closesAt?: string;   // e.g. "21:00"
  minsLeft?: number;
}

const DAY_TOKENS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'] as const;
const JP_DAY_MAP: Record<string, number> = {
  日: 0,
  月: 1,
  火: 2,
  水: 3,
  木: 4,
  金: 5,
  土: 6,
  週日: 0,
  週一: 1,
  週二: 2,
  週三: 3,
  週四: 4,
  週五: 5,
  週六: 6,
};

export function getJapanNow(): { day: number; minutes: number; timeLabel: string } {
  const now = new Date();
  // Convert to UTC+9 (Japan has no DST)
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const jst = new Date(jstMs);
  const day = jst.getUTCDay(); // 0 = Sun ... 6 = Sat
  const hh = jst.getUTCHours();
  const mm = jst.getUTCMinutes();
  const timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  return { day, minutes: hh * 60 + mm, timeLabel };
}

function parseDaySet(expr: string): Set<number> | null {
  const cleaned = expr.toLowerCase().trim();
  if (!cleaned) return null;
  const out = new Set<number>();

  // Match English OSM day ranges like "mo-fr", "sa,su", "tu-su", "we"
  const parts = cleaned.split(',');
  let matchedAny = false;
  for (const part of parts) {
    const rangeMatch = part.trim().match(/^(su|mo|tu|we|th|fr|sa)\s*-\s*(su|mo|tu|we|th|fr|sa)$/);
    if (rangeMatch) {
      matchedAny = true;
      const start = DAY_TOKENS.indexOf(rangeMatch[1] as (typeof DAY_TOKENS)[number]);
      const end = DAY_TOKENS.indexOf(rangeMatch[2] as (typeof DAY_TOKENS)[number]);
      let d = start;
      for (let i = 0; i < 7; i++) {
        out.add(d);
        if (d === end) break;
        d = (d + 1) % 7;
      }
      continue;
    }
    const singleMatch = part.trim().match(/^(su|mo|tu|we|th|fr|sa)$/);
    if (singleMatch) {
      matchedAny = true;
      out.add(DAY_TOKENS.indexOf(singleMatch[1] as (typeof DAY_TOKENS)[number]));
    }
  }
  return matchedAny ? out : null;
}

function parseTimeRanges(str: string): { start: number; end: number; endStr: string }[] {
  const ranges: { start: number; end: number; endStr: string }[] = [];
  const re = /(\d{1,2})[:：](\d{2})\s*[-–〜~～]\s*(\d{1,2})[:：](\d{2})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) {
    const sh = parseInt(m[1], 10);
    const sm = parseInt(m[2], 10);
    const eh = parseInt(m[3], 10);
    const em = parseInt(m[4], 10);
    if (sh > 29 || sm > 59 || eh > 30 || em > 59) continue;
    const start = sh * 60 + sm;
    let end = eh * 60 + em;
    if (end <= start) end += 24 * 60; // Crosses midnight (e.g. 10:00-02:00)
    ranges.push({
      start,
      end,
      endStr: `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`,
    });
  }
  return ranges;
}

function isClosedTodayByText(closedDays: string | undefined, jstDay: number): boolean {
  if (!closedDays) return false;
  if (/年中無休|無休|毎日/.test(closedDays)) return false;
  // Ignore monthly rules like "第2・4週二" (not every week)
  if (/第\s*[1-5]|毎月|不定/.test(closedDays)) return false;

  // Weekly closed days like "每週三", "每週二・三", "毎週火曜"
  if (/每週|毎週/.test(closedDays)) {
    for (const [token, dayNum] of Object.entries(JP_DAY_MAP)) {
      if (token.length === 2 && closedDays.includes(token) && dayNum === jstDay) {
        return true;
      }
    }
    // Single-char Japanese weekday like "火曜", "水曜", "二・三"
    const mapSingle: Record<string, number> = {
      日: 0, 月: 1, 一: 1, 火: 2, 二: 2, 水: 3, 三: 3, 木: 4, 四: 4, 金: 5, 五: 5, 土: 6, 六: 6,
    };
    const m = closedDays.match(/[每毎][週周]([^（(、,。]+)/);
    if (m) {
      for (const ch of m[1]) {
        if (mapSingle[ch] === jstDay) return true;
      }
    }
  }
  return false;
}

export function evaluateOpenStatus(
  dayTripHours?: string,
  closedDays?: string,
  jstNow = getJapanNow()
): OpenStatusInfo {
  if (!dayTripHours || !dayTripHours.trim()) {
    return { state: 'unknown' };
  }

  const raw = dayTripHours.trim();

  // Check closedDays text first
  if (isClosedTodayByText(closedDays, jstNow.day)) {
    return { state: 'closed' };
  }

  // 24-hour facilities
  if (/24\s*\/\s*7|24\s*小時|24\s*時間/.test(raw)) {
    return { state: 'open', closesAt: '24:00' };
  }

  // Try structured OSM semicolon rules (e.g. "Tu-Su 06:30-14:00,15:00-22:30; Mo off")
  if (raw.includes(';') || /\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/i.test(raw)) {
    const rules = raw.split(';').map((s) => s.trim()).filter(Boolean);
    let matchedDayRule = false;
    let todayRanges: { start: number; end: number; endStr: string }[] = [];
    let isOff = false;

    for (const rule of rules) {
      // Separate day prefix from time/off body
      const splitIdx = rule.search(/\d{1,2}[:：]\d{2}|\boff\b|\bclosed\b/i);
      if (splitIdx < 0) continue;
      const dayPart = rule.slice(0, splitIdx).trim();
      const timePart = rule.slice(splitIdx).trim();
      const daySet = parseDaySet(dayPart);

      const appliesToday = daySet ? daySet.has(jstNow.day) : true;
      if (!appliesToday) continue;

      matchedDayRule = true;
      if (/\boff\b|\bclosed\b/i.test(timePart)) {
        isOff = true;
        todayRanges = [];
      } else {
        isOff = false;
        todayRanges = parseTimeRanges(timePart);
      }
    }

    if (matchedDayRule) {
      if (isOff) return { state: 'closed' };
      return checkMinutesAgainstRanges(jstNow.minutes, todayRanges);
    }
  }

  // Fallback: extract simple time ranges from Japanese guidebook hours ("07:00–21:00")
  // Note: strip parenthetical "最終受付 20:30" or secondary notes if needed
  const primarySegment = raw.split(/[／/]/)[0];
  const ranges = parseTimeRanges(primarySegment);
  if (ranges.length === 0) {
    // Try full string
    const fallbackRanges = parseTimeRanges(raw);
    if (fallbackRanges.length === 0) return { state: 'unknown' };
    return checkMinutesAgainstRanges(jstNow.minutes, fallbackRanges);
  }
  return checkMinutesAgainstRanges(jstNow.minutes, ranges);
}

function checkMinutesAgainstRanges(
  nowMins: number,
  ranges: { start: number; end: number; endStr: string }[]
): OpenStatusInfo {
  if (ranges.length === 0) return { state: 'unknown' };

  for (const r of ranges) {
    // Check both current day and late-night carryover from previous day (e.g. 09:00-25:00 at 00:30)
    const inCurrent = nowMins >= r.start && nowMins < r.end;
    const inCarryover = r.end > 24 * 60 && nowMins + 24 * 60 < r.end;
    if (inCurrent || inCarryover) {
      const effectiveNow = inCarryover ? nowMins + 24 * 60 : nowMins;
      const minsLeft = r.end - effectiveNow;
      if (minsLeft <= 60) {
        return { state: 'closing_soon', closesAt: r.endStr, minsLeft };
      }
      return { state: 'open', closesAt: r.endStr, minsLeft };
    }
  }
  return { state: 'closed' };
}
