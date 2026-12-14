import { describe, expect, it } from 'vitest';
import {
  buildEngineStreetSnapshot,
  computeTodayProgress,
  createEntitlementState,
  createStarterStreetState,
  findMemoryEcho,
  formatLocalDate,
} from '../rules';
import { createDemoStreetState } from '../shareHash';
import { resolveHydrationState } from '../store';

describe('store lifecycle: Act On #1 Hydration race protection', () => {
  const day1 = new Date(2026, 11, 8, 21, 0, 0);
  const day2 = new Date(2026, 11, 9, 21, 0, 0);

  it('protects in-flight DOM-first user mutations when slower IndexedDB load finishes later', () => {
    const staleIdbState = createStarterStreetState(day1, 'zh-TW');
    const userMutatedState = {
      ...staleIdbState,
      streetName: '剛改好的名字',
      totalStreetLights: 1,
      updatedAt: day2.getTime(),
    };

    const decision = resolveHydrationState({
      currentState: userMutatedState,
      loadedState: staleIdbState,
      isDirty: true,
      hadFastSync: true,
    });

    expect(decision.shouldAdoptLoaded).toBe(false);
    expect(decision.shouldPersistCurrent).toBe(true);
    expect(decision.nextState.streetName).toBe('剛改好的名字');
    expect(decision.nextState.totalStreetLights).toBe(1);
  });

  it('adopts returning user IndexedDB state when localStorage mirror was missing and user did not mutate', () => {
    const savedInIdb = {
      ...createDemoStreetState(day1, 'zh-TW'),
      streetName: '老用戶的真實小街',
      updatedAt: day1.getTime(),
    };
    // Fresh starter created just now has a NEWER timestamp than yesterday's IDB record!
    const freshStarter = createStarterStreetState(day2, 'zh-TW');
    expect(freshStarter.updatedAt).toBeGreaterThan(savedInIdb.updatedAt);

    const decision = resolveHydrationState({
      currentState: freshStarter,
      loadedState: savedInIdb,
      isDirty: false,
      hadFastSync: false,
    });

    expect(decision.shouldAdoptLoaded).toBe(true);
    expect(decision.shouldPersistCurrent).toBe(false);
    expect(decision.nextState.streetName).toBe('老用戶的真實小街');
  });

  it('keeps newer localStorage mirror over stale IndexedDB when hadFastSync is true', () => {
    const staleIdb = { ...createStarterStreetState(day1), updatedAt: 1000 };
    const newerMirror = { ...staleIdb, streetName: '較新鏡像', updatedAt: 2000 };

    const decision = resolveHydrationState({
      currentState: newerMirror,
      loadedState: staleIdb,
      isDirty: false,
      hadFastSync: true,
    });

    expect(decision.shouldAdoptLoaded).toBe(false);
    expect(decision.shouldPersistCurrent).toBe(true);
    expect(decision.nextState.streetName).toBe('較新鏡像');
  });

  it('persists starter state when IndexedDB is empty', () => {
    const starter = createStarterStreetState(day2);
    const decision = resolveHydrationState({
      currentState: starter,
      loadedState: null,
      isDirty: false,
      hadFastSync: false,
    });

    expect(decision.shouldAdoptLoaded).toBe(false);
    expect(decision.shouldPersistCurrent).toBe(true);
    expect(decision.nextState).toBe(starter);
  });
});

describe('store lifecycle: Act On #2 cross-midnight date rollover', () => {
  it('resets daily lit progress, engine snapshot open state, and daily echo cap across midnight', () => {
    const beforeMidnight = new Date(2026, 11, 9, 23, 59, 0);
    const afterMidnight = new Date(2026, 11, 10, 0, 1, 0);
    const day1Str = formatLocalDate(beforeMidnight);
    const day2Str = formatLocalDate(afterMidnight);

    const demo = createDemoStreetState(beforeMidnight, 'zh-TW');
    // Light all 3 shops on Day 1 and acknowledge today's echo
    const day1AllLitState = {
      ...demo,
      shops: demo.shops.map((s) => ({ ...s, lastLitDate: day1Str })),
      lastEchoDate: day1Str,
    };

    const ent = createEntitlementState();

    // Before midnight: 3/3 open, cross-alley lights ON, daily echo capped
    expect(computeTodayProgress(day1AllLitState.shops, day1AllLitState.checkins, day1Str)).toEqual({
      litCount: 3,
      scheduledCount: 3,
      allScheduledOpenToday: true,
    });
    expect(
      findMemoryEcho(day1AllLitState, { isRaining: true, timeOfDay: 23.9 }, beforeMidnight)
    ).toBeNull();

    // After midnight: 0/3 open, cross-alley lights OFF, echo unlocked again for the new day
    expect(computeTodayProgress(day1AllLitState.shops, day1AllLitState.checkins, day2Str)).toEqual({
      litCount: 0,
      scheduledCount: 3,
      allScheduledOpenToday: false,
    });
    const nextDayEcho = findMemoryEcho(
      day1AllLitState,
      { isRaining: false, timeOfDay: 0.05 },
      afterMidnight
    );
    expect(nextDayEcho).not.toBeNull();

    const snapDay2 = buildEngineStreetSnapshot(day1AllLitState, 'app', nextDayEcho, ent, day2Str);
    expect(snapDay2.allScheduledOpenToday).toBe(false);
    expect(snapDay2.slots.filter((s) => s.shop?.isOpen)).toHaveLength(0);
    expect(snapDay2.hasActiveEcho).toBe(true);
  });
});
