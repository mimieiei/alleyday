import { describe, expect, it } from 'vitest';
import { getLocalizedArchetypeText } from '../i18n';
import { computeStreetPersona } from '../persona';
import {
  buildEngineStreetSnapshot,
  createEntitlementState,
  createStarterStreetState,
  evaluateNeighborVisit,
  formatLocalDate,
  normalizeThemeId,
} from '../rules';
import { decodeStreetShareHash, encodeStreetShareHash } from '../shareHash';
import {
  exportStreetBackupJson,
  importStreetBackupJson,
  validateAndNormalizeStreetState,
} from '../storage';
import {
  ARCHETYPE_CATALOG,
  MAX_STREET_SLOTS,
  MAX_TOTAL_SLOTS,
  type ArchetypeId,
  type HabitShop,
  type Locale,
  type StreetState,
  type ThemeId,
} from '../types';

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

describe('Phase 3: Dual-street 12-shop capacity & legacy migration', () => {
  it('migrates legacy shops without streetId to main and preserves 12 shops across main + alley', () => {
    const legacyShops = [
      { id: 'm0', slotIndex: 0, archetype: 'coffee', name: 'Main 0' },
      { id: 'm1', slotIndex: 1, archetype: 'diner', name: 'Main 1' },
      { id: 'm2', slotIndex: 2, archetype: 'bookstore', name: 'Main 2' },
      { id: 'm3', slotIndex: 3, archetype: 'botanical', name: 'Main 3' },
      { id: 'm4', slotIndex: 4, archetype: 'record', name: 'Main 4' },
      { id: 'm5', slotIndex: 5, archetype: 'florist', name: 'Main 5' },
      { id: 'a0', streetId: 'alley', slotIndex: 0, archetype: 'record', name: 'Alley 0' },
      { id: 'a1', streetId: 'alley', slotIndex: 1, archetype: 'florist', name: 'Alley 1' },
      { id: 'a2', streetId: 'alley', slotIndex: 2, archetype: 'coffee', name: 'Alley 2' },
      { id: 'a3', streetId: 'alley', slotIndex: 3, archetype: 'diner', name: 'Alley 3' },
      { id: 'a4', streetId: 'alley', slotIndex: 4, archetype: 'bookstore', name: 'Alley 4' },
      { id: 'a5', streetId: 'alley', slotIndex: 5, archetype: 'botanical', name: 'Alley 5' },
    ];

    const res = validateAndNormalizeStreetState({
      streetName: '雙街測試',
      activeStreetIndex: 1,
      themeId: 'snow_night',
      shops: legacyShops,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(MAX_STREET_SLOTS).toBe(6);
    expect(MAX_TOTAL_SLOTS).toBe(12);
    expect(res.state.shops).toHaveLength(12);
    expect(res.state.activeStreetId).toBe('alley');
    expect(res.state.activeStreetIndex).toBe(1);
    expect(res.state.themeId).toBe('snowy-night');

    const mainShops = res.state.shops.filter((s) => s.streetId === 'main');
    const alleyShops = res.state.shops.filter((s) => s.streetId === 'alley');
    expect(mainShops).toHaveLength(6);
    expect(alleyShops).toHaveLength(6);

    const ent = createEntitlementState();
    const alleySnap = buildEngineStreetSnapshot(res.state, 'app', null, ent, '2026-12-27', 'zh-TW');
    expect(alleySnap.streetId).toBe('alley');
    expect(alleySnap.slots.every((slot) => slot.status === 'occupied')).toBe(true);
    expect(alleySnap.slots[0].shop?.id).toBe('a0');

    const mainSnap = buildEngineStreetSnapshot(
      { ...res.state, activeStreetId: 'main', activeStreetIndex: 0 },
      'app',
      null,
      ent,
      '2026-12-27',
      'zh-TW'
    );
    expect(mainSnap.streetId).toBe('main');
    expect(mainSnap.slots[0].shop?.id).toBe('m0');
  });
});

describe('Phase 3: record & florist archetypes, trilingual i18n, persona & shareHash roundtrip', () => {
  it('provides full trilingual metadata and personas for record and florist', () => {
    const newTypes: readonly ArchetypeId[] = ['record', 'florist'];
    const locales: readonly Locale[] = ['zh-TW', 'ja', 'en'];

    for (const arch of newTypes) {
      expect(ARCHETYPE_CATALOG[arch].emoji.length).toBeGreaterThan(0);
      for (const loc of locales) {
        const text = getLocalizedArchetypeText(arch, loc);
        expect(text.label.length).toBeGreaterThan(0);
        expect(text.defaultShopName.length).toBeGreaterThan(0);
        expect(text.recommendedHabits.length).toBeGreaterThanOrEqual(3);
        expect(text.tierNames[1].length).toBeGreaterThan(0);
        expect(text.tierNames[4].length).toBeGreaterThan(0);
      }
    }

    const base = createStarterStreetState(new Date(2026, 11, 27, 22, 0, 0), 'zh-TW');
    const recordState = {
      ...base,
      shops: [makeShop({ id: 'rec1', archetype: 'record', name: '黑膠唱片行', totalLights: 15 })],
      checkins: [{ id: 'c1', shopId: 'rec1', date: '2026-12-27', hourOfDay: 22.5, createdAt: 1 }],
    };
    const floristState = {
      ...base,
      shops: [makeShop({ id: 'fl1', archetype: 'florist', name: '花香手作屋', totalLights: 15 })],
      checkins: [{ id: 'c2', shopId: 'fl1', date: '2026-12-27', hourOfDay: 9.5, createdAt: 1 }],
    };

    expect(computeStreetPersona(recordState, 'zh-TW').id).toBe('record_night');
    expect(computeStreetPersona(recordState, 'en').dominantArchetype).toBe('record');
    expect(computeStreetPersona(floristState, 'ja').id).toBe('florist_day');
    expect(computeStreetPersona(floristState, 'en').dominantArchetype).toBe('florist');
  });

  it('round-trips record and florist archetypes through #v= shareHash safely', () => {
    const base = createStarterStreetState(new Date(2026, 11, 27, 21, 0, 0), 'en');
    const customState = {
      ...base,
      streetName: 'Vinyl & Blooms',
      shops: [
        makeShop({ id: 's_rec', slotIndex: 0, archetype: 'record', name: 'Wax & Groove', level: 3, totalLights: 12 }),
        makeShop({ id: 's_flo', slotIndex: 1, archetype: 'florist', name: 'Petal Craft', level: 4, totalLights: 30 }),
      ],
    };

    const hash = encodeStreetShareHash(customState, { timeOfDay: 22.0, isRaining: false });
    const decoded = decodeStreetShareHash(hash, 'en');

    expect(decoded.ok).toBe(true);
    expect(decoded.fallbackToDemo).toBe(false);
    expect(decoded.state.shops).toHaveLength(2);
    expect(decoded.state.shops[0].archetype).toBe('record');
    expect(decoded.state.shops[0].level).toBe(3);
    expect(decoded.state.shops[1].archetype).toBe('florist');
    expect(decoded.state.shops[1].level).toBe(4);
    expect(decoded.state.memos).toEqual([]);
  });
});

describe('Phase 3: evaluateNeighborVisit cooldown, street isolation & trilingual output', () => {
  const today = '2026-12-27';

  it('returns null when fewer than 2 shops exist on the checked-in street', () => {
    const soloMain = [
      makeShop({ id: 'm1', streetId: 'main', name: '早安手沖攤' }),
      makeShop({ id: 'a1', streetId: 'alley', name: '深夜唱片行', archetype: 'record' }),
    ];
    expect(evaluateNeighborVisit(soloMain, 'm1', today, null, 'zh-TW')).toBeNull();
  });

  it('triggers a warm trilingual neighbor visit once per day and respects daily cooldown', () => {
    const streetShops: HabitShop[] = [
      makeShop({ id: 's1', streetId: 'main', slotIndex: 0, name: '早安手沖攤', lastLitDate: today }),
      makeShop({ id: 's2', streetId: 'main', slotIndex: 1, name: '黑膠唱片行', archetype: 'record', lastLitDate: today }),
    ];

    const locales: readonly Locale[] = ['zh-TW', 'ja', 'en'];
    for (const loc of locales) {
      const event = evaluateNeighborVisit(streetShops, 's2', today, null, loc);
      expect(event).not.toBeNull();
      expect(event?.fromShopId).toBe('s1');
      expect(event?.toShopId).toBe('s2');
      expect(event?.fromShopName).toBe('早安手沖攤');
      expect(event?.toShopName).toBe('黑膠唱片行');
      expect(event?.triggeredAt).toBe(today);
      expect(event?.message).toContain('早安手沖攤');
      expect(event?.message).toContain('黑膠唱片行');
    }

    // Cooldown: already triggered today -> returns null
    expect(evaluateNeighborVisit(streetShops, 's2', today, today, 'zh-TW')).toBeNull();

    // Next day -> eligible again
    expect(evaluateNeighborVisit(streetShops, 's2', '2026-12-28', today, 'en')).not.toBeNull();
  });
});

describe('Phase 3: seasonal themes normalization & JSON backup persistence', () => {
  it('normalizes both hyphenated and legacy underscore theme IDs and persists through JSON backup', () => {
    expect(normalizeThemeId('taipei_daily')).toBe('taipei-daily');
    expect(normalizeThemeId('sakura_breeze')).toBe('sakura-breeze');
    expect(normalizeThemeId('snow_night')).toBe('snowy-night');
    expect(normalizeThemeId('autumn-sun')).toBe('autumn-sun');
    expect(normalizeThemeId('unknown')).toBe('taipei-daily');

    const themes: readonly ThemeId[] = ['taipei-daily', 'sakura-breeze', 'autumn-sun', 'snowy-night'];
    const base = createStarterStreetState(new Date(2026, 11, 27, 20, 0, 0), 'zh-TW');

    for (const themeId of themes) {
      const withTheme: StreetState = {
        ...base,
        activeStreetId: 'alley',
        activeStreetIndex: 1,
        themeId,
        lastNeighborVisitDate: formatLocalDate(new Date(2026, 11, 27)),
      };
      const json = exportStreetBackupJson(withTheme);
      const imported = importStreetBackupJson(json, 'zh-TW');
      expect(imported.ok).toBe(true);
      if (imported.ok) {
        expect(imported.state.themeId).toBe(themeId);
        expect(imported.state.activeStreetId).toBe('alley');
        expect(imported.state.lastNeighborVisitDate).toBe('2026-12-27');
      }
    }
  });
});
