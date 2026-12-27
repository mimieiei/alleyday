import type * as THREE from 'three';
import type {
  ArchetypeId,
  EngineSlotState,
  EngineStreetSnapshot,
  Locale,
  PaletteVariantId,
  PublicPropId,
  ShopDailyStatus,
  ShopLevel,
  SlotStatus,
} from '../domain/types';

export type {
  ArchetypeId,
  EngineSlotState,
  EngineStreetSnapshot,
  PaletteVariantId,
  PublicPropId,
  ShopDailyStatus,
  ShopLevel,
  SlotStatus,
};

export type EngineLocale = Locale;

export type EngineArchetypeId = ArchetypeId | 'record' | 'florist';

export type EngineStreetId = 'main' | 'alley';

export type NormalizedThemeId =
  | 'taipei-daily'
  | 'sakura-breeze'
  | 'autumn-sun'
  | 'snowy-night';

export type EngineThemeId =
  | NormalizedThemeId
  | 'taipei_daily'
  | 'snow_night'
  | 'sakura_breeze';

export function normalizeThemeId(themeId?: string): NormalizedThemeId {
  switch (themeId) {
    case 'sakura-breeze':
    case 'sakura_breeze':
      return 'sakura-breeze';
    case 'autumn-sun':
      return 'autumn-sun';
    case 'snowy-night':
    case 'snow_night':
      return 'snowy-night';
    case 'taipei-daily':
    case 'taipei_daily':
    default:
      return 'taipei-daily';
  }
}

export type EngineStreetSnapshotInput = EngineStreetSnapshot & {
  streetId?: EngineStreetId;
};

export type ZoomMode = 'overview' | 'closeup';

export type CameraPresetName = 'overview' | 'closeup' | 'widgetSnapshot';

export interface StretchFlags {
  /** 45° 色鉛筆陰影斜線（防雷 2：獨立 Uniform 開關） */
  hatching: boolean;
  /** 帆布雨棚下擺微風擺動 */
  breeze: boolean;
}

export interface EngineStats {
  fps: number;
  idle: boolean;
  drawCalls: number;
}

export interface AnchorPoint {
  /** CSS 像素螢幕座標 X */
  x: number;
  /** CSS 像素螢幕座標 Y */
  y: number;
  visible: boolean;
}

export interface ShopAnchor extends AnchorPoint {
  id: string;
  slotIndex: number;
  archetype: ArchetypeId;
  level: ShopLevel;
  displayName: string;
  signboardText: string;
  emoji: string;
  isOpen: boolean;
  dailyStatus: ShopDailyStatus;
  hasTodayMemo: boolean;
  totalLights: number;
}

export interface VacantSlotAnchor extends AnchorPoint {
  slotIndex: number;
  status: Exclude<SlotStatus, 'occupied'>;
}

export interface StreetAnchorsPayload {
  shops: ShopAnchor[];
  vacantSlots: VacantSlotAnchor[];
  bulletinBoard: AnchorPoint;
  catEcho: AnchorPoint & { active: boolean };
}

export type AnimalKind = 'cat' | 'shiba' | 'calico' | 'sparrow';

export interface AnimalTapEvent {
  kind: AnimalKind;
  x: number;
  y: number;
  timestamp: number;
}

export interface ShopTapEvent {
  shopId: string;
  slotIndex: number;
  x: number;
  y: number;
}

export interface VacantSlotTapEvent {
  slotIndex: number;
  x: number;
  y: number;
}

export interface CameraPreset {
  mode: CameraPresetName;
  frustumSize: number;
  minHalfWidth: number;
  panMin: number;
  panMax: number;
}

export interface AtmosphereUniforms {
  timeOfDay: number;
  nightFactor: number;
  duskFactor: number;
  isLampTime: boolean;
  isNightHud: boolean;
  paperColor: THREE.Color;
  gridColor: THREE.Color;
  fogColor: THREE.Color;
  shadowColor: THREE.Color;
  shadowAlpha: number;
  asphaltColor: THREE.Color;
  sidewalkColor: THREE.Color;
  inkColor: THREE.Color;
  sunDir: THREE.Vector3;
  shadowDir2D: THREE.Vector2;
  lightCarpetAlpha: number;
  ambientTint: THREE.Color;
  ambientIntensity: number;
  sunTint: THREE.Color;
  sunIntensity: number;
}

export interface ArchetypePalette {
  wall1F: string;
  wall2F: string;
  wood: string;
  roof: string;
  awningA: string;
  awningB: string;
  accent: string;
  signBorder: string;
}

export interface SnapshotOptions {
  preset?: 'overview' | 'widgetSnapshot';
  timeOfDay?: number;
  isRaining?: boolean;
}

export interface StreetEngineOptions {
  canvas: HTMLCanvasElement;
  initialTimeOfDay?: number;
  initialRaining?: boolean;
  initialZoomMode?: ZoomMode;
  initialStretchFlags?: Partial<StretchFlags>;
  initialLocale?: EngineLocale;
  initialThemeId?: EngineThemeId;
  initialStreetId?: EngineStreetId;
  initialSnapshot?: EngineStreetSnapshotInput;
}

export interface StreetEngineController {
  /** 資料驅動同步整條街道 0..5 槽位、公共小物、跨巷串燈與公佈欄便條 */
  syncStreet(snapshot: EngineStreetSnapshotInput): void;
  setLocale(locale: EngineLocale): void;
  setTheme(themeId: EngineThemeId): void;
  setStreetId(streetId: EngineStreetId): void;
  setTimeOfDay(hour: number): void;
  setRaining(raining: boolean): void;
  setZoomMode(mode: ZoomMode): void;
  setStretchFlags(flags: Partial<StretchFlags>): void;
  /** 平滑滑鏡聚焦至指定店鋪 */
  focusShop(shopId: string): void;
  /** 平滑滑鏡聚焦至指定槽位（0..5） */
  focusSlot(slotIndex: number): void;
  /** 觸發該店升級慶祝 Q 彈跳躍與暖金彩帶粒子 */
  triggerLevelUp(shopId: string): void;
  /** 於指定店鋪屋頂冒出暖愛心（用於雨夜回音「拍拍當時的自己 ♥」或回歸歡迎） */
  triggerHeartBurst(shopId: string): void;
  /** App 內 3 秒「今日亮燈重播」微劇場 */
  playTodayReplay(): Promise<void>;
  /** 離屏高畫質截圖（明信片 9:16 / 4:5、營業收據 16:7 橫幅、Phase 3 Widget 快照） */
  captureSnapshot(width: number, height: number, options?: SnapshotOptions): string;
  onStats(cb: (stats: EngineStats) => void): () => void;
  onSceneAnchors(cb: (payload: StreetAnchorsPayload) => void): () => void;
  /** 橘貓／小柴犬／三花貓／白天小麻雀統一點擊回呼（供愛心與小音符動畫） */
  onAnimalTap(cb: (event: AnimalTapEvent) => void): () => void;
  onShopTap(cb: (event: ShopTapEvent) => void): () => void;
  onVacantSlotTap(cb: (event: VacantSlotTapEvent) => void): () => void;
  onBulletinTap(cb: () => void): () => void;
  resize(): void;
  dispose(): void;
}
