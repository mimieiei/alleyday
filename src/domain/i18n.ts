import type {
  ArchetypeId,
  Locale,
  PaletteVariantId,
  PublicPropId,
  ScheduleRule,
} from './types';
import {
  LOCALE_ZH_TW,
  type BackupErrorCode,
  type LocaleBundle,
  type TranslationKey,
} from './locales/zh-TW';
import { LOCALE_JA } from './locales/ja';
import { LOCALE_EN } from './locales/en';

export type { Locale, TranslationKey };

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

const LOCALE_BUNDLES: Record<Locale, LocaleBundle> = {
  'zh-TW': LOCALE_ZH_TW,
  ja: LOCALE_JA,
  en: LOCALE_EN,
};

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function getBundle(locale: Locale): LocaleBundle {
  return LOCALE_BUNDLES[locale] ?? LOCALE_ZH_TW;
}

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

export function t(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const bundle = getBundle(locale);
  let template = bundle.messages[key] ?? LOCALE_ZH_TW.messages[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

export function getWeekdayShortLabels(locale: Locale): readonly string[] {
  return getBundle(locale).weekdayShort;
}

export function getLocalizedArchetypeText(archetype: ArchetypeId, locale: Locale) {
  return getBundle(locale).archetypes[archetype];
}

export function getLocalizedPaletteLabel(variant: PaletteVariantId, locale: Locale): string {
  return getBundle(locale).palettes[variant];
}

export function getLocalizedPublicPropText(propId: PublicPropId, locale: Locale) {
  return getBundle(locale).props[propId];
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
  const w = getBundle(locale).weekdayShort[date.getDay()];

  if (locale === 'ja') {
    return `${y}.${m}.${d} (${w})`;
  }
  if (locale === 'en') {
    return `${MONTHS_EN[date.getMonth()]} ${date.getDate()}, ${y} · ${w}`;
  }
  return `${y}.${m}.${d} ${LOCALE_ZH_TW.weekdayFull[date.getDay()]}`;
}

export function formatLocalizedEchoWhen(
  daysAgo: number,
  dayOfWeek: number,
  hourOfDay: number,
  locale: Locale
): string {
  const weekday = getBundle(locale).weekdayFull[dayOfWeek] ?? '';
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
  switch (rule.type) {
    case 'daily':
      return t(locale, 'shop.scheduleDaily');
    case 'weekly_n':
      return t(locale, 'shop.weeklyTarget', { n: rule.target });
    case 'weekdays': {
      if (rule.days.length === 7) return t(locale, 'shop.scheduleDaily');
      const labels = rule.days.map((d) => getBundle(locale).weekdayShort[d]);
      if (locale === 'en') {
        return labels.join(', ');
      }
      if (locale === 'ja') {
        return `毎週 ${labels.join('・')}`;
      }
      return `每週${labels.join('、')}`;
    }
  }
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
  return getBundle(locale).defaultStreetName;
}

export function getDefaultShopFallbackName(locale: Locale): string {
  return getBundle(locale).defaultShopFallbackName;
}

export function getLocalizedBackupError(
  code: BackupErrorCode,
  locale: Locale
): string {
  return getBundle(locale).backupErrors[code] ?? LOCALE_ZH_TW.backupErrors[code];
}
