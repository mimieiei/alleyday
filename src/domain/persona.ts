import { formatLocalizedUsualTime } from './i18n';
import type {
  ArchetypeId,
  CheckinRecord,
  HabitShop,
  Locale,
  PersonaResult,
  StreetState,
  TimePeriodBucket,
} from './types';

interface LocalizedPersonaText {
  title: string;
  stampLabel: string;
  tagline: string;
}

interface PersonaDef {
  id: string;
  accentColor: string;
  locales: Record<Locale, LocalizedPersonaText>;
}

const PERSONA_DEFS: Record<string, PersonaDef> = {
  coffee_morning: {
    id: 'coffee_morning',
    accentColor: '#B85C38',
    locales: {
      'zh-TW': {
        title: '晨光手沖里長',
        stampLabel: '晨光手沖',
        tagline: '總在城市剛醒的時候，先為自己煮開第一盞暖光。',
      },
      ja: {
        title: '朝陽のハンドドリップ店主',
        stampLabel: '朝陽珈琲',
        tagline: '街が目を覚ますころ、自分のために最初の一灯を淹れる人。',
      },
      en: {
        title: 'Dawn Pour-Over Keeper',
        stampLabel: 'DAWN BREW',
        tagline: 'You brew the very first warm glow while the city is still yawning.',
      },
    },
  },
  coffee_afternoon: {
    id: 'coffee_afternoon',
    accentColor: '#9E6240',
    locales: {
      'zh-TW': {
        title: '午後濾杯慢旅人',
        stampLabel: '午後濾杯',
        tagline: '懂得在忙碌縫隙裡喘口氣，把日常沖出微甜香氣。',
      },
      ja: {
        title: '昼下がりの珈琲旅人',
        stampLabel: '昼珈琲派',
        tagline: '忙しさのあいだにひと息ついて、日常をやさしく味わう人。',
      },
      en: {
        title: 'Afternoon Drip Wanderer',
        stampLabel: 'SLOW DRIP',
        tagline: 'You know how to pause mid-day and pour sweetness into small rituals.',
      },
    },
  },
  coffee_night: {
    id: 'coffee_night',
    accentColor: '#B44B3A',
    locales: {
      'zh-TW': {
        title: '微雨手沖守護者',
        stampLabel: '手沖守護',
        tagline: '夜色越深越溫柔，騎樓下總留著一杯不趕時間的燈。',
      },
      ja: {
        title: '小雨と珈琲の灯り守',
        stampLabel: '夜珈琲守',
        tagline: '夜が深まるほどやさしく、軒下に急がない明かりを灯す人。',
      },
      en: {
        title: 'Rainy Night Roaster',
        stampLabel: 'NIGHT BREW',
        tagline: 'Under evening rain, you always keep an unhurried warm lamp glowing.',
      },
    },
  },
  diner_day: {
    id: 'diner_day',
    accentColor: '#C4533C',
    locales: {
      'zh-TW': {
        title: '暖胃灶腳掌櫃',
        stampLabel: '暖胃掌櫃',
        tagline: '好好吃飯、好好過日，就是這條小街最踏實的風景。',
      },
      ja: {
        title: 'あったか台所の番頭さん',
        stampLabel: '暖か番頭',
        tagline: 'きちんと食べて、穏やかに暮らす。それがいちばんの風景。',
      },
      en: {
        title: 'Warm Kitchen Host',
        stampLabel: 'WARM HEARTH',
        tagline: 'Good meals and gentle days are the heart of your cozy alley.',
      },
    },
  },
  diner_evening: {
    id: 'diner_evening',
    accentColor: '#C84B31',
    locales: {
      'zh-TW': {
        title: '黃昏炊煙巷口主',
        stampLabel: '黃昏炊煙',
        tagline: '下班後的紅燈籠一亮，所有疲憊都乖乖坐上圓板凳。',
      },
      ja: {
        title: '夕暮れ湯気の路地裏主',
        stampLabel: '夕暮れ主',
        tagline: '帰りの赤提灯が灯れば、今日の疲れもそっと丸椅子へ。',
      },
      en: {
        title: 'Dusk Lantern Host',
        stampLabel: 'DUSK DINER',
        tagline: 'Once the evening lanterns glow, every tired thought finds a warm seat.',
      },
    },
  },
  diner_late_night: {
    id: 'diner_late_night',
    accentColor: '#B83B2A',
    locales: {
      'zh-TW': {
        title: '深夜貓派巷主',
        stampLabel: '深夜貓派',
        tagline: '專挑夜深人靜點起暖黃燈火，連街角橘貓都愛來蹭暖。',
      },
      ja: {
        title: '深夜の猫派路地裏主',
        stampLabel: '深夜猫派',
        tagline: '静かな夜にそっと灯りを点け、街角の猫まで温められる人。',
      },
      en: {
        title: 'Midnight Cat-Side Keeper',
        stampLabel: 'NIGHT CAT',
        tagline: 'You light the alley late at night—even the corner tabby comes to curl up.',
      },
    },
  },
  bookstore_day: {
    id: 'bookstore_day',
    accentColor: '#4E6B82',
    locales: {
      'zh-TW': {
        title: '日光翻頁收藏家',
        stampLabel: '日光翻頁',
        tagline: '在紙頁與斜影之間，悄悄存下屬於自己的安靜時區。',
      },
      ja: {
        title: '陽だまりページ蒐集家',
        stampLabel: '陽だまり',
        tagline: '紙のページと長い影のあいだに、自分だけの静かな時間を集める人。',
      },
      en: {
        title: 'Sunlit Page Collector',
        stampLabel: 'PAGE TURNER',
        tagline: 'Between paper pages and afternoon shadows, you keep your quiet zone.',
      },
    },
  },
  bookstore_night: {
    id: 'bookstore_night',
    accentColor: '#A64234',
    locales: {
      'zh-TW': {
        title: '雨夜慢讀守燈人',
        stampLabel: '雨夜慢讀',
        tagline: '睡前翻幾頁書、寫一句碎念，世界便輕輕降噪了下來。',
      },
      ja: {
        title: '雨夜のゆっくり読書守',
        stampLabel: '雨夜読書',
        tagline: '眠る前に数ページめくり、ひとこと書けば、世界はやさしく静まる。',
      },
      en: {
        title: 'Rainy Night Slow Reader',
        stampLabel: 'RAIN READER',
        tagline: 'A few quiet pages and a short note softly turn down the world.',
      },
    },
  },
  botanical_morning: {
    id: 'botanical_morning',
    accentColor: '#5B7A5E',
    locales: {
      'zh-TW': {
        title: '晨光光合街長',
        stampLabel: '晨光光合',
        tagline: '跟盆栽一起曬太陽伸懶腰，步調不快卻長得很好。',
      },
      ja: {
        title: '朝露と光合成の街長',
        stampLabel: '朝露街長',
        tagline: '鉢植えと一緒に朝日を浴びて深呼吸。急がずともちゃんと育つ。',
      },
      en: {
        title: 'Sunbeam Plant Mayor',
        stampLabel: 'SUNLEAF',
        tagline: 'Stretching in morning light beside potted leaves—growing at your own pace.',
      },
    },
  },
  botanical_day: {
    id: 'botanical_day',
    accentColor: '#4E7358',
    locales: {
      'zh-TW': {
        title: '巷弄植栽療癒師',
        stampLabel: '植栽療癒',
        tagline: '把微小的日常細心澆灌，不知不覺養出整條綠意街角。',
      },
      ja: {
        title: '路地裏ボタニカル癒し手',
        stampLabel: '緑の癒し',
        tagline: '小さな毎日にそっと水をやり、気づけば緑あふれる街角に。',
      },
      en: {
        title: 'Alley Botanical Healer',
        stampLabel: 'GREEN THUMB',
        tagline: 'Watering tiny daily habits until the whole corner blooms with green.',
      },
    },
  },
  botanical_night: {
    id: 'botanical_night',
    accentColor: '#7C5442',
    locales: {
      'zh-TW': {
        title: '月光散步照顧者',
        stampLabel: '月光散步',
        tagline: '夜晚微風裡慢慢走一圈，把今天的自己安穩接回家。',
      },
      ja: {
        title: '月あかりの水やり散歩人',
        stampLabel: '月夜散歩',
        tagline: '夜風に吹かれながらゆっくり一巡り、今日の自分をやさしく迎える。',
      },
      en: {
        title: 'Moonlit Stroll Caretaker',
        stampLabel: 'MOON STROLL',
        tagline: 'A calm walk in the night breeze brings today’s self safely home.',
      },
    },
  },
  record_day: {
    id: 'record_day',
    accentColor: '#A85844',
    locales: {
      'zh-TW': {
        title: '日光唱盤選曲師',
        stampLabel: '日光選曲',
        tagline: '把每個平凡日常放上轉盤，輕輕唱出自己的節奏。',
      },
      ja: {
        title: '陽だまりアナログ選曲家',
        stampLabel: '昼レコード',
        tagline: '何気ない毎日をターンテーブルにのせて、自分のリズムを奏でる人。',
      },
      en: {
        title: 'Daylight Vinyl Selector',
        stampLabel: 'SUN VINYL',
        tagline: 'Spinning gentle daily grooves that keep your whole alley in tune.',
      },
    },
  },
  record_night: {
    id: 'record_night',
    accentColor: '#8B4A3B',
    locales: {
      'zh-TW': {
        title: '深夜爵士放歌人',
        stampLabel: '深夜黑膠',
        tagline: '在琥珀燈光與微弱針聲裡，為一整天收尾成溫柔 B 面。',
      },
      ja: {
        title: '深夜ジャズの黒盤守',
        stampLabel: '深夜黒盤',
        tagline: '琥珀色の灯りと針の音で、今日という一日のB面をやさしく締める人。',
      },
      en: {
        title: 'Midnight Jazz Spinner',
        stampLabel: 'NIGHT WAX',
        tagline: 'Warm amber lamps and soft vinyl crackles turn late nights into calm.',
      },
    },
  },
  florist_day: {
    id: 'florist_day',
    accentColor: '#B56B70',
    locales: {
      'zh-TW': {
        title: '晨露花香手作師',
        stampLabel: '花香手作',
        tagline: '用一點顏色與香氣款待日常，小街角落也跟著綻放起來。',
      },
      ja: {
        title: '朝露と花香のアトリエ主',
        stampLabel: '花香店主',
        tagline: 'ちいさな彩りと香りで毎日を束ね、路地裏まで花開かせる人。',
      },
      en: {
        title: 'Morning Petal Crafter',
        stampLabel: 'PETAL CRAFT',
        tagline: 'Tying tiny moments with soft blooms so every corner feels cared for.',
      },
    },
  },
  florist_night: {
    id: 'florist_night',
    accentColor: '#9C5A64',
    locales: {
      'zh-TW': {
        title: '暖光花房守夜人',
        stampLabel: '暖光花房',
        tagline: '夜裡透出微暖玻璃花房光暈，把心事安安穩穩收進花束裡。',
      },
      ja: {
        title: '灯り温室の夜花守',
        stampLabel: '夜の花房',
        tagline: '夜のガラス温室にやわらかな灯りを点け、今日の気持ちを花束にする人。',
      },
      en: {
        title: 'Lantern Conservatory Keeper',
        stampLabel: 'NIGHT BLOOM',
        tagline: 'Behind warm conservatory glass, you wrap quiet evenings in gentle fragrance.',
      },
    },
  },
  balanced_keeper: {
    id: 'balanced_keeper',
    accentColor: '#B84735',
    locales: {
      'zh-TW': {
        title: '溫柔點燈巡街人',
        stampLabel: '溫柔點燈',
        tagline: '不追求完美連勝，只要想起來就點一盞燈，已經很棒。',
      },
      ja: {
        title: 'やさしい灯りの見守り人',
        stampLabel: '灯り守人',
        tagline: '完璧じゃなくていい。思い出した夜に一灯点けるだけで十分すてき。',
      },
      en: {
        title: 'Gentle Lantern Keeper',
        stampLabel: 'LANTERN',
        tagline: 'No need for perfect streaks—lighting even one warm lamp is already enough.',
      },
    },
  },
};

/**
 * 以圓周平均法計算平均點燈時刻（正確處理 23:30 與 00:30 跨午夜平均）
 */
export function computeCircularAverageHour(checkins: CheckinRecord[]): number | null {
  if (checkins.length === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const rec of checkins) {
    const angle = (((rec.hourOfDay % 24) + 24) % 24) * ((Math.PI * 2) / 24);
    sinSum += Math.sin(angle);
    cosSum += Math.cos(angle);
  }
  if (Math.abs(sinSum) < 1e-6 && Math.abs(cosSum) < 1e-6) {
    return checkins[checkins.length - 1].hourOfDay;
  }
  const avgAngle = Math.atan2(sinSum, cosSum);
  const hour = (avgAngle / (Math.PI * 2)) * 24;
  return ((hour % 24) + 24) % 24;
}

export function classifyTimePeriod(hour: number | null): TimePeriodBucket {
  if (hour === null) return 'evening';
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 11.5) return 'morning';
  if (h >= 11.5 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'late_night';
}

export function formatUsualTimeLabel(checkins: CheckinRecord[], locale: Locale = 'zh-TW'): string {
  const avgHour = computeCircularAverageHour(checkins);
  return formatLocalizedUsualTime(avgHour, locale);
}

/** 找出最常點燈的店鋪原型（無明顯偏重時回傳 'balanced'） */
export function findDominantArchetype(
  shops: HabitShop[],
  checkins: CheckinRecord[]
): ArchetypeId | 'balanced' {
  const activeShops = shops.filter((s) => s.deletedAt === null);
  const shopMap = new Map<string, HabitShop>();
  for (const s of activeShops) {
    shopMap.set(s.id, s);
  }

  const weights: Record<ArchetypeId, number> = {
    coffee: 0,
    diner: 0,
    bookstore: 0,
    botanical: 0,
    record: 0,
    florist: 0,
  };

  for (const s of activeShops) {
    weights[s.archetype] += s.totalLights;
  }

  for (const rec of checkins) {
    const shop = shopMap.get(rec.shopId);
    if (shop) {
      weights[shop.archetype] += 0.35;
    }
  }

  const archetypeIds: readonly ArchetypeId[] = [
    'coffee',
    'diner',
    'bookstore',
    'botanical',
    'record',
    'florist',
  ];
  const entries: Array<[ArchetypeId, number]> = archetypeIds
    .map((id): [ArchetypeId, number] => [id, weights[id]])
    .sort((a, b) => b[1] - a[1]);
  const [topArch, topWeight] = entries[0];
  const secondWeight = entries[1][1];

  if (topWeight <= 0) {
    return activeShops.length > 0 ? activeShops[0].archetype : 'balanced';
  }
  if (secondWeight > 0 && topWeight - secondWeight < 0.8 && activeShops.length >= 3) {
    return 'balanced';
  }
  return topArch;
}

/**
 * 依「最常點燈原型 × 平均點燈時段」計算 12 種療癒巷口人格（繁中 / 日文 / 英文，零焦慮百分比）
 */
export function computeStreetPersona(state: StreetState, locale: Locale = 'zh-TW'): PersonaResult {
  const activeShops = state.shops.filter((s) => s.deletedAt === null);
  const avgHour = computeCircularAverageHour(state.checkins);
  const timePeriod = classifyTimePeriod(avgHour);
  const dominantArchetype = findDominantArchetype(activeShops, state.checkins);

  let def: PersonaDef = PERSONA_DEFS.balanced_keeper;

  if (dominantArchetype === 'coffee') {
    if (timePeriod === 'morning') def = PERSONA_DEFS.coffee_morning;
    else if (timePeriod === 'afternoon') def = PERSONA_DEFS.coffee_afternoon;
    else def = PERSONA_DEFS.coffee_night;
  } else if (dominantArchetype === 'diner') {
    if (timePeriod === 'late_night') def = PERSONA_DEFS.diner_late_night;
    else if (timePeriod === 'evening') def = PERSONA_DEFS.diner_evening;
    else def = PERSONA_DEFS.diner_day;
  } else if (dominantArchetype === 'bookstore') {
    if (timePeriod === 'morning' || timePeriod === 'afternoon') def = PERSONA_DEFS.bookstore_day;
    else def = PERSONA_DEFS.bookstore_night;
  } else if (dominantArchetype === 'botanical') {
    if (timePeriod === 'morning') def = PERSONA_DEFS.botanical_morning;
    else if (timePeriod === 'late_night') def = PERSONA_DEFS.botanical_night;
    else def = PERSONA_DEFS.botanical_day;
  } else if (dominantArchetype === 'record') {
    if (timePeriod === 'morning' || timePeriod === 'afternoon') def = PERSONA_DEFS.record_day;
    else def = PERSONA_DEFS.record_night;
  } else if (dominantArchetype === 'florist') {
    if (timePeriod === 'morning' || timePeriod === 'afternoon') def = PERSONA_DEFS.florist_day;
    else def = PERSONA_DEFS.florist_night;
  } else {
    def = PERSONA_DEFS.balanced_keeper;
  }

  const localized = def.locales[locale] ?? def.locales['zh-TW'];

  return {
    id: def.id,
    title: localized.title,
    stampLabel: localized.stampLabel,
    tagline: localized.tagline,
    dominantArchetype,
    timePeriod,
    accentColor: def.accentColor,
  };
}
