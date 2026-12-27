import { useState } from 'react';
import {
  SUPPORTED_LOCALES,
  formatLocalizedWeatherLabel,
  t,
  type Locale,
} from '../domain/i18n';
import {
  MAX_STREET_SLOTS,
  MAX_STREET_NAME_LENGTH,
  type AppMode,
  type StreetId,
  type ThemeId,
} from '../domain/types';
import { formatTimeOfDay } from '../engine/recipes/atmosphere';
import type { EngineStats, StretchFlags, ZoomMode } from '../engine/types';

export interface TopHudProps {
  locale: Locale;
  mode: AppMode;
  streetName: string;
  activeStreetId: StreetId;
  streetShopCounts: Record<StreetId, number>;
  themeId: ThemeId;
  timeOfDay: number;
  isRaining: boolean;
  zoomMode: ZoomMode;
  stretchFlags: StretchFlags;
  stats: EngineStats;
  litCount: number;
  scheduledCount: number;
  allScheduledOpenToday: boolean;
  shareFallbackTriggered: boolean;
  skyOpen: boolean;
  onToggleSkyOpen: () => void;
  onSelectLocale: (locale: Locale) => void;
  onSwitchStreet: (streetId: StreetId) => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onTimeOfDayChange: (hour: number) => void;
  onToggleRain: () => void;
  onToggleZoom: () => void;
  onToggleStretch: (key: keyof StretchFlags) => void;
  onRenameStreet: (nextName: string) => void;
  onOpenShare: () => void;
  onOpenSettings: () => void;
  onStartOwnStreet: () => void;
}

const SKY_PRESETS = [
  { key: 'hud.presetAfternoon' as const, hour: 14.5 },
  { key: 'hud.presetDusk' as const, hour: 17.75 },
  { key: 'hud.presetNight' as const, hour: 22.5 },
];

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeId;
  emoji: string;
  labelKey:
    | 'theme.taipei-daily'
    | 'theme.sakura-breeze'
    | 'theme.autumn-sun'
    | 'theme.snowy-night';
}> = [
  { id: 'taipei-daily', emoji: '🏮', labelKey: 'theme.taipei-daily' },
  { id: 'sakura-breeze', emoji: '🌸', labelKey: 'theme.sakura-breeze' },
  { id: 'autumn-sun', emoji: '🍁', labelKey: 'theme.autumn-sun' },
  { id: 'snowy-night', emoji: '❄️', labelKey: 'theme.snowy-night' },
];

const STREET_OPTIONS: ReadonlyArray<{
  id: StreetId;
  labelKey: 'street.main' | 'street.alley';
}> = [
  { id: 'main', labelKey: 'street.main' },
  { id: 'alley', labelKey: 'street.alley' },
];

function getWeatherEmoji(hour: number, isRaining: boolean): string {
  if (isRaining) return '🌧️';
  const norm = ((hour % 24) + 24) % 24;
  if (norm >= 19.0 || norm < 5.5) return '🌙';
  if (norm >= 16.5) return '🌇';
  if (norm < 8.0) return '🌤️';
  return '☀️';
}

export function TopHud({
  locale,
  mode,
  streetName,
  activeStreetId,
  streetShopCounts,
  themeId,
  timeOfDay,
  isRaining,
  zoomMode,
  stretchFlags,
  stats,
  litCount,
  scheduledCount,
  allScheduledOpenToday,
  shareFallbackTriggered,
  skyOpen,
  onToggleSkyOpen,
  onSelectLocale,
  onSwitchStreet,
  onSelectTheme,
  onTimeOfDayChange,
  onToggleRain,
  onToggleZoom,
  onToggleStretch,
  onRenameStreet,
  onOpenShare,
  onOpenSettings,
  onStartOwnStreet,
}: TopHudProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(streetName);
  const [langOpen, setLangOpen] = useState(false);

  const formattedTime = formatTimeOfDay(timeOfDay);
  const weatherLabel = formatLocalizedWeatherLabel(timeOfDay, isRaining, locale);
  const weatherEmoji = getWeatherEmoji(timeOfDay, isRaining);
  const currentLocaleOption =
    SUPPORTED_LOCALES.find((opt) => opt.id === locale) ?? SUPPORTED_LOCALES[0];

  const beginEditName = () => {
    if (mode === 'visit') return;
    setDraftName(streetName);
    setEditingName(true);
  };

  const commitName = () => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameStreet(trimmed);
    }
    setEditingName(false);
  };

  return (
    <header className="top-hud">
      <div className="top-hud-row">
        <div className="top-hud-left">
          {/* 街名膠囊（非訪客模式可點擊改名） */}
          {editingName ? (
            <form
              className="street-name-form"
              onSubmit={(e) => {
                e.preventDefault();
                commitName();
              }}
            >
              <input
                type="text"
                className="street-name-input"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={MAX_STREET_NAME_LENGTH}
                placeholder={t(locale, 'hud.streetNamePlaceholder')}
                autoFocus
                onBlur={commitName}
                aria-label={t(locale, 'hud.editStreetName')}
              />
              <button type="submit" className="street-name-save">
                {t(locale, 'hud.save')}
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="hud-capsule street-name-capsule"
              onClick={beginEditName}
              title={mode === 'visit' ? streetName : t(locale, 'hud.editStreetName')}
              aria-label={
                mode === 'visit' ? streetName : `${streetName} · ${t(locale, 'hud.editStreetName')}`
              }
            >
              <span className="street-name-dot" aria-hidden="true" />
              <span className="street-name-text">{streetName}</span>
              {mode !== 'visit' && (
                <span className="street-name-edit-icon" aria-hidden="true">
                  ✎
                </span>
              )}
            </button>
          )}

          {/* 手撥天光＋天氣觸發膠囊 */}
          <button
            type="button"
            className={`hud-capsule sky-trigger-capsule${skyOpen ? ' is-open' : ''}`}
            onClick={() => {
              setLangOpen(false);
              onToggleSkyOpen();
            }}
            aria-expanded={skyOpen}
            aria-label={`${weatherLabel} · ${t(locale, 'hud.skyPanelTitle')}`}
          >
            <span aria-hidden="true">{weatherEmoji}</span>
            <span className="weather-time">{weatherLabel}</span>
            <span aria-hidden="true" style={{ fontSize: 10, opacity: 0.7 }}>
              {skyOpen ? '▴' : '▾'}
            </span>
          </button>

          {/* 雙街道切換膠囊（主街 / 延伸巷弄，各 6 槽共 12 店） */}
          {mode !== 'visit' && (
            <div
              className="street-switcher"
              role="group"
              aria-label={t(locale, 'street.switchAria')}
            >
              {STREET_OPTIONS.map((opt) => {
                const isActive = activeStreetId === opt.id;
                const count = streetShopCounts[opt.id];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`street-switch-btn${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => onSwitchStreet(opt.id)}
                  >
                    <span>{t(locale, opt.labelKey)}</span>
                    <span className="street-switch-count">
                      {count}/{MAX_STREET_SLOTS}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="top-hud-right">
          {mode !== 'visit' && (
            <>
              <div
                className={`hud-capsule progress-capsule${allScheduledOpenToday && scheduledCount > 0 ? ' is-complete' : ''}`}
                title={`${t(locale, 'hud.todayLit')} ${litCount}/${scheduledCount}`}
                aria-label={`${t(locale, 'hud.todayLit')} ${litCount}/${scheduledCount}`}
              >
                <span aria-hidden="true">
                  {allScheduledOpenToday && scheduledCount > 0 ? '✨' : '🏮'}
                </span>
                <span>
                  {litCount}/{scheduledCount}
                </span>
              </div>

              <button
                type="button"
                className="hud-capsule hud-icon-btn"
                onClick={() => {
                  setLangOpen(false);
                  onOpenShare();
                }}
                title={t(locale, 'hud.shareAria')}
                aria-label={t(locale, 'hud.shareAria')}
              >
                📷
              </button>

              <button
                type="button"
                className="hud-capsule hud-icon-btn"
                onClick={() => {
                  setLangOpen(false);
                  onOpenSettings();
                }}
                title={t(locale, 'hud.settingsAria')}
                aria-label={t(locale, 'hud.settingsAria')}
              >
                ⚙️
              </button>
            </>
          )}

          {/* 1-tap 多語系切換膠囊（繁中 / 日本語 / EN） */}
          <div className="lang-trigger-wrap">
            <button
              type="button"
              className={`hud-capsule lang-trigger-btn${langOpen ? ' is-open' : ''}`}
              onClick={() => setLangOpen((prev) => !prev)}
              aria-expanded={langOpen}
              aria-label={t(locale, 'settings.languageTitle')}
              title={t(locale, 'settings.languageTitle')}
              data-locale={locale}
            >
              <span aria-hidden="true">🌐</span>
              <span>{currentLocaleOption.shortLabel}</span>
            </button>

            {langOpen && (
              <div className="lang-dropdown" role="menu" aria-label={t(locale, 'settings.languageTitle')}>
                {SUPPORTED_LOCALES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={locale === opt.id}
                    className={`lang-option-btn${locale === opt.id ? ' is-active' : ''}`}
                    onClick={() => {
                      onSelectLocale(opt.id);
                      setLangOpen(false);
                    }}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 次列：模式／全亮提示 ＋ 右側極簡效能停幀燈號（不掉行） */}
      <div className="top-banners">
        <div className="top-banners-left">
          {mode === 'visit' && (
            <div className="banner-pill banner-pill--mode">
              <span>👀 {t(locale, 'hud.visitBanner', { street: streetName })}</span>
            </div>
          )}

          {mode === 'demo' && (
            <div className="banner-pill banner-pill--mode">
              <span>
                {shareFallbackTriggered
                  ? t(locale, 'hud.demoFallbackBanner')
                  : `✨ ${t(locale, 'hud.demoBanner')}`}
              </span>
              <button type="button" className="banner-link-btn" onClick={onStartOwnStreet}>
                {t(locale, 'hud.startOwnShort')} →
              </button>
            </div>
          )}

          {allScheduledOpenToday && scheduledCount > 0 && mode !== 'visit' && (
            <div className="banner-pill banner-pill--all-lit" role="status">
              <span>{t(locale, 'hud.allLitBanner')}</span>
            </div>
          )}
        </div>

        <div
          className={`hud-capsule fps-capsule${stats.idle ? ' is-idle' : ''}`}
          role="status"
          aria-live="polite"
          title={`Draw Calls: ${stats.drawCalls}`}
          data-fps={stats.idle ? '0' : String(stats.fps)}
          data-idle={stats.idle ? 'true' : 'false'}
          data-draw-calls={stats.drawCalls}
        >
          <span className="fps-dot" aria-hidden="true" />
          <span>{stats.idle ? t(locale, 'hud.fpsIdle') : `${stats.fps} FPS`}</span>
        </div>
      </div>

      {/* 浮動手撥天光與畫面控制小面板 */}
      {skyOpen && (
        <div className="sky-popover" role="region" aria-label={t(locale, 'hud.skyPanelTitle')}>
          <div className="sky-popover-head">
            <span className="sky-popover-title">🌤️ {t(locale, 'hud.skyPanelTitle')}</span>
            <div className="sky-presets">
              {SKY_PRESETS.map((preset) => {
                const isSelected = Math.abs(timeOfDay - preset.hour) < 0.2;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    className={`pill-btn${isSelected ? ' is-active' : ''}`}
                    onClick={() => onTimeOfDayChange(preset.hour)}
                    aria-pressed={isSelected}
                  >
                    {t(locale, preset.key)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="slider-row">
            <span className="slider-time-readout" aria-hidden="true">
              {formattedTime}
            </span>
            <input
              type="range"
              className="sky-slider"
              min={0}
              max={24}
              step={0.05}
              value={timeOfDay}
              onChange={(e) => onTimeOfDayChange(parseFloat(e.target.value))}
              aria-label={t(locale, 'hud.skySliderLabel')}
              aria-valuetext={formattedTime}
            />
          </div>

          <div className="sky-popover-actions">
            <div className="sky-action-group">
              <button
                type="button"
                className={`pill-btn pill-btn--rain${isRaining ? ' is-active' : ''}`}
                onClick={onToggleRain}
                aria-pressed={isRaining}
              >
                {isRaining ? t(locale, 'hud.weatherRain') : t(locale, 'hud.weatherClear')}
              </button>
              <button
                type="button"
                className={`pill-btn${zoomMode === 'closeup' ? ' is-active' : ''}`}
                onClick={onToggleZoom}
                aria-pressed={zoomMode === 'closeup'}
              >
                {zoomMode === 'overview'
                  ? `🔭 ${t(locale, 'hud.zoomOverview')}`
                  : `🔍 ${t(locale, 'hud.zoomCloseup')}`}
              </button>
            </div>

            <div className="sky-action-group">
              <button
                type="button"
                className={`pill-btn${stretchFlags.hatching ? ' is-active' : ''}`}
                onClick={() => onToggleStretch('hatching')}
                aria-pressed={stretchFlags.hatching}
              >
                ✏️ {t(locale, 'hud.stretchHatching')}
              </button>
              <button
                type="button"
                className={`pill-btn${stretchFlags.breeze ? ' is-active' : ''}`}
                onClick={() => onToggleStretch('breeze')}
                aria-pressed={stretchFlags.breeze}
              >
                🍃 {t(locale, 'hud.stretchBreeze')}
              </button>
            </div>
          </div>

          <div className="sky-theme-section" role="group" aria-label={t(locale, 'theme.title')}>
            <span className="sky-theme-label">🎨 {t(locale, 'theme.title')}</span>
            <div className="sky-theme-grid">
              {THEME_OPTIONS.map((opt) => {
                const isSelected = themeId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`pill-btn sky-theme-pill${isSelected ? ' is-active' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectTheme(opt.id)}
                  >
                    <span aria-hidden="true">{opt.emoji}</span>
                    <span>{t(locale, opt.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
