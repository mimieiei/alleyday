import { getDefaultShopFallbackName, getDefaultStreetName } from './i18n';
import {
  computeShopLevel,
  computeUnlockedProps,
  formatLocalDate,
  isRecord,
  normalizeStreetId,
  sanitizeShopName,
  sanitizeStreetName,
  shiftLocalDate,
} from './rules';
import {
  MAX_STREET_SLOTS,
  SCHEMA_VERSION,
  type AppMode,
  type ArchetypeId,
  type CheckinRecord,
  type CompactShareArchetypeCode,
  type CompactSharePaletteCode,
  type CompactSharePayload,
  type CompactShareShop,
  type DecodedShareResult,
  type HabitShop,
  type Locale,
  type MemoNote,
  type PaletteVariantId,
  type ShopLevel,
  type StreetState,
} from './types';

const ARCHETYPE_TO_CODE: Record<ArchetypeId, CompactShareArchetypeCode> = {
  coffee: 'c',
  diner: 'd',
  bookstore: 'b',
  botanical: 'p',
  record: 'r',
  florist: 'f',
};

const CODE_TO_ARCHETYPE: Record<string, ArchetypeId> = {
  c: 'coffee',
  d: 'diner',
  b: 'bookstore',
  p: 'botanical',
  r: 'record',
  f: 'florist',
};

const PALETTE_TO_CODE: Record<PaletteVariantId, CompactSharePaletteCode> = {
  classic: '0',
  cream: '1',
  brick: '2',
  sage: '3',
  amber: '4',
  slate: '5',
};

function clampShopLevel(value: unknown): ShopLevel {
  if (typeof value !== 'number' || !Number.isInteger(value)) return 1;
  if (value <= 1) return 1;
  if (value === 2) return 2;
  if (value === 3) return 3;
  return 4;
}

const CODE_TO_PALETTE: Record<string, PaletteVariantId> = {
  '0': 'classic',
  '1': 'cream',
  '2': 'brick',
  '3': 'sage',
  '4': 'amber',
  '5': 'slate',
  classic: 'classic',
  cream: 'cream',
  brick: 'brick',
  sage: 'sage',
  amber: 'amber',
  slate: 'slate',
};

const LEVEL_MIN_LIGHTS: Record<ShopLevel, number> = {
  1: 1,
  2: 4,
  3: 12,
  4: 30,
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new Error('Invalid Base64URL characters');
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface DemoLocaleCopy {
  streetName: string;
  coffeeName: string;
  dinerName: string;
  bookstoreName: string;
  memo10d: string;
  memo14d: string;
  memo3d: string;
  memoTodayDiner: string;
  memoTodayBulletin: string;
}

const DEMO_LOCALE_COPY: Record<Locale, DemoLocaleCopy> = {
  'zh-TW': {
    streetName: '羅斯福小街',
    coffeeName: '早安手沖吧',
    dinerName: '戒手搖大飯店',
    bookstoreName: '微雨慢讀書店',
    memo10d: '加班好累，但回到家還是幫書店點了燈、看了十頁書，心裡安靜好多。',
    memo14d: '今天成功繞過手搖店！回家煮了一碗熱呼呼的湯麵，橘貓好像也看餓了。',
    memo3d: '晨間手沖聞到焦糖香氣，覺得今天可以慢慢來沒關係。',
    memoTodayDiner: '今晚想把燈箱擦亮一點，慶祝連續忍住沒喝含糖飲料！',
    memoTodayBulletin: '小街的微風吹過騎樓，把今天的碎念輕輕貼在公佈欄就安心了。',
  },
  ja: {
    streetName: 'あかり小路',
    coffeeName: '街角珈琲',
    dinerName: '深夜ラーメン',
    bookstoreName: '雨音書店',
    memo10d: '残業でくたくただったけど、帰ってから明かりを灯して10ページだけ読めた。心がすっと静かになった夜。',
    memo14d: '今日は寄り道せず、あたたかいスープ麺を作れた。軒先の茶トラ猫もおいしそうに見てた気がする。',
    memo3d: '朝のハンドドリップから甘い香り。今日はゆっくり歩いていいよ、と思えた。',
    memoTodayDiner: '今夜は縦看板のあかりをぴかぴかにして、ちいさなご褒美にしよう。',
    memoTodayBulletin: '路地裏をそよ風が抜けていく。今日のひとことを掲示板に貼ったら、なんだか安心した。',
  },
  en: {
    streetName: 'Lantern Lane',
    coffeeName: 'Morning Brew',
    dinerName: 'Midnight Ramen',
    bookstoreName: 'Rainy Books',
    memo10d: 'Long day at work, yet I still lit the bookshop lamp and read ten quiet pages. Felt so much calmer.',
    memo14d: 'Cooked a steaming bowl of noodles at home tonight! Even the corner tabby seemed curious.',
    memo3d: 'Warm caramel scent from my morning pour-over. A gentle reminder to take today slowly.',
    memoTodayDiner: 'Polishing the neon sign tonight to celebrate cooking dinner all week!',
    memoTodayBulletin: 'Soft evening breeze along the arcade—pinning a tiny note here feels grounding.',
  },
};

/**
 * 建立 `?demo=1` 豐富示範街資料（完整支援 zh-TW / ja / en 三語）：
 * - 3 家不同等級店鋪（Lv.2 咖啡、Lv.3 食堂、Lv.4 書店）
 * - 全街累計 51 次點燈（直接解鎖路燈、長椅、避雨橘貓！）
 * - 今日 2/3 已點燈，留 1 家讓試玩員一鍵點亮體驗 0.8s 劇場＋全街跨巷暖串燈
 * - 內含 10 天前與 14 天前溫馨舊便條，方便直接實測橘貓雨夜回音與營業收據
 */
export function createDemoStreetState(
  now: Date = new Date(),
  locale: Locale = 'zh-TW'
): StreetState {
  const copy = DEMO_LOCALE_COPY[locale] ?? DEMO_LOCALE_COPY['zh-TW'];
  const todayStr = formatLocalDate(now);
  const nowMs = now.getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const shopCoffeeId = 'demo_shop_coffee';
  const shopDinerId = 'demo_shop_diner';
  const shopBookId = 'demo_shop_bookstore';

  const shops: HabitShop[] = [
    {
      id: shopCoffeeId,
      streetId: 'main',
      slotIndex: 0,
      archetype: 'coffee',
      name: copy.coffeeName,
      iconKey: 'coffee',
      paletteVariant: 'classic',
      schedule: { type: 'daily' },
      totalLights: 6,
      level: 2,
      lastLitDate: todayStr,
      createdAt: nowMs - 16 * dayMs,
      updatedAt: nowMs - 2 * 60 * 60 * 1000,
      deletedAt: null,
    },
    {
      id: shopDinerId,
      streetId: 'main',
      slotIndex: 1,
      archetype: 'diner',
      name: copy.dinerName,
      iconKey: 'diner',
      paletteVariant: 'brick',
      schedule: { type: 'daily' },
      totalLights: 15,
      level: 3,
      lastLitDate: todayStr,
      createdAt: nowMs - 20 * dayMs,
      updatedAt: nowMs - 60 * 60 * 1000,
      deletedAt: null,
    },
    {
      id: shopBookId,
      streetId: 'main',
      slotIndex: 2,
      archetype: 'bookstore',
      name: copy.bookstoreName,
      iconKey: 'bookstore',
      paletteVariant: 'slate',
      schedule: { type: 'daily' },
      totalLights: 30,
      level: 4,
      lastLitDate: shiftLocalDate(todayStr, -1),
      createdAt: nowMs - 34 * dayMs,
      updatedAt: nowMs - dayMs,
      deletedAt: null,
    },
  ];

  // 構造近期點燈紀錄（多落在晚間 21:00–22:30，便於計算療癒巷口人格與活躍天數）
  const checkins: CheckinRecord[] = [];
  const sampleHours = [21.3, 21.8, 22.2, 21.5, 22.4, 21.1, 22.0, 21.7, 22.5, 21.4];
  for (let d = 1; d <= 12; d += 1) {
    const dateStr = shiftLocalDate(todayStr, -d);
    const hr = sampleHours[d % sampleHours.length];
    const ts = nowMs - d * dayMs;
    checkins.push({
      id: `demo_chk_book_${d}`,
      shopId: shopBookId,
      date: dateStr,
      hourOfDay: hr,
      createdAt: ts,
    });
    if (d <= 8) {
      checkins.push({
        id: `demo_chk_diner_${d}`,
        shopId: shopDinerId,
        date: dateStr,
        hourOfDay: hr - 0.4,
        createdAt: ts - 1800_000,
      });
    }
    if (d <= 5) {
      checkins.push({
        id: `demo_chk_coffee_${d}`,
        shopId: shopCoffeeId,
        date: dateStr,
        hourOfDay: 8.5,
        createdAt: ts - 3600_000 * 12,
      });
    }
  }
  // 今日已點亮兩店
  checkins.push(
    {
      id: 'demo_chk_today_coffee',
      shopId: shopCoffeeId,
      date: todayStr,
      hourOfDay: 8.6,
      createdAt: nowMs - 6 * 3600_000,
    },
    {
      id: 'demo_chk_today_diner',
      shopId: shopDinerId,
      date: todayStr,
      hourOfDay: 21.4,
      createdAt: nowMs - 1800_000,
    }
  );

  const date10DaysAgo = shiftLocalDate(todayStr, -10);
  const date14DaysAgo = shiftLocalDate(todayStr, -14);
  const date3DaysAgo = shiftLocalDate(todayStr, -3);

  const makeLateNightTs = (daysAgo: number, hour: number, minute: number): number => {
    const d = new Date(nowMs - daysAgo * dayMs);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  };

  const memos: MemoNote[] = [
    {
      id: 'demo_memo_echo_10d',
      shopId: shopBookId,
      date: date10DaysAgo,
      content: copy.memo10d,
      lastEchoedAt: null,
      createdAt: makeLateNightTs(10, 22, 18),
      updatedAt: makeLateNightTs(10, 22, 18),
      deletedAt: null,
    },
    {
      id: 'demo_memo_echo_14d',
      shopId: shopDinerId,
      date: date14DaysAgo,
      content: copy.memo14d,
      lastEchoedAt: null,
      createdAt: makeLateNightTs(14, 21, 42),
      updatedAt: makeLateNightTs(14, 21, 42),
      deletedAt: null,
    },
    {
      id: 'demo_memo_recent_3d',
      shopId: shopCoffeeId,
      date: date3DaysAgo,
      content: copy.memo3d,
      lastEchoedAt: null,
      createdAt: makeLateNightTs(3, 8, 35),
      updatedAt: makeLateNightTs(3, 8, 35),
      deletedAt: null,
    },
    {
      id: 'demo_memo_today_diner',
      shopId: shopDinerId,
      date: todayStr,
      content: copy.memoTodayDiner,
      lastEchoedAt: null,
      createdAt: nowMs - 1500_000,
      updatedAt: nowMs - 1500_000,
      deletedAt: null,
    },
    {
      id: 'demo_memo_today_bulletin',
      shopId: null,
      date: todayStr,
      content: copy.memoTodayBulletin,
      lastEchoedAt: null,
      createdAt: nowMs - 900_000,
      updatedAt: nowMs - 900_000,
      deletedAt: null,
    },
  ];

  const totalStreetLights = 51;

  return {
    schemaVersion: SCHEMA_VERSION,
    streetName: copy.streetName,
    activeStreetId: 'main',
    activeStreetIndex: 0,
    themeId: 'taipei-daily',
    weatherOverride: 'auto',
    shops,
    checkins,
    memos,
    totalStreetLights,
    unlockedProps: computeUnlockedProps(totalStreetLights),
    lastEchoDate: null,
    lastNeighborVisitDate: null,
    lastSeasonPreviewAt: null,
    createdAt: nowMs - 34 * dayMs,
    updatedAt: nowMs,
  };
}

/**
 * 將 1–6 店結構壓縮為零後端活體街角 Hash（#v=...）：
 * - 嚴禁包含任何 MemoNote 私人文字
 * - 純文字先消毒並省略預設值，使長度維持在 ~120–280 字元
 */
export function encodeStreetShareHash(
  state: StreetState,
  options?: { timeOfDay?: number; isRaining?: boolean }
): string {
  const activeStreetId = normalizeStreetId(state.activeStreetId);
  const streetShops = state.shops.filter(
    (s) => s.deletedAt === null && normalizeStreetId(s.streetId) === activeStreetId
  );
  const activeShops = (streetShops.length > 0 ? streetShops : state.shops.filter((s) => s.deletedAt === null))
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .slice(0, MAX_STREET_SLOTS);

  const todayStr = formatLocalDate();

  const compactShops: CompactShareShop[] = activeShops.map((shop, idx) => {
    const entry: CompactShareShop = {
      a: ARCHETYPE_TO_CODE[shop.archetype],
      l: computeShopLevel(shop.totalLights, shop.level),
      n: sanitizeShopName(shop.name, '街角小店'),
    };
    const pCode = PALETTE_TO_CODE[shop.paletteVariant] ?? '0';
    if (pCode !== '0') {
      entry.p = pCode;
    }
    if (shop.slotIndex !== idx) {
      entry.i = shop.slotIndex;
    }
    // 分享連結預設呈現溫馨營業亮燈狀態；僅在確實休店時才標 0（節省字元）
    const isLit = shop.lastLitDate === todayStr || shop.totalLights > 0;
    if (!isLit) {
      entry.o = 0;
    }
    return entry;
  });

  // 若玩家尚無店鋪，仍塞入 1 家預覽攤車避免無效空連結
  if (compactShops.length === 0) {
    compactShops.push({ a: 'c', l: 1, n: '早安手沖攤' });
  }

  const rawTime = options?.timeOfDay ?? 20.5;
  const clampedTime = Math.round(Math.max(0, Math.min(23.9, rawTime)) * 10) / 10;

  const payload: CompactSharePayload = {
    v: 1,
    s: sanitizeStreetName(state.streetName, '我的小街'),
    t: clampedTime,
    h: compactShops,
  };

  if (options?.isRaining) {
    payload.w = 1;
  }
  if (state.totalStreetLights > 0) {
    payload.k = Math.min(9999, Math.floor(state.totalStreetLights));
  }

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const encoded = bytesToBase64Url(bytes);
  return `#v=${encoded}`;
}

export function buildFullShareUrl(
  state: StreetState,
  options?: { timeOfDay?: number; isRaining?: boolean; baseUrl?: string }
): string {
  const hash = encodeStreetShareHash(state, options);
  if (options?.baseUrl) {
    const cleanBase = options.baseUrl.split('#')[0].split('?')[0];
    return `${cleanBase}${hash}`;
  }
  if (typeof window !== 'undefined' && window.location) {
    const origin = window.location.origin;
    const pathname = window.location.pathname;
    return `${origin}${pathname}${hash}`;
  }
  return hash;
}

/**
 * 解析 `#v=...` 活體街角連結：
 * - 嚴格驗證與純文字消毒防 XSS
 * - 嚴禁還原任何 MemoNote（永遠為空陣列）
 * - 若連結遭截斷或 Base64/JSON 損毀，無縫靜默降級回 `?demo=1` 預設試玩街，絕不拋錯或白屏
 */
export function decodeStreetShareHash(
  hashInput: string,
  locale: Locale = 'zh-TW'
): DecodedShareResult {
  const fallbackDemo = (): DecodedShareResult => ({
    ok: false,
    fallbackToDemo: true,
    state: createDemoStreetState(new Date(), locale),
    timeOfDay: 21.25,
    isRaining: false,
    sourceHash: hashInput,
  });

  try {
    if (typeof hashInput !== 'string') return fallbackDemo();
    let token = hashInput.trim();
    if (token.startsWith('#')) token = token.slice(1);
    if (token.startsWith('v=')) token = token.slice(2);
    // 防止貼上完整網址以外尾端殘字（但若真的截斷導致解碼失敗，仍走 fallbackDemo）
    if (!token || token.length > 2048) return fallbackDemo();

    const bytes = base64UrlToBytes(token);
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(jsonText);

    if (!isRecord(parsed)) {
      return fallbackDemo();
    }
    if (parsed.v !== 1 || !Array.isArray(parsed.h) || parsed.h.length === 0) {
      return fallbackDemo();
    }

    const now = new Date();
    const todayStr = formatLocalDate(now);
    const nowMs = now.getTime();
    const usedSlots = new Set<number>();
    const shops: HabitShop[] = [];
    const checkins: CheckinRecord[] = [];

    const rawTime =
      typeof parsed.t === 'number' && Number.isFinite(parsed.t) ? Math.max(0, Math.min(23.99, parsed.t)) : 20.5;
    const isRaining = parsed.w === 1;

    for (const item of parsed.h.slice(0, MAX_STREET_SLOTS)) {
      if (!isRecord(item)) continue;
      const archCode = typeof item.a === 'string' ? item.a : '';
      const archetype = CODE_TO_ARCHETYPE[archCode];
      if (!archetype) continue;

      const level = clampShopLevel(item.l);
      const name = sanitizeShopName(
        typeof item.n === 'string' ? item.n : '',
        getDefaultShopFallbackName(locale)
      );

      let slotIndex =
        typeof item.i === 'number' && Number.isInteger(item.i) && item.i >= 0 && item.i < MAX_STREET_SLOTS
          ? item.i
          : shops.length;
      if (usedSlots.has(slotIndex)) {
        let free = -1;
        for (let i = 0; i < MAX_STREET_SLOTS; i += 1) {
          if (!usedSlots.has(i)) {
            free = i;
            break;
          }
        }
        if (free === -1) continue;
        slotIndex = free;
      }
      usedSlots.add(slotIndex);

      const paletteKey = typeof item.p === 'string' ? item.p : '0';
      const paletteVariant: PaletteVariantId = CODE_TO_PALETTE[paletteKey] ?? 'classic';
      const isOpen = item.o !== 0;
      const totalLights = LEVEL_MIN_LIGHTS[level];
      const shopId = `visit_shop_${slotIndex}`;

      shops.push({
        id: shopId,
        streetId: 'main',
        slotIndex,
        archetype,
        name,
        iconKey: archetype,
        paletteVariant,
        schedule: { type: 'daily' },
        totalLights,
        level,
        lastLitDate: isOpen ? todayStr : null,
        createdAt: nowMs,
        updatedAt: nowMs,
        deletedAt: null,
      });

      if (isOpen) {
        checkins.push({
          id: `visit_chk_${slotIndex}`,
          shopId,
          date: todayStr,
          hourOfDay: rawTime,
          createdAt: nowMs,
        });
      }
    }

    if (shops.length === 0) {
      return fallbackDemo();
    }

    const sumLights = shops.reduce((acc, s) => acc + s.totalLights, 0);
    const totalStreetLights =
      typeof parsed.k === 'number' && Number.isFinite(parsed.k) && parsed.k >= 0
        ? Math.max(Math.floor(parsed.k), sumLights)
        : sumLights;

    const state: StreetState = {
      schemaVersion: SCHEMA_VERSION,
      streetName: sanitizeStreetName(
        typeof parsed.s === 'string' ? parsed.s : getDefaultStreetName(locale),
        getDefaultStreetName(locale)
      ),
      activeStreetId: 'main',
      activeStreetIndex: 0,
      themeId: 'taipei-daily',
      weatherOverride: isRaining ? 'drizzle' : 'auto',
      shops,
      checkins,
      // 嚴格防線：活體邀請函絕不帶入任何私人 MemoNote
      memos: [],
      totalStreetLights,
      unlockedProps: computeUnlockedProps(totalStreetLights),
      lastEchoDate: null,
      lastNeighborVisitDate: null,
      lastSeasonPreviewAt: null,
      createdAt: nowMs,
      updatedAt: nowMs,
    };

    return {
      ok: true,
      fallbackToDemo: false,
      state,
      timeOfDay: rawTime,
      isRaining,
      sourceHash: hashInput,
    };
  } catch {
    return fallbackDemo();
  }
}

/** 依目前網址判定啟動模式：#v=... → visit；?demo=1 → demo；其餘 → app */
export function detectInitialUrlMode(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  hash: string = typeof window !== 'undefined' ? window.location.hash : ''
): { mode: AppMode; shareHash: string | null } {
  const cleanHash = hash.trim();
  if (cleanHash.startsWith('#v=') || cleanHash === '#v') {
    return { mode: 'visit', shareHash: cleanHash };
  }
  const params = new URLSearchParams(search);
  const demo = params.get('demo');
  if (demo === '1' || demo === 'true') {
    return { mode: 'demo', shareHash: null };
  }
  return { mode: 'app', shareHash: null };
}
