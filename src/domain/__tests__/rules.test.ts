import { describe, expect, it } from 'vitest';
import {
  buildEngineStreetSnapshot,
  checkWelcomeBackReturn,
  computeShopLevel,
  computeTodayProgress,
  computeUnlockedProps,
  createEntitlementState,
  createStarterStreetState,
  diffDays,
  filterMemos,
  findMemoryEcho,
  formatLocalDate,
  formatSignboardText,
  getShopDailyStatus,
  getShopLevelProgress,
  msUntilNextLocalMidnight,
  sanitizePlainText,
  shiftLocalDate,
} from '../rules';
import { createDemoStreetState } from '../shareHash';
import type { CheckinRecord, HabitShop } from '../types';

function makeShop(overrides: Partial<HabitShop> = {}): HabitShop {
  return {
    id: 'shop_1',
    streetId: 'main',
    slotIndex: 0,
    archetype: 'coffee',
    name: '早安手沖攤',
    iconKey: 'coffee',
    paletteVariant: 'classic',
    schedule: { type: 'daily' },
    totalLights: 0,
    level: 1,
    lastLitDate: null,
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    ...overrides,
  };
}

describe('rules: level curve & public props', () => {
  it('computes exact level boundaries 0-2 / 3-9 / 10-27 / 28+ and never downgrades', () => {
    expect(computeShopLevel(-5)).toBe(1);
    expect(computeShopLevel(0)).toBe(1);
    expect(computeShopLevel(2)).toBe(1);
    expect(computeShopLevel(3)).toBe(2);
    expect(computeShopLevel(9)).toBe(2);
    expect(computeShopLevel(10)).toBe(3);
    expect(computeShopLevel(27)).toBe(3);
    expect(computeShopLevel(28)).toBe(4);
    expect(computeShopLevel(999)).toBe(4);

    // Anti-guilt monotonic invariant: never downgrades below existingLevel
    expect(computeShopLevel(0, 2)).toBe(2);
    expect(computeShopLevel(5, 4)).toBe(4);
  });

  it('calculates level progress ratio and terminal Lv.4 state accurately', () => {
    expect(getShopLevelProgress(2)).toEqual({
      level: 1,
      current: 2,
      nextThreshold: 3,
      remaining: 1,
      ratio: 2 / 3,
    });
    expect(getShopLevelProgress(10)).toEqual({
      level: 3,
      current: 10,
      nextThreshold: 28,
      remaining: 18,
      ratio: 0,
    });
    expect(getShopLevelProgress(28)).toEqual({
      level: 4,
      current: 28,
      nextThreshold: null,
      remaining: 0,
      ratio: 1,
    });
  });

  it('unlocks public props monotonically at 5 / 15 / 35 / 70', () => {
    expect(computeUnlockedProps(4)).toEqual([]);
    expect(computeUnlockedProps(5)).toEqual(['lamp']);
    expect(computeUnlockedProps(14)).toEqual(['lamp']);
    expect(computeUnlockedProps(15)).toEqual(['lamp', 'bench']);
    expect(computeUnlockedProps(35)).toEqual(['lamp', 'bench', 'cat']);
    expect(computeUnlockedProps(70)).toEqual(['lamp', 'bench', 'cat', 'vending']);

    // Already unlocked props are never revoked
    expect(computeUnlockedProps(2, ['lamp', 'cat'])).toEqual(['lamp', 'cat']);
  });
});

describe('rules: schedules, daily status, welcome-back & cross-alley lights', () => {
  // 2026-12-09 is Wednesday (day 3)
  const wednesday = '2026-12-09';

  it('distinguishes open, today_rest, and scheduled_rest for weekdays and weekly_n', () => {
    const weekdayRest = makeShop({
      id: 'wknd',
      schedule: { type: 'weekdays', days: [0, 6] },
      lastLitDate: '2026-12-06',
    });
    expect(getShopDailyStatus(weekdayRest, [], wednesday)).toBe('scheduled_rest');

    const weekdayActive = makeShop({
      id: 'wed',
      schedule: { type: 'weekdays', days: [3] },
      lastLitDate: null,
    });
    expect(getShopDailyStatus(weekdayActive, [], wednesday)).toBe('today_rest');

    // weekly_n target=2 already met on Mon & Tue -> Wed becomes scheduled_rest
    const weeklyShop = makeShop({
      id: 'w2',
      schedule: { type: 'weekly_n', target: 2 },
      lastLitDate: '2026-12-08',
    });
    const checkins: CheckinRecord[] = [
      { id: 'c1', shopId: 'w2', date: '2026-12-07', hourOfDay: 20, createdAt: 1 },
      { id: 'c2', shopId: 'w2', date: '2026-12-08', hourOfDay: 20, createdAt: 2 },
    ];
    expect(getShopDailyStatus(weeklyShop, checkins, wednesday)).toBe('scheduled_rest');
    // Only 1 checkin this week -> still today_rest
    expect(getShopDailyStatus(weeklyShop, [checkins[0]], wednesday)).toBe('today_rest');
    // Already lit today -> open regardless of schedule
    expect(getShopDailyStatus({ ...weekdayRest, lastLitDate: wednesday }, [], wednesday)).toBe('open');
  });

  it('triggers allScheduledOpenToday only when >=1 shop lit and 0 scheduled shops remain unlit', () => {
    const restOnly = [
      makeShop({ id: 'r1', schedule: { type: 'weekdays', days: [0] }, lastLitDate: null }),
    ];
    // 0 lit -> fairy lights MUST stay off
    expect(computeTodayProgress(restOnly, [], wednesday)).toEqual({
      litCount: 0,
      scheduledCount: 0,
      allScheduledOpenToday: false,
    });

    const mixed = [
      makeShop({ id: 'd1', schedule: { type: 'daily' }, lastLitDate: wednesday }),
      makeShop({ id: 'r1', slotIndex: 1, schedule: { type: 'weekdays', days: [0] }, lastLitDate: null }),
    ];
    expect(computeTodayProgress(mixed, [], wednesday)).toEqual({
      litCount: 1,
      scheduledCount: 1,
      allScheduledOpenToday: true,
    });
  });

  it('detects welcome-back only when gap is strictly > 3 days', () => {
    expect(checkWelcomeBackReturn(null, wednesday)).toEqual({
      isWelcomeBack: false,
      daysSinceLastLit: null,
    });
    expect(checkWelcomeBackReturn('2026-12-06', wednesday)).toEqual({
      isWelcomeBack: false,
      daysSinceLastLit: 3,
    });
    expect(checkWelcomeBackReturn('2026-12-05', wednesday)).toEqual({
      isWelcomeBack: true,
      daysSinceLastLit: 4,
    });
  });
});

describe('rules: Memory Echoes (>=7 days, max 1/day, 14-day cooldown)', () => {
  const now = new Date(2026, 11, 9, 21, 30, 0);
  const todayStr = formatLocalDate(now);

  it('triggers only on rain, late night (>=21:00 / <04:00), or level-up', () => {
    const demo = createDemoStreetState(now, 'zh-TW');
    expect(findMemoryEcho(demo, { isRaining: false, timeOfDay: 14.5 }, now)).toBeNull();
    expect(findMemoryEcho(demo, { isRaining: true, timeOfDay: 14.5 }, now)).not.toBeNull();
    expect(findMemoryEcho(demo, { isRaining: false, timeOfDay: 21.0 }, now)).not.toBeNull();
    expect(findMemoryEcho(demo, { isRaining: false, timeOfDay: 2.5 }, now)).not.toBeNull();
    expect(
      findMemoryEcho(demo, { isRaining: false, timeOfDay: 14.5, justLeveledUp: true }, now)
    ).not.toBeNull();
  });

  it('ignores notes newer than 7 days and enforces daily cap + 14-day note cooldown', () => {
    const starter = createStarterStreetState(now);
    const sixDaysAgo = shiftLocalDate(todayStr, -6);
    const sevenDaysAgo = shiftLocalDate(todayStr, -7);

    const onlyRecent = {
      ...starter,
      memos: [
        {
          id: 'm_6d',
          shopId: null,
          date: sixDaysAgo,
          content: '六天前的紙條',
          lastEchoedAt: null,
          createdAt: now.getTime() - 6 * 86400_000,
          updatedAt: now.getTime() - 6 * 86400_000,
          deletedAt: null,
        },
      ],
    };
    expect(findMemoryEcho(onlyRecent, { isRaining: true, timeOfDay: 22 }, now)).toBeNull();

    const with7d = {
      ...onlyRecent,
      memos: [
        ...onlyRecent.memos,
        {
          id: 'm_7d',
          shopId: null,
          date: sevenDaysAgo,
          content: '剛好七天前的紙條',
          lastEchoedAt: null,
          createdAt: now.getTime() - 7 * 86400_000,
          updatedAt: now.getTime() - 7 * 86400_000,
          deletedAt: null,
        },
      ],
    };
    const found = findMemoryEcho(with7d, { isRaining: true, timeOfDay: 22 }, now);
    expect(found?.note.id).toBe('m_7d');
    expect(found?.daysAgo).toBe(7);

    // Daily cap: once lastEchoDate === todayStr, returns null even with another old note
    const cappedToday = { ...with7d, lastEchoDate: todayStr };
    expect(findMemoryEcho(cappedToday, { isRaining: true, timeOfDay: 22 }, now)).toBeNull();

    // 14-day per-note cooldown
    const nextDay = new Date(now.getTime() + 13 * 86400_000);
    const cooledDown = {
      ...with7d,
      memos: with7d.memos.map((m) => (m.id === 'm_7d' ? { ...m, lastEchoedAt: now.getTime() } : m)),
    };
    expect(findMemoryEcho(cooledDown, { isRaining: true, timeOfDay: 22 }, nextDay)?.note.id).not.toBe(
      'm_7d'
    );

    const after14Days = new Date(now.getTime() + 14 * 86400_000 + 1000);
    const eligibleAgain = findMemoryEcho(
      { ...cooledDown, memos: [cooledDown.memos[1]] },
      { isRaining: true, timeOfDay: 22 },
      after14Days
    );
    expect(eligibleAgain?.note.id).toBe('m_7d');
  });
});

describe('rules: text sanitization, signboard clamping & midnight timer', () => {
  it('strips HTML brackets, control chars, BiDi overrides, and clamps by Unicode code points', () => {
    expect(sanitizePlainText('<script>hi</script>\u202E\u0007', 20)).toBe('scripthi/script');
    expect(sanitizePlainText('☕🍜📚🪴✨🎉', 4)).toBe('☕🍜📚🪴');
  });

  it('clamps vertical signboard text cleanly for zh-TW, ja, and en', () => {
    expect(formatSignboardText('戒手搖大飯店超級長店名')).toBe('戒手搖大飯店');
    expect(formatSignboardText('深夜ラーメン')).toBe('深夜ラーメン');
    expect(formatSignboardText('Morning Brew')).toBe('Morning Brew');
    expect(formatSignboardText('Midnight Ramen')).toBe('Midnight');
  });

  it('computes milliseconds until next local midnight safely', () => {
    const at23 = new Date(2026, 11, 9, 23, 0, 0, 0);
    expect(msUntilNextLocalMidnight(at23)).toBe(3600_250);

    const justBeforeMidnight = new Date(2026, 11, 9, 23, 59, 59, 900);
    expect(msUntilNextLocalMidnight(justBeforeMidnight)).toBe(1000);

    expect(diffDays('2026-12-09', '2026-12-10')).toBe(1);
  });

  it('filters memos by shopId, bulletin null, and localized query, and builds engine snapshot', () => {
    const now = new Date(2026, 11, 9, 22, 0, 0);
    const demoJa = createDemoStreetState(now, 'ja');
    expect(filterMemos(demoJa.memos, demoJa.shops, { shopId: null }, 'ja')).toHaveLength(1);
    expect(filterMemos(demoJa.memos, demoJa.shops, { query: '掲示板' }, 'ja')).toHaveLength(1);

    const snap = buildEngineStreetSnapshot(
      demoJa,
      'demo',
      null,
      createEntitlementState(),
      formatLocalDate(now),
      'ja'
    );
    expect(snap.locale).toBe('ja');
    expect(snap.slots).toHaveLength(6);
    expect(snap.bulletinMemoCount).toBe(1);
  });
});
