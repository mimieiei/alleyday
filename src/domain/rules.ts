import {
  formatLocalizedEchoWhen,
  getDefaultStreetName,
  getLocalizedArchetypeText,
  t,
} from './i18n';
import {
  ECHO_COOLDOWN_DAYS,
  ECHO_MIN_AGE_DAYS,
  LEVEL_THRESHOLDS,
  MAX_MEMO_LENGTH,
  MAX_SHOP_NAME_LENGTH,
  MAX_STREET_NAME_LENGTH,
  MAX_STREET_SLOTS,
  PUBLIC_PROP_CATALOG,
  SCHEMA_VERSION,
  WELCOME_BACK_GAP_DAYS,
  type AppMode,
  type ArchetypeId,
  type CheckinRecord,
  type EngineSlotState,
  type EngineStreetSnapshot,
  type EntitlementFeature,
  type EntitlementState,
  type HabitShop,
  type Locale,
  type MemoNote,
  type MemoryEcho,
  type NeighborVisitEvent,
  type PaletteVariantId,
  type PublicPropId,
  type ScheduleRule,
  type ShopDailyStatus,
  type ShopLevel,
  type SlotConfig,
  type StreetId,
  type StreetState,
  type ThemeId,
} from './types';

export function normalizeStreetId(value: unknown): StreetId {
  return value === 'alley' ? 'alley' : 'main';
}

export function normalizeThemeId(value: unknown): ThemeId {
  switch (value) {
    case 'sakura-breeze':
    case 'sakura_breeze':
      return 'sakura-breeze';
    case 'autumn-sun':
    case 'autumn_sun':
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

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

/** 依本地時區回傳 YYYY-MM-DD（避免 UTC 跨午夜誤判） */
export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return new Date(NaN);
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day, 0, 0, 0, 0);
}

/** 計算兩個 YYYY-MM-DD 之間的天數差（to - from） */
export function diffDays(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDate(fromDateStr);
  const to = parseLocalDate(toDateStr);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  // 使用 UTC 午夜相減，避免日光節約時間誤差
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const base = parseLocalDate(dateStr);
  if (Number.isNaN(base.getTime())) return formatLocalDate();
  base.setDate(base.getDate() + deltaDays);
  return formatLocalDate(base);
}

/** 以週一為一週起點，回傳該週週一的 YYYY-MM-DD */
export function getWeekStartDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  if (Number.isNaN(d.getTime())) return formatLocalDate();
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return formatLocalDate(d);
}

/** 計算距離下一次本地午夜（+250ms 緩衝）的毫秒數，供跨日定時器刷新 todayStr */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    250
  );
  const delta = nextMidnight.getTime() - now.getTime();
  return Math.max(1000, delta);
}

export function formatRelativeEchoWhen(
  noteDate: string,
  noteCreatedAt: number,
  todayStr: string,
  locale: Locale = 'zh-TW'
): { daysAgo: number; whenLabel: string } {
  const daysAgo = Math.max(0, diffDays(noteDate, todayStr));
  const parsed = parseLocalDate(noteDate);
  const dayOfWeek = Number.isNaN(parsed.getTime()) ? 0 : parsed.getDay();
  const createdDate = new Date(noteCreatedAt);
  const hourOfDay = Number.isNaN(createdDate.getTime())
    ? 22
    : createdDate.getHours() + createdDate.getMinutes() / 60;

  return {
    daysAgo,
    whenLabel: formatLocalizedEchoWhen(daysAgo, dayOfWeek, hourOfDay, locale),
  };
}

/**
 * 純文字消毒防 XSS：
 * - 移除不可見控制字元與 BiDi 覆寫字元
 * - 剝除尖括號避免誤貼 HTML 片段
 * - 依 Unicode 字碼點裁切長度上限
 */
export function sanitizePlainText(input: string, maxLength: number): string {
  if (typeof input !== 'string') return '';
  const cleaned = input
    // 移除控制字元（保留換行供多行便條，稍後正規化）
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    // 移除 BiDi 欺騙字元與零寬字元
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    // 剝除 HTML 標籤符號
    .replace(/[<>]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const chars = Array.from(cleaned);
  if (chars.length <= maxLength) return cleaned;
  return chars.slice(0, maxLength).join('').trim();
}

export function sanitizeShopName(input: string, fallback = '街角小店'): string {
  const singleLine = sanitizePlainText(input.replace(/\s+/g, ' '), MAX_SHOP_NAME_LENGTH);
  return singleLine.length > 0 ? singleLine : fallback;
}

export function sanitizeStreetName(input: string, fallback = '我的小街'): string {
  const singleLine = sanitizePlainText(input.replace(/\s+/g, ' '), MAX_STREET_NAME_LENGTH);
  return singleLine.length > 0 ? singleLine : fallback;
}

export function sanitizeMemoContent(input: string): string {
  return sanitizePlainText(input, MAX_MEMO_LENGTH);
}

/**
 * 台式／日式直式燈箱防破版裁切：
 * - CJK / 日文假名嚴格鎖定 2–6 個全形等值字元
 * - 英文短詞以 0.5 寬計算，最多保留約 12 字元且優先於空白處斷詞
 */
export function formatSignboardText(name: string, maxFullWidthUnits = 6): string {
  const clean = sanitizeShopName(name, '小店');
  const isPureAscii = /^[\x20-\x7e]+$/.test(clean);
  if (isPureAscii) {
    const maxAscii = Math.max(6, Math.round(maxFullWidthUnits * 2));
    if (clean.length <= maxAscii) return clean;
    const words = clean.split(' ').filter(Boolean);
    if (words.length > 1 && words[0].length <= maxAscii) {
      let acc = words[0];
      for (let i = 1; i < words.length; i += 1) {
        if (acc.length + 1 + words[i].length <= maxAscii) {
          acc += ` ${words[i]}`;
        } else {
          break;
        }
      }
      return acc;
    }
    return clean.slice(0, maxAscii).trim();
  }

  let units = 0;
  let result = '';
  for (const ch of Array.from(clean)) {
    const code = ch.codePointAt(0) ?? 0;
    const isHalfWidth = code >= 0x20 && code <= 0x7e;
    const cost = isHalfWidth ? 0.5 : 1;
    if (units + cost > maxFullWidthUnits) break;
    result += ch;
    units += cost;
  }
  return result.trim().length > 0 ? result.trim() : '小店';
}

/**
 * 統一累計點燈升級曲線（只升不降）：
 * 0–2 → Lv.1 | 3–9 → Lv.2 | 10–27 → Lv.3 | 28+ → Lv.4
 */
export function computeShopLevel(totalLights: number, existingLevel: ShopLevel = 1): ShopLevel {
  const count = Math.max(0, Math.floor(totalLights));
  let computed: ShopLevel = 1;
  if (count >= LEVEL_THRESHOLDS[4]) {
    computed = 4;
  } else if (count >= LEVEL_THRESHOLDS[3]) {
    computed = 3;
  } else if (count >= LEVEL_THRESHOLDS[2]) {
    computed = 2;
  }
  return computed > existingLevel ? computed : existingLevel;
}

export function getShopLevelProgress(totalLights: number, existingLevel?: ShopLevel): {
  level: ShopLevel;
  current: number;
  nextThreshold: number | null;
  remaining: number;
  ratio: number;
} {
  const current = Math.max(0, Math.floor(totalLights));
  const level = computeShopLevel(current, existingLevel ?? 1);
  if (level >= 4) {
    return {
      level: 4,
      current,
      nextThreshold: null,
      remaining: 0,
      ratio: 1,
    };
  }
  const nextLevel: ShopLevel = level === 1 ? 2 : level === 2 ? 3 : 4;
  const baseThreshold = LEVEL_THRESHOLDS[level];
  const nextThreshold = LEVEL_THRESHOLDS[nextLevel];
  const span = Math.max(1, nextThreshold - baseThreshold);
  const progressed = Math.max(0, current - baseThreshold);
  return {
    level,
    current,
    nextThreshold,
    remaining: Math.max(0, nextThreshold - current),
    ratio: Math.min(1, progressed / span),
  };
}

/**
 * 全街累計點燈公共小物解鎖（只解鎖不收回）：
 * 5 → lamp | 15 → bench | 35 → cat | 70 → vending
 */
export function computeUnlockedProps(
  totalStreetLights: number,
  alreadyUnlocked: PublicPropId[] = []
): PublicPropId[] {
  const unlocked = new Set<PublicPropId>(alreadyUnlocked);
  for (const prop of PUBLIC_PROP_CATALOG) {
    if (totalStreetLights >= prop.threshold) {
      unlocked.add(prop.id);
    }
  }
  return PUBLIC_PROP_CATALOG.map((p) => p.id).filter((id) => unlocked.has(id));
}

export function normalizeScheduleRule(rule?: ScheduleRule): ScheduleRule {
  if (!rule) return { type: 'daily' };
  switch (rule.type) {
    case 'weekly_n': {
      const target = Math.min(7, Math.max(1, Math.round(rule.target)));
      return { type: 'weekly_n', target };
    }
    case 'weekdays': {
      const validDays = Array.from(
        new Set(rule.days.map((d) => Math.floor(d)).filter((d) => d >= 0 && d <= 6))
      ).sort((a, b) => a - b);
      return {
        type: 'weekdays',
        days: validDays.length > 0 ? validDays : [1, 2, 3, 4, 5],
      };
    }
    case 'daily':
      return { type: 'daily' };
  }
}

/** 計算指定店鋪於該週（週一至週日）已點燈的獨特天數 */
export function getWeeklyCheckinCount(
  shopId: string,
  checkins: CheckinRecord[],
  todayStr: string
): number {
  const weekStart = getWeekStartDate(todayStr);
  const weekEnd = shiftLocalDate(weekStart, 6);
  const uniqueDates = new Set<string>();
  for (const rec of checkins) {
    if (rec.shopId === shopId && rec.date >= weekStart && rec.date <= weekEnd) {
      uniqueDates.add(rec.date);
    }
  }
  return uniqueDates.size;
}

/** 判斷店鋪於指定日期是否為應營業排程日 */
export function isShopScheduledForDate(
  shop: HabitShop,
  checkins: CheckinRecord[],
  dateStr: string
): boolean {
  const rule = normalizeScheduleRule(shop.schedule);
  switch (rule.type) {
    case 'daily':
      return true;
    case 'weekdays': {
      const parsed = parseLocalDate(dateStr);
      if (Number.isNaN(parsed.getTime())) return true;
      return rule.days.includes(parsed.getDay());
    }
    case 'weekly_n': {
      // weekly_n：若今天已點燈算今日營業；否則若本週已達目標次數則今日為例行公休
      if (shop.lastLitDate === dateStr) return true;
      const weeklyCount = getWeeklyCheckinCount(shop.id, checkins, dateStr);
      return weeklyCount < rule.target;
    }
  }
}

/** 判定單店今日狀態：open / today_rest / scheduled_rest */
export function getShopDailyStatus(
  shop: HabitShop,
  checkins: CheckinRecord[],
  todayStr: string
): ShopDailyStatus {
  if (shop.lastLitDate === todayStr) {
    return 'open';
  }
  return isShopScheduledForDate(shop, checkins, todayStr) ? 'today_rest' : 'scheduled_rest';
}

/**
 * 計算今日全街亮燈進度與跨巷暖串燈觸發旗標：
 * - scheduledCount：今日應營業（含已提前點燈之例行公休日店鋪）
 * - allScheduledOpenToday：至少 1 店點亮，且所有今日排程店鋪全數點亮（未達標絕不顯暗線）
 */
export function computeTodayProgress(
  activeShops: HabitShop[],
  checkins: CheckinRecord[],
  todayStr: string
): {
  litCount: number;
  scheduledCount: number;
  allScheduledOpenToday: boolean;
} {
  let litCount = 0;
  let scheduledCount = 0;
  let hasUnlitScheduled = false;

  for (const shop of activeShops) {
    const status = getShopDailyStatus(shop, checkins, todayStr);
    if (status === 'open') {
      litCount += 1;
      scheduledCount += 1;
    } else if (status === 'today_rest') {
      scheduledCount += 1;
      hasUnlitScheduled = true;
    }
  }

  return {
    litCount,
    scheduledCount,
    allScheduledOpenToday: litCount > 0 && !hasUnlitScheduled,
  };
}

/** 中斷 >3 天（即間隔 >= 4 天）再次點燈觸發「重新開張！老顧客歡迎回來」 */
export function checkWelcomeBackReturn(
  lastLitDate: string | null,
  todayStr: string
): { isWelcomeBack: boolean; daysSinceLastLit: number | null } {
  if (!lastLitDate) {
    return { isWelcomeBack: false, daysSinceLastLit: null };
  }
  const gap = diffDays(lastLitDate, todayStr);
  return {
    isWelcomeBack: gap > WELCOME_BACK_GAP_DAYS,
    daysSinceLastLit: gap >= 0 ? gap : null,
  };
}

/**
 * 橘貓雨夜舊便條回音（Memory Echoes）遴選規則：
 * 1. 僅撈取 >= 7 天前、未刪除且有內容的 MemoNote
 * 2. 每日最多觸發 1 次（state.lastEchoDate === todayStr 即不再觸發）
 * 3. 單條便條點擊「拍拍當時的自己 ♥」後進入 14 天冷卻期（lastEchoedAt）
 * 4. 觸發條件：微雨天 OR 深夜 21:00 後（含凌晨 04:00 前）OR 剛完成升等
 */
export function findMemoryEcho(
  state: StreetState,
  context: { isRaining: boolean; timeOfDay: number; justLeveledUp?: boolean },
  now: Date = new Date(),
  locale: Locale = 'zh-TW'
): MemoryEcho | null {
  const todayStr = formatLocalDate(now);
  // 每日最多觸發 1 次
  if (state.lastEchoDate === todayStr) {
    return null;
  }

  const normalizedHour = ((context.timeOfDay % 24) + 24) % 24;
  const isLateNight = normalizedHour >= 21 || normalizedHour < 4;
  const triggered = Boolean(context.isRaining || isLateNight || context.justLeveledUp);
  if (!triggered) {
    return null;
  }

  const nowMs = now.getTime();
  const cooldownMs = ECHO_COOLDOWN_DAYS * MS_PER_DAY;
  const shopMap = new Map<string, HabitShop>();
  for (const shop of state.shops) {
    if (!shop.deletedAt) {
      shopMap.set(shop.id, shop);
    }
  }

  const candidates = state.memos.filter((note) => {
    if (note.deletedAt !== null) return false;
    if (!note.content.trim()) return false;
    const ageDays = diffDays(note.date, todayStr);
    if (ageDays < ECHO_MIN_AGE_DAYS) return false;
    if (note.lastEchoedAt !== null && nowMs - note.lastEchoedAt < cooldownMs) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) {
    return null;
  }

  // 優先挑選尚未被回音過（或最久沒被回音）的溫馨舊便條，同條件下取最近寫下但 >= 7 天者
  candidates.sort((a, b) => {
    const aEcho = a.lastEchoedAt ?? 0;
    const bEcho = b.lastEchoedAt ?? 0;
    if (aEcho !== bEcho) return aEcho - bEcho;
    return b.createdAt - a.createdAt;
  });

  const chosen = candidates[0];
  const linkedShop = chosen.shopId ? shopMap.get(chosen.shopId) ?? null : null;
  const { daysAgo, whenLabel } = formatRelativeEchoWhen(chosen.date, chosen.createdAt, todayStr, locale);

  return {
    note: chosen,
    shopName: linkedShop ? linkedShop.name : null,
    shopArchetype: linkedShop ? linkedShop.archetype : null,
    daysAgo,
    whenLabel,
  };
}

/** 統一權限層（Phase 1 全面免費放行；Phase 2 改接原生 IAP） */
export function createEntitlementState(options?: {
  tier?: 'free' | 'pro';
  phase1FreeAll?: boolean;
}): EntitlementState {
  const tier = options?.tier ?? 'free';
  const phase1FreeAll = options?.phase1FreeAll ?? true;
  return {
    tier,
    phase1FreeAll,
    maxFreeSlots: 3,
    maxProSlots: MAX_STREET_SLOTS,
    canAccess: (_feature: EntitlementFeature): boolean => {
      if (phase1FreeAll) return true;
      return tier === 'pro';
    },
  };
}

/** 產生單街 6 槽位配置（0..5），預埋 3+3 招租空地結構 */
export function buildSlotConfigs(
  activeShops: HabitShop[],
  entitlement: EntitlementState
): SlotConfig[] {
  const bySlot = new Map<number, HabitShop>();
  for (const shop of activeShops) {
    if (shop.slotIndex >= 0 && shop.slotIndex < MAX_STREET_SLOTS && !bySlot.has(shop.slotIndex)) {
      bySlot.set(shop.slotIndex, shop);
    }
  }

  const canUseExtraSlots = entitlement.canAccess('extra_slots_4_to_6');
  const slots: SlotConfig[] = [];
  for (let index = 0; index < MAX_STREET_SLOTS; index += 1) {
    const shop = bySlot.get(index) ?? null;
    if (shop) {
      slots.push({ index, status: 'occupied', shopId: shop.id });
    } else if (!canUseExtraSlots && index >= entitlement.maxFreeSlots) {
      slots.push({ index, status: 'for_rent_locked', shopId: null });
    } else {
      slots.push({ index, status: 'vacant', shopId: null });
    }
  }
  return slots;
}

/** 找出下一個可用空槽位（0..5） */
export function findNextAvailableSlotIndex(
  activeShops: HabitShop[],
  entitlement: EntitlementState
): number | null {
  const slots = buildSlotConfigs(activeShops, entitlement);
  const vacant = slots.find((s) => s.status === 'vacant');
  return vacant ? vacant.index : null;
}

const NEIGHBOR_VISIT_TEMPLATES: Record<Locale, readonly string[]> = {
  'zh-TW': [
    '《{from}》探頭打招呼：「《{to}》也點燈了呢，今晚一起慢慢營業吧！」',
    '《{from}》順手遞來一杯熱茶，替剛開張的《{to}》加油。',
    '街角飄來陣陣香氣，《{from}》笑著朝《{to}》揮了揮手。',
    '《{from}》在騎樓下留了張小紙條：「看見《{to}》亮燈，整條街都暖起來了！」',
  ],
  ja: [
    '《{from}》がひょっこり顔を出しました：「《{to}》も灯りが点いたね、今夜もゆっくりいこう！」',
    '《{from}》からあたたかいお茶の差し入れ。オープンした《{to}》へ小さなエール。',
    '路地裏にやさしい香りが広がり、《{from}》が《{to}》へ笑顔で手を振りました。',
    '《{from}》からの小さなメモ：「《{to}》の明かりを見ると、通り全体がほっとするよ！」',
  ],
  en: [
    '"{from}" waves across the lane: "Glad to see {to} glowing tonight!"',
    '"{from}" drops off a warm cup of tea to cheer on "{to}" for opening up.',
    'A cozy breeze drifts by as "{from}" gives "{to}" a friendly nod across the street.',
    '"{from}" left a tiny note: "The whole alley feels warmer whenever {to} lights up."',
  ],
};

function hashStringDeterministic(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * 鄰居串門子彩蛋（純規則）：
 * - 每日最多觸發 1 次（lastVisitDate === todayStr 時回傳 null）
 * - 同街道需有 >= 2 家未刪除店鋪（至少 1 位鄰居）
 * - 依日期與店鋪 ID 穩定挑選鄰居與溫暖 1 行微對話（繁中／日文／英文）
 */
export function evaluateNeighborVisit(
  shops: HabitShop[],
  checkedInShopId: string,
  todayStr: string,
  lastVisitDate: string | null | undefined,
  locale: Locale = 'zh-TW'
): NeighborVisitEvent | null {
  if (lastVisitDate && lastVisitDate === todayStr) {
    return null;
  }

  const active = shops.filter((s) => s.deletedAt === null);
  const targetShop = active.find((s) => s.id === checkedInShopId);
  if (!targetShop) {
    return null;
  }

  const targetStreet: StreetId = normalizeStreetId(targetShop.streetId);
  const neighbors = active.filter(
    (s) => s.id !== checkedInShopId && normalizeStreetId(s.streetId) === targetStreet
  );
  if (neighbors.length === 0) {
    return null;
  }

  // 優先挑選今日也已營業的鄰居，增加整條街互相陪伴的活絡感
  const openNeighbors = neighbors.filter((s) => s.lastLitDate === todayStr);
  const pool = openNeighbors.length > 0 ? openNeighbors : neighbors;
  const seed = hashStringDeterministic(`${todayStr}:${checkedInShopId}:${pool.length}`);
  const fromShop = pool[seed % pool.length];

  const templates = NEIGHBOR_VISIT_TEMPLATES[locale] ?? NEIGHBOR_VISIT_TEMPLATES['zh-TW'];
  const template = templates[(seed >>> 4) % templates.length];
  const message = template
    .replaceAll('{from}', fromShop.name)
    .replaceAll('{to}', targetShop.name);

  return {
    fromShopId: fromShop.id,
    toShopId: targetShop.id,
    fromShopName: fromShop.name,
    toShopName: targetShop.name,
    message,
    triggeredAt: todayStr,
  };
}

/** 產生直接餵給 3D 引擎 syncStreet() 的唯讀街道快照 */
export function buildEngineStreetSnapshot(
  state: StreetState,
  mode: AppMode,
  activeEcho: MemoryEcho | null,
  entitlement: EntitlementState,
  todayStr: string = formatLocalDate(),
  locale: Locale = 'zh-TW'
): EngineStreetSnapshot {
  const streetId: StreetId = normalizeStreetId(state.activeStreetId);
  const activeShops = state.shops
    .filter((s) => s.deletedAt === null && normalizeStreetId(s.streetId) === streetId)
    .sort((a, b) => a.slotIndex - b.slotIndex);

  const shopById = new Map<string, HabitShop>();
  for (const s of activeShops) {
    shopById.set(s.id, s);
  }

  const todayMemoShopIds = new Set<string>();
  let bulletinMemoCount = 0;
  for (const memo of state.memos) {
    if (memo.deletedAt !== null) continue;
    if (memo.shopId === null) {
      bulletinMemoCount += 1;
    } else if (memo.date === todayStr) {
      todayMemoShopIds.add(memo.shopId);
    }
  }

  const slotConfigs = buildSlotConfigs(activeShops, entitlement);
  const slots: EngineSlotState[] = slotConfigs.map((slot) => {
    const shop = slot.shopId ? shopById.get(slot.shopId) ?? null : null;
    if (!shop) {
      return {
        slotIndex: slot.index,
        status: slot.status,
        shop: null,
      };
    }
    const dailyStatus = getShopDailyStatus(shop, state.checkins, todayStr);
    return {
      slotIndex: slot.index,
      status: 'occupied',
      shop: {
        id: shop.id,
        archetype: shop.archetype,
        level: computeShopLevel(shop.totalLights, shop.level),
        name: shop.name,
        signboardText: formatSignboardText(shop.name),
        iconKey: shop.iconKey || shop.archetype,
        paletteVariant: shop.paletteVariant,
        isOpen: dailyStatus === 'open',
        dailyStatus,
        hasTodayMemo: todayMemoShopIds.has(shop.id),
        totalLights: shop.totalLights,
      },
    };
  });

  const progress = computeTodayProgress(activeShops, state.checkins, todayStr);

  return {
    streetName: state.streetName,
    streetId,
    mode,
    locale,
    themeId: normalizeThemeId(state.themeId),
    slots,
    unlockedProps: computeUnlockedProps(state.totalStreetLights, state.unlockedProps),
    allScheduledOpenToday: progress.allScheduledOpenToday,
    bulletinMemoCount,
    hasActiveEcho: activeEcho !== null,
  };
}

/** 篩選與搜尋小街日誌本（純 2D 回顧視圖用） */
export function filterMemos(
  memos: MemoNote[],
  shops: HabitShop[],
  options?: { shopId?: string | null; query?: string },
  locale: Locale = 'zh-TW'
): MemoNote[] {
  const shopNameMap = new Map<string, string>();
  for (const s of shops) {
    shopNameMap.set(s.id, s.name.toLowerCase());
  }

  const bulletinKeyword = t(locale, 'journal.filterBulletin').toLowerCase();
  const rawQuery = options?.query?.trim().toLowerCase() ?? '';
  const hasShopFilter = options !== undefined && Object.prototype.hasOwnProperty.call(options, 'shopId');

  return memos
    .filter((memo) => {
      if (memo.deletedAt !== null) return false;
      if (hasShopFilter && options?.shopId !== undefined) {
        if (memo.shopId !== options.shopId) return false;
      }
      if (rawQuery.length > 0) {
        const contentMatch = memo.content.toLowerCase().includes(rawQuery);
        const dateMatch = memo.date.includes(rawQuery);
        const shopName = memo.shopId ? shopNameMap.get(memo.shopId) ?? '' : bulletinKeyword;
        const shopMatch = shopName.includes(rawQuery);
        return contentMatch || dateMatch || shopMatch;
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** 建立全新使用者的 Day 1 友善初始小街（含 2 家待點燈 Lv.1 攤車，立即體驗 0.8s 點燈劇場） */
export function createStarterStreetState(
  now: Date = new Date(),
  locale: Locale = 'zh-TW'
): StreetState {
  const ts = now.getTime();
  const makeStarterShop = (
    slotIndex: number,
    archetype: ArchetypeId,
    name: string,
    paletteVariant: PaletteVariantId
  ): HabitShop => ({
    id: createId('shop'),
    streetId: 'main',
    slotIndex,
    archetype,
    name,
    iconKey: archetype,
    paletteVariant,
    schedule: { type: 'daily' },
    totalLights: 0,
    level: 1,
    lastLitDate: null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  });

  const shops: HabitShop[] = [
    makeStarterShop(0, 'coffee', getLocalizedArchetypeText('coffee', locale).defaultShopName, 'classic'),
    makeStarterShop(1, 'diner', getLocalizedArchetypeText('diner', locale).defaultShopName, 'brick'),
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    streetName: getDefaultStreetName(locale),
    activeStreetId: 'main',
    activeStreetIndex: 0,
    themeId: 'taipei-daily',
    weatherOverride: 'auto',
    shops,
    checkins: [],
    memos: [],
    totalStreetLights: 0,
    unlockedProps: [],
    lastEchoDate: null,
    lastNeighborVisitDate: null,
    lastSeasonPreviewAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
}
