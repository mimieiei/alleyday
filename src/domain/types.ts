/**
 * 《小街日常》(Alleyday) Phase 1 領域核心型別與契約定義
 * 供 src/domain/**、src/engine/** 與 src/components/** 共同引用。
 */

export type ArchetypeId =
  | 'coffee'
  | 'diner'
  | 'bookstore'
  | 'botanical'
  | 'record'
  | 'florist';

export type ShopArchetype = ArchetypeId;

export type StreetId = 'main' | 'alley';

export type Locale = 'zh-TW' | 'ja' | 'en';

export type ShopLevel = 1 | 2 | 3 | 4;

export type PublicPropId = 'lamp' | 'bench' | 'cat' | 'vending';

export type AppMode = 'app' | 'demo' | 'visit';

export type ThemeId = 'taipei-daily' | 'sakura-breeze' | 'autumn-sun' | 'snowy-night';

export type PostcardEdition = 'classic' | 'seasonal';

export type WeatherOverride = 'auto' | 'clear' | 'drizzle';

export type ScheduleType = 'daily' | 'weekly_n' | 'weekdays';

export type ShopDailyStatus = 'open' | 'today_rest' | 'scheduled_rest';

export type SlotStatus = 'occupied' | 'vacant' | 'for_rent_locked';

export type PaletteVariantId = 'classic' | 'cream' | 'brick' | 'sage' | 'amber' | 'slate';

export type TimePeriodBucket = 'morning' | 'afternoon' | 'evening' | 'late_night';

export type PostcardAspect = '9:16' | '4:5';

export type EntitlementFeature =
  | 'extra_slots_4_to_6'
  | 'season_themes'
  | 'manual_weather'
  | 'watermark_free_postcard'
  | 'compare_polaroid'
  | 'second_street';

export type ScheduleRule =
  | { type: 'daily' }
  | { type: 'weekly_n'; target: number }
  | { type: 'weekdays'; days: number[] };

export interface HabitShop {
  id: string;
  /** 所屬街道：'main' 主街 / 'alley' 延伸巷弄 */
  streetId: StreetId;
  /** 單街槽位索引 0..5（每街 6 店，雙街合計最高 12 店） */
  slotIndex: number;
  archetype: ArchetypeId;
  /** 完整店名（DOM 膠囊顯示；Lv.3 直式燈箱自動裁切 2–6 全形字） */
  name: string;
  /** Canvas 2D 招牌圖示代碼（預設同 archetype） */
  iconKey: string;
  /** 低飽和色票變體 */
  paletteVariant: PaletteVariantId;
  schedule: ScheduleRule;
  /** 累計點燈次數（只增不減，永不降級） */
  totalLights: number;
  /** 0–2 → 1 | 3–9 → 2 | 10–27 → 3 | 28+ → 4 */
  level: ShopLevel;
  /** 最近一次點燈日期（YYYY-MM-DD） */
  lastLitDate: string | null;
  createdAt: number;
  updatedAt: number;
  /** Soft delete 時間戳 */
  deletedAt: number | null;
}

export interface CheckinRecord {
  id: string;
  shopId: string;
  /** YYYY-MM-DD */
  date: string;
  /** 點燈當下小時（0..23.99），供巷口人格與時段習慣統計 */
  hourOfDay: number;
  leveledUpTo?: ShopLevel | null;
  isWelcomeBack?: boolean;
  createdAt: number;
}

export interface MemoNote {
  id: string;
  /** null ＝ 街角公佈欄；有值 ＝ 該店小黑板營業日誌 */
  shopId: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** 純文字短文，嚴格上限 140 字（絕無待辦勾選） */
  content: string;
  /** 橘貓雨夜回音點擊「拍拍當時的自己」後之時間戳（14 天冷卻期） */
  lastEchoedAt: number | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SlotConfig {
  index: number;
  status: SlotStatus;
  shopId: string | null;
}

export interface EntitlementState {
  tier: 'free' | 'pro';
  /** Phase 1 全功能免費驗證旗標（Phase 2 改由原生 IAP 接管） */
  phase1FreeAll: boolean;
  maxFreeSlots: number;
  maxProSlots: number;
  canAccess: (feature: EntitlementFeature) => boolean;
}

export interface PersonaResult {
  id: string;
  /** 巷口人格稱號，例如「深夜貓派巷主」「晨光手沖里長」 */
  title: string;
  /** 圓形朱紅印章精簡文字（4–6 字） */
  stampLabel: string;
  /** 溫暖無焦慮短評 */
  tagline: string;
  dominantArchetype: ArchetypeId | 'balanced';
  timePeriod: TimePeriodBucket;
  accentColor: string;
}

export interface MemoryEcho {
  note: MemoNote;
  shopName: string | null;
  shopArchetype: ArchetypeId | null;
  daysAgo: number;
  /** 例如「14 天前的週二深夜」 */
  whenLabel: string;
}

export interface NeighborVisitEvent {
  fromShopId: string;
  toShopId: string;
  fromShopName: string;
  toShopName: string;
  message: string;
  triggeredAt: string;
}

export interface StreetState {
  schemaVersion: number;
  streetName: string;
  activeStreetId: StreetId;
  activeStreetIndex: 0 | 1;
  themeId: ThemeId;
  weatherOverride: WeatherOverride;
  shops: HabitShop[];
  checkins: CheckinRecord[];
  memos: MemoNote[];
  /** 全街累計總點燈數（驅動 5/15/35/70 公共小物解鎖，只增不減） */
  totalStreetLights: number;
  unlockedProps: PublicPropId[];
  /** 雨夜回音每日最多 1 次之觸發日期（YYYY-MM-DD） */
  lastEchoDate: string | null;
  /** 鄰居串門子彩蛋每日最多 1 次之觸發日期（YYYY-MM-DD） */
  lastNeighborVisitDate?: string | null;
  /** Phase 2「60 秒季節情緒試穿」14 天冷卻預埋 */
  lastSeasonPreviewAt: number | null;
  createdAt: number;
  updatedAt: number;
}

/** 給 3D 引擎 syncStreet() 使用的單一槽位快照 */
export interface EngineSlotState {
  slotIndex: number;
  status: SlotStatus;
  shop: {
    id: string;
    archetype: ArchetypeId;
    level: ShopLevel;
    name: string;
    /** 已裁切適合台式直式燈箱的 2–6 全形字短名 */
    signboardText: string;
    iconKey: string;
    paletteVariant: PaletteVariantId;
    isOpen: boolean;
    dailyStatus: ShopDailyStatus;
    hasTodayMemo: boolean;
    totalLights: number;
  } | null;
}

/** 給 3D 引擎 syncStreet() 使用的完整街道快照 */
export interface EngineStreetSnapshot {
  streetName: string;
  streetId: StreetId;
  mode: AppMode;
  locale: Locale;
  themeId: ThemeId;
  slots: EngineSlotState[];
  unlockedProps: PublicPropId[];
  /** 今日所有排程店鋪是否全部點燈（僅為 true 時點亮跨巷暖串燈，否則絕不顯示暗線） */
  allScheduledOpenToday: boolean;
  /** 街角公佈欄活躍便條數量（>0 時於公佈欄貼出迷你黃便條） */
  bulletinMemoCount: number;
  /** 橘貓／郵筒是否應顯示微微發亮的雨夜回音信封角標 */
  hasActiveEcho: boolean;
}

export interface LightShopResult {
  shop: HabitShop;
  alreadyLitToday: boolean;
  previousLevel: ShopLevel;
  newLevel: ShopLevel;
  leveledUp: boolean;
  isWelcomeBack: boolean;
  daysSinceLastLit: number | null;
  newlyUnlockedProps: PublicPropId[];
  allScheduledOpenToday: boolean;
  checkin: CheckinRecord | null;
  neighborVisit: NeighborVisitEvent | null;
}

export interface CreateShopInput {
  archetype: ArchetypeId;
  name: string;
  streetId?: StreetId;
  slotIndex?: number;
  paletteVariant?: PaletteVariantId;
  iconKey?: string;
  schedule?: ScheduleRule;
}

export interface UpdateShopInput {
  name?: string;
  archetype?: ArchetypeId;
  paletteVariant?: PaletteVariantId;
  iconKey?: string;
  schedule?: ScheduleRule;
}

export interface AddMemoInput {
  shopId: string | null;
  content: string;
  date?: string;
}

export interface MemoFilterOptions {
  /** undefined = 全部；null = 僅街角公佈欄；string = 特定店鋪 */
  shopId?: string | null;
  query?: string;
}

export interface ArchetypeMeta {
  id: ArchetypeId;
  emoji: string;
  label: string;
  defaultShopName: string;
  recommendedHabits: string[];
  tierNames: Record<ShopLevel, string>;
  defaultPalette: {
    wall: string;
    roof: string;
    awningA: string;
    awningB: string;
    accent: string;
  };
}

export interface PublicPropMeta {
  id: PublicPropId;
  threshold: number;
  label: string;
  emoji: string;
  description: string;
}

export interface BackupPayload {
  app: 'alleyday';
  schemaVersion: number;
  exportedAt: number;
  state: StreetState;
}

export type CompactShareArchetypeCode = 'c' | 'd' | 'b' | 'p' | 'r' | 'f';

export type CompactSharePaletteCode = '0' | '1' | '2' | '3' | '4' | '5';

export interface CompactShareShop {
  /** c=coffee, d=diner, b=bookstore, p=botanical, r=record, f=florist */
  a: CompactShareArchetypeCode;
  l: ShopLevel;
  n: string;
  p?: CompactSharePaletteCode;
  i?: number;
  o?: 0 | 1;
}

export interface CompactSharePayload {
  v: 1;
  s: string;
  t: number;
  w?: 0 | 1;
  k?: number;
  /** 僅含 1–6 店結構，嚴禁包含任何 MemoNote */
  h: CompactShareShop[];
}

export interface DecodedShareResult {
  ok: boolean;
  /** 若連結遭截斷或損毀，無縫降級為 demo 試玩街 */
  fallbackToDemo: boolean;
  state: StreetState;
  timeOfDay: number;
  isRaining: boolean;
  sourceHash?: string;
}

export interface PostcardRenderOptions {
  sceneDataUrl: string;
  aspect: PostcardAspect;
  streetName: string;
  dateLabel: string;
  weatherLabel: string;
  litCount: number;
  scheduledCount: number;
  locale?: Locale;
  isNight?: boolean;
  showBrandStamp?: boolean;
  edition?: PostcardEdition;
  themeId?: ThemeId;
}

export interface ReceiptRenderOptions {
  sceneDataUrl: string;
  streetName: string;
  dateLabel: string;
  totalStreetLights: number;
  activeDaysCount: number;
  topShopName: string;
  topShopEmoji: string;
  topShopLights: number;
  usualTimeLabel: string;
  persona: PersonaResult;
  locale?: Locale;
  /** 隱私硬規則：預設 false（隱藏摘錄），僅當用戶明確開啟時才印出 */
  includeQuote?: boolean;
  quoteText?: string | null;
  quoteShopName?: string | null;
  isNight?: boolean;
  edition?: PostcardEdition;
  themeId?: ThemeId;
}

/** 儲存抽象層（Phase 1: IndexedDB + localStorage 降級；試玩/訪客: Memory；Phase 2: SQLite） */
export interface StorageAdapter {
  readonly kind: 'indexeddb' | 'localstorage' | 'memory';
  load(): Promise<StreetState | null>;
  save(state: StreetState): Promise<void>;
  clear(): Promise<void>;
}

/** useStreetStore() 公開回傳契約 */
export interface StreetStoreApi {
  /** 是否已完成初始載入（DOM-first 200ms 殼層可即刻讀取） */
  hydrated: boolean;
  mode: AppMode;
  /** 當前顯示語系（繁體中文 zh-TW / 日本語 ja / English en） */
  locale: Locale;
  /** 切換語系並持久化（若於 ?demo=1 自動切換對應語系示範街景） */
  setLocale: (locale: Locale) => void;
  /** 是否為損毀 #v= 自動降級回試玩街 */
  shareFallbackTriggered: boolean;
  /** 訪客或試玩帶入的初始天光與微雨建議值（app 模式為 null） */
  initialSceneHint: { timeOfDay: number; isRaining: boolean } | null;

  state: StreetState;
  /** 當前顯示街道（'main' 主街 / 'alley' 延伸巷弄） */
  activeStreetId: StreetId;
  /** 當前街道之活躍店鋪（依 slotIndex 排序，最多 6 店） */
  activeShops: HabitShop[];
  /** 雙街所有未軟刪除之活躍店鋪（最多 12 店） */
  allActiveShops: HabitShop[];
  /** 各街道活躍店鋪數 */
  streetShopCounts: Record<StreetId, number>;
  /** 僅含未軟刪除之活躍便條（依 createdAt 新到舊排序） */
  activeMemos: MemoNote[];
  /** 給 3D 引擎 syncStreet() 直接餵入的衍生快照 */
  engineSnapshot: EngineStreetSnapshot;
  /** 今日排程總數與已點燈數（供頂部 HUD 如 2/3） */
  todayProgress: {
    litCount: number;
    scheduledCount: number;
    allScheduledOpenToday: boolean;
  };
  /** 巷口人格（供營業收據紅印章） */
  persona: PersonaResult;
  /** 目前可顯示於橘貓／郵筒的雨夜舊便條回音（無條件符合則 null） */
  activeEcho: MemoryEcho | null;
  /** 判斷特定店鋪今日狀態 */
  getShopDailyStatus: (shop: HabitShop) => ShopDailyStatus;
  /** 查詢店鋪本週點燈次數 */
  getShopWeeklyCount: (shopId: string) => number;
  /** 取得下一階升級進度 */
  getShopLevelProgress: (shop: HabitShop) => {
    level: ShopLevel;
    current: number;
    nextThreshold: number | null;
    remaining: number;
    ratio: number;
  };
  /** 篩選與搜尋小街日誌本 */
  filterMemos: (options?: MemoFilterOptions) => MemoNote[];

  // ── 街道與店鋪操作 ──
  setStreetName: (name: string) => void;
  switchStreet: (streetId: StreetId) => void;
  setThemeId: (themeId: ThemeId) => void;
  createShop: (input: CreateShopInput) => HabitShop | null;
  /** createShop 別名，保留相容與簡明呼叫 */
  addShop: (input: CreateShopInput) => HabitShop | null;
  updateShop: (shopId: string, patch: UpdateShopInput) => HabitShop | null;
  deleteShop: (shopId: string) => boolean;
  lightShop: (shopId: string, now?: Date) => LightShopResult | null;
  unlightShopToday: (shopId: string) => boolean;

  // ── 生活小紙條與雨夜回音 ──
  addMemo: (input: AddMemoInput) => MemoNote | null;
  deleteMemo: (memoId: string) => boolean;
  /** 重新評估橘貓雨夜回音（於微雨、21:00 後或剛升等時由 UI/引擎呼叫） */
  evaluateMemoryEcho: (context: { isRaining: boolean; timeOfDay: number; justLeveledUp?: boolean }) => MemoryEcho | null;
  /** 點擊「拍拍當時的自己 ♥」，標記今日已觸發＋該便條 14 天冷卻 */
  acknowledgeEcho: (memoId: string) => boolean;

  // ── 分享、備份與模式切換 ──
  buildShareUrl: (options?: { timeOfDay?: number; isRaining?: boolean }) => string;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  /** 從試玩（?demo=1）或訪客（#v=...）一鍵切換為正式模式開始蓋自己的小街 */
  startOwnStreet: (options?: { cloneCurrentShops?: boolean }) => Promise<void>;
  /** 一鍵進入 ?demo=1 預覽模式（不污染本機資料） */
  enterDemoPreview: () => void;
  /** 儲存錯誤訊息（若有） */
  storageError: string | null;
}

export const SCHEMA_VERSION = 1;
export const MAX_STREET_SLOTS = 6;
export const MAX_TOTAL_SLOTS = 12;
export const MAX_MEMO_LENGTH = 140;
export const MAX_SHOP_NAME_LENGTH = 18;
export const MAX_STREET_NAME_LENGTH = 16;
export const ECHO_MIN_AGE_DAYS = 7;
export const ECHO_COOLDOWN_DAYS = 14;
export const WELCOME_BACK_GAP_DAYS = 3;

export const LEVEL_THRESHOLDS: Record<ShopLevel, number> = {
  1: 0,
  2: 3,
  3: 10,
  4: 28,
};

export const PUBLIC_PROP_CATALOG: PublicPropMeta[] = [
  {
    id: 'lamp',
    threshold: 5,
    label: '復古街角路燈',
    emoji: '🏮',
    description: '全街累計 5 次點燈解鎖，入夜自動亮起暖黃光暈',
  },
  {
    id: 'bench',
    threshold: 15,
    label: '街角木質長椅',
    emoji: '🪑',
    description: '全街累計 15 次點燈解鎖，給路人與自己歇腳的地方',
  },
  {
    id: 'cat',
    threshold: 35,
    label: '避雨打盹橘貓',
    emoji: '🐈',
    description: '全街累計 35 次點燈解鎖，雨夜會跑進暖光毯並叼回舊紙條',
  },
  {
    id: 'vending',
    threshold: 70,
    label: '台式復古販賣機',
    emoji: '🥤',
    description: '全街累計 70 次點燈解鎖，深夜街角永遠亮著暖光櫥窗',
  },
];

export const ARCHETYPE_CATALOG: Record<ArchetypeId, ArchetypeMeta> = {
  coffee: {
    id: 'coffee',
    emoji: '☕',
    label: '街角咖啡飲品屋',
    defaultShopName: '早安手沖攤',
    recommendedHabits: ['喝水', '早起', '戒手搖', '冥想', '維他命'],
    tierNames: {
      1: '街邊手沖攤車',
      2: '騎樓外帶吧',
      3: '二樓木窗咖啡館',
      4: '轉角斜頂咖啡地標',
    },
    defaultPalette: {
      wall: '#EFE8DC',
      roof: '#8D7B68',
      awningA: '#6D8B74',
      awningB: '#F5EFE6',
      accent: '#B88A60',
    },
  },
  diner: {
    id: 'diner',
    emoji: '🍜',
    label: '暖心深夜食堂',
    defaultShopName: '深夜麵攤',
    recommendedHabits: ['自煮', '健康飲食', '記帳', '居家整理', '早點睡'],
    tierNames: {
      1: '紅白暖簾麵攤車',
      2: '騎樓暖心小吃館',
      3: '二樓老宅食堂',
      4: '紅燈籠街角名店',
    },
    defaultPalette: {
      wall: '#C46D5E',
      roof: '#7A8B95',
      awningA: '#D95B43',
      awningB: '#F4EFE6',
      accent: '#E8D7BE',
    },
  },
  bookstore: {
    id: 'bookstore',
    emoji: '📚',
    label: '獨立小書店',
    defaultShopName: '巷尾小書店',
    recommendedHabits: ['閱讀', '寫作', '語言學習', '專注 25 分', '寫日記'],
    tierNames: {
      1: '階梯書報推車',
      2: '騎樓暖光櫥窗書店',
      3: '二樓陽台閱讀室',
      4: '斜頂閣樓獨立書店',
    },
    defaultPalette: {
      wall: '#DFC9A8',
      roof: '#5B6C7D',
      awningA: '#4E6B82',
      awningB: '#F4EFE6',
      accent: '#A9714B',
    },
  },
  botanical: {
    id: 'botanical',
    emoji: '🪴',
    label: '單車植栽生活館',
    defaultShopName: '光合植栽舖',
    recommendedHabits: ['散步', '運動', '伸展', '整理房間', '日常保養'],
    tierNames: {
      1: '單車花草推車',
      2: '騎樓單車盆栽舖',
      3: '二樓玻璃溫室陽台',
      4: '轉角玻璃花屋地標',
    },
    defaultPalette: {
      wall: '#E8E3D5',
      roof: '#6E8473',
      awningA: '#7A9A7E',
      awningB: '#F5EFE6',
      accent: '#C48B5C',
    },
  },
  record: {
    id: 'record',
    emoji: '💿',
    label: '深夜唱片行',
    defaultShopName: '黑膠唱片行',
    recommendedHabits: ['聽音樂', '練樂器', '放空', '寫歌', '伸展'],
    tierNames: {
      1: '街角黑膠推車',
      2: '騎樓復古唱片舖',
      3: '二樓爵士黑膠屋',
      4: '屋頂唱盤音樂地標',
    },
    defaultPalette: {
      wall: '#E3D5C3',
      roof: '#4A4E59',
      awningA: '#A85844',
      awningB: '#F3EAD8',
      accent: '#D29A4E',
    },
  },
  florist: {
    id: 'florist',
    emoji: '💐',
    label: '花香手作屋',
    defaultShopName: '花香手作屋',
    recommendedHabits: ['插花', '手作', '畫畫', '整理桌面', '芳香放鬆'],
    tierNames: {
      1: '木箱鮮花推車',
      2: '玻璃雨棚花藝舖',
      3: '二樓垂吊花香工坊',
      4: '屋頂玻璃花房地標',
    },
    defaultPalette: {
      wall: '#F2E8DE',
      roof: '#8A7E78',
      awningA: '#C98A8B',
      awningB: '#F7F1E8',
      accent: '#7D9B7E',
    },
  },
};

export const PALETTE_VARIANTS: Record<
  PaletteVariantId,
  { id: PaletteVariantId; label: string; swatch: string; wallTint: string; awningTint: string }
> = {
  classic: { id: 'classic', label: '原味暖街', swatch: '#E8D7BE', wallTint: '#EFE8DC', awningTint: '#6D8B74' },
  cream: { id: 'cream', label: '奶油杏仁', swatch: '#F0E4CE', wallTint: '#F2E7D3', awningTint: '#C28B6B' },
  brick: { id: 'brick', label: '老磚赤陶', swatch: '#C46D5E', wallTint: '#CC7868', awningTint: '#D95B43' },
  sage: { id: 'sage', label: '莫蘭迪綠', swatch: '#7A9A7E', wallTint: '#D9E2D4', awningTint: '#63806A' },
  amber: { id: 'amber', label: '蜂蜜暖木', swatch: '#D6A367', wallTint: '#EAD6B3', awningTint: '#B97A45' },
  slate: { id: 'slate', label: '雨夜灰藍', swatch: '#6F8294', wallTint: '#D8DFE4', awningTint: '#556B7F' },
};
