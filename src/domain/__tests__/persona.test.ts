import { describe, expect, it } from 'vitest';
import {
  classifyTimePeriod,
  computeCircularAverageHour,
  computeStreetPersona,
  formatUsualTimeLabel,
} from '../persona';
import { createDemoStreetState } from '../shareHash';
import type { CheckinRecord, Locale } from '../types';

describe('persona: circular mean across midnight & trilingual personas', () => {
  it('computes circular average across midnight (23:30 + 00:30 -> ~00:00 late_night, not 12:00)', () => {
    const checkins: CheckinRecord[] = [
      { id: 'c1', shopId: 's1', date: '2026-12-08', hourOfDay: 23.5, createdAt: 1 },
      { id: 'c2', shopId: 's1', date: '2026-12-09', hourOfDay: 0.5, createdAt: 2 },
    ];
    const avg = computeCircularAverageHour(checkins);
    expect(avg).not.toBeNull();
    // Should be very close to 0 (or 24), never ~12
    const distFromMidnight = Math.min(avg ?? 12, 24 - (avg ?? 12));
    expect(distFromMidnight).toBeLessThan(0.1);
    expect(classifyTimePeriod(avg)).toBe('late_night');
  });

  it('produces anxiety-free localized personas across zh-TW, ja, and en', () => {
    const now = new Date(2026, 11, 9, 22, 0, 0);
    const locales: Locale[] = ['zh-TW', 'ja', 'en'];

    for (const loc of locales) {
      const demo = createDemoStreetState(now, loc);
      const persona = computeStreetPersona(demo, loc);
      expect(persona.id).toBe('bookstore_night');
      expect(persona.title.length).toBeGreaterThan(2);
      expect(persona.stampLabel.length).toBeGreaterThan(2);
      expect(persona.tagline).not.toContain('%');
    }

    expect(computeStreetPersona(createDemoStreetState(now, 'ja'), 'ja').title).toBe(
      '雨夜のゆっくり読書守'
    );
    expect(computeStreetPersona(createDemoStreetState(now, 'en'), 'en').stampLabel).toBe(
      'RAIN READER'
    );
  });

  it('falls back gracefully when no checkins exist and supports balanced tie-break', () => {
    expect(formatUsualTimeLabel([], 'zh-TW')).toBe('隨心點燈中');
    expect(formatUsualTimeLabel([], 'ja')).toBe('気ままに点灯中');
    expect(formatUsualTimeLabel([], 'en')).toBe('Anytime Keeper');

    const demo = createDemoStreetState(new Date(2026, 11, 9, 22, 0, 0), 'zh-TW');
    const tiedState = {
      ...demo,
      shops: demo.shops.map((s) => ({ ...s, totalLights: 10 })),
      checkins: [],
    };
    expect(computeStreetPersona(tiedState, 'zh-TW').dominantArchetype).toBe('balanced');
  });
});
