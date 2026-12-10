import { useMemo, useState } from 'react';
import { t, type Locale } from '../domain/i18n';
import { ARCHETYPE_CATALOG, type HabitShop, type MemoFilterOptions, type MemoNote } from '../domain/types';

export interface JournalDrawerProps {
  locale: Locale;
  shops: HabitShop[];
  totalMemoCount: number;
  initialFilterShopId?: string | null | undefined;
  filterMemos: (options?: MemoFilterOptions) => MemoNote[];
  onClose: () => void;
  onDeleteMemo: (memoId: string) => void;
  onWriteNewMemo: (targetShopId: string | null) => void;
}

export function JournalDrawer({
  locale,
  shops,
  totalMemoCount,
  initialFilterShopId,
  filterMemos,
  onClose,
  onDeleteMemo,
  onWriteNewMemo,
}: JournalDrawerProps) {
  const [filterShopId, setFilterShopId] = useState<string | null | undefined>(initialFilterShopId);
  const [query, setQuery] = useState('');

  const shopMap = useMemo(() => {
    const map = new Map<string, HabitShop>();
    for (const s of shops) map.set(s.id, s);
    return map;
  }, [shops]);

  const notes = useMemo(
    () => filterMemos({ shopId: filterShopId, query }),
    [filterMemos, filterShopId, query]
  );

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'journal.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card sheet-card--wide">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 20 }} aria-hidden="true">
              📖
            </span>
            <div>
              <h2 className="sheet-title">{t(locale, 'journal.title')}</h2>
              <p className="sheet-subtitle">
                {t(locale, 'journal.subtitle', { count: totalMemoCount })}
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

        <input
          type="search"
          className="text-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(locale, 'journal.searchPlaceholder')}
          aria-label={t(locale, 'journal.searchPlaceholder')}
        />

        <div className="quick-dock-scroll" role="tablist">
          <button
            type="button"
            className={`pill-btn${filterShopId === undefined ? ' is-active' : ''}`}
            onClick={() => setFilterShopId(undefined)}
          >
            {t(locale, 'journal.filterAll')}
          </button>
          <button
            type="button"
            className={`pill-btn${filterShopId === null ? ' is-active' : ''}`}
            onClick={() => setFilterShopId(null)}
          >
            📌 {t(locale, 'journal.filterBulletin')}
          </button>
          {shops.map((shop) => (
            <button
              key={shop.id}
              type="button"
              className={`pill-btn${filterShopId === shop.id ? ' is-active' : ''}`}
              onClick={() => setFilterShopId(shop.id)}
            >
              <span>{ARCHETYPE_CATALOG[shop.archetype].emoji}</span>
              <span>{shop.name}</span>
            </button>
          ))}
        </div>

        {notes.length === 0 ? (
          <div className="empty-hint">
            {t(locale, 'journal.empty')}
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="pill-btn pill-btn--primary"
                onClick={() => {
                  onClose();
                  onWriteNewMemo(filterShopId === undefined ? null : filterShopId);
                }}
              >
                ＋ {t(locale, 'memo.title')}
              </button>
            </div>
          </div>
        ) : (
          <div className="memo-list">
            {notes.map((memo) => {
              const targetShop = memo.shopId ? shopMap.get(memo.shopId) : null;
              const sourceLabel = targetShop
                ? `${ARCHETYPE_CATALOG[targetShop.archetype].emoji} ${targetShop.name}`
                : `📌 ${t(locale, 'journal.filterBulletin')}`;
              return (
                <article key={memo.id} className="memo-item">
                  <div className="memo-item-head">
                    <span>
                      <strong>{sourceLabel}</strong> · {memo.date}
                    </span>
                    <button
                      type="button"
                      className="banner-link-btn"
                      style={{ textDecoration: 'none', opacity: 0.65 }}
                      onClick={() => onDeleteMemo(memo.id)}
                      aria-label={t(locale, 'journal.deleteAria')}
                    >
                      {t(locale, 'journal.deleteAria')}
                    </button>
                  </div>
                  <p className="memo-item-content">{memo.content}</p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
