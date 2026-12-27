import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  detectInitialLocale,
  getDefaultStreetName,
  getLocalizedArchetypeText,
  savePersistedLocale,
  syncDocumentLanguage,
} from './i18n';
import { computeStreetPersona } from './persona';
import {
  buildEngineStreetSnapshot,
  buildSlotConfigs,
  checkWelcomeBackReturn,
  computeShopLevel,
  computeTodayProgress,
  computeUnlockedProps,
  createEntitlementState,
  createId,
  createStarterStreetState,
  evaluateNeighborVisit,
  filterMemos as filterMemosRule,
  findMemoryEcho,
  findNextAvailableSlotIndex,
  formatLocalDate,
  getShopDailyStatus as getShopDailyStatusRule,
  getShopLevelProgress as getShopLevelProgressRule,
  getWeeklyCheckinCount,
  msUntilNextLocalMidnight,
  normalizeScheduleRule,
  normalizeStreetId,
  normalizeThemeId,
  sanitizeMemoContent,
  sanitizeShopName,
  sanitizeStreetName,
} from './rules';
import {
  buildFullShareUrl,
  createDemoStreetState,
  decodeStreetShareHash,
  detectInitialUrlMode,
} from './shareHash';
import {
  IndexedDBStorageAdapter,
  MemoryStorageAdapter,
  exportStreetBackupJson,
  importStreetBackupJson,
  loadSyncFastState,
} from './storage';
import {
  type AddMemoInput,
  type AppMode,
  type CheckinRecord,
  type CreateShopInput,
  type HabitShop,
  type LightShopResult,
  type Locale,
  type MemoFilterOptions,
  type MemoNote,
  type MemoryEcho,
  type StorageAdapter,
  type StreetId,
  type StreetState,
  type StreetStoreApi,
  type ThemeId,
  type UpdateShopInput,
} from './types';

export interface HydrationDecision {
  nextState: StreetState;
  shouldAdoptLoaded: boolean;
  shouldPersistCurrent: boolean;
}

/**
 * 解決 DOM-first 視窗期內本機操作與非同步 IndexedDB 載入之間的競態：
 * 1. 若用戶在 IDB 載入完成前已執行打卡／寫便條／改名等變更（isDirty = true），絕不以舊 IDB 覆蓋，並立即回寫最新狀態。
 * 2. 若 IDB 為空（loadedState = null），保留並持久化目前初始小街。
 * 3. 若同步快速鏡像（localStorage）存在（hadFastSync = true）且其 updatedAt 較新，保留較新鏡像並同步回 IDB。
 * 4. 其餘情況安全採用 IDB 權威資料。
 */
export function resolveHydrationState(params: {
  currentState: StreetState;
  loadedState: StreetState | null;
  isDirty: boolean;
  hadFastSync: boolean;
}): HydrationDecision {
  const { currentState, loadedState, isDirty, hadFastSync } = params;
  if (!loadedState) {
    return {
      nextState: currentState,
      shouldAdoptLoaded: false,
      shouldPersistCurrent: true,
    };
  }
  if (isDirty) {
    return {
      nextState: currentState,
      shouldAdoptLoaded: false,
      shouldPersistCurrent: true,
    };
  }
  if (hadFastSync && currentState.updatedAt > loadedState.updatedAt) {
    return {
      nextState: currentState,
      shouldAdoptLoaded: false,
      shouldPersistCurrent: true,
    };
  }
  return {
    nextState: loadedState,
    shouldAdoptLoaded: true,
    shouldPersistCurrent: false,
  };
}

interface BootstrapResult {
  mode: AppMode;
  locale: Locale;
  state: StreetState;
  adapter: StorageAdapter;
  hydrated: boolean;
  hadFastSync: boolean;
  shareFallbackTriggered: boolean;
  initialSceneHint: { timeOfDay: number; isRaining: boolean } | null;
}

function bootstrapFromLocation(): BootstrapResult {
  const initialLocale = detectInitialLocale();
  const detected = detectInitialUrlMode();

  if (detected.mode === 'visit' && detected.shareHash) {
    const decoded = decodeStreetShareHash(detected.shareHash, initialLocale);
    if (decoded.fallbackToDemo) {
      return {
        mode: 'demo',
        locale: initialLocale,
        state: decoded.state,
        adapter: new MemoryStorageAdapter(decoded.state),
        hydrated: true,
        hadFastSync: false,
        shareFallbackTriggered: true,
        initialSceneHint: { timeOfDay: decoded.timeOfDay, isRaining: decoded.isRaining },
      };
    }
    return {
      mode: 'visit',
      locale: initialLocale,
      state: decoded.state,
      adapter: new MemoryStorageAdapter(decoded.state),
      hydrated: true,
      hadFastSync: false,
      shareFallbackTriggered: false,
      initialSceneHint: { timeOfDay: decoded.timeOfDay, isRaining: decoded.isRaining },
    };
  }

  if (detected.mode === 'demo') {
    const demoState = createDemoStreetState(new Date(), initialLocale);
    return {
      mode: 'demo',
      locale: initialLocale,
      state: demoState,
      adapter: new MemoryStorageAdapter(demoState),
      hydrated: true,
      hadFastSync: false,
      shareFallbackTriggered: false,
      initialSceneHint: { timeOfDay: 21.25, isRaining: false },
    };
  }

  // 主應用模式：DOM-first 同步讀取快速鏡像，背景再與 IndexedDB 校準
  const fastState = loadSyncFastState();
  const initialState = fastState ?? createStarterStreetState(new Date(), initialLocale);
  return {
    mode: 'app',
    locale: initialLocale,
    state: initialState,
    adapter: new IndexedDBStorageAdapter(),
    hydrated: fastState !== null,
    hadFastSync: fastState !== null,
    shareFallbackTriggered: false,
    initialSceneHint: null,
  };
}

export function useStreetStore(): StreetStoreApi {
  const bootstrapRef = useRef<BootstrapResult | null>(null);
  if (!bootstrapRef.current) {
    bootstrapRef.current = bootstrapFromLocation();
  }
  const initial = bootstrapRef.current;

  const adapterRef = useRef<StorageAdapter>(initial.adapter);
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const modeRef = useRef<AppMode>(initial.mode);
  modeRef.current = mode;

  const [locale, setLocaleState] = useState<Locale>(initial.locale);
  const localeRef = useRef<Locale>(initial.locale);
  localeRef.current = locale;

  const [hydrated, setHydrated] = useState<boolean>(initial.hydrated);
  const [shareFallbackTriggered, setShareFallbackTriggered] = useState<boolean>(
    initial.shareFallbackTriggered
  );
  const [initialSceneHint, setInitialSceneHint] = useState<{
    timeOfDay: number;
    isRaining: boolean;
  } | null>(initial.initialSceneHint);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [state, setState] = useState<StreetState>(initial.state);
  const stateRef = useRef<StreetState>(initial.state);
  stateRef.current = state;

  /** Act On #1：追蹤本機是否已有變更，避免背景 IndexedDB load() 覆寫用戶 DOM-first 視窗期操作 */
  const dirtyRef = useRef<boolean>(false);
  const hadFastSyncRef = useRef<boolean>(initial.hadFastSync);
  /** 若 startOwnStreet() 已主動完成 IDB 載入，標記避免 mode 切換 effect 重複載入競態 */
  const skipNextAppLoadRef = useRef<boolean>(false);

  /** 僅保存持續性環境狀態（絕不保存一次性 justLeveledUp，避免跨午夜或切換語系在晴朗白天誤觸回音） */
  const echoContextRef = useRef<{ isRaining: boolean; timeOfDay: number }>({
    isRaining: initial.initialSceneHint?.isRaining ?? false,
    timeOfDay:
      initial.initialSceneHint?.timeOfDay ?? new Date().getHours() + new Date().getMinutes() / 60,
  });

  const [activeEcho, setActiveEcho] = useState<MemoryEcho | null>(() =>
    findMemoryEcho(initial.state, echoContextRef.current, new Date(), initial.locale)
  );

  // 同步 HTML lang 屬性與頁面標題
  useEffect(() => {
    syncDocumentLanguage(locale);
  }, [locale]);

  // Phase 1 全功能免費放行（Phase 2 改接原生 IAP）
  const entitlement = useMemo(() => createEntitlementState({ tier: 'free', phase1FreeAll: true }), []);

  const persistState = useCallback((next: StreetState) => {
    void adapterRef.current.save(next).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : '儲存本機資料失敗';
      setStorageError(message);
    });
  }, []);

  const commitState = useCallback(
    (next: StreetState) => {
      if (modeRef.current === 'app') {
        dirtyRef.current = true;
      }
      stateRef.current = next;
      setState(next);
      persistState(next);
    },
    [persistState]
  );

  const setLocale = useCallback((nextLocale: Locale) => {
    if (nextLocale === localeRef.current) return;
    localeRef.current = nextLocale;
    setLocaleState(nextLocale);
    savePersistedLocale(nextLocale);
    syncDocumentLanguage(nextLocale);

    // 若處於 ?demo=1 試玩模式，自動切換對應語系的示範街景與 10 天前溫馨舊便條
    if (modeRef.current === 'demo') {
      const localizedDemo = createDemoStreetState(new Date(), nextLocale);
      adapterRef.current = new MemoryStorageAdapter(localizedDemo);
      stateRef.current = localizedDemo;
      setState(localizedDemo);
      setActiveEcho(findMemoryEcho(localizedDemo, echoContextRef.current, new Date(), nextLocale));
    } else {
      setActiveEcho(findMemoryEcho(stateRef.current, echoContextRef.current, new Date(), nextLocale));
    }
  }, []);

  // 主應用模式於掛載後非同步讀取 IndexedDB 權威資料（嚴格防 Hydration 覆寫競態）
  useEffect(() => {
    if (mode !== 'app') return;
    if (skipNextAppLoadRef.current) {
      skipNextAppLoadRef.current = false;
      return;
    }
    let cancelled = false;

    void adapterRef.current
      .load()
      .then((loaded) => {
        if (cancelled) return;
        const decision = resolveHydrationState({
          currentState: stateRef.current,
          loadedState: loaded,
          isDirty: dirtyRef.current,
          hadFastSync: hadFastSyncRef.current,
        });
        if (decision.shouldAdoptLoaded) {
          stateRef.current = decision.nextState;
          setState(decision.nextState);
          setActiveEcho(
            findMemoryEcho(decision.nextState, echoContextRef.current, new Date(), localeRef.current)
          );
        } else if (decision.shouldPersistCurrent) {
          void adapterRef.current.save(decision.nextState);
        }
        setHydrated(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStorageError(err instanceof Error ? err.message : '讀取本機資料庫失敗');
        setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [mode]);

  // 監聽網址 Hash 變化（例如同分頁貼上 #v=... 活體邀請函）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleHashChange = () => {
      const detected = detectInitialUrlMode(window.location.search, window.location.hash);
      if (detected.mode === 'visit' && detected.shareHash) {
        const decoded = decodeStreetShareHash(detected.shareHash, localeRef.current);
        adapterRef.current = new MemoryStorageAdapter(decoded.state);
        dirtyRef.current = false;
        stateRef.current = decoded.state;
        setState(decoded.state);
        const nextMode: AppMode = decoded.fallbackToDemo ? 'demo' : 'visit';
        modeRef.current = nextMode;
        setMode(nextMode);
        setShareFallbackTriggered(decoded.fallbackToDemo);
        const hint = { timeOfDay: decoded.timeOfDay, isRaining: decoded.isRaining };
        setInitialSceneHint(hint);
        echoContextRef.current = hint;
        setActiveEcho(findMemoryEcho(decoded.state, hint, new Date(), localeRef.current));
        setHydrated(true);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  /** Act On #2：跨午夜自動刷新 todayStr，同步更新 todayProgress / engineSnapshot / activeEcho */
  const [todayStr, setTodayStr] = useState<string>(() => formatLocalDate());
  const todayStrRef = useRef<string>(todayStr);
  todayStrRef.current = todayStr;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let midnightTimer: number | null = null;

    const refreshTodayIfChanged = () => {
      const nextDate = formatLocalDate();
      if (nextDate !== todayStrRef.current) {
        todayStrRef.current = nextDate;
        setTodayStr(nextDate);
        setActiveEcho(
          findMemoryEcho(stateRef.current, echoContextRef.current, new Date(), localeRef.current)
        );
      }
    };

    const scheduleMidnightCheck = () => {
      midnightTimer = window.setTimeout(() => {
        refreshTodayIfChanged();
        scheduleMidnightCheck();
      }, msUntilNextLocalMidnight());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshTodayIfChanged();
      }
    };

    scheduleMidnightCheck();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', refreshTodayIfChanged);

    return () => {
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', refreshTodayIfChanged);
    };
  }, []);

  const activeStreetId: StreetId = normalizeStreetId(state.activeStreetId);

  const allActiveShops = useMemo(
    () =>
      state.shops
        .filter((s) => s.deletedAt === null)
        .sort((a, b) => {
          const sa = normalizeStreetId(a.streetId);
          const sb = normalizeStreetId(b.streetId);
          if (sa !== sb) return sa === 'main' ? -1 : 1;
          return a.slotIndex - b.slotIndex;
        }),
    [state.shops]
  );

  const activeShops = useMemo(
    () =>
      allActiveShops
        .filter((s) => normalizeStreetId(s.streetId) === activeStreetId)
        .sort((a, b) => a.slotIndex - b.slotIndex),
    [allActiveShops, activeStreetId]
  );

  const streetShopCounts = useMemo<Record<StreetId, number>>(() => {
    let main = 0;
    let alley = 0;
    for (const s of allActiveShops) {
      if (normalizeStreetId(s.streetId) === 'alley') alley += 1;
      else main += 1;
    }
    return { main, alley };
  }, [allActiveShops]);

  const activeMemos = useMemo(
    () => state.memos.filter((m) => m.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt),
    [state.memos]
  );

  const todayProgress = useMemo(
    () => computeTodayProgress(activeShops, state.checkins, todayStr),
    [activeShops, state.checkins, todayStr]
  );

  const persona = useMemo(() => computeStreetPersona(state, locale), [state, locale]);

  const engineSnapshot = useMemo(
    () => buildEngineStreetSnapshot(state, mode, activeEcho, entitlement, todayStr, locale),
    [state, mode, activeEcho, entitlement, todayStr, locale]
  );

  const getShopDailyStatus = useCallback(
    (shop: HabitShop) => getShopDailyStatusRule(shop, stateRef.current.checkins, todayStr),
    [todayStr]
  );

  const getShopWeeklyCount = useCallback(
    (shopId: string) => getWeeklyCheckinCount(shopId, stateRef.current.checkins, todayStr),
    [todayStr]
  );

  const getShopLevelProgress = useCallback(
    (shop: HabitShop) => getShopLevelProgressRule(shop.totalLights, shop.level),
    []
  );

  const filterMemos = useCallback(
    (options?: MemoFilterOptions) =>
      filterMemosRule(stateRef.current.memos, stateRef.current.shops, options, localeRef.current),
    []
  );

  const setStreetName = useCallback(
    (name: string) => {
      const clean = sanitizeStreetName(name, getDefaultStreetName(localeRef.current));
      const prev = stateRef.current;
      if (clean === prev.streetName) return;
      commitState({ ...prev, streetName: clean, updatedAt: Date.now() });
    },
    [commitState]
  );

  const switchStreet = useCallback(
    (streetId: StreetId) => {
      const normalized = normalizeStreetId(streetId);
      const prev = stateRef.current;
      if (normalizeStreetId(prev.activeStreetId) === normalized) return;
      commitState({
        ...prev,
        activeStreetId: normalized,
        activeStreetIndex: normalized === 'alley' ? 1 : 0,
        updatedAt: Date.now(),
      });
    },
    [commitState]
  );

  const setThemeId = useCallback(
    (themeId: ThemeId) => {
      const normalized = normalizeThemeId(themeId);
      const prev = stateRef.current;
      if (prev.themeId === normalized) return;
      commitState({
        ...prev,
        themeId: normalized,
        updatedAt: Date.now(),
      });
    },
    [commitState]
  );

  const createShop = useCallback(
    (input: CreateShopInput): HabitShop | null => {
      const prev = stateRef.current;
      const targetStreetId: StreetId = normalizeStreetId(input.streetId ?? prev.activeStreetId);
      const currentActiveOnStreet = prev.shops.filter(
        (s) => s.deletedAt === null && normalizeStreetId(s.streetId) === targetStreetId
      );
      const currentSlots = buildSlotConfigs(currentActiveOnStreet, entitlement);

      let chosenSlot: number | null = null;
      if (typeof input.slotIndex === 'number') {
        const requested = currentSlots.find((s) => s.index === input.slotIndex);
        if (requested && requested.status === 'vacant') {
          chosenSlot = requested.index;
        }
      }
      if (chosenSlot === null) {
        chosenSlot = findNextAvailableSlotIndex(currentActiveOnStreet, entitlement);
      }
      if (chosenSlot === null) {
        return null;
      }

      const nowMs = Date.now();
      const defaultName = getLocalizedArchetypeText(input.archetype, localeRef.current).defaultShopName;
      const newShop: HabitShop = {
        id: createId('shop'),
        streetId: targetStreetId,
        slotIndex: chosenSlot,
        archetype: input.archetype,
        name: sanitizeShopName(input.name, defaultName),
        iconKey: input.iconKey?.trim() || input.archetype,
        paletteVariant: input.paletteVariant ?? 'classic',
        schedule: normalizeScheduleRule(input.schedule),
        totalLights: 0,
        level: 1,
        lastLitDate: null,
        createdAt: nowMs,
        updatedAt: nowMs,
        deletedAt: null,
      };

      commitState({
        ...prev,
        shops: [...prev.shops, newShop],
        updatedAt: nowMs,
      });

      return newShop;
    },
    [commitState, entitlement]
  );

  const updateShop = useCallback(
    (shopId: string, patch: UpdateShopInput): HabitShop | null => {
      const prev = stateRef.current;
      const idx = prev.shops.findIndex((s) => s.id === shopId && s.deletedAt === null);
      if (idx === -1) return null;

      const target = prev.shops[idx];
      const nextArchetype = patch.archetype ?? target.archetype;
      const fallbackName = getLocalizedArchetypeText(nextArchetype, localeRef.current).defaultShopName;
      const updated: HabitShop = {
        ...target,
        archetype: nextArchetype,
        name: patch.name !== undefined ? sanitizeShopName(patch.name, fallbackName) : target.name,
        paletteVariant: patch.paletteVariant ?? target.paletteVariant,
        iconKey: patch.iconKey ?? (patch.archetype ? patch.archetype : target.iconKey),
        schedule: patch.schedule ? normalizeScheduleRule(patch.schedule) : target.schedule,
        updatedAt: Date.now(),
      };

      const nextShops = prev.shops.slice();
      nextShops[idx] = updated;
      commitState({ ...prev, shops: nextShops, updatedAt: updated.updatedAt });
      return updated;
    },
    [commitState]
  );

  const deleteShop = useCallback(
    (shopId: string): boolean => {
      const prev = stateRef.current;
      const idx = prev.shops.findIndex((s) => s.id === shopId && s.deletedAt === null);
      if (idx === -1) return false;

      const nowMs = Date.now();
      const nextShops = prev.shops.slice();
      nextShops[idx] = { ...nextShops[idx], deletedAt: nowMs, updatedAt: nowMs };
      commitState({ ...prev, shops: nextShops, updatedAt: nowMs });
      return true;
    },
    [commitState]
  );

  const lightShop = useCallback(
    (shopId: string, now: Date = new Date()): LightShopResult | null => {
      const prev = stateRef.current;
      const idx = prev.shops.findIndex((s) => s.id === shopId && s.deletedAt === null);
      if (idx === -1) return null;

      const shop = prev.shops[idx];
      const shopStreetId = normalizeStreetId(shop.streetId);
      const dateStr = formatLocalDate(now);
      const currentActiveOnStreet = prev.shops.filter(
        (s) => s.deletedAt === null && normalizeStreetId(s.streetId) === shopStreetId
      );

      if (shop.lastLitDate === dateStr) {
        const progress = computeTodayProgress(currentActiveOnStreet, prev.checkins, dateStr);
        return {
          shop,
          alreadyLitToday: true,
          previousLevel: shop.level,
          newLevel: shop.level,
          leveledUp: false,
          isWelcomeBack: false,
          daysSinceLastLit: 0,
          newlyUnlockedProps: [],
          allScheduledOpenToday: progress.allScheduledOpenToday,
          checkin: null,
          neighborVisit: null,
        };
      }

      const { isWelcomeBack, daysSinceLastLit } = checkWelcomeBackReturn(shop.lastLitDate, dateStr);
      const previousLevel = shop.level;
      const nextTotalLights = shop.totalLights + 1;
      const newLevel = computeShopLevel(nextTotalLights, previousLevel);
      const leveledUp = newLevel > previousLevel;

      const nowMs = now.getTime();
      const hourOfDay = Number((now.getHours() + now.getMinutes() / 60).toFixed(2));

      const updatedShop: HabitShop = {
        ...shop,
        totalLights: nextTotalLights,
        level: newLevel,
        lastLitDate: dateStr,
        updatedAt: nowMs,
      };

      const checkin: CheckinRecord = {
        id: createId('chk'),
        shopId: shop.id,
        date: dateStr,
        hourOfDay,
        leveledUpTo: leveledUp ? newLevel : null,
        isWelcomeBack,
        createdAt: nowMs,
      };

      const nextTotalStreetLights = prev.totalStreetLights + 1;
      const prevProps = computeUnlockedProps(prev.totalStreetLights, prev.unlockedProps);
      const nextProps = computeUnlockedProps(nextTotalStreetLights, prevProps);
      const newlyUnlockedProps = nextProps.filter((p) => !prevProps.includes(p));

      const nextShops = prev.shops.slice();
      nextShops[idx] = updatedShop;

      const neighborVisit = evaluateNeighborVisit(
        nextShops,
        updatedShop.id,
        dateStr,
        prev.lastNeighborVisitDate,
        localeRef.current
      );

      const nextState: StreetState = {
        ...prev,
        shops: nextShops,
        checkins: [...prev.checkins, checkin],
        totalStreetLights: nextTotalStreetLights,
        unlockedProps: nextProps,
        lastNeighborVisitDate: neighborVisit ? dateStr : prev.lastNeighborVisitDate ?? null,
        updatedAt: nowMs,
      };

      commitState(nextState);

      if (leveledUp) {
        const echo = findMemoryEcho(
          nextState,
          { ...echoContextRef.current, justLeveledUp: true },
          now,
          localeRef.current
        );
        if (echo) {
          setActiveEcho(echo);
        }
      }

      const nextActiveOnStreet = nextShops.filter(
        (s) => s.deletedAt === null && normalizeStreetId(s.streetId) === shopStreetId
      );
      const progress = computeTodayProgress(nextActiveOnStreet, nextState.checkins, dateStr);

      return {
        shop: updatedShop,
        alreadyLitToday: false,
        previousLevel,
        newLevel,
        leveledUp,
        isWelcomeBack,
        daysSinceLastLit,
        newlyUnlockedProps,
        allScheduledOpenToday: progress.allScheduledOpenToday,
        checkin,
        neighborVisit,
      };
    },
    [commitState]
  );

  const unlightShopToday = useCallback(
    (shopId: string): boolean => {
      const prev = stateRef.current;
      const dateStr = formatLocalDate();
      const idx = prev.shops.findIndex((s) => s.id === shopId && s.deletedAt === null);
      if (idx === -1) return false;

      const shop = prev.shops[idx];
      if (shop.lastLitDate !== dateStr) return false;

      const nextCheckins = prev.checkins.filter((c) => !(c.shopId === shopId && c.date === dateStr));
      let previousLitDate: string | null = null;
      for (const c of nextCheckins) {
        if (c.shopId === shopId && (!previousLitDate || c.date > previousLitDate)) {
          previousLitDate = c.date;
        }
      }

      const nowMs = Date.now();
      const nextShops = prev.shops.slice();
      nextShops[idx] = {
        ...shop,
        totalLights: Math.max(0, shop.totalLights - 1),
        lastLitDate: previousLitDate,
        updatedAt: nowMs,
      };

      commitState({
        ...prev,
        shops: nextShops,
        checkins: nextCheckins,
        totalStreetLights: Math.max(0, prev.totalStreetLights - 1),
        updatedAt: nowMs,
      });
      return true;
    },
    [commitState]
  );

  const addMemo = useCallback(
    (input: AddMemoInput): MemoNote | null => {
      const clean = sanitizeMemoContent(input.content);
      if (!clean) return null;

      const now = new Date();
      const nowMs = now.getTime();
      const memo: MemoNote = {
        id: createId('memo'),
        shopId: input.shopId ?? null,
        date: input.date ?? formatLocalDate(now),
        content: clean,
        lastEchoedAt: null,
        createdAt: nowMs,
        updatedAt: nowMs,
        deletedAt: null,
      };

      const prev = stateRef.current;
      commitState({
        ...prev,
        memos: [memo, ...prev.memos],
        updatedAt: nowMs,
      });

      return memo;
    },
    [commitState]
  );

  const deleteMemo = useCallback(
    (memoId: string): boolean => {
      const prev = stateRef.current;
      const idx = prev.memos.findIndex((m) => m.id === memoId && m.deletedAt === null);
      if (idx === -1) return false;

      const nowMs = Date.now();
      const nextMemos = prev.memos.slice();
      nextMemos[idx] = { ...nextMemos[idx], deletedAt: nowMs, updatedAt: nowMs };
      const nextState: StreetState = { ...prev, memos: nextMemos, updatedAt: nowMs };
      commitState(nextState);

      setActiveEcho((curr) => (curr && curr.note.id === memoId ? null : curr));
      return true;
    },
    [commitState]
  );

  const evaluateMemoryEcho = useCallback(
    (context: { isRaining: boolean; timeOfDay: number; justLeveledUp?: boolean }): MemoryEcho | null => {
      // 嚴格只持久化持續性環境欄位，絕不將一次性 justLeveledUp 鎖入 ref
      echoContextRef.current = {
        isRaining: context.isRaining,
        timeOfDay: context.timeOfDay,
      };
      const found = findMemoryEcho(stateRef.current, context, new Date(), localeRef.current);
      setActiveEcho(found);
      return found;
    },
    []
  );

  const acknowledgeEcho = useCallback(
    (memoId: string): boolean => {
      const prev = stateRef.current;
      const idx = prev.memos.findIndex((m) => m.id === memoId && m.deletedAt === null);
      if (idx === -1) {
        setActiveEcho(null);
        return false;
      }

      const now = new Date();
      const nowMs = now.getTime();
      const dateStr = formatLocalDate(now);
      const nextMemos = prev.memos.slice();
      nextMemos[idx] = {
        ...nextMemos[idx],
        lastEchoedAt: nowMs,
        updatedAt: nowMs,
      };

      commitState({
        ...prev,
        memos: nextMemos,
        lastEchoDate: dateStr,
        updatedAt: nowMs,
      });
      setActiveEcho(null);
      return true;
    },
    [commitState]
  );

  const buildShareUrl = useCallback(
    (options?: { timeOfDay?: number; isRaining?: boolean }): string =>
      buildFullShareUrl(stateRef.current, options),
    []
  );

  const exportBackupJson = useCallback(
    (): string => exportStreetBackupJson(stateRef.current),
    []
  );

  const importBackupJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      const result = importStreetBackupJson(jsonText, localeRef.current);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      commitState(result.state);
      setActiveEcho(findMemoryEcho(result.state, echoContextRef.current, new Date(), localeRef.current));
      return { ok: true };
    },
    [commitState]
  );

  const startOwnStreet = useCallback(
    async (options?: { cloneCurrentShops?: boolean }): Promise<void> => {
      const realAdapter = new IndexedDBStorageAdapter();
      adapterRef.current = realAdapter;
      dirtyRef.current = false;
      hadFastSyncRef.current = true;
      skipNextAppLoadRef.current = true;

      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      let targetState = await realAdapter.load();
      if (!targetState) {
        if (options?.cloneCurrentShops) {
          const nowMs = Date.now();
          const clonedShops: HabitShop[] = stateRef.current.shops
            .filter((s) => s.deletedAt === null)
            .slice(0, 3)
            .map((s, i): HabitShop => ({
              id: createId('shop'),
              streetId: 'main',
              slotIndex: i,
              archetype: s.archetype,
              name: s.name,
              iconKey: s.iconKey,
              paletteVariant: s.paletteVariant,
              schedule: { type: 'daily' },
              totalLights: 0,
              level: 1,
              lastLitDate: null,
              createdAt: nowMs,
              updatedAt: nowMs,
              deletedAt: null,
            }));
          const starter = createStarterStreetState(new Date(), localeRef.current);
          targetState = {
            ...starter,
            shops: clonedShops.length > 0 ? clonedShops : starter.shops,
          };
        } else {
          targetState = createStarterStreetState(new Date(), localeRef.current);
        }
        await realAdapter.save(targetState);
      }

      stateRef.current = targetState;
      setState(targetState);
      modeRef.current = 'app';
      setMode('app');
      setShareFallbackTriggered(false);
      setInitialSceneHint(null);
      setHydrated(true);
      setActiveEcho(findMemoryEcho(targetState, echoContextRef.current, new Date(), localeRef.current));
    },
    []
  );

  const enterDemoPreview = useCallback(() => {
    const demoState = createDemoStreetState(new Date(), localeRef.current);
    adapterRef.current = new MemoryStorageAdapter(demoState);
    dirtyRef.current = false;
    skipNextAppLoadRef.current = false;
    stateRef.current = demoState;
    setState(demoState);
    modeRef.current = 'demo';
    setMode('demo');
    setShareFallbackTriggered(false);
    const hint = { timeOfDay: 21.25, isRaining: false };
    setInitialSceneHint(hint);
    echoContextRef.current = hint;
    setActiveEcho(findMemoryEcho(demoState, hint, new Date(), localeRef.current));
    setHydrated(true);

    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}?demo=1`);
    }
  }, []);

  return {
    hydrated,
    mode,
    locale,
    setLocale,
    shareFallbackTriggered,
    initialSceneHint,
    state,
    activeStreetId,
    activeShops,
    allActiveShops,
    streetShopCounts,
    activeMemos,
    engineSnapshot,
    todayProgress,
    persona,
    activeEcho,
    getShopDailyStatus,
    getShopWeeklyCount,
    getShopLevelProgress,
    filterMemos,
    setStreetName,
    switchStreet,
    setThemeId,
    createShop,
    addShop: createShop,
    updateShop,
    deleteShop,
    lightShop,
    unlightShopToday,
    addMemo,
    deleteMemo,
    evaluateMemoryEcho,
    acknowledgeEcho,
    buildShareUrl,
    exportBackupJson,
    importBackupJson,
    startOwnStreet,
    enterDemoPreview,
    storageError,
  };
}
