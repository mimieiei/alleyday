import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { t } from '../domain/i18n';
import type {
  AppMode,
  EngineStreetSnapshot,
  Locale,
  StreetId,
  ThemeId,
} from '../domain/types';
import { createStreetEngine } from '../engine/renderer/StreetRenderer';
import type {
  AnimalTapEvent,
  EngineStats,
  ShopAnchor,
  ShopTapEvent,
  SnapshotOptions,
  StreetAnchorsPayload,
  StreetEngineController,
  StretchFlags,
  VacantSlotTapEvent,
  ZoomMode,
} from '../engine/types';

export interface SceneHint {
  timeOfDay: number;
  isRaining: boolean;
}

export interface UseStreetEngineOptions {
  locale: Locale;
  mode: AppMode;
  themeId: ThemeId;
  streetId: StreetId;
  engineSnapshot: EngineStreetSnapshot;
  initialSceneHint: SceneHint | null;
  onAnimalTap: (event: AnimalTapEvent) => void;
  onShopTap: (event: ShopTapEvent) => void;
  onVacantSlotTap: (event: VacantSlotTapEvent) => void;
  onBulletinTap: () => void;
}

export interface StreetEngineBridge {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  canvasReady: boolean;
  initError: string | null;
  timeOfDay: number;
  isRaining: boolean;
  isNightHud: boolean;
  zoomMode: ZoomMode;
  stretchFlags: StretchFlags;
  replaying: boolean;
  stats: EngineStats;
  shopAnchors: ShopAnchor[];
  latestSceneAnchorsRef: RefObject<StreetAnchorsPayload | null>;
  positionSyncRef: RefObject<((payload: StreetAnchorsPayload) => void) | null>;
  setTimeOfDay: (hour: number) => void;
  toggleRain: () => void;
  toggleZoom: () => void;
  toggleStretch: (key: keyof StretchFlags) => void;
  focusShop: (shopId: string) => void;
  focusSlot: (slotIndex: number) => void;
  triggerLevelUp: (shopId: string) => void;
  triggerHeartBurst: (shopId: string) => void;
  captureSnapshot: (width: number, height: number, options?: SnapshotOptions) => string;
  playTodayReplay: () => Promise<void>;
}

const DEFAULT_TIME_OF_DAY = 14.5;
const DEFAULT_RAINING = false;
const DEFAULT_ZOOM_MODE: ZoomMode = 'overview';
const DEFAULT_STRETCH_FLAGS: StretchFlags = {
  hatching: false,
  breeze: true,
};

export function isNightThemeHour(hour: number): boolean {
  const norm = ((hour % 24) + 24) % 24;
  return norm >= 18.4 || norm < 6.45;
}

function hasShopAnchorStructureChanged(prev: ShopAnchor[], next: ShopAnchor[]): boolean {
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (
      a.id !== b.id ||
      a.displayName !== b.displayName ||
      a.signboardText !== b.signboardText ||
      a.isOpen !== b.isOpen ||
      a.dailyStatus !== b.dailyStatus ||
      a.hasTodayMemo !== b.hasTodayMemo ||
      a.level !== b.level ||
      a.visible !== b.visible ||
      a.emoji !== b.emoji
    ) {
      return true;
    }
  }
  return false;
}

export function useStreetEngine({
  locale,
  mode,
  themeId,
  streetId,
  engineSnapshot,
  initialSceneHint,
  onAnimalTap,
  onShopTap,
  onVacantSlotTap,
  onBulletinTap,
}: UseStreetEngineOptions): StreetEngineBridge {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StreetEngineController | null>(null);

  const latestSnapshotRef = useRef(engineSnapshot);
  latestSnapshotRef.current = engineSnapshot;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const themeIdRef = useRef(themeId);
  themeIdRef.current = themeId;
  const streetIdRef = useRef(streetId);
  streetIdRef.current = streetId;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const callbacksRef = useRef({
    onAnimalTap,
    onShopTap,
    onVacantSlotTap,
    onBulletinTap,
  });
  callbacksRef.current = {
    onAnimalTap,
    onShopTap,
    onVacantSlotTap,
    onBulletinTap,
  };

  const [canvasReady, setCanvasReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  // 場景氛圍與相機狀態（優先採用 ?demo=1 / #v=... 帶入之初始天光與微雨，首幀即同步）
  const [timeOfDay, setTimeOfDayState] = useState<number>(
    () => initialSceneHint?.timeOfDay ?? DEFAULT_TIME_OF_DAY
  );
  const [isRaining, setIsRaining] = useState<boolean>(
    () => initialSceneHint?.isRaining ?? DEFAULT_RAINING
  );
  const latestAtmosphereRef = useRef({ timeOfDay, isRaining });
  latestAtmosphereRef.current = { timeOfDay, isRaining };

  const [zoomMode, setZoomMode] = useState<ZoomMode>(DEFAULT_ZOOM_MODE);
  const [stretchFlags, setStretchFlags] = useState<StretchFlags>(DEFAULT_STRETCH_FLAGS);
  const [replaying, setReplaying] = useState<boolean>(false);

  // 引擎即時狀態（FPS & 0fps 停幀燈）
  const [stats, setStats] = useState<EngineStats>({ fps: 0, idle: false, drawCalls: 0 });

  // 場景投影錨點（RAF 直接透過 ref 同步 translate3d，零延遲）
  const [shopAnchors, setShopAnchors] = useState<ShopAnchor[]>([]);
  const latestSceneAnchorsRef = useRef<StreetAnchorsPayload | null>(null);
  const shopAnchorSnapshotRef = useRef<ShopAnchor[]>([]);
  const positionSyncRef = useRef<((payload: StreetAnchorsPayload) => void) | null>(null);

  // 初始化 3D 引擎（只掛載一次，首幀帶入 initialSceneHint 與 initialLocale）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let controller: StreetEngineController;
    try {
      controller = createStreetEngine({
        canvas,
        initialTimeOfDay: latestAtmosphereRef.current.timeOfDay,
        initialRaining: latestAtmosphereRef.current.isRaining,
        initialZoomMode: DEFAULT_ZOOM_MODE,
        initialStretchFlags: DEFAULT_STRETCH_FLAGS,
        initialSnapshot: latestSnapshotRef.current,
        initialLocale: localeRef.current,
        initialThemeId: themeIdRef.current,
        initialStreetId: streetIdRef.current,
      });
      engineRef.current = controller;
      setInitError(null);
      setCanvasReady(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t(localeRef.current, 'app.webglError');
      setInitError(msg);
      return;
    }

    const unsubStats = controller.onStats((nextStats) => {
      setStats((prev) => {
        const roundedNextFps = Math.round(nextStats.fps);
        const roundedPrevFps = Math.round(prev.fps);
        if (
          prev.idle === nextStats.idle &&
          roundedPrevFps === roundedNextFps &&
          prev.drawCalls === nextStats.drawCalls
        ) {
          return prev;
        }
        return {
          fps: roundedNextFps,
          idle: nextStats.idle,
          drawCalls: nextStats.drawCalls,
        };
      });
    });

    const unsubSceneAnchors = controller.onSceneAnchors((payload) => {
      latestSceneAnchorsRef.current = payload;
      if (positionSyncRef.current) {
        positionSyncRef.current(payload);
      }
      if (hasShopAnchorStructureChanged(shopAnchorSnapshotRef.current, payload.shops)) {
        shopAnchorSnapshotRef.current = payload.shops.map((a) => ({ ...a }));
        setShopAnchors(shopAnchorSnapshotRef.current);
      }
    });

    const unsubAnimalTap = controller.onAnimalTap((event) => {
      callbacksRef.current.onAnimalTap(event);
    });

    const unsubShopTap = controller.onShopTap((event) => {
      engineRef.current?.focusShop(event.shopId);
      callbacksRef.current.onShopTap(event);
    });

    const unsubVacantTap = controller.onVacantSlotTap((event) => {
      if (modeRef.current === 'visit') return;
      engineRef.current?.focusSlot(event.slotIndex);
      callbacksRef.current.onVacantSlotTap(event);
    });

    const unsubBulletinTap = controller.onBulletinTap(() => {
      if (modeRef.current === 'visit') return;
      callbacksRef.current.onBulletinTap();
    });

    const handleResize = () => {
      engineRef.current?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      unsubStats();
      unsubSceneAnchors();
      unsubAnimalTap();
      unsubShopTap();
      unsubVacantTap();
      unsubBulletinTap();
      controller.dispose();
      engineRef.current = null;
    };
  }, []);

  // 街道資料變更時同步至 3D 引擎
  useEffect(() => {
    engineRef.current?.syncStreet(engineSnapshot);
  }, [engineSnapshot]);

  // 語系變更時同步至 3D 引擎（document.lang 與 title 已由 store 統一同步）
  useEffect(() => {
    engineRef.current?.setLocale(locale);
  }, [locale]);

  // 季節主題變更時同步至 3D 引擎
  useEffect(() => {
    engineRef.current?.setTheme(themeId);
  }, [themeId]);

  // 雙街道切換時同步至 3D 引擎
  useEffect(() => {
    engineRef.current?.setStreetId(streetId);
  }, [streetId]);

  // 試玩／訪客模式切換或 hashchange 時，於引擎就緒後同步初始天光與微雨
  const appliedHintRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialSceneHint) {
      appliedHintRef.current = null;
      return;
    }
    const key = `${mode}:${initialSceneHint.timeOfDay}:${initialSceneHint.isRaining}`;
    if (appliedHintRef.current === key) return;
    appliedHintRef.current = key;
    setTimeOfDayState(initialSceneHint.timeOfDay);
    setIsRaining(initialSceneHint.isRaining);
    engineRef.current?.setTimeOfDay(initialSceneHint.timeOfDay);
    engineRef.current?.setRaining(initialSceneHint.isRaining);
  }, [mode, initialSceneHint, canvasReady]);

  const isNightHud = isNightThemeHour(timeOfDay);
  useEffect(() => {
    document.documentElement.dataset.theme = isNightHud ? 'night' : 'day';
  }, [isNightHud]);

  const setTimeOfDay = useCallback((hour: number) => {
    const clamped = Math.max(0, Math.min(24, hour));
    setTimeOfDayState(clamped);
    engineRef.current?.setTimeOfDay(clamped);
  }, []);

  const toggleRain = useCallback(() => {
    setIsRaining((prev) => {
      const next = !prev;
      engineRef.current?.setRaining(next);
      return next;
    });
  }, []);

  const toggleZoom = useCallback(() => {
    setZoomMode((prev) => {
      const next: ZoomMode = prev === 'overview' ? 'closeup' : 'overview';
      engineRef.current?.setZoomMode(next);
      return next;
    });
  }, []);

  const toggleStretch = useCallback((key: keyof StretchFlags) => {
    setStretchFlags((prev) => {
      const next: StretchFlags = { ...prev, [key]: !prev[key] };
      engineRef.current?.setStretchFlags(next);
      return next;
    });
  }, []);

  const focusShop = useCallback((shopId: string) => {
    engineRef.current?.focusShop(shopId);
  }, []);

  const focusSlot = useCallback((slotIndex: number) => {
    engineRef.current?.focusSlot(slotIndex);
  }, []);

  const triggerLevelUp = useCallback((shopId: string) => {
    engineRef.current?.triggerLevelUp(shopId);
  }, []);

  const triggerHeartBurst = useCallback((shopId: string) => {
    engineRef.current?.triggerHeartBurst(shopId);
  }, []);

  const captureSnapshot = useCallback(
    (width: number, height: number, options?: SnapshotOptions) => {
      if (!engineRef.current) return '';
      return engineRef.current.captureSnapshot(width, height, options);
    },
    []
  );

  const playTodayReplay = useCallback(async () => {
    if (!engineRef.current || replaying) return;
    setReplaying(true);
    try {
      await engineRef.current.playTodayReplay();
    } finally {
      setReplaying(false);
    }
  }, [replaying]);

  return {
    canvasRef,
    canvasReady,
    initError,
    timeOfDay,
    isRaining,
    isNightHud,
    zoomMode,
    stretchFlags,
    replaying,
    stats,
    shopAnchors,
    latestSceneAnchorsRef,
    positionSyncRef,
    setTimeOfDay,
    toggleRain,
    toggleZoom,
    toggleStretch,
    focusShop,
    focusSlot,
    triggerLevelUp,
    triggerHeartBurst,
    captureSnapshot,
    playTodayReplay,
  };
}
