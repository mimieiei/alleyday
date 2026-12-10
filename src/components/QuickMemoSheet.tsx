import { useMemo, useState } from 'react';
import { t, type Locale } from '../domain/i18n';
import { ARCHETYPE_CATALOG, MAX_MEMO_LENGTH, type HabitShop } from '../domain/types';

export interface QuickMemoSheetProps {
  locale: Locale;
  shops: HabitShop[];
  initialShopId: string | null;
  onClose: () => void;
  onSubmitMemo: (targetShopId: string | null, content: string) => void;
}

export function QuickMemoSheet({
  locale,
  shops,
  initialShopId,
  onClose,
  onSubmitMemo,
}: QuickMemoSheetProps) {
  const [targetShopId, setTargetShopId] = useState<string | null>(initialShopId);
  const [content, setContent] = useState('');

  const remaining = MAX_MEMO_LENGTH - content.length;
  const targetShop = useMemo(
    () => (targetShopId ? shops.find((s) => s.id === targetShopId) ?? null : null),
    [shops, targetShopId]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    onSubmitMemo(targetShopId, trimmed);
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'memo.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 20 }} aria-hidden="true">
              🗒️
            </span>
            <div>
              <h2 className="sheet-title">{t(locale, 'memo.title')}</h2>
              <p className="sheet-subtitle">{t(locale, 'memo.subtitle')}</p>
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

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="field-group">
            <span className="field-label">1. {t(locale, 'memo.targetLabel')}</span>
            <div className="quick-dock-scroll" style={{ paddingBottom: 2 }}>
              <button
                type="button"
                className={`pill-btn${targetShopId === null ? ' is-active' : ''}`}
                onClick={() => setTargetShopId(null)}
              >
                {t(locale, 'memo.targetBulletin')}
              </button>
              {shops.map((shop) => (
                <button
                  key={shop.id}
                  type="button"
                  className={`pill-btn${targetShopId === shop.id ? ' is-active' : ''}`}
                  onClick={() => setTargetShopId(shop.id)}
                >
                  <span>{ARCHETYPE_CATALOG[shop.archetype].emoji}</span>
                  <span>{shop.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="quick-memo-textarea">
              2. {targetShop ? t(locale, 'shop.addShopMemo') : t(locale, 'memo.title')}
            </label>
            <textarea
              id="quick-memo-textarea"
              className="text-area"
              value={content}
              onChange={(e) => setContent(e.target.value.slice(0, MAX_MEMO_LENGTH))}
              maxLength={MAX_MEMO_LENGTH}
              placeholder={
                targetShop
                  ? t(locale, 'memo.placeholderShop', { name: targetShop.name })
                  : t(locale, 'memo.placeholderBulletin')
              }
              autoFocus
            />
            <div className={`memo-counter${remaining <= 15 ? ' is-near' : ''}`}>
              {content.length} / {MAX_MEMO_LENGTH}
            </div>
          </div>

          <div className="row-actions row-actions--end">
            <button type="button" className="pill-btn pill-btn--ghost" onClick={onClose}>
              {t(locale, 'hud.cancel')}
            </button>
            <button
              type="submit"
              className="pill-btn pill-btn--primary"
              disabled={!content.trim()}
              style={{ minHeight: 38, padding: '6px 18px' }}
            >
              ✨ {t(locale, 'memo.submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
