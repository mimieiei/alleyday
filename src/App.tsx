import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BottomDock, type PostLightToast } from './components/BottomDock';
import { EchoModal } from './components/EchoModal';
import { JournalDrawer } from './components/JournalDrawer';
import { QuickMemoSheet } from './components/QuickMemoSheet';
import { SettingsModal } from './components/SettingsModal';
import { ShareModal } from './components/ShareModal';
import { ShopDetailSheet } from './components/ShopDetailSheet';
import { ShopTagOverlay } from './components/ShopTagOverlay';
import { TopHud } from './components/TopHud';
import {
  getLocalizedArchetypeText,
  getLocalizedPublicPropText,
  syncDocumentLanguage,
  t,
} from './domain/i18n';
import { useStreetStore } from './domain/store';
import {
  PUBLIC_PROP_CATALOG,
  type CreateShopInput,
  type MemoryEcho,
  type UpdateShopInput,
} from './domain/types';
import { createStreetEngine } from './engine/renderer/StreetRenderer';
import type {
  AnimalKind,
  AnimalTapEvent,
  EngineStats,
  ShopAnchor,
  SnapshotOptions,
  StreetAnchorsPayload,
  StreetEngineController,
  StretchFlags,
  ZoomMode,
} from './engine/types';

interface FloatingReaction {
  id: number;
  x: number;
  y: number;
  kind: AnimalKind | 'heart';
  whisper?: string;
}

interface FlyingNote {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

const DEFAULT_TIME_OF_DAY = 14.5;
const DEFAULT_RAINING = false;
const DEFAULT_ZOOM_MODE: ZoomMode = 'overview';
const DEFAULT_STRETCH_FLAGS: StretchFlags = {
  hatching: false,
  breeze: true,
};

function isNightThemeHour(hour: number): boolean {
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

export default function App() {
  const store = useStreetStore();
  const { locale } = store;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StreetEngineController | null>(null);
  const latestSnapshotRef = useRef(store.engineSnapshot);
  latestSnapshotRef.current = store.engineSnapshot;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const [canvasReady, setCanvasReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  // 場景氛圍與相機狀態（優先採用 ?demo=1 / #v=... 帶入之初始天光與微雨，首幀即同步）
  const [timeOfDay, setTimeOfDay] = useState<number>(
    () => store.initialSceneHint?.timeOfDay ?? DEFAULT_TIME_OF_DAY
  );
  const [isRaining, setIsRaining] = useState<boolean>(
    () => store.initialSceneHint?.isRaining ?? DEFAULT_RAINING
  );
  const latestAtmosphereRef = useRef({ timeOfDay, isRaining });
  latestAtmosphereRef.current = { timeOfDay, isRaining };
  const [zoomMode, setZoomMode] = useState<ZoomMode>(DEFAULT_ZOOM_MODE);
  const [stretchFlags, setStretchFlags] = useState<StretchFlags>(DEFAULT_STRETCH_FLAGS);
  const [skyOpen, setSkyOpen] = useState<boolean>(false);
  const [replaying, setReplaying] = useState<boolean>(false);

  // 引擎即時狀態（FPS & 0fps 停幀燈）
  const [stats, setStats] = useState<EngineStats>({ fps: 0, idle: false, drawCalls: 0 });

  // 場景投影錨點（RAF 直接透過 ref 同步 translate3d，零延遲）
  const [shopAnchors, setShopAnchors] = useState<ShopAnchor[]>([]);
  const latestSceneAnchorsRef = useRef<StreetAnchorsPayload | null>(null);
  const shopAnchorSnapshotRef = useRef<ShopAnchor[]>([]);
  const positionSyncRef = useRef<((payload: StreetAnchorsPayload) => void) | null>(null);

  // 彈窗與底部卡片狀態
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [creatingShopSlot, setCreatingShopSlot] = useState<number | null | undefined>(undefined);
  const [quickMemoTarget, setQuickMemoTarget] = useState<string | null | undefined>(undefined);
  const [journalFilter, setJournalFilter] = useState<string | null | undefined>(undefined);
  const [journalOpen, setJournalOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [echoModalOpen, setEchoModalOpen] = useState(false);

  // 點燈後溫柔可忽略提示
  const [toast, setToast] = useState<PostLightToast | null>(null);
  const toastIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  // 動物互動愛心／音符與飛出紙片演出
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [flyingNotes, setFlyingNotes] = useState<FlyingNote[]>([]);
  const fxIdRef = useRef(0);
  const fxTimersRef = useRef<number[]>([]);

  const modeRef = useRef(store.mode);
  modeRef.current = store.mode;

  const spawnReactionAt = useCallback(
    (x: number, y: number, kind: AnimalKind | 'heart' = 'heart', whisper?: string) => {
      const id = ++fxIdRef.current;
      setReactions((prev) => [...prev.slice(-6), { id, x, y, kind, whisper }]);
      const timer = window.setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== id));
        fxTimersRef.current = fxTimersRef.current.filter((item) => item !== timer);
      }, 1450);
      fxTimersRef.current.push(timer);
    },
    []
  );

  const showToast = useCallback((next: Omit<PostLightToast, 'id'>, durationMs = 4200) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = ++toastIdRef.current;
    setToast({ ...next, id });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const spawnFlyingNote = useCallback((targetShopId: string | null) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let toX = vw * 0.5;
    let toY = vh * 0.45;
    const anchors = latestSceneAnchorsRef.current;
    if (anchors) {
      if (targetShopId) {
        const shop = anchors.shops.find((s) => s.id === targetShopId);
        if (shop && shop.visible) {
          toX = shop.x;
          toY = shop.y + 24;
        }
      } else if (anchors.bulletinBoard.visible) {
        toX = anchors.bulletinBoard.x;
        toY = anchors.bulletinBoard.y;
      }
    }
    const id = ++fxIdRef.current;
    setFlyingNotes((prev) => [
      ...prev.slice(-4),
      { id, fromX: Math.max(40, vw - 74), fromY: Math.max(80, vh - 58), toX, toY },
    ]);
    const timer = window.setTimeout(() => {
      setFlyingNotes((prev) => prev.filter((n) => n.id !== id));
      fxTimersRef.current = fxTimersRef.current.filter((item) => item !== timer);
    }, 740);
    fxTimersRef.current.push(timer);
  }, []);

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

    const unsubAnimalTap = controller.onAnimalTap((event: AnimalTapEvent) => {
      const whisperKey = `animal.${event.kind}` as const;
      spawnReactionAt(event.x, event.y, event.kind, t(localeRef.current, whisperKey));
    });

    const unsubShopTap = controller.onShopTap((event) => {
      engineRef.current?.focusShop(event.shopId);
      setSelectedShopId(event.shopId);
      setCreatingShopSlot(undefined);
    });

    const unsubVacantTap = controller.onVacantSlotTap((event) => {
      if (modeRef.current === 'visit') return;
      engineRef.current?.focusSlot(event.slotIndex);
      setSelectedShopId(null);
      setCreatingShopSlot(event.slotIndex);
    });

    const unsubBulletinTap = controller.onBulletinTap(() => {
      if (modeRef.current === 'visit') return;
      setJournalFilter(null);
      setJournalOpen(true);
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
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      for (const timer of fxTimersRef.current) {
        window.clearTimeout(timer);
      }
      fxTimersRef.current = [];
      controller.dispose();
      engineRef.current = null;
    };
  }, [spawnReactionAt]);

  // 街道資料變更時同步至 3D 引擎
  useEffect(() => {
    engineRef.current?.syncStreet(store.engineSnapshot);
  }, [store.engineSnapshot]);

  // 語系變更時同步至 document 與 3D 引擎（招租空地木牌與燈箱排版）
  useEffect(() => {
    syncDocumentLanguage(locale);
    engineRef.current?.setLocale(locale);
  }, [locale]);

  // 試玩／訪客模式切換或 hashchange 時，於引擎就緒後同步初始天光與微雨
  const appliedHintRef = useRef<string | null>(null);
  useEffect(() => {
    if (!store.initialSceneHint) {
      appliedHintRef.current = null;
      return;
    }
    const key = `${store.mode}:${store.initialSceneHint.timeOfDay}:${store.initialSceneHint.isRaining}`;
    if (appliedHintRef.current === key) return;
    appliedHintRef.current = key;
    setTimeOfDay(store.initialSceneHint.timeOfDay);
    setIsRaining(store.initialSceneHint.isRaining);
    engineRef.current?.setTimeOfDay(store.initialSceneHint.timeOfDay);
    engineRef.current?.setRaining(store.initialSceneHint.isRaining);
  }, [store.mode, store.initialSceneHint, canvasReady]);

  // 評估雨夜舊便條回音
  useEffect(() => {
    if (!store.hydrated || store.mode === 'visit') return;
    store.evaluateMemoryEcho({ isRaining, timeOfDay });
  }, [
    store.hydrated,
    store.mode,
    isRaining,
    timeOfDay,
    store.activeMemos.length,
    store.evaluateMemoryEcho,
  ]);

  const isNightHud = isNightThemeHour(timeOfDay);
  useEffect(() => {
    document.documentElement.dataset.theme = isNightHud ? 'night' : 'day';
  }, [isNightHud]);

  const handleTimeOfDayChange = useCallback((hour: number) => {
    const clamped = Math.max(0, Math.min(24, hour));
    setTimeOfDay(clamped);
    engineRef.current?.setTimeOfDay(clamped);
  }, []);

  const handleToggleRain = useCallback(() => {
    setIsRaining((prev) => {
      const next = !prev;
      engineRef.current?.setRaining(next);
      return next;
    });
  }, []);

  const handleToggleZoom = useCallback(() => {
    setZoomMode((prev) => {
      const next: ZoomMode = prev === 'overview' ? 'closeup' : 'overview';
      engineRef.current?.setZoomMode(next);
      return next;
    });
  }, []);

  const handleToggleStretch = useCallback((key: keyof StretchFlags) => {
    setStretchFlags((prev) => {
      const next: StretchFlags = { ...prev, [key]: !prev[key] };
      engineRef.current?.setStretchFlags(next);
      return next;
    });
  }, []);

  const handleSelectShop = useCallback((shopId: string) => {
    engineRef.current?.focusShop(shopId);
    setSelectedShopId(shopId);
    setCreatingShopSlot(undefined);
  }, []);

  const handleLightShop = useCallback(
    (shopId: string) => {
      const res = store.lightShop(shopId);
      if (!res) return;
      engineRef.current?.focusShop(shopId);

      if (res.leveledUp) {
        engineRef.current?.triggerLevelUp(shopId);
        store.evaluateMemoryEcho({ isRaining, timeOfDay, justLeveledUp: true });
      } else if (res.isWelcomeBack) {
        engineRef.current?.triggerHeartBurst(shopId);
      }

      const unlockedSuffix =
        res.newlyUnlockedProps.length > 0
          ? ` · ${res.newlyUnlockedProps
              .map((pid) => {
                const emoji = PUBLIC_PROP_CATALOG.find((p) => p.id === pid)?.emoji ?? '✨';
                const label = getLocalizedPublicPropText(pid, locale).label;
                return t(locale, 'shop.toastPropUnlocked', { emoji, label });
              })
              .join(' ')}`
          : '';

      if (res.leveledUp) {
        const tier = getLocalizedArchetypeText(res.shop.archetype, locale).tierNames[res.newLevel];
        showToast(
          {
            shopId,
            shopName: res.shop.name,
            message: `${t(locale, 'shop.toastLeveledUp', {
              name: res.shop.name,
              level: res.newLevel,
              tier,
            })}${unlockedSuffix}`,
            isCelebration: true,
            canQuickMemo: true,
          },
          5200
        );
      } else if (res.isWelcomeBack) {
        showToast(
          {
            shopId,
            shopName: res.shop.name,
            message: `${t(locale, 'shop.toastWelcomeBack', { name: res.shop.name })}${unlockedSuffix}`,
            isCelebration: true,
            canQuickMemo: true,
          },
          4800
        );
      } else if (!res.alreadyLitToday) {
        showToast(
          {
            shopId,
            shopName: res.shop.name,
            message: `🏮 ${t(locale, 'dock.afterLightPrompt')}${unlockedSuffix}`,
            canQuickMemo: true,
          },
          4200
        );
      }
    },
    [store, locale, isRaining, timeOfDay, showToast]
  );

  const handleUnlightShop = useCallback(
    (shopId: string) => {
      store.unlightShopToday(shopId);
    },
    [store]
  );

  const handleCreateShop = useCallback(
    (input: CreateShopInput) => {
      const created = store.createShop(input);
      if (created) {
        engineRef.current?.focusShop(created.id);
        showToast({
          shopId: created.id,
          shopName: created.name,
          message: `✨ ${created.name} · ${t(locale, 'shop.createAction')}`,
        });
      }
    },
    [store, locale, showToast]
  );

  const handleUpdateShop = useCallback(
    (shopId: string, patch: UpdateShopInput) => {
      store.updateShop(shopId, patch);
    },
    [store]
  );

  const handleDeleteShop = useCallback(
    (shopId: string) => {
      store.deleteShop(shopId);
      setSelectedShopId((curr) => (curr === shopId ? null : curr));
    },
    [store]
  );

  const handleSubmitMemo = useCallback(
    (targetShopId: string | null, content: string) => {
      const memo = store.addMemo({ shopId: targetShopId, content });
      if (!memo) return;
      spawnFlyingNote(targetShopId);
      const targetName = targetShopId
        ? store.activeShops.find((s) => s.id === targetShopId)?.name ?? ''
        : t(locale, 'tag.bulletinBoard');
      showToast({
        shopId: targetShopId ?? '',
        shopName: targetName,
        message: `🗒️ ${t(locale, 'memo.toastSaved')}`,
      });
    },
    [store, locale, spawnFlyingNote, showToast]
  );

  const handlePatPastSelf = useCallback(
    (echo: MemoryEcho) => {
      store.acknowledgeEcho(echo.note.id);
      setEchoModalOpen(false);
      if (echo.note.shopId) {
        engineRef.current?.focusShop(echo.note.shopId);
        engineRef.current?.triggerHeartBurst(echo.note.shopId);
        const shopAnchor = latestSceneAnchorsRef.current?.shops.find(
          (s) => s.id === echo.note.shopId
        );
        if (shopAnchor && shopAnchor.visible) {
          spawnReactionAt(shopAnchor.x, shopAnchor.y, 'heart');
        }
      } else {
        const catAnchor = latestSceneAnchorsRef.current?.catEcho;
        if (catAnchor && catAnchor.visible) {
          spawnReactionAt(catAnchor.x, catAnchor.y, 'heart');
        } else {
          spawnReactionAt(window.innerWidth * 0.5, window.innerHeight * 0.5, 'heart');
        }
      }
      showToast({
        shopId: echo.note.shopId ?? '',
        shopName: echo.shopName ?? '',
        message: t(locale, 'echo.toastPatted'),
        isCelebration: true,
      });
    },
    [store, locale, spawnReactionAt, showToast]
  );

  const handlePlayTodayReplay = useCallback(async () => {
    if (!engineRef.current || replaying) return;
    if (store.todayProgress.litCount === 0) {
      showToast({
        shopId: '',
        shopName: '',
        message: t(locale, 'settings.replayEmpty'),
      });
      return;
    }
    setReplaying(true);
    try {
      await engineRef.current.playTodayReplay();
    } finally {
      setReplaying(false);
    }
  }, [replaying, store.todayProgress.litCount, locale, showToast]);

  const handleCaptureSnapshot = useCallback(
    (width: number, height: number, options?: SnapshotOptions) => {
      if (!engineRef.current) return '';
      return engineRef.current.captureSnapshot(width, height, options);
    },
    []
  );

  const handleStartOwnStreet = useCallback(() => {
    void store.startOwnStreet({ cloneCurrentShops: false }).then(() => {
      setSelectedShopId(null);
      setCreatingShopSlot(undefined);
      setSkyOpen(false);
    });
  }, [store]);

  const selectedShop = useMemo(
    () => (selectedShopId ? store.activeShops.find((s) => s.id === selectedShopId) ?? null : null),
    [selectedShopId, store.activeShops]
  );

  const selectedShopMemos = useMemo(
    () => (selectedShop ? store.filterMemos({ shopId: selectedShop.id }) : []),
    [selectedShop, store]
  );

  const showShopSheet = selectedShop !== null || creatingShopSlot !== undefined;

  return (
    <main className="alley-shell" data-theme={isNightHud ? 'night' : 'day'}>
      {/* 全螢幕 2.5D 小街 WebGL 畫布 */}
      <canvas
        ref={canvasRef}
        className={`alley-canvas${canvasReady ? ' is-ready' : ''}`}
        aria-label={t(locale, 'app.pageTitle')}
      />

      {initError && (
        <div className="alley-fallback" role="alert">
          <div className="alley-fallback-card">
            <strong>{t(locale, 'app.name')}</strong>
            <p>{initError}</p>
          </div>
        </div>
      )}

      {/* 店鋪投影 DOM 膠囊 ＋ 橘貓雨夜回音迷你信封角標 */}
      <ShopTagOverlay
        locale={locale}
        anchors={shopAnchors}
        echoActive={Boolean(store.activeEcho) && store.mode !== 'visit'}
        latestSceneAnchorsRef={latestSceneAnchorsRef}
        positionSyncRef={positionSyncRef}
        onSelectShop={handleSelectShop}
        onOpenEcho={() => setEchoModalOpen(true)}
      />

      {/* 2D 便利貼飛向建築物動畫層 */}
      {flyingNotes.map((note) => (
        <div
          key={note.id}
          className="flying-note"
          aria-hidden="true"
          style={
            {
              '--from-x': `${Math.round(note.fromX)}px`,
              '--from-y': `${Math.round(note.fromY)}px`,
              '--to-x': `${Math.round(note.toX)}px`,
              '--to-y': `${Math.round(note.toY)}px`,
            } as CSSProperties
          }
        >
          ✎
        </div>
      ))}

      {/* 動物點擊互動粒子層（橘貓／三花貓冒愛心、柴犬冒愛心與肉球、白天小麻雀冒音符） */}
      <div className="cat-hearts-layer" aria-hidden="true">
        {reactions.map((item) => {
          const isSparrow = item.kind === 'sparrow';
          const isShiba = item.kind === 'shiba';
          const mainGlyph = isSparrow ? '♪' : isShiba ? '♥' : '♥';
          const leftGlyph = isSparrow ? '♫' : isShiba ? '🐾' : '♥';
          const rightGlyph = isSparrow ? '♪' : '♥';

          return (
            <div
              key={item.id}
              className="cat-heart-burst"
              style={{
                transform: `translate3d(${Math.round(item.x)}px, ${Math.round(item.y)}px, 0)`,
              }}
            >
              <span
                className={`cat-heart cat-heart--main${isSparrow ? ' cat-heart--note' : ''}`}
              >
                {mainGlyph}
              </span>
              <span
                className={`cat-heart cat-heart--left${isSparrow ? ' cat-heart--note' : isShiba ? ' cat-heart--paw' : ''}`}
              >
                {leftGlyph}
              </span>
              <span
                className={`cat-heart cat-heart--right${isSparrow ? ' cat-heart--note' : ''}`}
              >
                {rightGlyph}
              </span>
              {item.whisper && <span className="animal-tap-whisper">{item.whisper}</span>}
            </div>
          );
        })}
      </div>

      {/* 頂部正式產品膠囊 HUD + 多語切換 + 手撥天光面板 */}
      <TopHud
        locale={locale}
        mode={store.mode}
        streetName={store.state.streetName}
        timeOfDay={timeOfDay}
        isRaining={isRaining}
        zoomMode={zoomMode}
        stretchFlags={stretchFlags}
        stats={stats}
        litCount={store.todayProgress.litCount}
        scheduledCount={store.todayProgress.scheduledCount}
        allScheduledOpenToday={store.todayProgress.allScheduledOpenToday}
        shareFallbackTriggered={store.shareFallbackTriggered}
        skyOpen={skyOpen}
        onToggleSkyOpen={() => setSkyOpen((prev) => !prev)}
        onSelectLocale={store.setLocale}
        onTimeOfDayChange={handleTimeOfDayChange}
        onToggleRain={handleToggleRain}
        onToggleZoom={handleToggleZoom}
        onToggleStretch={handleToggleStretch}
        onRenameStreet={store.setStreetName}
        onOpenShare={() => {
          setSkyOpen(false);
          setShareOpen(true);
        }}
        onOpenSettings={() => {
          setSkyOpen(false);
          setSettingsOpen(true);
        }}
        onStartOwnStreet={handleStartOwnStreet}
      />

      {/* 底部單手熱區（Quick Dock + 日誌本 + ＋ 便利貼 FAB / 訪客 CTA） */}
      <BottomDock
        locale={locale}
        mode={store.mode}
        shops={store.activeShops}
        memoCount={store.activeMemos.length}
        getShopDailyStatus={store.getShopDailyStatus}
        toast={toast}
        onDismissToast={() => setToast(null)}
        onToastWriteMemo={(shopId) => {
          setToast(null);
          setQuickMemoTarget(shopId || null);
        }}
        onSelectShop={handleSelectShop}
        onOpenNewShop={() => {
          setSelectedShopId(null);
          setCreatingShopSlot(null);
        }}
        onOpenJournal={() => {
          setJournalFilter(undefined);
          setJournalOpen(true);
        }}
        onOpenQuickMemo={() => setQuickMemoTarget(null)}
        onToggleSkyPopover={() => setSkyOpen((prev) => !prev)}
        onStartOwnStreet={handleStartOwnStreet}
      />

      {/* 店鋪詳情打卡 / 開新店底部卡片 */}
      {showShopSheet && (
        <ShopDetailSheet
          locale={locale}
          shop={selectedShop}
          initialSlotIndex={typeof creatingShopSlot === 'number' ? creatingShopSlot : undefined}
          readOnly={store.mode === 'visit'}
          dailyStatus={selectedShop ? store.getShopDailyStatus(selectedShop) : undefined}
          weeklyCount={selectedShop ? store.getShopWeeklyCount(selectedShop.id) : 0}
          levelProgress={selectedShop ? store.getShopLevelProgress(selectedShop) : undefined}
          shopMemos={selectedShopMemos}
          onClose={() => {
            setSelectedShopId(null);
            setCreatingShopSlot(undefined);
          }}
          onLightShop={handleLightShop}
          onUnlightShop={handleUnlightShop}
          onCreateShop={handleCreateShop}
          onUpdateShop={handleUpdateShop}
          onDeleteShop={handleDeleteShop}
          onAddShopMemo={(shopId, content) => handleSubmitMemo(shopId, content)}
          onDeleteMemo={store.deleteMemo}
        />
      )}

      {/* 2 步驟 <3 秒生活小紙條表單 */}
      {quickMemoTarget !== undefined && (
        <QuickMemoSheet
          locale={locale}
          shops={store.activeShops}
          initialShopId={quickMemoTarget}
          onClose={() => setQuickMemoTarget(undefined)}
          onSubmitMemo={handleSubmitMemo}
        />
      )}

      {/* 純淨 2D 小街日誌本 */}
      {journalOpen && (
        <JournalDrawer
          locale={locale}
          shops={store.activeShops}
          totalMemoCount={store.activeMemos.length}
          initialFilterShopId={journalFilter}
          filterMemos={store.filterMemos}
          onClose={() => setJournalOpen(false)}
          onDeleteMemo={store.deleteMemo}
          onWriteNewMemo={(targetShopId) => setQuickMemoTarget(targetShopId)}
        />
      )}

      {/* 橘貓雨夜街角回音紙條 */}
      {echoModalOpen && store.activeEcho && (
        <EchoModal
          locale={locale}
          echo={store.activeEcho}
          onClose={() => setEchoModalOpen(false)}
          onPatPastSelf={handlePatPastSelf}
        />
      )}

      {/* 統一相機分享面板（純明信片 + 三語營業收據 + #v= 活體邀請連結） */}
      {shareOpen && (
        <ShareModal
          locale={locale}
          streetName={store.state.streetName}
          timeOfDay={timeOfDay}
          isRaining={isRaining}
          shops={store.activeShops}
          checkins={store.state.checkins}
          memos={store.activeMemos}
          totalStreetLights={store.state.totalStreetLights}
          litCount={store.todayProgress.litCount}
          scheduledCount={store.todayProgress.scheduledCount}
          persona={store.persona}
          captureSnapshot={handleCaptureSnapshot}
          buildShareUrl={store.buildShareUrl}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* 小街手冊、語系切換、今日 3 秒重播與 JSON 備份設定 */}
      {settingsOpen && (
        <SettingsModal
          locale={locale}
          mode={store.mode}
          totalStreetLights={store.state.totalStreetLights}
          unlockedProps={store.state.unlockedProps}
          replaying={replaying}
          onSelectLocale={store.setLocale}
          onPlayTodayReplay={() => {
            void handlePlayTodayReplay();
          }}
          onExportBackupJson={store.exportBackupJson}
          onImportBackupJson={store.importBackupJson}
          onEnterDemoPreview={store.enterDemoPreview}
          onStartOwnStreet={handleStartOwnStreet}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
