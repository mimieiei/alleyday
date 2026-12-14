import { describe, expect, it } from 'vitest';
import { createDemoStreetState } from '../shareHash';
import {
  exportStreetBackupJson,
  importStreetBackupJson,
  MemoryStorageAdapter,
} from '../storage';

describe('storage: JSON backup validation & MemoryStorageAdapter isolation', () => {
  const now = new Date(2026, 11, 9, 21, 30, 0);

  it('exports and re-imports valid Alleyday backup JSON without data loss', () => {
    const demo = createDemoStreetState(now, 'ja');
    const json = exportStreetBackupJson(demo);
    const parsed = importStreetBackupJson(json, 'ja');

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.streetName).toBe('あかり小路');
      expect(parsed.state.shops).toHaveLength(3);
      expect(parsed.state.memos).toHaveLength(demo.memos.length);
      expect(parsed.state.totalStreetLights).toBe(demo.totalStreetLights);
    }
  });

  it('rejects empty, malformed, wrong-app, oversized, and invalid-archetype JSON with localized errors', () => {
    expect(importStreetBackupJson('', 'en')).toEqual({
      ok: false,
      error: 'Backup file is empty. Please choose a valid JSON file.',
    });
    expect(importStreetBackupJson('{broken json', 'ja').ok).toBe(false);
    expect(importStreetBackupJson('[]', 'en').ok).toBe(false);
    expect(importStreetBackupJson(JSON.stringify({ app: 'other', state: {} }), 'en')).toEqual({
      ok: false,
      error: 'This is not an Alleyday backup file.',
    });
    expect(importStreetBackupJson(JSON.stringify({ app: 'alleyday', state: {} }), 'en')).toEqual({
      ok: false,
      error: 'Invalid data format: missing shops array.',
    });
    expect(
      importStreetBackupJson(
        JSON.stringify({
          app: 'alleyday',
          state: { shops: [{ archetype: 'casino', name: 'Bad' }] },
        }),
        'zh-TW'
      ).ok
    ).toBe(false);
    expect(importStreetBackupJson('x'.repeat(5 * 1024 * 1024 + 1), 'en').ok).toBe(false);
  });

  it('deduplicates colliding shop slots and preserves monotonic level & unlocked props on import', () => {
    const payload = {
      app: 'alleyday',
      state: {
        streetName: '測試街',
        shops: [
          { id: 's1', slotIndex: 0, archetype: 'coffee', name: 'A', totalLights: 12, level: 1 },
          { id: 's2', slotIndex: 0, archetype: 'diner', name: 'B', totalLights: 1, level: 3 },
        ],
        totalStreetLights: 5,
        unlockedProps: ['cat'],
      },
    };
    const res = importStreetBackupJson(JSON.stringify(payload));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.shops[0].slotIndex).toBe(0);
      expect(res.state.shops[1].slotIndex).toBe(1);
      // totalLights=12 forces level >= 3
      expect(res.state.shops[0].level).toBe(3);
      // level=3 with totalLights=1 never downgrades
      expect(res.state.shops[1].level).toBe(3);
      // totalStreetLights is at least sum of shop lights (13) and retains already-unlocked 'cat'
      expect(res.state.totalStreetLights).toBe(13);
      expect(res.state.unlockedProps).toEqual(['lamp', 'cat']);
    }
  });

  it('deep-clones state inside MemoryStorageAdapter so external mutations cannot leak', async () => {
    const demo = createDemoStreetState(now, 'zh-TW');
    const adapter = new MemoryStorageAdapter(demo);
    const loaded1 = await adapter.load();
    expect(loaded1).not.toBeNull();
    if (loaded1) {
      loaded1.streetName = 'MUTATED';
      loaded1.shops[0].name = 'MUTATED_SHOP';
    }
    const loaded2 = await adapter.load();
    expect(loaded2?.streetName).toBe('羅斯福小街');
    expect(loaded2?.shops[0].name).toBe('早安手沖吧');
  });
});
