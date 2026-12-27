import { useEffect, useMemo, useState } from 'react';
import {
  formatLocalizedDateLabel,
  formatLocalizedWeatherLabel,
  getDefaultShopFallbackName,
  t,
  type Locale,
} from '../domain/i18n';
import { formatUsualTimeLabel } from '../domain/persona';
import {
  downloadPngDataUrl,
  renderPostcardPng,
  renderReceiptPng,
} from '../domain/postcardCanvas';
import {
  ARCHETYPE_CATALOG,
  type CheckinRecord,
  type HabitShop,
  type MemoNote,
  type PersonaResult,
  type PostcardAspect,
  type PostcardEdition,
  type ThemeId,
} from '../domain/types';
import type { SnapshotOptions } from '../engine/types';

export interface ShareModalProps {
  locale: Locale;
  streetName: string;
  themeId: ThemeId;
  timeOfDay: number;
  isRaining: boolean;
  shops: HabitShop[];
  checkins: CheckinRecord[];
  memos: MemoNote[];
  totalStreetLights: number;
  litCount: number;
  scheduledCount: number;
  persona: PersonaResult;
  captureSnapshot: (width: number, height: number, options?: SnapshotOptions) => string;
  buildShareUrl: (options?: { timeOfDay?: number; isRaining?: boolean }) => string;
  onClose: () => void;
}

type ShareTab = 'postcard' | 'receipt';

function getFileDateStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function ShareModal({
  locale,
  streetName,
  themeId,
  timeOfDay,
  isRaining,
  shops,
  checkins,
  memos,
  totalStreetLights,
  litCount,
  scheduledCount,
  persona,
  captureSnapshot,
  buildShareUrl,
  onClose,
}: ShareModalProps) {
  const [tab, setTab] = useState<ShareTab>('postcard');
  const [aspect, setAspect] = useState<PostcardAspect>('9:16');
  const [edition, setEdition] = useState<PostcardEdition>(() =>
    themeId === 'taipei-daily' ? 'classic' : 'seasonal'
  );
  const [previewHour, setPreviewHour] = useState<number>(timeOfDay);

  // 隱私硬規則：精選一句話摘錄預設嚴格關閉（false）
  const [includeQuote, setIncludeQuote] = useState<boolean>(false);
  const [selectedMemoId, setSelectedMemoId] = useState<string>(memos[0]?.id ?? '');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const shareUrl = useMemo(
    () => buildShareUrl({ timeOfDay: previewHour, isRaining }),
    [buildShareUrl, previewHour, isRaining]
  );

  const receiptStats = useMemo(() => {
    const distinctDates = new Set(checkins.map((c) => c.date));
    const sorted = [...shops].sort((a, b) => b.totalLights - a.totalLights);
    const topShop = sorted[0] ?? null;
    const topMeta = topShop ? ARCHETYPE_CATALOG[topShop.archetype] : null;
    return {
      activeDaysCount: Math.max(distinctDates.size, totalStreetLights > 0 ? 1 : 0),
      topShopName: topShop ? topShop.name : getDefaultShopFallbackName(locale),
      topShopEmoji: topMeta ? topMeta.emoji : '🏮',
      topShopLights: topShop ? topShop.totalLights : 0,
      usualTimeLabel: formatUsualTimeLabel(checkins, locale),
    };
  }, [checkins, shops, totalStreetLights, locale]);

  const selectedMemo = useMemo(
    () => memos.find((m) => m.id === selectedMemoId) ?? memos[0] ?? null,
    [memos, selectedMemoId]
  );

  const selectedMemoShopName = useMemo(() => {
    if (!selectedMemo?.shopId) return null;
    return shops.find((s) => s.id === selectedMemo.shopId)?.name ?? null;
  }, [selectedMemo, shops]);

  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    const isNight = previewHour >= 18.4 || previewHour < 6.45;
    const dateLabel = formatLocalizedDateLabel(locale);
    const weatherLabel = formatLocalizedWeatherLabel(previewHour, isRaining, locale);

    const run = async () => {
      try {
        if (tab === 'postcard') {
          const snapW = aspect === '9:16' ? 900 : 960;
          const snapH = aspect === '9:16' ? 1200 : 1020;
          const sceneDataUrl = captureSnapshot(snapW, snapH, {
            preset: 'overview',
            timeOfDay: previewHour,
            isRaining,
          });
          const url = await renderPostcardPng({
            sceneDataUrl,
            aspect,
            streetName,
            dateLabel,
            weatherLabel,
            litCount,
            scheduledCount,
            isNight,
            showBrandStamp: true,
            locale,
            edition,
            themeId,
          });
          if (!cancelled) setPreviewUrl(url);
        } else {
          const sceneDataUrl = captureSnapshot(960, 420, {
            preset: 'widgetSnapshot',
            timeOfDay: previewHour,
            isRaining,
          });
          const url = await renderReceiptPng({
            sceneDataUrl,
            streetName,
            dateLabel,
            totalStreetLights,
            activeDaysCount: receiptStats.activeDaysCount,
            topShopName: receiptStats.topShopName,
            topShopEmoji: receiptStats.topShopEmoji,
            topShopLights: receiptStats.topShopLights,
            usualTimeLabel: receiptStats.usualTimeLabel,
            persona,
            includeQuote: includeQuote && Boolean(selectedMemo),
            quoteText: includeQuote && selectedMemo ? selectedMemo.content : null,
            quoteShopName: includeQuote ? selectedMemoShopName : null,
            isNight,
            locale,
            edition,
            themeId,
          });
          if (!cancelled) setPreviewUrl(url);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : t(locale, 'app.webglError'));
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    locale,
    tab,
    aspect,
    edition,
    themeId,
    previewHour,
    isRaining,
    streetName,
    litCount,
    scheduledCount,
    totalStreetLights,
    receiptStats,
    persona,
    includeQuote,
    selectedMemo,
    selectedMemoShopName,
    captureSnapshot,
  ]);

  const handleDownload = () => {
    if (!previewUrl) return;
    const stamp = getFileDateStamp();
    const editionSuffix = edition === 'seasonal' ? `-${themeId}` : '';
    const filename =
      tab === 'postcard'
        ? `alleyday-postcard${editionSuffix}-${aspect.replace(':', 'x')}-${stamp}.png`
        : `alleyday-receipt${editionSuffix}-${stamp}.png`;
    downloadPngDataUrl(previewUrl, filename);
  };

  const handleCopyShareUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const el = document.createElement('textarea');
        el.value = shareUrl;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="sheet-backdrop sheet-backdrop--center"
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'share.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card sheet-card--wide">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 20 }} aria-hidden="true">
              📷
            </span>
            <div>
              <h2 className="sheet-title">{t(locale, 'share.title')}</h2>
              <p className="sheet-subtitle">{t(locale, 'share.subtitle')}</p>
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

        <div className="tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'postcard'}
            className={`tab-btn${tab === 'postcard' ? ' is-active' : ''}`}
            onClick={() => setTab('postcard')}
          >
            {t(locale, 'share.tabPostcard')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'receipt'}
            className={`tab-btn${tab === 'receipt' ? ' is-active' : ''}`}
            onClick={() => setTab('receipt')}
          >
            {t(locale, 'share.tabReceipt')}
          </button>
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between' }}>
          <div className="row-actions">
            <button
              type="button"
              className={`pill-btn${Math.abs(previewHour - 14.5) < 0.2 ? ' is-active' : ''}`}
              onClick={() => setPreviewHour(14.5)}
            >
              {t(locale, 'hud.presetAfternoon')}
            </button>
            <button
              type="button"
              className={`pill-btn${Math.abs(previewHour - 17.75) < 0.2 ? ' is-active' : ''}`}
              onClick={() => setPreviewHour(17.75)}
            >
              {t(locale, 'hud.presetDusk')}
            </button>
            <button
              type="button"
              className={`pill-btn${Math.abs(previewHour - 22.5) < 0.2 ? ' is-active' : ''}`}
              onClick={() => setPreviewHour(22.5)}
            >
              {t(locale, 'hud.presetNight')}
            </button>
          </div>

          {tab === 'postcard' && (
            <div className="row-actions">
              <button
                type="button"
                className={`pill-btn${aspect === '9:16' ? ' is-active' : ''}`}
                onClick={() => setAspect('9:16')}
              >
                {t(locale, 'share.aspect916')}
              </button>
              <button
                type="button"
                className={`pill-btn${aspect === '4:5' ? ' is-active' : ''}`}
                onClick={() => setAspect('4:5')}
              >
                {t(locale, 'share.aspect45')}
              </button>
            </div>
          )}
        </div>

        <div className="edition-toggle-row" role="group" aria-label={t(locale, 'share.editionLabel')}>
          <span className="edition-toggle-label">✨ {t(locale, 'share.editionLabel')}</span>
          <div className="row-actions">
            <button
              type="button"
              className={`pill-btn${edition === 'classic' ? ' is-active' : ''}`}
              aria-pressed={edition === 'classic'}
              onClick={() => setEdition('classic')}
            >
              {t(locale, 'share.editionClassic')}
            </button>
            <button
              type="button"
              className={`pill-btn${edition === 'seasonal' ? ' is-active' : ''}`}
              aria-pressed={edition === 'seasonal'}
              onClick={() => setEdition('seasonal')}
            >
              {t(locale, 'share.editionSeasonal')}
            </button>
          </div>
        </div>

        <div className="share-preview-box">
          {rendering ? (
            <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>
              {t(locale, 'share.rendering')}
            </span>
          ) : renderError ? (
            <span style={{ fontSize: 12.5, color: 'var(--brick-red)' }}>{renderError}</span>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={tab === 'postcard' ? t(locale, 'share.tabPostcard') : t(locale, 'share.tabReceipt')}
              className="share-preview-img"
            />
          ) : null}
        </div>

        {tab === 'postcard' && (
          <div style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
            {t(locale, 'share.postcardNote')}
          </div>
        )}

        {tab === 'receipt' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="privacy-toggle-row">
              <span>
                <strong>{t(locale, 'share.includeQuoteTitle')}</strong>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--ink-soft)' }}>
                  {memos.length === 0
                    ? t(locale, 'share.noMemoForQuote')
                    : t(locale, 'share.includeQuoteHint', { persona: persona.title })}
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeQuote}
                disabled={memos.length === 0}
                onChange={(e) => setIncludeQuote(e.target.checked)}
                aria-label={t(locale, 'share.includeQuoteTitle')}
              />
            </label>

            {includeQuote && memos.length > 0 && (
              <select
                className="text-input"
                value={selectedMemo?.id ?? ''}
                onChange={(e) => setSelectedMemoId(e.target.value)}
                aria-label={t(locale, 'share.quoteSelectLabel')}
                style={{ fontSize: 12.5, padding: '7px 10px' }}
              >
                {memos.slice(0, 12).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.date}｜{m.content.slice(0, 32)}
                    {m.content.length > 32 ? '…' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="row-actions row-actions--end">
          <button
            type="button"
            className="pill-btn pill-btn--primary"
            disabled={!previewUrl || rendering}
            onClick={handleDownload}
            style={{ minHeight: 38, padding: '6px 18px' }}
          >
            ⬇ {tab === 'postcard' ? t(locale, 'share.downloadPostcard') : t(locale, 'share.downloadReceipt')}
          </button>
        </div>

        <div className="share-link-box">
          <div className="share-link-row">
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              🔗 {t(locale, 'share.liveLinkTitle')}
            </span>
            <button type="button" className="pill-btn" onClick={handleCopyShareUrl}>
              {copied ? t(locale, 'share.copiedLink') : t(locale, 'share.copyLink')}
            </button>
          </div>
          <div className="share-link-preview" title={shareUrl}>
            {shareUrl}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>
            {t(locale, 'share.liveLinkTip')}
          </div>
        </div>
      </div>
    </div>
  );
}
