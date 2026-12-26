/**
 * Evaluates Japanese onsen opening hours in Japan Standard Time (JST, UTC+9, no DST).
 * Handles:
 * - Japanese guidebook notation ("07:00–21:00", "24小時", "09:00–25:00", "平日 12:00–24:00／週日 08:00–24:00")
 * - OpenStreetMap `opening_hours` ("Mo-Fr 10:00-22:00; Sa,Su 08:00-23:00", "Tu-Su 06:30-14:00,15:00-22:30; Mo off",
 *   "Mo-Su,PH 05:00-01:00", "Mo[1,3] off", "Apr-Nov 09:00-18:00")
 * - Monthly nth-weekday closures ("每月第 2・4 個週二", "第 1・3 週四")
 * - Seasonal mountain-pass winter closures ("冬季休業（11月中旬〜5月上旬）", "4月下旬〜11月下旬營業")
 * - Accurate previous-day overnight carryover (e.g. Saturday 10:00–02:00 checked on Sunday 00:45)
 */

export type OpenState = 'open' | 'closing_soon' | 'closed' | 'unknown';

export interface OpenStatusInfo {
  state: OpenState;
  closesAt?: string;   // e.g. "21:00"
  minsLeft?: number;
}

export interface JapanNow {
  year: number;
  month: number; // 1..12
  date: number;  // 1..31
  day: number;   // 0 = Sun ... 6 = Sat
  minutes: number; // 0..1439
  timeLabel: string; // "HH:MM"
}

const DAY_TOKENS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'] as const;
const MONTH_TOKENS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;

const JP_SINGLE_DAY_MAP: Record<string, number> = {
  日: 0,
  月: 1,
  一: 1,
  火: 2,
  二: 2,
  水: 3,
  三: 3,
  木: 4,
  四: 4,
  金: 5,
  五: 5,
  土: 6,
  六: 6,
};

export function getJapanNow(now: Date = new Date()): JapanNow {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth() + 1;
  const date = jst.getUTCDate();
  const day = jst.getUTCDay();
  const hh = jst.getUTCHours();
  const mm = jst.getUTCMinutes();
  const timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  return { year, month, date, day, minutes: hh * 60 + mm, timeLabel };
}

function getPreviousJapanDay(jstNow: JapanNow): JapanNow {
  const prevUtc = new Date(Date.UTC(jstNow.year, jstNow.month - 1, jstNow.date - 1, 12, 0, 0));
  return {
    year: prevUtc.getUTCFullYear(),
    month: prevUtc.getUTCMonth() + 1,
    date: prevUtc.getUTCDate(),
    day: prevUtc.getUTCDay(),
    minutes: 0,
    timeLabel: '00:00',
  };
}

function getNthOfMonth(dateOfMonth: number): number {
  return Math.ceil(dateOfMonth / 7);
}

function isMonthInRange(month: number, startMonth: number, endMonth: number): boolean {
  if (startMonth <= endMonth) {
    return month >= startMonth && month <= endMonth;
  }
  // Wraps across year boundary (e.g., Nov..Apr => 11, 12, 1, 2, 3, 4)
  return month >= startMonth || month <= endMonth;
}

interface DayRuleMatch {
  recognized: boolean;
  applies: boolean;
}

/**
 * Evaluates OSM day/month selector prefix (e.g. "Mo-Fr", "Sa,Su", "Mo-Su,PH", "Mo[1,3]", "Apr-Nov Mo-Su").
 * Returns `{ recognized: false, applies: false }` if selector cannot be reliably evaluated (e.g. standalone "PH")
 * so unknown selectors NEVER falsely mark a bath closed every day.
 */
function matchOsmDaySelector(expr: string, jst: JapanNow): DayRuleMatch {
  const cleaned = expr.toLowerCase().trim();
  if (!cleaned) {
    return { recognized: true, applies: true };
  }

  // Extract optional leading month range like "apr-nov" or "dec-mar"
  let rest = cleaned;
  const monthMatch = rest.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s*-\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/);
  let monthMatched = true;
  let hadMonthSelector = false;
  if (monthMatch) {
    hadMonthSelector = true;
    const sm = MONTH_TOKENS.indexOf(monthMatch[1] as (typeof MONTH_TOKENS)[number]) + 1;
    const em = MONTH_TOKENS.indexOf(monthMatch[2] as (typeof MONTH_TOKENS)[number]) + 1;
    monthMatched = isMonthInRange(jst.month, sm, em);
    rest = rest.slice(monthMatch[0].length).trim();
    if (!rest) {
      return { recognized: true, applies: monthMatched };
    }
  }

  // Split only on commas outside brackets so "mo[1,3],tu[2]" stays intact
  const parts = rest.split(/,(?![^[]*\])/).map((p) => p.trim()).filter(Boolean);
  let recognizedWeekday = false;
  let weekdayApplies = false;

  for (const part of parts) {
    // Public holiday token alone ("PH") cannot be verified without a holiday calendar -> ignore token safely
    if (part === 'ph' || part === 'sh') continue;

    // Nth weekday of month: e.g. "mo[1,3]" or "tu[2]"
    const nthMatch = part.match(/^(su|mo|tu|we|th|fr|sa)\[([\d,-]+)\]$/);
    if (nthMatch) {
      recognizedWeekday = true;
      const targetDay = DAY_TOKENS.indexOf(nthMatch[1] as (typeof DAY_TOKENS)[number]);
      const nthNow = getNthOfMonth(jst.date);
      const specs = nthMatch[2].split(',');
      let nthOk = false;
      for (const sp of specs) {
        const num = parseInt(sp, 10);
        if (num > 0 && num === nthNow) nthOk = true;
      }
      if (targetDay === jst.day && nthOk) weekdayApplies = true;
      continue;
    }

    // Weekday range: "mo-fr"
    const rangeMatch = part.match(/^(su|mo|tu|we|th|fr|sa)\s*-\s*(su|mo|tu|we|th|fr|sa)$/);
    if (rangeMatch) {
      recognizedWeekday = true;
      const start = DAY_TOKENS.indexOf(rangeMatch[1] as (typeof DAY_TOKENS)[number]);
      const end = DAY_TOKENS.indexOf(rangeMatch[2] as (typeof DAY_TOKENS)[number]);
      let d = start;
      for (let i = 0; i < 7; i++) {
        if (d === jst.day) {
          weekdayApplies = true;
          break;
        }
        if (d === end) break;
        d = (d + 1) % 7;
      }
      continue;
    }

    // Single weekday: "mo"
    const singleMatch = part.match(/^(su|mo|tu|we|th|fr|sa)$/);
    if (singleMatch) {
      recognizedWeekday = true;
      const targetDay = DAY_TOKENS.indexOf(singleMatch[1] as (typeof DAY_TOKENS)[number]);
      if (targetDay === jst.day) weekdayApplies = true;
    }
  }

  if (!recognizedWeekday) {
    // Selector was e.g. standalone "PH" or unrecognized syntax -> do NOT apply blindly!
    return { recognized: hadMonthSelector, applies: false };
  }

  return { recognized: true, applies: monthMatched && weekdayApplies };
}

function parseTimeRanges(str: string): { start: number; end: number; endStr: string }[] {
  const ranges: { start: number; end: number; endStr: string }[] = [];
  // Strip parenthetical annotations such as "（女性專用時段 08:00–09:00；最終受付 19:30）"
  const withoutParens = str.replace(/[（(][^）)]*[）)]/g, ' ');
  const source = /\d{1,2}[:：]\d{2}\s*[-–〜~～]\s*\d{1,2}[:：]\d{2}/.test(withoutParens)
    ? withoutParens
    : str;

  const re = /(\d{1,2})[:：](\d{2})\s*[-–〜~～]\s*(\d{1,2})[:：](\d{2})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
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

/**
 * Checks whether a seasonal open/closed note indicates the facility is closed in the current JST month.
 * Note: uses strict interior months for boundary notes ("11月中旬〜5月上旬") so shoulder months aren't falsely marked closed.
 */
function isClosedBySeasonText(text: string | undefined, jstMonth: number): boolean {
  if (!text) return false;

  // Explicit winter/seasonal closure: e.g. "冬季休業（11月中旬〜5月上旬）"
  const closedSeason = text.match(/(?:冬季休業|冬期休業|冬季閉鎖|休業)[^0-9]{0,6}(\d{1,2})月[^0-9〜~–-]{0,4}[〜~–-]\s*(\d{1,2})月/);
  if (closedSeason) {
    const sm = parseInt(closedSeason[1], 10);
    const em = parseInt(closedSeason[2], 10);
    if (sm >= 1 && sm <= 12 && em >= 1 && em <= 12) {
      // Strictly inside closure window (excluding start/end shoulder months like mid-Nov / early-May)
      const strictStart = (sm % 12) + 1;
      const strictEnd = em === 1 ? 12 : em - 1;
      if (isMonthInRange(jstMonth, strictStart, strictEnd)) return true;
    }
  }

  // Explicit seasonal operating window: e.g. "（5月上旬〜11月上旬營業）" or "（4月下旬〜11月下旬）"
  const openSeason = text.match(/[（(]\s*(\d{1,2})月[^0-9〜~–-]{0,4}[〜~–-]\s*(\d{1,2})月(?:[^）)]*(?:営業|營業))?\s*[）)]/);
  if (openSeason && !/起|至|まで/.test(openSeason[0])) {
    const sm = parseInt(openSeason[1], 10);
    const em = parseInt(openSeason[2], 10);
    if (sm >= 1 && sm <= 12 && em >= 1 && em <= 12 && !isMonthInRange(jstMonth, sm, em)) {
      return true;
    }
  }

  return false;
}

function isClosedTodayByText(closedDays: string | undefined, jst: JapanNow): boolean {
  if (!closedDays) return false;
  if (/年中無休|無休|毎日/.test(closedDays)) return false;

  if (isClosedBySeasonText(closedDays, jst.month)) {
    return true;
  }

  // Skip partial-day cleaning notes like "每月第 4 個週三 06:00–12:00 清掃" (not a full-day closure)
  if (/\d{1,2}[:：]\d{2}/.test(closedDays)) return false;

  // Monthly nth-weekday closures: e.g. "每月第 2・4 個週二", "第 1・3 週四", "毎月第2火曜"
  const nthMatch = closedDays.match(/第\s*([1-5](?:\s*[・、,]\s*[1-5])*)\s*(?:個)?(?:週|周)?([日月火水木金土一二三四五六])(?:曜)?/);
  if (nthMatch) {
    const nthSet = new Set(
      nthMatch[1]
        .split(/[・、,\s]+/)
        .map((n) => parseInt(n, 10))
        .filter((n) => n >= 1 && n <= 5)
    );
    const targetDay = JP_SINGLE_DAY_MAP[nthMatch[2]];
    if (targetDay !== undefined && targetDay === jst.day && nthSet.has(getNthOfMonth(jst.date))) {
      return true;
    }
    return false;
  }

  if (/不定/.test(closedDays)) return false;

  // Weekly closed days: "每週三", "每週二・三", "毎週火曜"
  if (/每週|毎週|每周/.test(closedDays)) {
    const m = closedDays.match(/[每毎][週周]([^（(、,。]+)/);
    if (m) {
      for (const ch of m[1]) {
        if (JP_SINGLE_DAY_MAP[ch] === jst.day) return true;
      }
    }
  }

  return false;
}

interface DaySchedule {
  known: boolean;
  isOff: boolean;
  is24h: boolean;
  ranges: { start: number; end: number; endStr: string }[];
}

function resolveScheduleForDay(
  dayTripHours: string,
  closedDays: string | undefined,
  jst: JapanNow
): DaySchedule {
  const raw = dayTripHours.trim();
  if (!raw) return { known: false, isOff: false, is24h: false, ranges: [] };

  // Seasonal closure embedded in either hours or closedDays
  if (isClosedBySeasonText(raw, jst.month) || isClosedTodayByText(closedDays, jst)) {
    return { known: true, isOff: true, is24h: false, ranges: [] };
  }

  // 24-hour facilities
  if (/24\s*\/\s*7|24\s*小時|24\s*時間/.test(raw)) {
    return { known: true, isOff: false, is24h: true, ranges: [{ start: 0, end: 24 * 60, endStr: '24:00' }] };
  }

  // Structured OSM semicolon / weekday rules
  if (raw.includes(';') || /\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/i.test(raw)) {
    const rules = raw.split(';').map((s) => s.trim()).filter(Boolean);
    let matchedDayRule = false;
    let todayRanges: { start: number; end: number; endStr: string }[] = [];
    let isOff = false;

    for (const rule of rules) {
      const splitIdx = rule.search(/\d{1,2}[:：]\d{2}|\boff\b|\bclosed\b/i);
      if (splitIdx < 0) continue;
      const dayPart = rule.slice(0, splitIdx).trim();
      const timePart = rule.slice(splitIdx).trim();
      const sel = matchOsmDaySelector(dayPart, jst);

      if (!sel.recognized || !sel.applies) continue;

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
      return { known: true, isOff, is24h: false, ranges: todayRanges };
    }
    // If OSM string explicitly listed days (e.g. "Sa,Su 10:00-20:00") and today didn't match, it's closed today
    if (/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/i.test(raw)) {
      return { known: true, isOff: true, is24h: false, ranges: [] };
    }
  }

  // Slash-separated Japanese weekday/weekend rules: e.g. "平日 12:00–24:00／週日 08:00–24:00"
  if (/[／/]/.test(raw)) {
    const segments = raw.split(/[／/]/).map((s) => s.trim()).filter(Boolean);
    const isWeekend = jst.day === 0 || jst.day === 6;
    let picked: string | null = null;
    for (const seg of segments) {
      if (jst.day === 0 && /週日|日曜|土日|週末|假日|祝/.test(seg)) {
        picked = seg;
        break;
      }
      if (jst.day === 6 && /週六|土曜|土日|週末/.test(seg)) {
        picked = seg;
        break;
      }
      if (!isWeekend && /平日/.test(seg)) {
        picked = seg;
        break;
      }
    }
    if (picked) {
      const segRanges = parseTimeRanges(picked);
      if (segRanges.length > 0) {
        return { known: true, isOff: false, is24h: false, ranges: segRanges };
      }
    }
    // Fallback to first segment with times
    for (const seg of segments) {
      const segRanges = parseTimeRanges(seg);
      if (segRanges.length > 0) {
        return { known: true, isOff: false, is24h: false, ranges: segRanges };
      }
    }
  }

  const ranges = parseTimeRanges(raw);
  if (ranges.length === 0) {
    return { known: false, isOff: false, is24h: false, ranges: [] };
  }
  return { known: true, isOff: false, is24h: false, ranges };
}

export function evaluateOpenStatus(
  dayTripHours?: string,
  closedDays?: string,
  jstNow: JapanNow = getJapanNow()
): OpenStatusInfo {
  if (!dayTripHours || !dayTripHours.trim()) {
    return { state: 'unknown' };
  }

  const todaySched = resolveScheduleForDay(dayTripHours, closedDays, jstNow);

  // 1. Check previous day's overnight carryover (e.g. Saturday 10:00-02:00 checked on Sunday 00:30)
  if (jstNow.minutes < 7 * 60) {
    const prevDay = getPreviousJapanDay(jstNow);
    const prevSched = resolveScheduleForDay(dayTripHours, closedDays, prevDay);
    if (prevSched.known && !prevSched.isOff) {
      for (const r of prevSched.ranges) {
        if (r.end > 24 * 60 && jstNow.minutes + 24 * 60 < r.end) {
          const minsLeft = r.end - (jstNow.minutes + 24 * 60);
          return minsLeft <= 60
            ? { state: 'closing_soon', closesAt: r.endStr, minsLeft }
            : { state: 'open', closesAt: r.endStr, minsLeft };
        }
      }
    }
  }

  if (!todaySched.known) return { state: 'unknown' };
  if (todaySched.isOff) return { state: 'closed' };
  if (todaySched.is24h) return { state: 'open', closesAt: '24:00' };

  for (const r of todaySched.ranges) {
    if (jstNow.minutes >= r.start && jstNow.minutes < r.end) {
      const minsLeft = r.end - jstNow.minutes;
      return minsLeft <= 60
        ? { state: 'closing_soon', closesAt: r.endStr, minsLeft }
        : { state: 'open', closesAt: r.endStr, minsLeft };
    }
  }

  return { state: 'closed' };
}
