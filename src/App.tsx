import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import { BottomDock } from './components/BottomDock';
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
  t,
} from './domain/i18n';
import { useStreetStore } from './domain/store';
import {
  PUBLIC_PROP_CATALOG,
  type CreateShopInput,
  type MemoryEcho,
  type StreetId,
  type UpdateShopInput,
} from './domain/types';
import { useRainyNightEcho, useStreetEffects } from './hooks/useStreetEffects';
import { useStreetEngine } from './hooks/useStreetEngine';

type FlyingNoteStyle = CSSProperties & {
  '--from-x': string;
  '--from-y': string;
  '--to-x': string;
  '--to-y': string;
};

export default function App() {
  const store = useStreetStore();
  const { locale } = store;

  // 彈窗與底部卡片狀態
  const [skyOpen, setSkyOpen] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [creatingShopSlot, setCreatingShopSlot] = useState<number | null | undefined>(undefined);
  const [quickMemoTarget, setQuickMemoTarget] = useState<string | null | undefined>(undefined);
  const [journalFilter, setJournalFilter] = useState<string | null | undefined>(undefined);
  const [journalOpen, setJournalOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [echoModalOpen, setEchoModalOpen] = useState(false);

  const effects = useStreetEffects();

  const engine = useStreetEngine({
    locale,
    mode: store.mode,
    themeId: store.state.themeId,
    streetId: store.activeStreetId,
    engineSnapshot: store.engineSnapshot,
    initialSceneHint: store.initialSceneHint,
    onAnimalTap: (event) => {
      const whisperKey = `animal.${event.kind}` as const;
      effects.spawnReactionAt(event.x, event.y, event.kind, t(locale, whisperKey));
    },
    onShopTap: (event) => {
      setSelectedShopId(event.shopId);
      setCreatingShopSlot(undefined);
    },
    onVacantSlotTap: (event) => {
      setSelectedShopId(null);
      setCreatingShopSlot(event.slotIndex);
    },
    onBulletinTap: () => {
      setJournalFilter(null);
      setJournalOpen(true);
    },
  });

  useRainyNightEcho({
    hydrated: store.hydrated,
    mode: store.mode,
    isRaining: engine.isRaining,
    timeOfDay: engine.timeOfDay,
    memoCount: store.activeMemos.length,
    evaluateMemoryEcho: store.evaluateMemoryEcho,
  });

  const handleSwitchStreet = useCallback(
    (nextStreetId: StreetId) => {
      store.switchStreet(nextStreetId);
      setSelectedShopId(null);
      setCreatingShopSlot(undefined);
    },
    [store]
  );

  const handleSelectShop = useCallback(
    (shopId: string) => {
      engine.focusShop(shopId);
      setSelectedShopId(shopId);
      setCreatingShopSlot(undefined);
    },
    [engine.focusShop]
  );

  const handleLightShop = useCallback(
    (shopId: string) => {
      const res = store.lightShop(shopId);
      if (!res) return;
      engine.focusShop(shopId);

      if (res.leveledUp) {
        engine.triggerLevelUp(shopId);
      } else if (res.isWelcomeBack) {
        engine.triggerHeartBurst(shopId);
      }

      if (res.neighborVisit) {
        effects.showNeighborVisit(res.neighborVisit);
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
        effects.showToast(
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
        effects.showToast(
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
        effects.showToast(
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
    [
      store,
      locale,
      engine.focusShop,
      engine.triggerLevelUp,
      engine.triggerHeartBurst,
      effects.showToast,
      effects.showNeighborVisit,
    ]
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
        engine.focusShop(created.id);
        effects.showToast({
          shopId: created.id,
          shopName: created.name,
          message: `✨ ${created.name} · ${t(locale, 'shop.createAction')}`,
        });
      }
    },
    [store, locale, engine.focusShop, effects.showToast]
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
      effects.spawnFlyingNote(targetShopId, engine.latestSceneAnchorsRef.current);
      const targetName = targetShopId
        ? store.activeShops.find((s) => s.id === targetShopId)?.name ?? ''
        : t(locale, 'tag.bulletinBoard');
      effects.showToast({
        shopId: targetShopId ?? '',
        shopName: targetName,
        message: `🗒️ ${t(locale, 'memo.toastSaved')}`,
      });
    },
    [store, locale, effects.spawnFlyingNote, effects.showToast, engine.latestSceneAnchorsRef]
  );

  const handlePatPastSelf = useCallback(
    (echo: MemoryEcho) => {
      store.acknowledgeEcho(echo.note.id);
      setEchoModalOpen(false);
      if (echo.note.shopId) {
        engine.focusShop(echo.note.shopId);
        engine.triggerHeartBurst(echo.note.shopId);
        const shopAnchor = engine.latestSceneAnchorsRef.current?.shops.find(
          (s) => s.id === echo.note.shopId
        );
        if (shopAnchor && shopAnchor.visible) {
          effects.spawnReactionAt(shopAnchor.x, shopAnchor.y, 'heart');
        }
      } else {
        const catAnchor = engine.latestSceneAnchorsRef.current?.catEcho;
        if (catAnchor && catAnchor.visible) {
          effects.spawnReactionAt(catAnchor.x, catAnchor.y, 'heart');
        } else {
          effects.spawnReactionAt(window.innerWidth * 0.5, window.innerHeight * 0.5, 'heart');
        }
      }
      effects.showToast({
        shopId: echo.note.shopId ?? '',
        shopName: echo.shopName ?? '',
        message: t(locale, 'echo.toastPatted'),
        isCelebration: true,
      });
    },
    [
      store,
      locale,
      engine.focusShop,
      engine.triggerHeartBurst,
      engine.latestSceneAnchorsRef,
      effects.spawnReactionAt,
      effects.showToast,
    ]
  );

  const handlePlayTodayReplay = useCallback(async () => {
    if (engine.replaying) return;
    if (store.todayProgress.litCount === 0) {
      effects.showToast({
        shopId: '',
        shopName: '',
        message: t(locale, 'settings.replayEmpty'),
      });
      return;
    }
    await engine.playTodayReplay();
  }, [engine.replaying, engine.playTodayReplay, store.todayProgress.litCount, locale, effects.showToast]);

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
    <main className="alley-shell" data-theme={engine.isNightHud ? 'night' : 'day'}>
      {/* 全螢幕 2.5D 小街 WebGL 畫布 */}
      <canvas
        ref={engine.canvasRef}
        className={`alley-canvas${engine.canvasReady ? ' is-ready' : ''}`}
        aria-label={t(locale, 'app.pageTitle')}
      />

      {engine.initError && (
        <div className="alley-fallback" role="alert">
          <div className="alley-fallback-card">
            <strong>{t(locale, 'app.name')}</strong>
            <p>{engine.initError}</p>
          </div>
        </div>
      )}

      {/* 店鋪投影 DOM 膠囊 ＋ 橘貓雨夜回音迷你信封角標 */}
      <ShopTagOverlay
        locale={locale}
        anchors={engine.shopAnchors}
        echoActive={Boolean(store.activeEcho) && store.mode !== 'visit'}
        latestSceneAnchorsRef={engine.latestSceneAnchorsRef}
        positionSyncRef={engine.positionSyncRef}
        onSelectShop={handleSelectShop}
        onOpenEcho={() => setEchoModalOpen(true)}
      />

      {/* 2D 便利貼飛向建築物動畫層 */}
      {effects.flyingNotes.map((note) => {
        const noteStyle: FlyingNoteStyle = {
          '--from-x': `${Math.round(note.fromX)}px`,
          '--from-y': `${Math.round(note.fromY)}px`,
          '--to-x': `${Math.round(note.toX)}px`,
          '--to-y': `${Math.round(note.toY)}px`,
        };
        return (
          <div key={note.id} className="flying-note" aria-hidden="true" style={noteStyle}>
            ✎
          </div>
        );
      })}

      {/* 動物點擊互動粒子層（橘貓／三花貓冒愛心、柴犬冒愛心與肉球、白天小麻雀冒音符） */}
      <div className="cat-hearts-layer" aria-hidden="true">
        {effects.reactions.map((item) => {
          const isSparrow = item.kind === 'sparrow';
          const isShiba = item.kind === 'shiba';
          const mainGlyph = isSparrow ? '♪' : '♥';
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
        activeStreetId={store.activeStreetId}
        streetShopCounts={store.streetShopCounts}
        themeId={store.state.themeId}
        timeOfDay={engine.timeOfDay}
        isRaining={engine.isRaining}
        zoomMode={engine.zoomMode}
        stretchFlags={engine.stretchFlags}
        stats={engine.stats}
        litCount={store.todayProgress.litCount}
        scheduledCount={store.todayProgress.scheduledCount}
        allScheduledOpenToday={store.todayProgress.allScheduledOpenToday}
        shareFallbackTriggered={store.shareFallbackTriggered}
        skyOpen={skyOpen}
        onToggleSkyOpen={() => setSkyOpen((prev) => !prev)}
        onSelectLocale={store.setLocale}
        onSwitchStreet={handleSwitchStreet}
        onSelectTheme={store.setThemeId}
        onTimeOfDayChange={engine.setTimeOfDay}
        onToggleRain={engine.toggleRain}
        onToggleZoom={engine.toggleZoom}
        onToggleStretch={engine.toggleStretch}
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
        toast={effects.toast}
        neighborVisit={effects.neighborVisit}
        onDismissToast={effects.dismissToast}
        onDismissNeighborVisit={effects.dismissNeighborVisit}
        onToastWriteMemo={(shopId) => {
          effects.dismissToast();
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
          shops={store.allActiveShops}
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
          themeId={store.state.themeId}
          timeOfDay={engine.timeOfDay}
          isRaining={engine.isRaining}
          shops={store.allActiveShops}
          checkins={store.state.checkins}
          memos={store.activeMemos}
          totalStreetLights={store.state.totalStreetLights}
          litCount={store.todayProgress.litCount}
          scheduledCount={store.todayProgress.scheduledCount}
          persona={store.persona}
          captureSnapshot={engine.captureSnapshot}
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
          replaying={engine.replaying}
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
