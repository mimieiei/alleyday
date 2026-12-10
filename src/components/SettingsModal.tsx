import { useRef, useState } from 'react';
import {
  SUPPORTED_LOCALES,
  getLocalizedPublicPropText,
  t,
  type Locale,
} from '../domain/i18n';
import { PUBLIC_PROP_CATALOG, type AppMode, type PublicPropId } from '../domain/types';

export interface SettingsModalProps {
  locale: Locale;
  mode: AppMode;
  totalStreetLights: number;
  unlockedProps: PublicPropId[];
  replaying: boolean;
  onSelectLocale: (locale: Locale) => void;
  onPlayTodayReplay: () => void;
  onExportBackupJson: () => string;
  onImportBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  onEnterDemoPreview: () => void;
  onStartOwnStreet: () => void;
  onClose: () => void;
}

export function SettingsModal({
  locale,
  mode,
  totalStreetLights,
  unlockedProps,
  replaying,
  onSelectLocale,
  onPlayTodayReplay,
  onExportBackupJson,
  onImportBackupJson,
  onEnterDemoPreview,
  onStartOwnStreet,
  onClose,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const handleExport = () => {
    try {
      const json = onExportBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      a.href = url;
      a.download = `alleyday-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice({ text: t(locale, 'settings.exportSuccess') });
    } catch {
      setNotice({ text: t(locale, 'settings.importFailed', { error: 'Export' }), isError: true });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportBackupJson(text);
      if (result.ok) {
        setNotice({ text: t(locale, 'settings.importSuccess') });
      } else {
        setNotice({
          text: t(locale, 'settings.importFailed', { error: result.error ?? '' }),
          isError: true,
        });
      }
    } catch {
      setNotice({
        text: t(locale, 'settings.importFailed', { error: 'Read' }),
        isError: true,
      });
    }
  };

  return (
    <div
      className="sheet-backdrop sheet-backdrop--center"
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'settings.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 20 }} aria-hidden="true">
              📒
            </span>
            <div>
              <h2 className="sheet-title">{t(locale, 'settings.title')}</h2>
              <p className="sheet-subtitle">
                {t(locale, 'settings.propsTitle', { count: totalStreetLights })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="close-icon-btn"
            onClick={onClose}
            aria-label={t(locale, 'hud.close')}
          >
            ✕
          </button>
        </div>

        {/* 多語系切換（繁體中文 / 日本語 / English） */}
        <div className="field-group">
          <span className="field-label">🌐 {t(locale, 'settings.languageTitle')}</span>
          <div className="row-actions">
            {SUPPORTED_LOCALES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`pill-btn${locale === opt.id ? ' is-active' : ''}`}
                onClick={() => onSelectLocale(opt.id)}
                aria-pressed={locale === opt.id}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 今日亮燈 3 秒重播 */}
        <div className="field-group">
          <span className="field-label">🎬 {t(locale, 'settings.replayTitle')}</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
            {t(locale, 'settings.replayDesc')}
          </span>
          <button
            type="button"
            className="pill-btn pill-btn--primary"
            disabled={replaying}
            onClick={() => {
              onClose();
              onPlayTodayReplay();
            }}
            style={{ minHeight: 38, justifyContent: 'center' }}
          >
            ✨ {t(locale, 'settings.replayButton')}
          </button>
        </div>

        {/* 4 件全街累計點燈公共小物進度 */}
        <div className="field-group">
          <span className="field-label">
            🏡 {t(locale, 'settings.propsTitle', { count: totalStreetLights })}
          </span>
          <div className="prop-grid">
            {PUBLIC_PROP_CATALOG.map((prop) => {
              const unlocked = unlockedProps.includes(prop.id);
              const remaining = Math.max(0, prop.threshold - totalStreetLights);
              const loc = getLocalizedPublicPropText(prop.id, locale);
              return (
                <div key={prop.id} className={`prop-card${unlocked ? ' is-unlocked' : ''}`}>
                  <div className="prop-card-title">
                    {prop.emoji} {loc.label}
                  </div>
                  <div className="prop-card-desc">
                    {unlocked
                      ? `✅ ${t(locale, 'settings.propUnlocked')}`
                      : t(locale, 'settings.propRemaining', { remaining })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 本機 JSON 備份 */}
        <div className="field-group">
          <span className="field-label">💾 {t(locale, 'settings.backupTitle')}</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
            {t(locale, 'settings.backupDesc')}
          </span>
          <div className="row-actions">
            <button type="button" className="pill-btn" onClick={handleExport}>
              ⬇ {t(locale, 'settings.exportJson')}
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              ⬆ {t(locale, 'settings.importJson')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>

        {/* 官網示範街預覽 */}
        <div className="field-group">
          <span className="field-label">✨ {t(locale, 'settings.demoTitle')}</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
            {t(locale, 'settings.demoDesc')}
          </span>
          <div className="row-actions">
            {mode === 'demo' ? (
              <button
                type="button"
                className="pill-btn pill-btn--primary"
                onClick={() => {
                  onStartOwnStreet();
                  onClose();
                }}
              >
                {t(locale, 'settings.demoReturn')} →
              </button>
            ) : (
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  onEnterDemoPreview();
                  onClose();
                }}
              >
                👀 {t(locale, 'settings.demoEnter')}
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className={`status-notice${notice.isError ? ' status-notice--error' : ''}`}>
            {notice.text}
          </div>
        )}
      </div>
    </div>
  );
}
