import { t, type Locale } from '../domain/i18n';
import {
  ARCHETYPE_CATALOG,
  MAX_STREET_SLOTS,
  type AppMode,
  type HabitShop,
  type NeighborVisitEvent,
  type ShopDailyStatus,
} from '../domain/types';

export interface PostLightToast {
  id: number;
  shopId: string;
  shopName: string;
  message: string;
  isCelebration?: boolean;
  canQuickMemo?: boolean;
}

export interface BottomDockProps {
  locale: Locale;
  mode: AppMode;
  shops: HabitShop[];
  memoCount: number;
  getShopDailyStatus: (shop: HabitShop) => ShopDailyStatus;
  toast: PostLightToast | null;
  neighborVisit: NeighborVisitEvent | null;
  onDismissToast: () => void;
  onDismissNeighborVisit: () => void;
  onToastWriteMemo: (shopId: string) => void;
  onSelectShop: (shopId: string) => void;
  onOpenNewShop: () => void;
  onOpenJournal: () => void;
  onOpenQuickMemo: () => void;
  onToggleSkyPopover: () => void;
  onStartOwnStreet: () => void;
}

export function BottomDock({
  locale,
  mode,
  shops,
  memoCount,
  getShopDailyStatus,
  toast,
  neighborVisit,
  onDismissToast,
  onDismissNeighborVisit,
  onToastWriteMemo,
  onSelectShop,
  onOpenNewShop,
  onOpenJournal,
  onOpenQuickMemo,
  onToggleSkyPopover,
  onStartOwnStreet,
}: BottomDockProps) {
  const canAddMore = shops.length < MAX_STREET_SLOTS;

  if (mode === 'visit') {
    return (
      <div className="bottom-dock-wrap" aria-label={t(locale, 'dock.visitCta')}>
        <div className="visit-cta-bar">
          <button
            type="button"
            className="pill-btn"
            onClick={onToggleSkyPopover}
            title={t(locale, 'hud.skyPanelTitle')}
          >
            🌤️ {t(locale, 'dock.sky')}
          </button>
          <button type="button" className="visit-cta-btn" onClick={onStartOwnStreet}>
            {t(locale, 'dock.visitCta')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bottom-dock-wrap" aria-label={t(locale, 'app.name')}>
      {neighborVisit && (
        <div
          className="neighbor-visit-capsule"
          role="status"
          aria-live="polite"
        >
          <div className="neighbor-visit-body">
            <span className="neighbor-visit-badge">
              💌 {t(locale, 'neighbor.badge')} · {neighborVisit.fromShopName} → {neighborVisit.toShopName}
            </span>
            <span className="neighbor-visit-msg">{neighborVisit.message}</span>
          </div>
          <button
            type="button"
            className="banner-link-btn"
            onClick={onDismissNeighborVisit}
            aria-label={t(locale, 'hud.close')}
            style={{ textDecoration: 'none', opacity: 0.65 }}
          >
            ✕
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`post-light-toast${toast.isCelebration ? ' post-light-toast--celebrate' : ''}`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
          {toast.canQuickMemo && (
            <button
              type="button"
              className="pill-btn pill-btn--primary"
              style={{ minHeight: 26, padding: '2px 9px', fontSize: 11.5 }}
              onClick={() => onToastWriteMemo(toast.shopId)}
            >
              {t(locale, 'dock.afterLightAction')}
            </button>
          )}
          <button
            type="button"
            className="banner-link-btn"
            onClick={onDismissToast}
            aria-label={t(locale, 'hud.close')}
            style={{ textDecoration: 'none', opacity: 0.65 }}
          >
            ✕
          </button>
        </div>
      )}

      <nav className="bottom-dock" aria-label={t(locale, 'app.name')}>
        {/* 橫向店鋪 Quick Dock */}
        <div className="quick-dock-scroll" role="list">
          {shops.map((shop) => {
            const status = getShopDailyStatus(shop);
            const isOpen = status === 'open';
            const meta = ARCHETYPE_CATALOG[shop.archetype];
            const statusLabel = isOpen
              ? t(locale, 'tag.open')
              : status === 'scheduled_rest'
                ? t(locale, 'tag.scheduledRest')
                : t(locale, 'tag.todayRest');
            return (
              <button
                key={shop.id}
                type="button"
                role="listitem"
                className={`shop-dock-pill${isOpen ? ' is-open' : ''}`}
                onClick={() => onSelectShop(shop.id)}
                title={`${shop.name} (Lv.${shop.level} · ${statusLabel})`}
              >
                <span className="shop-dock-pip" aria-hidden="true" />
                <span aria-hidden="true">{meta.emoji}</span>
                <span>{shop.name}</span>
                <span className="shop-dock-lv">Lv.{shop.level}</span>
              </button>
            );
          })}

          {canAddMore ? (
            <button
              type="button"
              className="shop-dock-pill shop-dock-add"
              onClick={onOpenNewShop}
              aria-label={t(locale, 'dock.addShop')}
            >
              <span>＋ {t(locale, 'dock.addShop')}</span>
              <span className="shop-dock-lv">
                {shops.length}/{MAX_STREET_SLOTS}
              </span>
            </button>
          ) : (
            <span className="shop-dock-pill" style={{ opacity: 0.65, cursor: 'default' }}>
              {t(locale, 'dock.fullSlots')}
            </span>
          )}
        </div>

        {/* 底部輕導覽 + 右下圓形 ＋ 便利貼 FAB */}
        <div className="bottom-nav-row">
          <div className="bottom-nav-left">
            <button type="button" className="pill-btn" onClick={onOpenJournal}>
              <span>📖 {t(locale, 'dock.journal')}</span>
              {memoCount > 0 && <span style={{ opacity: 0.7 }}>({memoCount})</span>}
            </button>
            <button type="button" className="pill-btn pill-btn--ghost" onClick={onToggleSkyPopover}>
              <span>🌤️ {t(locale, 'dock.sky')}</span>
            </button>
          </div>

          <button
            type="button"
            className="memo-fab"
            onClick={onOpenQuickMemo}
            aria-label={t(locale, 'memo.title')}
          >
            <span aria-hidden="true">＋</span>
            <span>{t(locale, 'dock.addMemo')}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
