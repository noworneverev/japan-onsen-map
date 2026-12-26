import { describe, expect, it } from 'vitest';
import { evaluateOpenStatus, type JapanNow } from './openHours';

function jst(year: number, month: number, date: number, day: number, hh: number, mm: number): JapanNow {
  return {
    year,
    month,
    date,
    day,
    minutes: hh * 60 + mm,
    timeLabel: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
  };
}

describe('evaluateOpenStatus', () => {
  it('detects open, closing_soon, and closed for basic Japanese guidebook hours', () => {
    const wed15 = jst(2026, 7, 15, 3, 15, 0);
    const wed2030 = jst(2026, 7, 15, 3, 20, 30);
    const wed22 = jst(2026, 7, 15, 3, 22, 0);

    expect(evaluateOpenStatus('07:00–21:00', '年中無休', wed15).state).toBe('open');
    expect(evaluateOpenStatus('07:00–21:00', '年中無休', wed2030)).toMatchObject({
      state: 'closing_soon',
      minsLeft: 30,
      closesAt: '21:00',
    });
    expect(evaluateOpenStatus('07:00–21:00', '年中無休', wed22).state).toBe('closed');
  });

  it('does NOT falsely close baths every day when OSM has PH off or Mo[1,3] off', () => {
    // Wednesday, 15th (3rd week) -> neither Monday nor unknown PH should close it!
    const wed15 = jst(2026, 7, 15, 3, 14, 0);
    expect(evaluateOpenStatus('Mo-Su 10:00-22:00; PH off', undefined, wed15).state).toBe('open');
    expect(evaluateOpenStatus('Mo-Su 10:00-22:00; Mo[1,3] off', undefined, wed15).state).toBe('open');

    // Monday, 6th (1st Monday) -> Mo[1,3] off SHOULD close it!
    const mon6 = jst(2026, 7, 6, 1, 14, 0);
    expect(evaluateOpenStatus('Mo-Su 10:00-22:00; Mo[1,3] off', undefined, mon6).state).toBe('closed');

    // Monday, 13th (2nd Monday) -> Mo[1,3] off should stay open!
    const mon13 = jst(2026, 7, 13, 1, 14, 0);
    expect(evaluateOpenStatus('Mo-Su 10:00-22:00; Mo[1,3] off', undefined, mon13).state).toBe('open');
  });

  it('evaluates overnight carryover strictly against YESTERDAY schedule', () => {
    // Saturday 10:00-02:00, Sunday 09:00-21:00 -> Sunday 00:30 AM should still be OPEN (from Saturday)
    const sun0030 = jst(2026, 7, 12, 0, 0, 30); // Sun July 12 (prev day = Sat July 11)
    expect(
      evaluateOpenStatus('Mo-Fr 10:00-21:00; Sa 10:00-02:00; Su 09:00-21:00', undefined, sun0030)
    ).toMatchObject({ state: 'open', closesAt: '02:00' });

    // Monday off, Tuesday 10:00-25:00 -> Tuesday 00:30 AM must be CLOSED because Monday was off!
    const tue0030 = jst(2026, 7, 14, 2, 0, 30); // Tue July 14 (prev day = Mon July 13)
    expect(
      evaluateOpenStatus('Tu-Su 10:00-25:00; Mo off', undefined, tue0030).state
    ).toBe('closed');
  });

  it('handles Japanese monthly nth-weekday closures accurately', () => {
    // 2026-07-14 is the 2nd Tuesday (ceil(14/7) === 2)
    const secondTue = jst(2026, 7, 14, 2, 13, 0);
    const firstTue = jst(2026, 7, 7, 2, 13, 0);
    expect(evaluateOpenStatus('10:00–21:00', '每月第 2・4 個週二', secondTue).state).toBe('closed');
    expect(evaluateOpenStatus('10:00–21:00', '每月第 2・4 個週二', firstTue).state).toBe('open');
  });

  it('handles winter seasonal closures & operating windows', () => {
    const janMid = jst(2026, 1, 20, 2, 12, 0);
    const augMid = jst(2026, 8, 15, 6, 12, 0);

    expect(
      evaluateOpenStatus('10:00–15:00（5月上旬〜11月上旬營業）', '冬季休業（11月中旬〜5月上旬）', janMid).state
    ).toBe('closed');
    expect(
      evaluateOpenStatus('10:00–15:00（5月上旬〜11月上旬營業）', '冬季休業（11月中旬〜5月上旬）', augMid).state
    ).toBe('open');
  });

  it('parses slash-separated weekday vs Sunday hours cleanly', () => {
    const sun09 = jst(2026, 7, 12, 0, 9, 0);
    const wed09 = jst(2026, 7, 15, 3, 9, 0);
    expect(evaluateOpenStatus('平日 12:00–24:00／週日 08:00–24:00', undefined, sun09).state).toBe('open');
    expect(evaluateOpenStatus('平日 12:00–24:00／週日 08:00–24:00', undefined, wed09).state).toBe('closed');
  });

  it('ignores partial-day cleaning notes in closedDays', () => {
    const fourthWed15 = jst(2026, 7, 22, 3, 15, 0);
    expect(
      evaluateOpenStatus('06:00–22:00', '每月第 4 個週三 06:00–12:00 清掃', fourthWed15).state
    ).toBe('open');
  });
});
