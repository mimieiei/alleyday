import * as THREE from 'three';
import {
  normalizeThemeId,
  type AnimalTapEvent,
  type EngineLocale,
  type EngineStats,
  type EngineStreetId,
  type EngineStreetSnapshotInput,
  type EngineThemeId,
  type NormalizedThemeId,
  type ShopTapEvent,
  type SnapshotOptions,
  type StreetAnchorsPayload,
  type StreetEngineController,
  type StreetEngineOptions,
  type StretchFlags,
  type VacantSlotTapEvent,
  type ZoomMode,
} from '../types';
import { createAtmosphereUniforms, evaluateAtmosphere } from '../recipes/atmosphere';
import {
  PUBLIC_PROP_POSITIONS,
  STREET_SLOT_POSITIONS,
} from '../recipes/streetSlots';
import {
  createToonPaperMaterial,
  type SharedSceneUniforms,
} from './shaders/toonPaper.glsl';
import { createEdgeJitterMaterial } from './shaders/edgeJitter.glsl';
import { createGroundGridMaterial } from './shaders/groundGrid.glsl';
import { OutlinePipeline } from './OutlinePipeline';
import { IsoCamera } from './IsoCamera';
import { StreetPicker } from './StreetPicker';
import {
  captureStreetSnapshot,
  StreetReplayController,
} from './StreetSnapshotAndReplay';
import { computeOccupiedBounds, computeSceneAnchors } from './StreetAnchors';
import { assemblePhase1Shop, type AssembledShopHandle } from '../builders/ShopAssembler';
import type { MeshHelperContext } from '../builders/PropsBuilder';
import {
  buildBulletinBoard,
  buildPublicProps,
  buildStreetStringLights,
  buildStreetVisitors,
  buildVacantLot,
  type BulletinBoardHandle,
  type PublicPropsHandle,
  type StreetStringLightsHandle,
  type StreetVisitorsHandle,
  type VacantLotHandle,
} from '../builders/StreetPropsManager';
import { buildStreetScenery, type StreetSceneryHandle } from '../builders/StreetSceneryBuilder';
import { buildAnimalsManager, type AnimalsManagerHandle } from '../builders/AnimalsManager';
import { RainSystem } from '../builders/RainSystem';
import { SeasonalParticles } from '../builders/SeasonalParticles';
import { buildAlleyAccent, type AlleyAccentHandle } from '../builders/AlleyAccentBuilder';

/** 靜止時窗內剪影鎖定之最溫馨定格時間（防雷 1） */
const COZY_IDLE_ANIM_TIME = 0.8;
/** 晴天無互動後進入 0fps 停幀之等待秒數（防雷 1） */
const IDLE_SLEEP_SECONDS = 3.0;

export class StreetRenderer implements StreetEngineController {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly isoCamera: IsoCamera;
  private readonly outlinePipeline: OutlinePipeline;

  private readonly atmosphere = createAtmosphereUniforms();
  private readonly sharedUniforms: SharedSceneUniforms;
  private readonly edgeMaterial: THREE.ShaderMaterial;
  private readonly batchMaterial: THREE.ShaderMaterial;
  private readonly breezeEdgeMaterial: THREE.ShaderMaterial;
  private readonly groundMaterial: THREE.ShaderMaterial;
  private readonly groundMesh: THREE.Mesh;
  private readonly meshCtx: MeshHelperContext;

  // 6 槽位動態建築與空地
  private readonly shopsBySlot = new Map<number, AssembledShopHandle>();
  private readonly shopsById = new Map<string, AssembledShopHandle>();
  private readonly vacantLots: VacantLotHandle[] = [];
  private slotStatuses: Array<'occupied' | 'vacant' | 'for_rent_locked'> = [
    'vacant',
    'vacant',
    'vacant',
    'for_rent_locked',
    'for_rent_locked',
    'for_rent_locked',
  ];

  // 街道固定與解鎖級道具＋對街造景＋貓狗鳥生態
  private readonly bulletinBoard: BulletinBoardHandle;
  private readonly publicProps: PublicPropsHandle;
  private readonly streetScenery: StreetSceneryHandle;
  private readonly animals: AnimalsManagerHandle;
  private readonly stringLights: StreetStringLightsHandle;
  private readonly visitors: StreetVisitorsHandle;
  private readonly rainSystem: RainSystem;
  private readonly seasonalParticles: SeasonalParticles;
  private readonly alleyAccent: AlleyAccentHandle;

  // 拆出之互動、重播與投影輔助器
  private readonly picker: StreetPicker;
  private readonly replayController = new StreetReplayController();
  private readonly tempVec3 = new THREE.Vector3();

  // 狀態變數
  private locale: EngineLocale;
  private themeId: NormalizedThemeId;
  private streetId: EngineStreetId;
  private timeOfDay: number;
  private isRaining: boolean;
  private stretchFlags: StretchFlags;
  private hasActiveEcho = false;
  private hasInitializedCameraCenter = false;
  private latestAllOpen = false;
  private latestOccupiedSlots: number[] = [];

  // 時間與防雷 1（0fps 停幀 ＋ 微雨鎖 30fps 控制）
  private animTimeUniform = { value: COZY_IDLE_ANIM_TIME };
  private animTime = COZY_IDLE_ANIM_TIME;
  private rainTime = 0;
  private idleHoldTimer = IDLE_SLEEP_SECONDS;
  private rainEcoDelay = 0;
  private isIdle = false;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastRenderMs = 0;
  private fpsFrames = 0;
  private fpsAccumMs = 0;
  private lastReportedFps = 60;
  private lastDrawCalls = 0;
  private disposed = false;

  // 回呼集合
  private readonly statsListeners = new Set<(stats: EngineStats) => void>();
  private readonly sceneAnchorListeners = new Set<(payload: StreetAnchorsPayload) => void>();
  private readonly animalTapListeners = new Set<(event: AnimalTapEvent) => void>();
  private readonly shopTapListeners = new Set<(event: ShopTapEvent) => void>();
  private readonly vacantTapListeners = new Set<(event: VacantSlotTapEvent) => void>();
  private readonly bulletinTapListeners = new Set<() => void>();

  private resizeObserver: ResizeObserver | null = null;
  private currentCssW = 1;
  private currentCssH = 1;
  private currentDpr = 1;

  constructor(options: StreetEngineOptions) {
    this.canvas = options.canvas;
    this.locale = options.initialLocale ?? 'zh-TW';
    this.themeId = normalizeThemeId(options.initialThemeId ?? options.initialSnapshot?.themeId);
    this.streetId = options.initialStreetId ?? options.initialSnapshot?.streetId ?? 'main';
    this.timeOfDay = options.initialTimeOfDay ?? 14.5;
    this.isRaining = options.initialRaining ?? false;
    this.stretchFlags = {
      hatching: options.initialStretchFlags?.hatching ?? false,
      breeze: options.initialStretchFlags?.breeze ?? true,
    };

    // 1. WebGLRenderer（DPR 封頂 <= 2）
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;

    this.scene = new THREE.Scene();

    // 2. 初始化大氣色票與共用 Shader Uniforms
    evaluateAtmosphere(this.timeOfDay, this.isRaining, this.atmosphere, this.themeId, this.streetId);

    this.sharedUniforms = {
      uSunDir: { value: this.atmosphere.sunDir.clone() },
      uSunTint: { value: this.atmosphere.sunTint.clone() },
      uSunIntensity: { value: this.atmosphere.sunIntensity },
      uAmbientTint: { value: this.atmosphere.ambientTint.clone() },
      uAmbientIntensity: { value: this.atmosphere.ambientIntensity },
      uNightFactor: { value: this.atmosphere.nightFactor },
      uInkColor: { value: this.atmosphere.inkColor.clone() },
      uHatchingEnabled: { value: this.stretchFlags.hatching ? 1.0 : 0.0 },
      uBreezeEnabled: { value: this.stretchFlags.breeze ? 1.0 : 0.0 },
      uBreezeTime: { value: 0.0 },
      uSlotLightX: { value: STREET_SLOT_POSITIONS.map((p) => p[0]) },
      uSlotLightStrength: { value: [0, 0, 0, 0, 0, 0] },
      uLampX: { value: PUBLIC_PROP_POSITIONS.lamps.map((p) => p[0]) },
      uLampLightStrength: { value: 0.0 },
    };

    // 3. 固定 2:1 正交相機與雙層外輪廓管線
    this.isoCamera = new IsoCamera(options.initialZoomMode ?? 'overview');
    this.outlinePipeline = new OutlinePipeline(
      this.sharedUniforms.uInkColor,
      this.sharedUniforms.uNightFactor,
      this.sharedUniforms.uBreezeEnabled,
      this.sharedUniforms.uBreezeTime
    );

    // 4. 暖米／藏青方格紙底板（涵蓋 6 槽位＋公佈欄）
    this.groundMaterial = createGroundGridMaterial();
    const groundGeo = new THREE.PlaneGeometry(54, 40);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMaterial);
    this.groundMesh.position.y = 0;
    this.groundMesh.renderOrder = 0;
    this.scene.add(this.groundMesh);

    // 5. 共用 28° 靜態微抖動墨線、共用頂點色批次材質與微風墨線材質
    this.edgeMaterial = createEdgeJitterMaterial({
      inkColorUniform: this.sharedUniforms.uInkColor,
    });
    this.batchMaterial = createToonPaperMaterial(this.sharedUniforms, {
      useVertexColor: true,
    });
    this.breezeEdgeMaterial = createEdgeJitterMaterial({
      inkColorUniform: this.sharedUniforms.uInkColor,
      breezeEnabledUniform: this.sharedUniforms.uBreezeEnabled,
      breezeTimeUniform: this.sharedUniforms.uBreezeTime,
      breezeAmp: 0.018,
    });

    let objectIdCounter = 1;
    this.meshCtx = {
      sharedUniforms: this.sharedUniforms,
      edgeMaterial: this.edgeMaterial,
      batchMaterial: this.batchMaterial,
      breezeEdgeMaterial: this.breezeEdgeMaterial,
      nextObjectId: () => objectIdCounter++,
    };

    // 6. 建立 6 格「木質招租空地」
    for (let i = 0; i < 6; i++) {
      const lot = buildVacantLot(i, this.meshCtx);
      lot.setLocale(this.locale);
      this.vacantLots.push(lot);
      this.scene.add(lot.group);
    }

    // 7. 固定免費「街角公佈欄」＋ 對街花草候車亭造景 ＋ 4 件公共小物 ＋ 柴犬/三花貓/白天小麻雀 ＋ 串燈 ＋ 小人 ＋ 微雨
    this.bulletinBoard = buildBulletinBoard(this.meshCtx);
    this.scene.add(this.bulletinBoard.group);

    this.streetScenery = buildStreetScenery(this.meshCtx);
    this.scene.add(this.streetScenery.group);

    this.publicProps = buildPublicProps(this.meshCtx);
    this.scene.add(this.publicProps.group);

    this.animals = buildAnimalsManager(this.meshCtx);
    this.scene.add(this.animals.group);

    this.stringLights = buildStreetStringLights(this.meshCtx);
    this.scene.add(this.stringLights.group);

    this.visitors = buildStreetVisitors(this.meshCtx);
    this.scene.add(this.visitors.group);

    this.rainSystem = new RainSystem();
    this.rainSystem.setEnabled(this.isRaining);
    this.scene.add(this.rainSystem.mesh);

    this.seasonalParticles = new SeasonalParticles();
    this.seasonalParticles.setTheme(this.themeId);
    this.scene.add(this.seasonalParticles.mesh);

    this.alleyAccent = buildAlleyAccent(this.meshCtx);
    this.alleyAccent.setVisible(this.streetId === 'alley');
    this.scene.add(this.alleyAccent.group);

    this.streetScenery.setTheme(this.themeId);

    // 8. 初始化 3D 拾取與拖曳互動控制器
    this.picker = new StreetPicker({
      canvas: this.canvas,
      isoCamera: this.isoCamera,
      getShopsBySlot: () => this.shopsBySlot,
      vacantLots: this.vacantLots,
      publicProps: this.publicProps,
      animals: this.animals,
      bulletinBoard: this.bulletinBoard,
      onWake: () => this.wake(IDLE_SLEEP_SECONDS),
      onAnimalTap: (evt) => {
        for (const cb of this.animalTapListeners) cb(evt);
      },
      onShopTap: (evt) => {
        for (const cb of this.shopTapListeners) cb(evt);
      },
      onVacantSlotTap: (evt) => {
        for (const cb of this.vacantTapListeners) cb(evt);
      },
      onBulletinTap: () => {
        for (const cb of this.bulletinTapListeners) cb();
      },
    });

    // 9. 綁定事件與初始街道快照
    this.bindEvents();
    this.resize(true);
    this.syncAtmosphereUniforms();

    if (options.initialSnapshot) {
      this.syncStreet(options.initialSnapshot);
    }

    this.wake(IDLE_SLEEP_SECONDS);
  }

  // ==================== 資料驅動公開 API ====================

  public syncStreet(snapshot: EngineStreetSnapshotInput): void {
    if (this.disposed) return;

    if (snapshot.locale !== this.locale) {
      this.setLocale(snapshot.locale);
    }

    const nextTheme = normalizeThemeId(snapshot.themeId);
    if (nextTheme !== this.themeId) {
      this.setTheme(nextTheme);
    }

    const nextStreet: EngineStreetId = snapshot.streetId === 'alley' ? 'alley' : 'main';
    if (nextStreet !== this.streetId) {
      this.setStreetId(nextStreet);
    }

    const occupiedSlots: number[] = [];
    const lv3OpenXs: number[] = [];

    for (const slotState of snapshot.slots) {
      const idx = slotState.slotIndex;
      if (idx < 0 || idx >= 6) continue;
      this.slotStatuses[idx] = slotState.status;

      const existing = this.shopsBySlot.get(idx);
      const lot = this.vacantLots[idx];

      if (!slotState.shop) {
        // 該槽位轉為空地：移除既有店鋪模型並顯示可愛招租空地
        if (existing) {
          this.scene.remove(existing.group);
          existing.dispose();
          this.shopsBySlot.delete(idx);
          this.shopsById.delete(existing.id);
        }
        lot.setVisible(true, slotState.status === 'occupied' ? 'vacant' : slotState.status);
        this.groundMaterial.uniforms.uSlotShadowScale.value[idx] = 0;
        this.groundMaterial.uniforms.uSlotCarpet.value[idx] = 0;
        this.groundMaterial.uniforms.uSlotIsCart.value[idx] = 0;
        this.sharedUniforms.uSlotLightStrength.value[idx] = 0;
        continue;
      }

      occupiedSlots.push(idx);
      lot.setVisible(false);
      const nextShop = slotState.shop;

      // 若原型、等級、色票或店鋪 ID 變更則重建幾何
      const needsRebuild =
        !existing ||
        existing.id !== nextShop.id ||
        existing.archetype !== nextShop.archetype ||
        existing.level !== nextShop.level ||
        existing.paletteVariant !== nextShop.paletteVariant;

      let handle: AssembledShopHandle;
      if (needsRebuild) {
        if (existing) {
          this.scene.remove(existing.group);
          existing.dispose();
          this.shopsById.delete(existing.id);
        }
        handle = assemblePhase1Shop(idx, nextShop, this.meshCtx, this.animTimeUniform);
        this.shopsBySlot.set(idx, handle);
        this.shopsById.set(handle.id, handle);
        this.scene.add(handle.group);
      } else {
        handle = existing;
        if (handle.displayName !== nextShop.name) {
          handle.setSignboardText(nextShop.name);
        }
        if (handle.isOpen !== nextShop.isOpen && !this.replayController.isActive()) {
          handle.setOpen(nextShop.isOpen, false);
        }
        handle.setHasTodayMemo(nextShop.hasTodayMemo);
        handle.dailyStatus = nextShop.dailyStatus;
        handle.totalLights = nextShop.totalLights;
      }

      // 更新地面斜影高度與攤車標記
      this.groundMaterial.uniforms.uSlotShadowScale.value[idx] =
        handle.level === 1 ? 0.72 : handle.level === 2 ? 0.96 : handle.level === 3 ? 1.28 : 1.54;
      this.groundMaterial.uniforms.uSlotIsCart.value[idx] = handle.level === 1 ? 1.0 : 0.0;

      if (handle.level >= 3 && handle.isOpen) {
        lv3OpenXs.push(STREET_SLOT_POSITIONS[idx][0]);
      }
    }

    // 同步 4 件公共小物、公佈欄便條、跨巷串燈、Lv.3+ 小人與橘貓回音狀態
    this.publicProps.setUnlockedProps(snapshot.unlockedProps);
    this.bulletinBoard.setNoteCount(snapshot.bulletinMemoCount);
    this.hasActiveEcho = snapshot.hasActiveEcho;
    this.latestAllOpen = snapshot.allScheduledOpenToday;
    this.latestOccupiedSlots = occupiedSlots;

    if (!this.replayController.isActive()) {
      this.stringLights.setActive(snapshot.allScheduledOpenToday, occupiedSlots);
    }
    this.visitors.syncTargets(lv3OpenXs);

    // 首次同步街道時自動將相機精準置中於已建店鋪幾何中心
    if (!this.hasInitializedCameraCenter && occupiedSlots.length > 0) {
      const { centerX } = computeOccupiedBounds(this.latestOccupiedSlots);
      this.isoCamera.snapToX(centerX);
      this.hasInitializedCameraCenter = true;
    }

    this.emitAllAnchors();
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public setLocale(locale: EngineLocale): void {
    if (this.disposed) return;
    if (this.locale === locale) return;
    this.locale = locale;
    for (const lot of this.vacantLots) {
      lot.setLocale(locale);
    }
    this.wake(0.5);
  }

  public setTheme(themeId: EngineThemeId): void {
    if (this.disposed) return;
    const normalized = normalizeThemeId(themeId);
    if (this.themeId === normalized) return;
    this.themeId = normalized;
    this.streetScenery.setTheme(normalized);
    this.seasonalParticles.setTheme(normalized);
    this.syncAtmosphereUniforms();
    if (this.seasonalParticles.isActive()) {
      this.rainEcoDelay = 0;
      this.wake(0.2);
    } else {
      this.wake(IDLE_SLEEP_SECONDS);
    }
  }

  public setStreetId(streetId: EngineStreetId): void {
    if (this.disposed) return;
    if (this.streetId === streetId) return;
    this.streetId = streetId;
    this.alleyAccent.setVisible(streetId === 'alley');
    this.hasInitializedCameraCenter = false;
    this.syncAtmosphereUniforms();
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public setTimeOfDay(hour: number): void {
    if (this.disposed) return;
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.syncAtmosphereUniforms();
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public setRaining(raining: boolean): void {
    if (this.disposed) return;
    this.isRaining = raining;
    this.rainSystem.setEnabled(raining);
    this.syncAtmosphereUniforms();
    if (raining) {
      this.rainEcoDelay = 0;
      this.wake(0.2);
    } else {
      this.wake(IDLE_SLEEP_SECONDS);
    }
  }

  public setZoomMode(mode: ZoomMode): void {
    if (this.disposed) return;
    this.isoCamera.setZoomMode(mode);
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public setStretchFlags(flags: Partial<StretchFlags>): void {
    if (this.disposed) return;
    if (typeof flags.hatching === 'boolean') {
      this.stretchFlags.hatching = flags.hatching;
      this.sharedUniforms.uHatchingEnabled.value = flags.hatching ? 1.0 : 0.0;
    }
    if (typeof flags.breeze === 'boolean') {
      this.stretchFlags.breeze = flags.breeze;
      this.sharedUniforms.uBreezeEnabled.value = flags.breeze ? 1.0 : 0.0;
    }
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public focusShop(shopId: string): void {
    if (this.disposed) return;
    const shop = this.shopsById.get(shopId);
    if (!shop) return;
    const pos = STREET_SLOT_POSITIONS[shop.slotIndex];
    if (pos) {
      this.isoCamera.focusX(pos[0]);
      this.wake(IDLE_SLEEP_SECONDS);
    }
  }

  public focusSlot(slotIndex: number): void {
    if (this.disposed) return;
    const pos = STREET_SLOT_POSITIONS[slotIndex];
    if (pos) {
      this.isoCamera.focusX(pos[0]);
      this.wake(IDLE_SLEEP_SECONDS);
    }
  }

  public triggerLevelUp(shopId: string): void {
    if (this.disposed) return;
    const shop = this.shopsById.get(shopId);
    if (!shop) return;
    shop.triggerLevelUp();
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public triggerHeartBurst(shopId: string): void {
    if (this.disposed) return;
    const shop = this.shopsById.get(shopId);
    if (!shop) return;
    shop.triggerHeartBurst();
    this.wake(IDLE_SLEEP_SECONDS);
  }

  public playTodayReplay(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const { centerX } = computeOccupiedBounds(this.latestOccupiedSlots);
    return this.replayController.play({
      shopsBySlot: this.shopsBySlot,
      stringLights: this.stringLights,
      isoCamera: this.isoCamera,
      occupiedCenterX: centerX,
      allOpen: this.latestAllOpen,
      occupiedSlots: this.latestOccupiedSlots,
      onWake: (holdSeconds) => this.wake(holdSeconds),
    });
  }

  public captureSnapshot(
    width: number,
    height: number,
    options?: SnapshotOptions
  ): string {
    if (this.disposed) return '';

    return captureStreetSnapshot({
      width,
      height,
      options,
      renderer: this.renderer,
      scene: this.scene,
      isoCamera: this.isoCamera,
      outlinePipeline: this.outlinePipeline,
      currentTimeOfDay: this.timeOfDay,
      currentRaining: this.isRaining,
      currentCssW: this.currentCssW,
      currentCssH: this.currentCssH,
      currentDpr: this.currentDpr,
      bounds: computeOccupiedBounds(this.latestOccupiedSlots),
      getPaperColor: () => this.atmosphere.paperColor,
      applyAtmosphere: (timeOfDay, isRaining) => {
        this.timeOfDay = timeOfDay;
        this.isRaining = isRaining;
        this.rainSystem.setEnabled(isRaining);
        this.syncAtmosphereUniforms();
      },
      restoreAndRender: () => this.renderOnce(),
    });
  }

  // ==================== 事件訂閱 ====================

  public onStats(cb: (stats: EngineStats) => void): () => void {
    this.statsListeners.add(cb);
    cb({
      fps: this.isIdle ? 0 : this.lastReportedFps,
      idle: this.isIdle,
      drawCalls: this.lastDrawCalls,
    });
    return () => {
      this.statsListeners.delete(cb);
    };
  }

  public onSceneAnchors(cb: (payload: StreetAnchorsPayload) => void): () => void {
    this.sceneAnchorListeners.add(cb);
    cb(this.buildSceneAnchors());
    return () => {
      this.sceneAnchorListeners.delete(cb);
    };
  }

  public onAnimalTap(cb: (event: AnimalTapEvent) => void): () => void {
    this.animalTapListeners.add(cb);
    return () => {
      this.animalTapListeners.delete(cb);
    };
  }

  public onShopTap(cb: (event: ShopTapEvent) => void): () => void {
    this.shopTapListeners.add(cb);
    return () => {
      this.shopTapListeners.delete(cb);
    };
  }

  public onVacantSlotTap(cb: (event: VacantSlotTapEvent) => void): () => void {
    this.vacantTapListeners.add(cb);
    return () => {
      this.vacantTapListeners.delete(cb);
    };
  }

  public onBulletinTap(cb: () => void): () => void {
    this.bulletinTapListeners.add(cb);
    return () => {
      this.bulletinTapListeners.delete(cb);
    };
  }

  public resize(immediate = false): void {
    if (this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.currentCssW = width;
    this.currentCssH = height;
    this.currentDpr = dpr;

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.isoCamera.setViewport(width, height, immediate);
    this.outlinePipeline.setSize(width, height, dpr);

    this.emitAllAnchors();
    if (!immediate) {
      this.wake(IDLE_SLEEP_SECONDS);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.unbindEvents();
    this.replayController.cancel();

    for (const shop of this.shopsBySlot.values()) shop.dispose();
    this.shopsBySlot.clear();
    this.shopsById.clear();

    for (const lot of this.vacantLots) lot.dispose();
    this.bulletinBoard.dispose();
    this.streetScenery.dispose();
    this.publicProps.dispose();
    this.animals.dispose();
    this.stringLights.dispose();
    this.visitors.dispose();
    this.rainSystem.dispose();
    this.seasonalParticles.dispose();
    this.alleyAccent.dispose();

    this.groundMesh.geometry.dispose();
    this.groundMaterial.dispose();
    this.edgeMaterial.dispose();
    this.batchMaterial.dispose();
    this.breezeEdgeMaterial.dispose();
    this.outlinePipeline.dispose();
    this.renderer.dispose();

    this.statsListeners.clear();
    this.sceneAnchorListeners.clear();
    this.animalTapListeners.clear();
    this.shopTapListeners.clear();
    this.vacantTapListeners.clear();
    this.bulletinTapListeners.clear();
  }

  // ==================== 內部更新與防雷 1 零幀休眠 ====================

  private syncAtmosphereUniforms(): void {
    evaluateAtmosphere(this.timeOfDay, this.isRaining, this.atmosphere, this.themeId, this.streetId);

    this.sharedUniforms.uSunDir.value.copy(this.atmosphere.sunDir);
    this.sharedUniforms.uSunTint.value.copy(this.atmosphere.sunTint);
    this.sharedUniforms.uSunIntensity.value = this.atmosphere.sunIntensity;
    this.sharedUniforms.uAmbientTint.value.copy(this.atmosphere.ambientTint);
    this.sharedUniforms.uAmbientIntensity.value = this.atmosphere.ambientIntensity;
    this.sharedUniforms.uNightFactor.value = this.atmosphere.nightFactor;
    this.sharedUniforms.uInkColor.value.copy(this.atmosphere.inkColor);

    const gu = this.groundMaterial.uniforms;
    gu.uPaperColor.value.copy(this.atmosphere.paperColor);
    gu.uGridColor.value.copy(this.atmosphere.gridColor);
    gu.uShadowColor.value.copy(this.atmosphere.shadowColor);
    gu.uShadowAlpha.value = this.atmosphere.shadowAlpha;
    gu.uAsphaltColor.value.copy(this.atmosphere.asphaltColor);
    gu.uSidewalkColor.value.copy(this.atmosphere.sidewalkColor);
    gu.uInkColor.value.copy(this.atmosphere.inkColor);
    gu.uNightFactor.value = this.atmosphere.nightFactor;
    gu.uShadowDir2D.value.copy(this.atmosphere.shadowDir2D);
    gu.uLightCarpetAlpha.value = this.atmosphere.lightCarpetAlpha;
    gu.uRainAmount.value = this.isRaining ? 1.0 : 0.0;

    this.rainSystem.setNightFactor(this.atmosphere.nightFactor);
  }

  private wake(holdSeconds = IDLE_SLEEP_SECONDS): void {
    if (this.disposed) return;
    this.idleHoldTimer = Math.max(this.idleHoldTimer, holdSeconds);
    if (this.isIdle) {
      this.isIdle = false;
      this.fpsFrames = 0;
      this.fpsAccumMs = 0;
      this.emitStats(this.lastReportedFps || 60, false);
    }
    if (this.rafId === null) {
      const now = performance.now();
      this.lastFrameMs = now;
      this.lastRenderMs = now - 40;
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.disposed) return;

    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // 省電紅線：微雨或季節粒子開啟且非拖曳／非過渡互動時，穩定節流鎖定 30fps
    const continuousParticleMode = this.isRaining || this.seasonalParticles.isActive();
    const ecoThrottleMode =
      continuousParticleMode &&
      !this.picker.isDragging() &&
      !this.replayController.isActive() &&
      this.rainEcoDelay <= 0;
    if (ecoThrottleMode && nowMs - this.lastRenderMs < 32.0) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    const dt = Math.min(0.066, Math.max(0.001, (nowMs - this.lastRenderMs) / 1000));
    this.lastRenderMs = nowMs;

    const replayActive = this.replayController.update(dt, this.shopsById, this.stringLights);

    // 推進活躍動畫時間（防雷 1：靜止休眠後完全停止）
    this.animTime += dt;
    this.animTimeUniform.value = this.animTime;
    this.sharedUniforms.uBreezeTime.value = this.animTime;

    if (this.isRaining) {
      this.rainTime += dt;
      this.groundMaterial.uniforms.uRainTime.value = this.rainTime;
      this.rainSystem.update(dt, true);
    } else {
      this.rainSystem.update(dt, false);
    }
    this.seasonalParticles.update(dt);

    const cameraMoving = this.isoCamera.update(dt);

    // 更新 6 槽位店鋪動畫與貼地光毯
    let anyShopAnimating = false;
    const openShopXs: number[] = [];
    for (let i = 0; i < 6; i++) {
      const shop = this.shopsBySlot.get(i);
      if (!shop) continue;
      const res = shop.update(dt, this.animTime, this.atmosphere.nightFactor);
      anyShopAnimating = anyShopAnimating || res.animating;
      this.groundMaterial.uniforms.uSlotCarpet.value[i] = res.carpetAmount;
      this.sharedUniforms.uSlotLightStrength.value[i] = res.lightStrength;
      if (shop.isOpen) {
        openShopXs.push(STREET_SLOT_POSITIONS[i][0]);
      }
    }

    // 更新公共小物（路燈過 18:00 亮、橘貓尋最近暖光毯、自動販賣機暖光）＋ 對街候車亭夜燈 ＋ 柴犬/三花貓/白天小麻雀
    const lampGlow = this.atmosphere.isLampTime
      ? 1.0
      : THREE.MathUtils.smoothstep(this.timeOfDay, 17.5, 18.0);
    const propsRes = this.publicProps.update(dt, lampGlow, this.atmosphere.nightFactor, openShopXs);
    this.streetScenery.setNightLampGlow(lampGlow);
    this.alleyAccent.setLampGlow(lampGlow);
    const animalsAnimating = this.animals.update(dt, this.animTime, this.timeOfDay, this.isRaining);

    const activeLampGlow = propsRes.lampActive ? lampGlow : 0;
    this.groundMaterial.uniforms.uLampGlow.value = activeLampGlow;
    this.sharedUniforms.uLampLightStrength.value = activeLampGlow;
    this.groundMaterial.uniforms.uBusStopGlow.value = lampGlow;
    this.groundMaterial.uniforms.uVendingGlow.value = propsRes.vendingActive
      ? THREE.MathUtils.lerp(0.35, 1.0, this.atmosphere.nightFactor)
      : 0;

    // 更新跨巷暖串燈與 Lv.3+ 排隊小人
    const stringAnim = this.stringLights.update(dt, this.atmosphere.nightFactor);
    this.visitors.update(this.animTime);

    // 執行雙層手繪墨線管線渲染
    this.renderOnce();

    // 同步 DOM 錨點（同 RAF 零延遲）
    this.emitAllAnchors();

    // 統計即時 FPS
    this.fpsFrames++;
    this.fpsAccumMs += dt * 1000;
    if (this.fpsAccumMs >= 450) {
      const measuredFps = Math.min(60, Math.round((this.fpsFrames * 1000) / this.fpsAccumMs));
      this.lastReportedFps = Math.max(1, measuredFps);
      this.fpsFrames = 0;
      this.fpsAccumMs = 0;
      this.emitStats(this.lastReportedFps, false);
    }

    const interactiveAnimating =
      this.picker.isDragging() ||
      cameraMoving ||
      anyShopAnimating ||
      propsRes.catAnimating ||
      animalsAnimating ||
      stringAnim ||
      replayActive;

    if (interactiveAnimating) {
      this.idleHoldTimer = IDLE_SLEEP_SECONDS;
      this.rainEcoDelay = 0.35;
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    if (this.rainEcoDelay > 0) {
      this.rainEcoDelay = Math.max(0, this.rainEcoDelay - rawDt);
    }
    if (this.idleHoldTimer > 0) {
      this.idleHoldTimer = Math.max(0, this.idleHoldTimer - rawDt);
    }

    if (continuousParticleMode || this.idleHoldTimer > 0) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    // 晴天滿 3 秒靜止：鎖定窗內最溫馨定格幀、徹底停止 RAF、回報 IDLE 0 FPS！
    this.animTimeUniform.value = COZY_IDLE_ANIM_TIME;
    this.sharedUniforms.uBreezeTime.value = 0.0;
    for (const shop of this.shopsBySlot.values()) {
      shop.update(0, COZY_IDLE_ANIM_TIME, this.atmosphere.nightFactor);
    }
    this.animals.update(0, COZY_IDLE_ANIM_TIME, this.timeOfDay, false);
    this.visitors.update(0);
    this.renderOnce();

    this.isIdle = true;
    this.emitStats(0, true);
  };

  private renderOnce(): void {
    this.lastDrawCalls = this.outlinePipeline.render(
      this.renderer,
      this.scene,
      this.isoCamera.camera,
      this.atmosphere.paperColor
    );
  }

  private buildSceneAnchors(): StreetAnchorsPayload {
    return computeSceneAnchors({
      shopsBySlot: this.shopsBySlot,
      vacantLots: this.vacantLots,
      slotStatuses: this.slotStatuses,
      bulletinBoard: this.bulletinBoard,
      publicProps: this.publicProps,
      isoCamera: this.isoCamera,
      hasActiveEcho: this.hasActiveEcho,
      tempVec3: this.tempVec3,
    });
  }

  private emitAllAnchors(): void {
    if (this.sceneAnchorListeners.size === 0) return;
    const payload = this.buildSceneAnchors();
    for (const cb of this.sceneAnchorListeners) {
      cb(payload);
    }
  }

  private emitStats(fps: number, idle: boolean): void {
    const payload: EngineStats = {
      fps,
      idle,
      drawCalls: this.lastDrawCalls,
    };
    for (const cb of this.statsListeners) {
      cb(payload);
    }
  }

  private onWindowResize = (): void => {
    this.resize(false);
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.stopLoop();
    } else if (!this.isIdle || this.isRaining || this.seasonalParticles.isActive()) {
      this.wake(IDLE_SLEEP_SECONDS);
    }
  };

  private bindEvents(): void {
    this.picker.bind();
    window.addEventListener('resize', this.onWindowResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize(false));
      this.resizeObserver.observe(this.canvas);
    }
  }

  private unbindEvents(): void {
    this.picker.unbind();
    window.removeEventListener('resize', this.onWindowResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }
}

export function createStreetEngine(options: StreetEngineOptions): StreetEngineController {
  return new StreetRenderer(options);
}
