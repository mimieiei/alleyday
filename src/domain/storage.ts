import { getLocalizedBackupError } from './i18n';
import {
  computeShopLevel,
  computeUnlockedProps,
  createId,
  formatLocalDate,
  isRecord,
  normalizeScheduleRule,
  normalizeStreetId,
  normalizeThemeId,
  sanitizeMemoContent,
  sanitizeShopName,
  sanitizeStreetName,
} from './rules';
import {
  MAX_STREET_SLOTS,
  SCHEMA_VERSION,
  type ArchetypeId,
  type BackupPayload,
  type CheckinRecord,
  type HabitShop,
  type Locale,
  type MemoNote,
  type PaletteVariantId,
  type PublicPropId,
  type ScheduleRule,
  type ShopLevel,
  type StorageAdapter,
  type StreetId,
  type StreetState,
  type ThemeId,
  type WeatherOverride,
} from './types';

const IDB_NAME = 'alleyday_street_db';
const IDB_VERSION = 1;
const IDB_STORE = 'street_kv';
const IDB_KEY = 'street_state_v1';
const LS_KEY = 'alleyday_street_state_v1';

function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isArchetypeId(value: unknown): value is ArchetypeId {
  return (
    value === 'coffee' ||
    value === 'diner' ||
    value === 'bookstore' ||
    value === 'botanical' ||
    value === 'record' ||
    value === 'florist'
  );
}

function isPaletteVariantId(value: unknown): value is PaletteVariantId {
  return (
    value === 'classic' ||
    value === 'cream' ||
    value === 'brick' ||
    value === 'sage' ||
    value === 'amber' ||
    value === 'slate'
  );
}

function isPublicPropId(value: unknown): value is PublicPropId {
  return value === 'lamp' || value === 'bench' || value === 'cat' || value === 'vending';
}

function isWeatherOverride(value: unknown): value is WeatherOverride {
  return value === 'auto' || value === 'clear' || value === 'drizzle';
}

function parseShopLevel(value: unknown): ShopLevel | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const floored = Math.floor(value);
  if (floored === 1 || floored === 2 || floored === 3 || floored === 4) {
    return floored;
  }
  return null;
}

function parseScheduleRule(raw: unknown): ScheduleRule {
  if (!isRecord(raw)) return { type: 'daily' };
  if (raw.type === 'weekly_n') {
    const target = typeof raw.target === 'number' && Number.isFinite(raw.target) ? raw.target : 3;
    return normalizeScheduleRule({ type: 'weekly_n', target });
  }
  if (raw.type === 'weekdays') {
    const days = Array.isArray(raw.days)
      ? raw.days.filter((d): d is number => typeof d === 'number' && Number.isFinite(d))
      : [1, 2, 3, 4, 5];
    return normalizeScheduleRule({ type: 'weekdays', days });
  }
  return { type: 'daily' };
}

function cloneStreetState(value: StreetState): StreetState {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  const cloned = validateAndNormalizeStreetState(JSON.parse(JSON.stringify(value)));
  return cloned.ok ? cloned.state : value;
}

/**
 * 嚴格驗證並正規化 StreetState（供 IndexedDB 讀取與 JSON 備份匯入共用）
 */
export function validateAndNormalizeStreetState(
  raw: unknown,
  locale: Locale = 'zh-TW'
): { ok: true; state: StreetState } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: getLocalizedBackupError('invalid_root', locale) };
  }

  if (!Array.isArray(raw.shops)) {
    return { ok: false, error: getLocalizedBackupError('missing_shops', locale) };
  }

  const now = Date.now();
  const usedSlotsByStreet: Record<StreetId, Set<number>> = {
    main: new Set<number>(),
    alley: new Set<number>(),
  };
  const shops: HabitShop[] = [];

  for (const item of raw.shops) {
    if (!isRecord(item)) continue;
    const rawArch = item.archetype;
    if (!isArchetypeId(rawArch)) {
      return { ok: false, error: `無效的店鋪原型：${String(rawArch)}` };
    }
    const archetype = rawArch;
    const streetId: StreetId = normalizeStreetId(item.streetId);
    const deletedAt = typeof item.deletedAt === 'number' && Number.isFinite(item.deletedAt) ? item.deletedAt : null;

    const usedSlots = usedSlotsByStreet[streetId];
    let slotIndex =
      typeof item.slotIndex === 'number' && Number.isInteger(item.slotIndex)
        ? item.slotIndex
        : usedSlots.size;
    if (slotIndex < 0 || slotIndex >= MAX_STREET_SLOTS) {
      slotIndex = Math.max(0, Math.min(MAX_STREET_SLOTS - 1, slotIndex));
    }
    if (deletedAt === null) {
      // 防止匯入重複槽位，依各街道獨立順移至下一個空槽（每街 6 店，雙街最高 12 店）
      if (usedSlots.has(slotIndex)) {
        let freeSlot = -1;
        for (let i = 0; i < MAX_STREET_SLOTS; i += 1) {
          if (!usedSlots.has(i)) {
            freeSlot = i;
            break;
          }
        }
        if (freeSlot === -1) continue;
        slotIndex = freeSlot;
      }
      usedSlots.add(slotIndex);
    }

    const totalLights =
      typeof item.totalLights === 'number' && Number.isFinite(item.totalLights) && item.totalLights >= 0
        ? Math.floor(item.totalLights)
        : 0;
    const rawLevel = parseShopLevel(item.level) ?? 1;
    const level = computeShopLevel(totalLights, rawLevel);

    const paletteVariant: PaletteVariantId = isPaletteVariantId(item.paletteVariant)
      ? item.paletteVariant
      : 'classic';

    const schedule = parseScheduleRule(item.schedule);
    const shopId = typeof item.id === 'string' && item.id.trim().length > 0 ? item.id.trim() : createId('shop');

    shops.push({
      id: shopId,
      streetId,
      slotIndex,
      archetype,
      name: sanitizeShopName(typeof item.name === 'string' ? item.name : ''),
      iconKey: typeof item.iconKey === 'string' && item.iconKey.trim() ? item.iconKey.trim() : archetype,
      paletteVariant,
      schedule,
      totalLights,
      level,
      lastLitDate: isValidDateString(item.lastLitDate) ? item.lastLitDate : null,
      createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
      deletedAt,
    });
  }

  const checkins: CheckinRecord[] = [];
  if (Array.isArray(raw.checkins)) {
    for (const item of raw.checkins) {
      if (!isRecord(item)) continue;
      if (typeof item.shopId !== 'string' || !isValidDateString(item.date)) continue;
      const hourOfDay =
        typeof item.hourOfDay === 'number' && Number.isFinite(item.hourOfDay)
          ? Math.max(0, Math.min(23.99, item.hourOfDay))
          : 20.5;
      checkins.push({
        id: typeof item.id === 'string' && item.id ? item.id : createId('chk'),
        shopId: item.shopId,
        date: item.date,
        hourOfDay,
        leveledUpTo: parseShopLevel(item.leveledUpTo),
        isWelcomeBack: Boolean(item.isWelcomeBack),
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
      });
    }
  }

  const memos: MemoNote[] = [];
  if (Array.isArray(raw.memos)) {
    for (const item of raw.memos) {
      if (!isRecord(item)) continue;
      const content = sanitizeMemoContent(typeof item.content === 'string' ? item.content : '');
      if (!content) continue;
      const shopId = typeof item.shopId === 'string' && item.shopId.trim().length > 0 ? item.shopId.trim() : null;
      memos.push({
        id: typeof item.id === 'string' && item.id ? item.id : createId('memo'),
        shopId,
        date: isValidDateString(item.date) ? item.date : formatLocalDate(),
        content,
        lastEchoedAt:
          typeof item.lastEchoedAt === 'number' && Number.isFinite(item.lastEchoedAt) ? item.lastEchoedAt : null,
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
        deletedAt: typeof item.deletedAt === 'number' && Number.isFinite(item.deletedAt) ? item.deletedAt : null,
      });
    }
  }

  const sumShopLights = shops.reduce((acc, s) => acc + s.totalLights, 0);
  const rawTotalLights =
    typeof raw.totalStreetLights === 'number' && Number.isFinite(raw.totalStreetLights) && raw.totalStreetLights >= 0
      ? Math.floor(raw.totalStreetLights)
      : sumShopLights;
  const totalStreetLights = Math.max(rawTotalLights, sumShopLights);

  const rawProps: PublicPropId[] = Array.isArray(raw.unlockedProps)
    ? raw.unlockedProps.filter(isPublicPropId)
    : [];
  const unlockedProps = computeUnlockedProps(totalStreetLights, rawProps);

  const themeId: ThemeId = normalizeThemeId(raw.themeId);
  const weatherOverride: WeatherOverride = isWeatherOverride(raw.weatherOverride)
    ? raw.weatherOverride
    : 'auto';
  const activeStreetId: StreetId =
    raw.activeStreetId === 'alley' || raw.activeStreetId === 'main'
      ? raw.activeStreetId
      : raw.activeStreetIndex === 1
        ? 'alley'
        : 'main';

  const normalized: StreetState = {
    schemaVersion: SCHEMA_VERSION,
    streetName: sanitizeStreetName(typeof raw.streetName === 'string' ? raw.streetName : '我的小街'),
    activeStreetId,
    activeStreetIndex: activeStreetId === 'alley' ? 1 : 0,
    themeId,
    weatherOverride,
    shops,
    checkins,
    memos,
    totalStreetLights,
    unlockedProps,
    lastEchoDate: isValidDateString(raw.lastEchoDate) ? raw.lastEchoDate : null,
    lastNeighborVisitDate: isValidDateString(raw.lastNeighborVisitDate) ? raw.lastNeighborVisitDate : null,
    lastSeasonPreviewAt:
      typeof raw.lastSeasonPreviewAt === 'number' && Number.isFinite(raw.lastSeasonPreviewAt)
        ? raw.lastSeasonPreviewAt
        : null,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };

  return { ok: true, state: normalized };
}

/** 純記憶體儲存（供 ?demo=1 與 #v=... 訪客模式使用，絕不污染本機真實資料） */
export class MemoryStorageAdapter implements StorageAdapter {
  readonly kind = 'memory' as const;
  private snapshot: StreetState | null;

  constructor(initialState: StreetState | null = null) {
    this.snapshot = initialState ? cloneStreetState(initialState) : null;
  }

  async load(): Promise<StreetState | null> {
    return this.snapshot ? cloneStreetState(this.snapshot) : null;
  }

  async save(state: StreetState): Promise<void> {
    this.snapshot = cloneStreetState(state);
  }

  async clear(): Promise<void> {
    this.snapshot = null;
  }
}

/** localStorage 降級儲存 */
export class LocalStorageAdapter implements StorageAdapter {
  readonly kind = 'localstorage' as const;
  private readonly key: string;

  constructor(key = LS_KEY) {
    this.key = key;
  }

  async load(): Promise<StreetState | null> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(this.key);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      const checked = validateAndNormalizeStreetState(parsed);
      return checked.ok ? checked.state : null;
    } catch {
      return null;
    }
  }

  async save(state: StreetState): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(this.key, JSON.stringify(state));
  }

  async clear(): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(this.key);
  }
}

/**
 * 真實 IndexedDB 儲存配接器：
 * 若瀏覽器隱私模式或環境限制導致 IndexedDB 不可用，自動無縫降級至 localStorage（再退至記憶體）。
 */
export class IndexedDBStorageAdapter implements StorageAdapter {
  readonly kind = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly fallback = new LocalStorageAdapter();
  private readonly memFallback = new MemoryStorageAdapter();

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  async load(): Promise<StreetState | null> {
    try {
      const db = await this.openDb();
      if (!db) {
        return (await this.fallback.load()) ?? (await this.memFallback.load());
      }

      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(IDB_KEY);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });

      if (raw !== null && raw !== undefined) {
        const checked = validateAndNormalizeStreetState(raw);
        if (checked.ok) return checked.state;
      }

      // 若 IndexedDB 尚無資料，檢查是否有先前降級留在 localStorage 的資料
      const lsState = await this.fallback.load();
      if (lsState) {
        void this.save(lsState);
        return lsState;
      }
      return null;
    } catch {
      return (await this.fallback.load()) ?? (await this.memFallback.load());
    }
  }

  async save(state: StreetState): Promise<void> {
    const cloned = cloneStreetState(state);
    try {
      const db = await this.openDb();
      if (!db) {
        try {
          await this.fallback.save(cloned);
        } catch {
          await this.memFallback.save(cloned);
        }
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(cloned, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });

      // 同步寫一份輕量鏡像到 localStorage（供 DOM-first 200ms 極速啟動即時讀取）
      try {
        await this.fallback.save(cloned);
      } catch {
        // 忽略 localStorage quota 錯誤，以 IndexedDB 為主
      }
    } catch {
      try {
        await this.fallback.save(cloned);
      } catch {
        await this.memFallback.save(cloned);
      }
    }
  }

  async clear(): Promise<void> {
    try {
      const db = await this.openDb();
      if (db) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(IDB_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {
      // ignore
    }
    try {
      await this.fallback.clear();
    } catch {
      // ignore
    }
    await this.memFallback.clear();
  }
}

/** 同步快速讀取本地鏡像（供 DOM-first <200ms 殼層首幀零閃爍初始化） */
export function loadSyncFastState(): StreetState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const checked = validateAndNormalizeStreetState(parsed);
    return checked.ok ? checked.state : null;
  } catch {
    return null;
  }
}

/** 匯出 JSON 備份字串（附 app 標識、schemaVersion 與 exportedAt） */
export function exportStreetBackupJson(state: StreetState): string {
  const payload: BackupPayload = {
    app: 'alleyday',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    state,
  };
  return JSON.stringify(payload, null, 2);
}

/** 嚴格驗證並解析匯入的 JSON 備份檔案 */
export function importStreetBackupJson(
  jsonText: string,
  locale: Locale = 'zh-TW'
): { ok: true; state: StreetState } | { ok: false; error: string } {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: getLocalizedBackupError('empty', locale) };
  }
  if (jsonText.length > 5 * 1024 * 1024) {
    return { ok: false, error: getLocalizedBackupError('too_large', locale) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: getLocalizedBackupError('invalid_json', locale) };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: getLocalizedBackupError('invalid_root', locale) };
  }

  // 支援標準 BackupPayload 結構或直接傳入 StreetState
  if (parsed.app !== undefined && parsed.app !== 'alleyday') {
    return { ok: false, error: getLocalizedBackupError('wrong_app', locale) };
  }

  const candidate = parsed.app === 'alleyday' && isRecord(parsed.state) ? parsed.state : parsed;
  return validateAndNormalizeStreetState(candidate, locale);
}
