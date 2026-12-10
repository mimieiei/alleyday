import type {
  ArchetypeId,
  CheckinRecord,
  Locale,
  PaletteVariantId,
  PublicPropId,
  ScheduleRule,
  ShopLevel,
} from './types';

export type { Locale };

export interface LocaleOption {
  id: Locale;
  label: string;
  shortLabel: string;
  htmlLang: string;
}

export const SUPPORTED_LOCALES: readonly LocaleOption[] = [
  { id: 'zh-TW', label: '繁體中文', shortLabel: '繁中', htmlLang: 'zh-Hant-TW' },
  { id: 'ja', label: '日本語', shortLabel: '日本語', htmlLang: 'ja' },
  { id: 'en', label: 'English', shortLabel: 'EN', htmlLang: 'en' },
] as const;

const LOCALE_STORAGE_KEY = 'alleyday_locale_v1';

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw || typeof raw !== 'string') return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'zh-tw' || lower === 'zh-hant' || lower === 'zh-hant-tw' || lower.startsWith('zh')) {
    return 'zh-TW';
  }
  if (lower === 'ja' || lower === 'jp' || lower.startsWith('ja-')) {
    return 'ja';
  }
  if (lower === 'en' || lower.startsWith('en-')) {
    return 'en';
  }
  return null;
}

export function loadPersistedLocale(): Locale | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function savePersistedLocale(locale: Locale): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // 忽略隱私模式 quota 限制
  }
}

export function syncDocumentLanguage(locale: Locale): void {
  if (typeof document === 'undefined') return;
  const opt = SUPPORTED_LOCALES.find((item) => item.id === locale);
  if (opt) {
    document.documentElement.lang = opt.htmlLang;
  }
  document.title = t(locale, 'app.pageTitle');
}

/**
 * 自動偵測語言優先序：
 * 1. URL ?lang=ja|en|zh-TW
 * 2. 本機持久化的語言偏好
 * 3. 瀏覽器 navigator.languages / navigator.language
 * 4. 預設 'zh-TW'
 */
export function detectInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = normalizeLocale(params.get('lang'));
      if (fromQuery) return fromQuery;
    } catch {
      // ignore
    }
  }

  const saved = loadPersistedLocale();
  if (saved) return saved;

  if (typeof navigator !== 'undefined') {
    const candidates: string[] = [];
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages);
    }
    if (typeof navigator.language === 'string') {
      candidates.push(navigator.language);
    }
    for (const lang of candidates) {
      const matched = normalizeLocale(lang);
      if (matched) return matched;
    }
  }

  return 'zh-TW';
}

const MESSAGES_ZH_TW = {
  'app.name': '小街日常',
  'app.pageTitle': '小街日常 · Alleyday',
  'app.loadingCanvas': '正在鋪設暖米小街…',
  'app.webglError': '無法初始化 3D 街道畫布，請重新整理或檢查瀏覽器 WebGL 支援。',

  // Top HUD & Banners
  'hud.editStreetName': '點擊修改街名',
  'hud.streetNamePlaceholder': '輸入小街名稱',
  'hud.save': '儲存',
  'hud.cancel': '取消',
  'hud.close': '關閉',
  'hud.todayLit': '今日亮燈',
  'hud.shareAria': '拍明信片與營業收據',
  'hud.settingsAria': '小街設定與備份',
  'hud.allLitBanner': '今晚的小街，全部營業中 ✨',
  'hud.demoBanner': '試玩示範街（不影響本機資料）',
  'hud.demoFallbackBanner': '連結略有破損，已為你切到試玩小街 ✨',
  'hud.visitBanner': '正在逛「{street}」的活體街角',
  'hud.startOwnShort': '蓋我的小街',
  'hud.skyPanelTitle': '手撥天光與氣象',
  'hud.skySliderLabel': '24H 天光時刻',
  'hud.presetMorning': '晨光 08:30',
  'hud.presetAfternoon': '午後 14:30',
  'hud.presetDusk': '黃昏 17:45',
  'hud.presetNight': '深夜 22:30',
  'hud.weatherClear': '☀️ 晴朗',
  'hud.weatherRain': '🌧️ 微雨',
  'hud.zoomOverview': '全景',
  'hud.zoomCloseup': '近景',
  'hud.stretchHatching': '色鉛筆斜線',
  'hud.stretchBreeze': '微風擺動',
  'hud.fpsIdle': 'IDLE 0 FPS',

  // Shop tags & world overlays
  'tag.open': '營業中',
  'tag.todayRest': '休息中',
  'tag.scheduledRest': '例行公休',
  'tag.vacantSlot': '招租中',
  'tag.bulletinBoard': '街角公佈欄',
  'tag.echoEnvelope': '橘貓叼來一封舊紙條',
  'tag.memoBadge': '今日有留一句話',

  // Bottom Dock
  'dock.addShop': '開新店',
  'dock.fullSlots': '已滿 6 店',
  'dock.journal': '日誌本',
  'dock.sky': '天光',
  'dock.addMemo': '便利貼',
  'dock.afterLightPrompt': '開張了！順手留一句話？',
  'dock.afterLightAction': '寫一句',
  'dock.visitCta': '我也想蓋一條自己的小街 →',
  'dock.demoStartCta': '開始蓋自己的小街 →',

  // Shop Detail & Editor
  'shop.newTitle': '在空地開一家新店',
  'shop.editTitle': '編輯店鋪設定',
  'shop.chooseArchetype': '選擇街邊小店原型',
  'shop.nameLabel': '店名（Lv.3 起直排印上發光燈箱）',
  'shop.namePlaceholder': '例如：戒手搖大飯店、早安手沖攤',
  'shop.signboardPreview': '直式燈箱預覽：{text}',
  'shop.paletteLabel': '外牆與雨棚色票',
  'shop.scheduleLabel': '溫柔營業節奏（零罪惡感排程）',
  'shop.scheduleDaily': '每日營業',
  'shop.scheduleWeeklyN': '每週次數',
  'shop.scheduleWeekdays': '指定星期',
  'shop.weeklyTarget': '每週 {n} 次',
  'shop.createAction': '開幕擺攤！',
  'shop.saveChanges': '儲存修改',
  'shop.deleteShop': '收起這家店',
  'shop.deleteConfirm': '確定要收起《{name}》嗎？過往的小紙條與全街點燈紀念都會安全保留。',
  'shop.confirmDelete': '確定收起',
  'shop.lightUp': '點燈開張 ✨',
  'shop.litToday': '今日營業中 ✨',
  'shop.unlightToday': '改回休息',
  'shop.editButton': '編輯',
  'shop.addShopMemo': '在門口小黑板寫一句',
  'shop.totalLights': '累計營業 {count} 次',
  'shop.weeklyProgress': '本週已開張 {done}/{target} 次',
  'shop.nextLevelHint': '再點燈 {remaining} 次升至 Lv.{next}（{tier}）',
  'shop.maxLevelHint': '已成為滿月街區風格地標 ★',
  'shop.blackboardTitle': '門口小黑板營業日誌',
  'shop.blackboardEmpty': '還沒有留下營業小語，點燈後順手寫一句給未來的自己吧。',
  'shop.toastLeveledUp': '🎉 《{name}》升級為 Lv.{level} {tier}！',
  'shop.toastWelcomeBack': '🏮 重新開張！老顧客歡迎《{name}》回來',
  'shop.toastPropUnlocked': '✨ 街角新彩蛋解鎖：{emoji} {label}',
  'shop.toastAllLit': '✨ 今晚的小街，全部營業中！',

  // Quick Memo Sheet
  'memo.title': '貼一張生活小紙條',
  'memo.subtitle': '純短文心情與日常碎念，無待辦壓力（上限 140 字）',
  'memo.targetLabel': '貼到哪裡？',
  'memo.targetBulletin': '📌 街角公佈欄',
  'memo.placeholderShop': '在《{name}》的小黑板留下一句話…',
  'memo.placeholderBulletin': '隨手記下今天的小事、心情或靈感…',
  'memo.submit': '貼上小紙條',
  'memo.toastSaved': '已輕輕貼好小紙條 ✨',

  // Journal Drawer
  'journal.title': '小街日誌本',
  'journal.subtitle': '累計 {count} 張生活小紙條',
  'journal.searchPlaceholder': '搜尋關鍵字、日期或店名…',
  'journal.filterAll': '全部',
  'journal.filterBulletin': '街角公佈欄',
  'journal.empty': '這頁還留白著，想到什麼隨時貼一張小紙條吧。',
  'journal.deleteAria': '刪除紙條',

  // Memory Echo Modal
  'echo.badge': '雨夜街角回音',
  'echo.fromShop': '{when}，你在《{shop}》寫下：',
  'echo.fromBulletin': '{when}，你在街角公佈欄貼上：',
  'echo.patButton': '拍拍當時的自己 ♥',
  'echo.keepForLater': '晚點再看',
  'echo.footerHint': '拍拍後這張紙條會安心歇息 14 天，不重複打擾。',
  'echo.toastPatted': '暖愛心已送回屋頂 ♥',

  // Share Modal
  'share.title': '拍下今天的小街',
  'share.subtitle': '純街景明信片 · 巷口人格營業收據 · 零後端活體街角邀請函',
  'share.tabPostcard': '🖼️ 純街景明信片',
  'share.tabReceipt': '🧾 小街營業收據',
  'share.aspect916': '9:16 限動直幅',
  'share.aspect45': '4:5 貼文直幅',
  'share.rendering': '正在顯影溫暖紙框…',
  'share.postcardNote': '純街景明信片會自動隱藏所有私人小紙條文字。',
  'share.includeQuoteTitle': '附上精選一句話摘錄',
  'share.includeQuoteHint': '預設隱藏以防手滑外洩隱私；目前巷口人格：《{persona}》',
  'share.quoteSelectLabel': '選擇要印在收據上的一句話',
  'share.noMemoForQuote': '目前尚無可摘錄的小紙條',
  'share.downloadPostcard': '下載明信片 PNG',
  'share.downloadReceipt': '下載營業收據 PNG',
  'share.liveLinkTitle': '活體街角邀請函（#v= 零後端 · 絕不含私人備忘）',
  'share.copyLink': '一鍵複製連結',
  'share.copiedLink': '已複製連結 ✓',
  'share.liveLinkTip': '朋友點開即可直接撥動天光、戳橘貓，並一鍵蓋自己的小街！',

  // Settings & Handbook Modal
  'settings.title': '小街手冊與備份',
  'settings.languageTitle': '顯示語言 / Language',
  'settings.replayTitle': '今日亮燈 3 秒重播',
  'settings.replayDesc': '逐一點亮今天已開張的小店，方便錄影分享。',
  'settings.replayButton': '播放今日重播',
  'settings.replayEmpty': '今天還沒點亮任何小店喔，先點亮一家再來重播吧！',
  'settings.propsTitle': '全街公共小物進度（累計 {count} 盞）',
  'settings.propUnlocked': '已駐點',
  'settings.propRemaining': '還差 {remaining} 盞',
  'settings.demoTitle': '官網示範街預覽',
  'settings.demoDesc': '切換到 3 店滿氛圍示範街試玩，完全不覆蓋你的本機資料。',
  'settings.demoEnter': '預覽 ?demo=1 示範街',
  'settings.demoReturn': '回到我的小街',
  'settings.backupTitle': '本機資料 JSON 備份',
  'settings.backupDesc': '所有資料安全存在你的裝置上；換裝置或防清除快取可隨時匯出備份。',
  'settings.exportJson': '匯出 JSON 備份',
  'settings.importJson': '匯入 JSON 還原',
  'settings.exportSuccess': '已下載小街備份檔 ✨',
  'settings.importSuccess': '備份還原成功！歡迎回到你的小街 ✨',
  'settings.importFailed': '匯入失敗：{error}',

  // Animals tap toast / subtle labels
  'animal.cat': '橘貓呼嚕嚕 ♥',
  'animal.shiba': '小柴搖搖尾巴 🐾',
  'animal.calico': '三花貓伸懶腰 ♥',
  'animal.sparrow': '啾啾！早安麻雀 ♪',

  // Postcard & Receipt Canvas strings
  'canvas.allLitPill': '✨ 今晚的小街全部營業中 ({lit}/{total})',
  'canvas.litCountPill': '🏮 今日亮燈 {lit}/{total}',
  'canvas.cornerStampTop': '小街日常',
  'canvas.cornerStampBottom': 'ALLEYDAY',
  'canvas.receiptSubheader': 'ALLEYDAY · NEIGHBORHOOD RECEIPT',
  'canvas.receiptTitle': '小街營業收據',
  'canvas.rowTotalLights': '累計點亮街燈',
  'canvas.valTotalLights': '{count} 盞',
  'canvas.rowActiveDays': '小街亮燈足跡',
  'canvas.valActiveDays': '{count} 個日常',
  'canvas.rowTopShop': '最常點燈愛店',
  'canvas.valTopShop': '{emoji} {name} ({count}次)',
  'canvas.rowUsualTime': '常出沒點燈時段',
  'canvas.personaHeader': 'NEIGHBORHOOD PERSONA / 巷口人格',
  'canvas.personaTitleWrap': '《{title}》',
  'canvas.stampTop': '巷 口 認 證',
  'canvas.stampBottom': '★ 小街日常 ★',
  'canvas.quoteFromShop': '來自《{shop}》小黑板',
  'canvas.quoteFromBulletin': '來自街角便利貼',
  'canvas.quoteWrap': '「{text}」',
  'canvas.barcodeFooter': 'ALLEYDAY · NO.{serial} · THANK YOU FOR LIGHTING UP',
  'canvas.fallbackScene': '小街風景預覽',
} as const;

export type TranslationKey = keyof typeof MESSAGES_ZH_TW;

const MESSAGES_JA: Record<TranslationKey, string> = {
  'app.name': '路地裏デイズ',
  'app.pageTitle': '路地裏デイズ · Alleyday',
  'app.loadingCanvas': 'あたたかな路地裏を準備中…',
  'app.webglError': '3Dキャンバスを初期化できませんでした。ブラウザのWebGL設定をご確認ください。',

  // Top HUD & Banners
  'hud.editStreetName': '通りの名前を編集',
  'hud.streetNamePlaceholder': '路地裏の名前を入力',
  'hud.save': '保存',
  'hud.cancel': 'キャンセル',
  'hud.close': '閉じる',
  'hud.todayLit': '本日の点灯',
  'hud.shareAria': 'ポストカードと営業レシートを撮る',
  'hud.settingsAria': '路地裏手帳とバックアップ',
  'hud.allLitBanner': '今夜の路地裏、全店オープン中 ✨',
  'hud.demoBanner': '体験デモ通り（本データは変更されません）',
  'hud.demoFallbackBanner': 'リンクが途切れていたためデモ通りを開きました ✨',
  'hud.visitBanner': '「{street}」の路地裏をお散歩中',
  'hud.startOwnShort': '自分の通りを作る',
  'hud.skyPanelTitle': '空の色とお天気',
  'hud.skySliderLabel': '24時間 そらスライダー',
  'hud.presetMorning': '朝陽 08:30',
  'hud.presetAfternoon': '昼下がり 14:30',
  'hud.presetDusk': '夕暮れ 17:45',
  'hud.presetNight': '深夜 22:30',
  'hud.weatherClear': '☀️ 晴れ',
  'hud.weatherRain': '🌧️ 小雨',
  'hud.zoomOverview': '全体',
  'hud.zoomCloseup': 'ズーム',
  'hud.stretchHatching': '色鉛筆ハッチング',
  'hud.stretchBreeze': 'そよ風ゆらぎ',
  'hud.fpsIdle': 'IDLE 0 FPS',

  // Shop tags & world overlays
  'tag.open': '営業中',
  'tag.todayRest': 'おやすみ',
  'tag.scheduledRest': '定休日',
  'tag.vacantSlot': 'テナント募集中',
  'tag.bulletinBoard': '街角の掲示板',
  'tag.echoEnvelope': '茶トラ猫が昔のメモを運んできました',
  'tag.memoBadge': '今日のひとことあり',

  // Bottom Dock
  'dock.addShop': 'お店を開く',
  'dock.fullSlots': '満席 (6店)',
  'dock.journal': '日記帳',
  'dock.sky': 'そら',
  'dock.addMemo': 'ふせん',
  'dock.afterLightPrompt': 'オープンしました！ひとこと残しますか？',
  'dock.afterLightAction': 'メモする',
  'dock.visitCta': 'わたしの路地裏も作ってみる →',
  'dock.demoStartCta': '自分の路地裏をはじめる →',

  // Shop Detail & Editor
  'shop.newTitle': '空き地に新しいお店を開く',
  'shop.editTitle': 'お店の設定を編集',
  'shop.chooseArchetype': 'お店のタイプを選ぶ',
  'shop.nameLabel': 'お店の名前（Lv.3から縦看板に点灯します）',
  'shop.namePlaceholder': '例：街角珈琲、深夜ラーメン、雨音書店',
  'shop.signboardPreview': '縦看板プレビュー：{text}',
  'shop.paletteLabel': '外壁とテントの色合い',
  'shop.scheduleLabel': 'やさしい営業ペース（罪悪感ゼロ）',
  'shop.scheduleDaily': '毎日営業',
  'shop.scheduleWeeklyN': '週の回数',
  'shop.scheduleWeekdays': '曜日指定',
  'shop.weeklyTarget': '週 {n} 回',
  'shop.createAction': '屋台をオープン！',
  'shop.saveChanges': '変更を保存',
  'shop.deleteShop': 'このお店をたたむ',
  'shop.deleteConfirm': '《{name}》をたたみますか？これまでのメモや累計点灯の思い出はそのまま残ります。',
  'shop.confirmDelete': 'たたむ',
  'shop.lightUp': 'あかりを灯す ✨',
  'shop.litToday': '本日営業中 ✨',
  'shop.unlightToday': 'おやすみに戻す',
  'shop.editButton': '編集',
  'shop.addShopMemo': '店頭の黒板にひとこと書く',
  'shop.totalLights': '累計オープン {count} 回',
  'shop.weeklyProgress': '今週の営業 {done}/{target} 回',
  'shop.nextLevelHint': 'あと {remaining} 回点灯で Lv.{next}（{tier}）へ',
  'shop.maxLevelHint': '街のランドマークになりました ★',
  'shop.blackboardTitle': '店頭黒板の営業メモ',
  'shop.blackboardEmpty': 'まだメモはありません。あかりを灯したあとに、未来の自分へひとことどうぞ。',
  'shop.toastLeveledUp': '🎉 《{name}》が Lv.{level} {tier} に成長しました！',
  'shop.toastWelcomeBack': '🏮 おかえりなさい！常連さんが《{name}》の再開を待っていました',
  'shop.toastPropUnlocked': '✨ 路地裏に新しい風景が増えました：{emoji} {label}',
  'shop.toastAllLit': '✨ 今夜の路地裏、全店オープン中！',

  // Quick Memo Sheet
  'memo.title': 'ちいさなふせんを貼る',
  'memo.subtitle': 'ToDoなしの気ままなひとことメモ（140文字まで）',
  'memo.targetLabel': 'どこに貼る？',
  'memo.targetBulletin': '📌 街角の掲示板',
  'memo.placeholderShop': '《{name}》の黒板に今日のひとことを…',
  'memo.placeholderBulletin': '今日の気分やちいさな発見をそっと書き留めて…',
  'memo.submit': 'ふせんを貼る',
  'memo.toastSaved': 'ふせんをそっと貼りました ✨',

  // Journal Drawer
  'journal.title': '路地裏の日記帳',
  'journal.subtitle': 'ぜんぶで {count} 枚のふせん',
  'journal.searchPlaceholder': 'キーワード・日付・お店の名前で探す…',
  'journal.filterAll': 'すべて',
  'journal.filterBulletin': '街角の掲示板',
  'journal.empty': 'このページはまだ真っ白です。気が向いたときにふせんを貼ってみましょう。',
  'journal.deleteAria': 'メモを削除',

  // Memory Echo Modal
  'echo.badge': '雨夜の路地裏エコー',
  'echo.fromShop': '{when}、《{shop}》に書いたひとこと：',
  'echo.fromBulletin': '{when}、街角の掲示板に貼ったふせん：',
  'echo.patButton': 'あの日の自分をなでる ♥',
  'echo.keepForLater': 'あとで読む',
  'echo.footerHint': 'なでたメモは14日間そっとお休みします。',
  'echo.toastPatted': '屋根の上にあたたかなハートが届きました ♥',

  // Share Modal
  'share.title': '今日の路地裏を撮る',
  'share.subtitle': '街角ポストカード・路地裏営業レシート・生きた招待リンク',
  'share.tabPostcard': '🖼️ ポストカード',
  'share.tabReceipt': '🧾 営業レシート',
  'share.aspect916': '9:16 ストーリーズ',
  'share.aspect45': '4:5 投稿サイズ',
  'share.rendering': '紙のフレームを現像中…',
  'share.postcardNote': 'ポストカードには個人のメモ文字は一切印字されません。',
  'share.includeQuoteTitle': 'お気に入りのひとことを載せる',
  'share.includeQuoteHint': 'プライバシー保護のため初期はオフです｜診断タイプ：《{persona}》',
  'share.quoteSelectLabel': 'レシートに載せるひとことを選ぶ',
  'share.noMemoForQuote': '載せられるメモがまだありません',
  'share.downloadPostcard': 'ポストカード PNG を保存',
  'share.downloadReceipt': '営業レシート PNG を保存',
  'share.liveLinkTitle': '生きた路地裏リンク（#v= サーバー不要・メモ非公開）',
  'share.copyLink': 'リンクをコピー',
  'share.copiedLink': 'コピーしました ✓',
  'share.liveLinkTip': '開くだけで空の色を動かしたり、猫をなでたりできます！',

  // Settings & Handbook Modal
  'settings.title': '路地裏手帳とバックアップ',
  'settings.languageTitle': '表示言語 / Language',
  'settings.replayTitle': '本日の点灯 3秒リプレイ',
  'settings.replayDesc': '今日オープンしたお店を順番に灯し直します。録画シェアにもぴったり。',
  'settings.replayButton': '3秒リプレイを再生',
  'settings.replayEmpty': '今日はまだ点灯したお店がありません。まずは1軒あかりを灯しましょう！',
  'settings.propsTitle': '街角コレクション（累計 {count} 灯）',
  'settings.propUnlocked': '設置済み',
  'settings.propRemaining': 'あと {remaining} 灯',
  'settings.demoTitle': 'デモ通りプレビュー',
  'settings.demoDesc': '本データを傷つけず、3店舗が並ぶ体験通りを眺められます。',
  'settings.demoEnter': '?demo=1 デモ通りを見る',
  'settings.demoReturn': '自分の路地裏へ戻る',
  'settings.backupTitle': 'ローカルデータ JSON バックアップ',
  'settings.backupDesc': 'データは端末内に保存されます。機種変更や万一の備えに書き出せます。',
  'settings.exportJson': 'JSON を書き出す',
  'settings.importJson': 'JSON から復元',
  'settings.exportSuccess': 'バックアップファイルを保存しました ✨',
  'settings.importSuccess': 'バックアップを復元しました！おかえりなさい ✨',
  'settings.importFailed': '復元できませんでした：{error}',

  // Animals tap toast / subtle labels
  'animal.cat': '茶トラ猫がごろごろ ♥',
  'animal.shiba': '柴犬がしっぽをふりふり 🐾',
  'animal.calico': '三毛猫がのび〜 ♥',
  'animal.sparrow': 'ちゅんちゅん！おはようスズメ ♪',

  // Postcard & Receipt Canvas strings
  'canvas.allLitPill': '✨ 今夜の路地裏 全店オープン中 ({lit}/{total})',
  'canvas.litCountPill': '🏮 本日の点灯 {lit}/{total}',
  'canvas.cornerStampTop': '路地裏デイズ',
  'canvas.cornerStampBottom': 'ALLEYDAY',
  'canvas.receiptSubheader': 'ALLEYDAY · ROJIURA RECEIPT',
  'canvas.receiptTitle': '路地裏の営業レシート',
  'canvas.rowTotalLights': '累計点灯回数',
  'canvas.valTotalLights': '{count} 灯',
  'canvas.rowActiveDays': '路地裏のあゆみ',
  'canvas.valActiveDays': '{count} 日間',
  'canvas.rowTopShop': 'いちばん灯したお店',
  'canvas.valTopShop': '{emoji} {name} ({count}回)',
  'canvas.rowUsualTime': 'よく灯す時間帯',
  'canvas.personaHeader': 'NEIGHBORHOOD PERSONA / 路地裏タイプ',
  'canvas.personaTitleWrap': '《{title}》',
  'canvas.stampTop': '路地裏認定',
  'canvas.stampBottom': '★ 路地裏デイズ ★',
  'canvas.quoteFromShop': '《{shop}》の黒板より',
  'canvas.quoteFromBulletin': '街角の掲示板より',
  'canvas.quoteWrap': '「{text}」',
  'canvas.barcodeFooter': 'ALLEYDAY · NO.{serial} · THANK YOU FOR LIGHTING UP',
  'canvas.fallbackScene': '路地裏プレビュー',
};

const MESSAGES_EN: Record<TranslationKey, string> = {
  'app.name': 'Alleyday',
  'app.pageTitle': 'Alleyday · Cozy Street Habits',
  'app.loadingCanvas': 'Setting up your cozy alley…',
  'app.webglError': 'Could not initialize the 3D street canvas. Please refresh or check WebGL support.',

  // Top HUD & Banners
  'hud.editStreetName': 'Rename your street',
  'hud.streetNamePlaceholder': 'Name your street',
  'hud.save': 'Save',
  'hud.cancel': 'Cancel',
  'hud.close': 'Close',
  'hud.todayLit': 'Lit today',
  'hud.shareAria': 'Postcard & receipt camera',
  'hud.settingsAria': 'Street handbook & backup',
  'hud.allLitBanner': 'Every shop on your alley is glowing tonight ✨',
  'hud.demoBanner': 'Demo Alley (your local data stays untouched)',
  'hud.demoFallbackBanner': 'Share link was trimmed — opened the Demo Alley instead ✨',
  'hud.visitBanner': 'Strolling through "{street}"',
  'hud.startOwnShort': 'Build Mine',
  'hud.skyPanelTitle': 'Sky & Weather',
  'hud.skySliderLabel': '24H Sky Scrubber',
  'hud.presetMorning': 'Morning 08:30',
  'hud.presetAfternoon': 'Afternoon 14:30',
  'hud.presetDusk': 'Dusk 17:45',
  'hud.presetNight': 'Night 22:30',
  'hud.weatherClear': '☀️ Clear',
  'hud.weatherRain': '🌧️ Drizzle',
  'hud.zoomOverview': 'Wide',
  'hud.zoomCloseup': 'Close',
  'hud.stretchHatching': 'Pencil Hatch',
  'hud.stretchBreeze': 'Gentle Breeze',
  'hud.fpsIdle': 'IDLE 0 FPS',

  // Shop tags & world overlays
  'tag.open': 'Open',
  'tag.todayRest': 'Resting',
  'tag.scheduledRest': 'Day Off',
  'tag.vacantSlot': 'For Rent',
  'tag.bulletinBoard': 'Corner Board',
  'tag.echoEnvelope': 'The tabby brought back an old note',
  'tag.memoBadge': 'Note left today',

  // Bottom Dock
  'dock.addShop': 'New Shop',
  'dock.fullSlots': '6/6 Full',
  'dock.journal': 'Journal',
  'dock.sky': 'Sky',
  'dock.addMemo': 'Note',
  'dock.afterLightPrompt': 'Open for business! Leave a quick note?',
  'dock.afterLightAction': 'Write',
  'dock.visitCta': 'Build my own cozy alley →',
  'dock.demoStartCta': 'Start my own street →',

  // Shop Detail & Editor
  'shop.newTitle': 'Open a New Street Shop',
  'shop.editTitle': 'Edit Shop Details',
  'shop.chooseArchetype': 'Pick a Shop Archetype',
  'shop.nameLabel': 'Shop Name (glows on vertical sign at Lv.3+)',
  'shop.namePlaceholder': 'e.g. Morning Brew, Midnight Ramen',
  'shop.signboardPreview': 'Vertical sign preview: {text}',
  'shop.paletteLabel': 'Wall & Awning Palette',
  'shop.scheduleLabel': 'Gentle Rhythm (zero-guilt schedule)',
  'shop.scheduleDaily': 'Daily',
  'shop.scheduleWeeklyN': 'Weekly Goal',
  'shop.scheduleWeekdays': 'Pick Days',
  'shop.weeklyTarget': '{n}x / week',
  'shop.createAction': 'Open Cart!',
  'shop.saveChanges': 'Save Changes',
  'shop.deleteShop': 'Close This Shop',
  'shop.deleteConfirm': 'Close "{name}"? All past notes and total street lights stay safely kept.',
  'shop.confirmDelete': 'Close Shop',
  'shop.lightUp': 'Light Up Shop ✨',
  'shop.litToday': 'Open Tonight ✨',
  'shop.unlightToday': 'Set to Rest',
  'shop.editButton': 'Edit',
  'shop.addShopMemo': 'Write on shop blackboard',
  'shop.totalLights': '{count} total lights',
  'shop.weeklyProgress': '{done}/{target} this week',
  'shop.nextLevelHint': '{remaining} more to Lv.{next} ({tier})',
  'shop.maxLevelHint': 'Full Neighborhood Landmark ★',
  'shop.blackboardTitle': 'Shop Blackboard Notes',
  'shop.blackboardEmpty': 'No notes yet. Leave a short thought next time you light up.',
  'shop.toastLeveledUp': '🎉 "{name}" grew to Lv.{level} {tier}!',
  'shop.toastWelcomeBack': '🏮 Welcome back! Regulars missed "{name}"',
  'shop.toastPropUnlocked': '✨ New street charm unlocked: {emoji} {label}',
  'shop.toastAllLit': '✨ Your whole alley is lit tonight!',

  // Quick Memo Sheet
  'memo.title': 'Stick a Quick Note',
  'memo.subtitle': 'Short thoughts only — no checkboxes, no pressure (max 140 chars)',
  'memo.targetLabel': 'Pin where?',
  'memo.targetBulletin': '📌 Corner Bulletin Board',
  'memo.placeholderShop': 'Leave a line on "{name}" blackboard…',
  'memo.placeholderBulletin': 'Jot down a tiny moment or feeling from today…',
  'memo.submit': 'Pin Note',
  'memo.toastSaved': 'Pinned your cozy note ✨',

  // Journal Drawer
  'journal.title': 'Alley Journal',
  'journal.subtitle': '{count} little notes collected',
  'journal.searchPlaceholder': 'Search words, dates, or shops…',
  'journal.filterAll': 'All',
  'journal.filterBulletin': 'Corner Board',
  'journal.empty': 'A quiet blank page. Pin a little note whenever the mood strikes.',
  'journal.deleteAria': 'Delete note',

  // Memory Echo Modal
  'echo.badge': 'Rainy Night Echo',
  'echo.fromShop': '{when}, you wrote at "{shop}":',
  'echo.fromBulletin': '{when}, you pinned on the Corner Board:',
  'echo.patButton': 'Pat my past self ♥',
  'echo.keepForLater': 'Maybe later',
  'echo.footerHint': 'Once patted, this note rests peacefully for 14 days.',
  'echo.toastPatted': 'Sent a warm heart to the rooftop ♥',

  // Share Modal
  'share.title': 'Capture Your Alley',
  'share.subtitle': 'Pure Street Postcard · Neighborhood Receipt · Live Invite Link',
  'share.tabPostcard': '🖼️ Postcard',
  'share.tabReceipt': '🧾 Alley Receipt',
  'share.aspect916': '9:16 Story',
  'share.aspect45': '4:5 Post',
  'share.rendering': 'Developing warm paper print…',
  'share.postcardNote': 'Postcards automatically hide all personal notes for privacy.',
  'share.includeQuoteTitle': 'Include one featured note',
  'share.includeQuoteHint': 'Hidden by default for privacy · Persona: {persona}',
  'share.quoteSelectLabel': 'Pick a note to print on the receipt',
  'share.noMemoForQuote': 'No notes available to feature yet',
  'share.downloadPostcard': 'Download Postcard PNG',
  'share.downloadReceipt': 'Download Receipt PNG',
  'share.liveLinkTitle': 'Live Alley Link (#v= zero-backend · zero private notes)',
  'share.copyLink': 'Copy Link',
  'share.copiedLink': 'Copied ✓',
  'share.liveLinkTip': 'Friends can scrub the sky, pet the cat, and start their own alley!',

  // Settings & Handbook Modal
  'settings.title': 'Street Handbook & Backup',
  'settings.languageTitle': 'Language / 語言',
  'settings.replayTitle': "Today's 3s Lighting Replay",
  'settings.replayDesc': 'Watch every shop you lit today glow one by one — great for Reels.',
  'settings.replayButton': 'Play 3s Replay',
  'settings.replayEmpty': 'Light up at least one shop today to watch the replay!',
  'settings.propsTitle': 'Street Landmarks ({count} total lights)',
  'settings.propUnlocked': 'Unlocked',
  'settings.propRemaining': '{remaining} more',
  'settings.demoTitle': 'Demo Street Preview',
  'settings.demoDesc': 'Explore a lively 3-shop alley without touching your saved data.',
  'settings.demoEnter': 'Preview ?demo=1 Alley',
  'settings.demoReturn': 'Back to My Alley',
  'settings.backupTitle': 'Local JSON Backup',
  'settings.backupDesc': 'Everything lives privately on your device. Export anytime to back up.',
  'settings.exportJson': 'Export JSON',
  'settings.importJson': 'Import JSON',
  'settings.exportSuccess': 'Backup JSON downloaded ✨',
  'settings.importSuccess': 'Street restored from backup ✨',
  'settings.importFailed': 'Import failed: {error}',

  // Animals tap toast / subtle labels
  'animal.cat': 'Tabby purrs softly ♥',
  'animal.shiba': 'Shiba wags happily 🐾',
  'animal.calico': 'Calico stretches lazily ♥',
  'animal.sparrow': 'Chirp chirp! Good morning ♪',

  // Postcard & Receipt Canvas strings
  'canvas.allLitPill': '✨ All shops glowing tonight ({lit}/{total})',
  'canvas.litCountPill': '🏮 Lit today {lit}/{total}',
  'canvas.cornerStampTop': 'ALLEYDAY',
  'canvas.cornerStampBottom': 'COZY STREET',
  'canvas.receiptSubheader': 'ALLEYDAY · NEIGHBORHOOD RECEIPT',
  'canvas.receiptTitle': 'ALLEYDAY RECEIPT',
  'canvas.rowTotalLights': 'TOTAL LIGHTS LIT',
  'canvas.valTotalLights': '{count} lights',
  'canvas.rowActiveDays': 'DAYS ON THE ALLEY',
  'canvas.valActiveDays': '{count} days',
  'canvas.rowTopShop': 'FAVORITE SHOP',
  'canvas.valTopShop': '{emoji} {name} ({count}x)',
  'canvas.rowUsualTime': 'USUAL LIGHTING TIME',
  'canvas.personaHeader': 'NEIGHBORHOOD PERSONA',
  'canvas.personaTitleWrap': '{title}',
  'canvas.stampTop': 'CERTIFIED',
  'canvas.stampBottom': '★ ALLEYDAY ★',
  'canvas.quoteFromShop': 'From "{shop}" blackboard',
  'canvas.quoteFromBulletin': 'From Corner Board',
  'canvas.quoteWrap': '"{text}"',
  'canvas.barcodeFooter': 'ALLEYDAY · NO.{serial} · THANK YOU FOR LIGHTING UP',
  'canvas.fallbackScene': 'Alley Preview',
};

const MESSAGE_BUNDLES: Record<Locale, Record<TranslationKey, string>> = {
  'zh-TW': MESSAGES_ZH_TW,
  ja: MESSAGES_JA,
  en: MESSAGES_EN,
};

export function t(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const bundle = MESSAGE_BUNDLES[locale] ?? MESSAGES_ZH_TW;
  let template = bundle[key] ?? MESSAGES_ZH_TW[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

const ARCHETYPE_LOCALE_TEXT: Record<
  Locale,
  Record<
    ArchetypeId,
    {
      label: string;
      defaultShopName: string;
      recommendedHabits: string[];
      tierNames: Record<ShopLevel, string>;
    }
  >
> = {
  'zh-TW': {
    coffee: {
      label: '街角咖啡飲品屋',
      defaultShopName: '早安手沖攤',
      recommendedHabits: ['喝水', '早起', '戒手搖', '冥想', '維他命'],
      tierNames: {
        1: '街邊手沖攤車',
        2: '騎樓外帶吧',
        3: '二樓木窗咖啡館',
        4: '轉角斜頂咖啡地標',
      },
    },
    diner: {
      label: '暖心深夜食堂',
      defaultShopName: '深夜麵攤',
      recommendedHabits: ['自煮', '健康飲食', '記帳', '居家整理', '早點睡'],
      tierNames: {
        1: '紅白暖簾麵攤車',
        2: '騎樓暖心小吃館',
        3: '二樓老宅食堂',
        4: '紅燈籠街角名店',
      },
    },
    bookstore: {
      label: '獨立小書店',
      defaultShopName: '巷尾小書店',
      recommendedHabits: ['閱讀', '寫作', '語言學習', '專注 25 分', '寫日記'],
      tierNames: {
        1: '階梯書報推車',
        2: '騎樓暖光櫥窗書店',
        3: '二樓陽台閱讀室',
        4: '斜頂閣樓獨立書店',
      },
    },
    botanical: {
      label: '單車植栽生活館',
      defaultShopName: '光合植栽舖',
      recommendedHabits: ['散步', '運動', '伸展', '整理房間', '日常保養'],
      tierNames: {
        1: '單車花草推車',
        2: '騎樓單車盆栽舖',
        3: '二樓玻璃溫室陽台',
        4: '轉角玻璃花屋地標',
      },
    },
  },
  ja: {
    coffee: {
      label: '街角コーヒースタンド',
      defaultShopName: '朝の一杯珈琲',
      recommendedHabits: ['お水を飲む', '早起き', '甘い飲み物ひかえめ', '深呼吸', 'ビタミン'],
      tierNames: {
        1: '街角ドリップ屋台',
        2: '軒先コーヒースタンド',
        3: '二階木窓の純喫茶',
        4: '三角屋根の珈琲名店',
      },
    },
    diner: {
      label: 'あったか深夜食堂',
      defaultShopName: '深夜ラーメン',
      recommendedHabits: ['自炊', 'やさしい食事', '家計メモ', '片づけ', '早寝'],
      tierNames: {
        1: '赤白のれん屋台',
        2: '軒先のちいさな食堂',
        3: '二階古民家食堂',
        4: '赤提灯の路地裏名店',
      },
    },
    bookstore: {
      label: 'ちいさな独立書店',
      defaultShopName: '雨音書店',
      recommendedHabits: ['読書', '書く時間', '語学', '集中25分', '日記'],
      tierNames: {
        1: '木箱の本屋カート',
        2: '暖光のショーウィンドウ書店',
        3: '二階ベランダ読書室',
        4: '屋根裏の独立書店',
      },
    },
    botanical: {
      label: '自転車と観葉植物店',
      defaultShopName: 'みどり植物店',
      recommendedHabits: ['お散歩', 'ストレッチ', '運動', 'お部屋整え', 'セルフケア'],
      tierNames: {
        1: '花かご自転車カート',
        2: '軒先の鉢植えショップ',
        3: '二階ガラス温室テラス',
        4: '風車のある花屋ランドマーク',
      },
    },
  },
  en: {
    coffee: {
      label: 'Corner Coffee Stand',
      defaultShopName: 'Morning Brew',
      recommendedHabits: ['Hydrate', 'Wake Early', 'No Sugary Tea', 'Breathe', 'Vitamins'],
      tierNames: {
        1: 'Pour-Over Cart',
        2: 'Arcade Coffee Bar',
        3: '2F Timber Cafe',
        4: 'Corner Roastery Landmark',
      },
    },
    diner: {
      label: 'Midnight Noodle Diner',
      defaultShopName: 'Midnight Ramen',
      recommendedHabits: ['Home Cook', 'Healthy Meal', 'Budget', 'Tidy Up', 'Sleep On Time'],
      tierNames: {
        1: 'Noren Noodle Cart',
        2: 'Cozy Sidewalk Diner',
        3: '2F Heritage Eatery',
        4: 'Lantern Corner Diner',
      },
    },
    bookstore: {
      label: 'Indie Bookshop',
      defaultShopName: 'Rainy Books',
      recommendedHabits: ['Read', 'Write', 'Language', 'Focus 25m', 'Journal'],
      tierNames: {
        1: 'Rolling Book Cart',
        2: 'Warm Window Bookshop',
        3: '2F Reading Balcony',
        4: 'Attic Book Landmark',
      },
    },
    botanical: {
      label: 'Bike & Plant Atelier',
      defaultShopName: 'Moss & Wheel',
      recommendedHabits: ['Walk', 'Workout', 'Stretch', 'Clean Room', 'Skincare'],
      tierNames: {
        1: 'Flower Bike Cart',
        2: 'Sidewalk Plant Shop',
        3: '2F Glass Greenhouse',
        4: 'Windmill Flower House',
      },
    },
  },
};

const PALETTE_LABELS: Record<Locale, Record<PaletteVariantId, string>> = {
  'zh-TW': {
    classic: '原味暖街',
    cream: '奶油杏仁',
    brick: '老磚赤陶',
    sage: '莫蘭迪綠',
    amber: '蜂蜜暖木',
    slate: '雨夜灰藍',
  },
  ja: {
    classic: '路地裏ベージュ',
    cream: 'ミルク杏仁',
    brick: '赤レンガ',
    sage: 'くすみグリーン',
    amber: 'はちみつ木目',
    slate: '雨夜ブルー',
  },
  en: {
    classic: 'Warm Alley',
    cream: 'Almond Cream',
    brick: 'Old Brick',
    sage: 'Morandi Sage',
    amber: 'Honey Wood',
    slate: 'Rainy Slate',
  },
};

const PROP_LOCALE_TEXT: Record<Locale, Record<PublicPropId, { label: string; description: string }>> = {
  'zh-TW': {
    lamp: { label: '復古街角路燈', description: '全街累計 5 次點燈解鎖，入夜自動亮起暖黃光暈' },
    bench: { label: '街角木質長椅', description: '全街累計 15 次點燈解鎖，給路人與自己歇腳的地方' },
    cat: { label: '避雨打盹橘貓', description: '全街累計 35 次點燈解鎖，雨夜會跑進暖光毯並叼回舊紙條' },
    vending: { label: '台式復古販賣機', description: '全街累計 70 次點燈解鎖，深夜街角永遠亮著暖光櫥窗' },
  },
  ja: {
    lamp: { label: 'レトロな街角街灯', description: '累計5回の点灯で開放。夕暮れから温かな光が灯ります' },
    bench: { label: '木の街角ベンチ', description: '累計15回の点灯で開放。ひと休みできるやさしい場所' },
    cat: { label: '雨宿りの茶トラ猫', description: '累計35回の点灯で開放。雨夜に昔のメモを運んでくれます' },
    vending: { label: 'レトロ自動販売機', description: '累計70回の点灯で開放。深夜もほっとする小さな明かり' },
  },
  en: {
    lamp: { label: 'Vintage Street Lamp', description: 'Unlocks at 5 total lights. Glows warmly after dusk.' },
    bench: { label: 'Wooden Alley Bench', description: 'Unlocks at 15 total lights. A cozy spot to pause.' },
    cat: { label: 'Shelter-Seeking Tabby', description: 'Unlocks at 35 total lights. Brings back old notes on rainy nights.' },
    vending: { label: 'Retro Vending Machine', description: 'Unlocks at 70 total lights. A midnight beacon on the corner.' },
  },
};

const WEEKDAY_SHORT: Record<Locale, readonly string[]> = {
  'zh-TW': ['日', '一', '二', '三', '四', '五', '六'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

const WEEKDAY_FULL: Record<Locale, readonly string[]> = {
  'zh-TW': ['週日', '週一', '週二', '週三', '週四', '週五', '週六'],
  ja: ['日曜', '月曜', '火曜', '水曜', '木曜', '金曜', '土曜'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function getWeekdayShortLabels(locale: Locale): readonly string[] {
  return WEEKDAY_SHORT[locale] ?? WEEKDAY_SHORT['zh-TW'];
}

export function getLocalizedArchetypeText(archetype: ArchetypeId, locale: Locale) {
  return (ARCHETYPE_LOCALE_TEXT[locale] ?? ARCHETYPE_LOCALE_TEXT['zh-TW'])[archetype];
}

export function getLocalizedPaletteLabel(variant: PaletteVariantId, locale: Locale): string {
  return (PALETTE_LABELS[locale] ?? PALETTE_LABELS['zh-TW'])[variant];
}

export function getLocalizedPublicPropText(propId: PublicPropId, locale: Locale) {
  return (PROP_LOCALE_TEXT[locale] ?? PROP_LOCALE_TEXT['zh-TW'])[propId];
}

export function getLocalizedHourPeriod(hour: number, locale: Locale): string {
  const h = ((hour % 24) + 24) % 24;
  if (locale === 'ja') {
    if (h >= 5 && h < 11) return '朝';
    if (h >= 11 && h < 14) return '昼';
    if (h >= 14 && h < 17.5) return '午後';
    if (h >= 17.5 && h < 20.5) return '夕方';
    if (h >= 20.5 || h < 1) return '深夜';
    return '未明';
  }
  if (locale === 'en') {
    if (h >= 5 && h < 11.5) return 'Morning';
    if (h >= 11.5 && h < 14) return 'Midday';
    if (h >= 14 && h < 17.5) return 'Afternoon';
    if (h >= 17.5 && h < 20.5) return 'Evening';
    return 'Late Night';
  }
  if (h >= 5 && h < 11) return '早晨';
  if (h >= 11 && h < 14) return '午間';
  if (h >= 14 && h < 17.5) return '午後';
  if (h >= 17.5 && h < 20.5) return '傍晚';
  if (h >= 20.5 || h < 1) return '深夜';
  return '凌晨';
}

export function formatLocalizedWeatherLabel(
  hour: number,
  isRaining: boolean,
  locale: Locale
): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((((hour % 24) + 24) % 24 - h) * 60);
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = getLocalizedHourPeriod(hour, locale);
  if (locale === 'ja') {
    return isRaining ? `${hhmm} ${period}の小雨` : `${hhmm} ${period}`;
  }
  if (locale === 'en') {
    return isRaining ? `${hhmm} ${period} Drizzle` : `${hhmm} ${period}`;
  }
  return isRaining ? `${hhmm} ${period}微雨` : `${hhmm} ${period}`;
}

export function formatLocalizedDateLabel(locale: Locale, date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const w = (WEEKDAY_SHORT[locale] ?? WEEKDAY_SHORT['zh-TW'])[date.getDay()];

  if (locale === 'ja') {
    return `${y}.${m}.${d} (${w})`;
  }
  if (locale === 'en') {
    return `${MONTHS_EN[date.getMonth()]} ${date.getDate()}, ${y} · ${w}`;
  }
  return `${y}.${m}.${d} ${(WEEKDAY_FULL['zh-TW'])[date.getDay()]}`;
}

export function formatLocalizedEchoWhen(
  daysAgo: number,
  dayOfWeek: number,
  hourOfDay: number,
  locale: Locale
): string {
  const weekday = (WEEKDAY_FULL[locale] ?? WEEKDAY_FULL['zh-TW'])[dayOfWeek] ?? '';
  const period = getLocalizedHourPeriod(hourOfDay, locale);
  if (locale === 'ja') {
    return `${daysAgo}日前の${weekday}${period}`;
  }
  if (locale === 'en') {
    return `${daysAgo} days ago · ${weekday} ${period.toLowerCase()}`;
  }
  return `${daysAgo} 天前的${weekday}${period}`;
}

export function formatLocalizedScheduleLabel(rule: ScheduleRule, locale: Locale): string {
  if (rule.type === 'daily') {
    return t(locale, 'shop.scheduleDaily');
  }
  if (rule.type === 'weekly_n') {
    return t(locale, 'shop.weeklyTarget', { n: rule.target ?? 3 });
  }
  const days = rule.days ?? [1, 2, 3, 4, 5];
  if (days.length === 7) return t(locale, 'shop.scheduleDaily');
  const labels = days.map((d) => (WEEKDAY_SHORT[locale] ?? WEEKDAY_SHORT['zh-TW'])[d]);
  if (locale === 'en') {
    return labels.join(', ');
  }
  if (locale === 'ja') {
    return `毎週 ${labels.join('・')}`;
  }
  return `每週${labels.join('、')}`;
}

export function formatLocalizedUsualTime(
  avgHour: number | null,
  locale: Locale
): string {
  if (avgHour === null) {
    if (locale === 'ja') return '気ままに点灯中';
    if (locale === 'en') return 'Anytime Keeper';
    return '隨心點燈中';
  }
  const norm = ((avgHour % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = getLocalizedHourPeriod(norm, locale);
  return `${period} ${hhmm}`;
}

export function getDefaultStreetName(locale: Locale): string {
  if (locale === 'ja') return 'わたしの路地裏';
  if (locale === 'en') return 'My Alley';
  return '我的小街';
}

export function getDefaultShopFallbackName(locale: Locale): string {
  if (locale === 'ja') return '街角のお店';
  if (locale === 'en') return 'Corner Shop';
  return '街角小店';
}

export function getLocalizedBackupError(
  code: 'empty' | 'too_large' | 'invalid_json' | 'invalid_root' | 'wrong_app' | 'missing_shops',
  locale: Locale
): string {
  const map: Record<typeof code, Record<Locale, string>> = {
    empty: {
      'zh-TW': '備份內容為空，請選擇有效的 JSON 備份檔',
      ja: 'バックアップファイルが空です。有効な JSON を選んでください',
      en: 'Backup file is empty. Please choose a valid JSON file.',
    },
    too_large: {
      'zh-TW': '備份檔超過 5MB 上限，請確認檔案是否正確',
      ja: 'ファイルサイズが 5MB 上限を超えています',
      en: 'Backup file exceeds the 5MB limit.',
    },
    invalid_json: {
      'zh-TW': 'JSON 語法解析失敗，檔案可能不完整或已損毀',
      ja: 'JSON の読み込みに失敗しました。ファイルが破損している可能性があります',
      en: 'Could not parse JSON. The file may be incomplete or corrupted.',
    },
    invalid_root: {
      'zh-TW': '備份格式不符：預期為 JSON 物件',
      ja: 'フォーマットが不正です（JSON オブジェクトが必要です）',
      en: 'Invalid backup format: expected a JSON object.',
    },
    wrong_app: {
      'zh-TW': '這不是《小街日常》(Alleyday) 的備份檔案',
      ja: '路地裏デイズ (Alleyday) のバックアップファイルではありません',
      en: 'This is not an Alleyday backup file.',
    },
    missing_shops: {
      'zh-TW': '資料格式錯誤：缺少 shops 陣列',
      ja: 'データ形式エラー：shops 配列が見つかりません',
      en: 'Invalid data format: missing shops array.',
    },
  };
  return map[code][locale] ?? map[code]['zh-TW'];
}

export type { CheckinRecord };
