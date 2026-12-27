import { useMemo, useState } from 'react';
import {
  formatLocalizedScheduleLabel,
  getLocalizedArchetypeText,
  getLocalizedPaletteLabel,
  getWeekdayShortLabels,
  t,
  type Locale,
} from '../domain/i18n';
import {
  ARCHETYPE_CATALOG,
  MAX_MEMO_LENGTH,
  MAX_SHOP_NAME_LENGTH,
  PALETTE_VARIANTS,
  type ArchetypeId,
  type CreateShopInput,
  type HabitShop,
  type MemoNote,
  type PaletteVariantId,
  type ScheduleRule,
  type ScheduleType,
  type ShopDailyStatus,
  type ShopLevel,
  type UpdateShopInput,
} from '../domain/types';

const ARCHETYPE_LIST: ArchetypeId[] = [
  'coffee',
  'diner',
  'bookstore',
  'botanical',
  'record',
  'florist',
];
const PALETTE_LIST: PaletteVariantId[] = ['classic', 'cream', 'brick', 'sage', 'amber', 'slate'];
const NEXT_SHOP_LEVEL: Record<ShopLevel, ShopLevel | null> = {
  1: 2,
  2: 3,
  3: 4,
  4: null,
};

export interface ShopDetailSheetProps {
  locale: Locale;
  /** null 表示建立新店模式 */
  shop: HabitShop | null;
  initialSlotIndex?: number;
  readOnly?: boolean;
  dailyStatus?: ShopDailyStatus;
  weeklyCount?: number;
  levelProgress?: {
    level: ShopLevel;
    current: number;
    nextThreshold: number | null;
    remaining: number;
    ratio: number;
  };
  shopMemos: MemoNote[];
  onClose: () => void;
  onLightShop: (shopId: string) => void;
  onUnlightShop: (shopId: string) => void;
  onCreateShop: (input: CreateShopInput) => void;
  onUpdateShop: (shopId: string, patch: UpdateShopInput) => void;
  onDeleteShop: (shopId: string) => void;
  onAddShopMemo: (shopId: string, content: string) => void;
  onDeleteMemo: (memoId: string) => void;
}

export function ShopDetailSheet({
  locale,
  shop,
  initialSlotIndex,
  readOnly = false,
  dailyStatus = 'today_rest',
  weeklyCount = 0,
  levelProgress,
  shopMemos,
  onClose,
  onLightShop,
  onUnlightShop,
  onCreateShop,
  onUpdateShop,
  onDeleteShop,
  onAddShopMemo,
  onDeleteMemo,
}: ShopDetailSheetProps) {
  const isCreating = shop === null;
  const [editing, setEditing] = useState(isCreating);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [archetype, setArchetype] = useState<ArchetypeId>(shop?.archetype ?? 'coffee');
  const [name, setName] = useState<string>(
    shop?.name ?? getLocalizedArchetypeText('coffee', locale).defaultShopName
  );
  const [paletteVariant, setPaletteVariant] = useState<PaletteVariantId>(
    shop?.paletteVariant ?? 'classic'
  );
  const [scheduleType, setScheduleType] = useState<ScheduleType>(shop?.schedule.type ?? 'daily');
  const [weeklyTarget, setWeeklyTarget] = useState<number>(
    shop?.schedule.type === 'weekly_n' ? shop.schedule.target : 3
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    shop?.schedule.type === 'weekdays' ? shop.schedule.days : [1, 2, 3, 4, 5]
  );
  const [memoDraft, setMemoDraft] = useState('');

  const activeArchetype = shop?.archetype ?? archetype;
  const meta = useMemo(() => ARCHETYPE_CATALOG[activeArchetype], [activeArchetype]);
  const localizedMeta = useMemo(
    () => getLocalizedArchetypeText(activeArchetype, locale),
    [activeArchetype, locale]
  );
  const weekdayLabels = useMemo(() => getWeekdayShortLabels(locale), [locale]);

  const handleSelectArchetype = (next: ArchetypeId) => {
    setArchetype(next);
    if (isCreating) {
      const prevDefault = getLocalizedArchetypeText(archetype, locale).defaultShopName;
      if (!name.trim() || name.trim() === prevDefault) {
        setName(getLocalizedArchetypeText(next, locale).defaultShopName);
      }
    }
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim() || getLocalizedArchetypeText(archetype, locale).defaultShopName;
    const schedule: ScheduleRule =
      scheduleType === 'daily'
        ? { type: 'daily' }
        : scheduleType === 'weekly_n'
          ? { type: 'weekly_n', target: weeklyTarget }
          : { type: 'weekdays', days: weekdays };

    if (isCreating) {
      onCreateShop({
        archetype,
        name: cleanedName,
        paletteVariant,
        schedule,
        slotIndex: initialSlotIndex,
      });
      onClose();
      return;
    }

    onUpdateShop(shop.id, {
      name: cleanedName,
      archetype,
      paletteVariant,
      schedule,
    });
    setEditing(false);
  };

  const handleAddMemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;
    const trimmed = memoDraft.trim();
    if (!trimmed) return;
    onAddShopMemo(shop.id, trimmed);
    setMemoDraft('');
  };

  const nextLevel = levelProgress ? NEXT_SHOP_LEVEL[levelProgress.level] : null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isCreating ? t(locale, 'shop.newTitle') : shop.name}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 22 }} aria-hidden="true">
              {meta.emoji}
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 className="sheet-title">
                {isCreating
                  ? t(locale, 'shop.newTitle')
                  : editing
                    ? t(locale, 'shop.editTitle')
                    : shop.name}
              </h2>
              <p className="sheet-subtitle">
                {isCreating
                  ? t(locale, 'shop.chooseArchetype')
                  : `Lv.${shop.level} ${localizedMeta.tierNames[shop.level]} · ${t(locale, 'shop.totalLights', { count: shop.totalLights })}`}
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

        {editing ? (
          <form onSubmit={handleSubmitForm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <span className="field-label">1. {t(locale, 'shop.chooseArchetype')}</span>
              <div className="archetype-grid">
                {ARCHETYPE_LIST.map((id) => {
                  const base = ARCHETYPE_CATALOG[id];
                  const loc = getLocalizedArchetypeText(id, locale);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`archetype-card${archetype === id ? ' is-selected' : ''}`}
                      onClick={() => handleSelectArchetype(id)}
                    >
                      <span className="archetype-card-head">
                        <span>{base.emoji}</span>
                        <span>{loc.label}</span>
                      </span>
                      <span className="archetype-card-sub">
                        {loc.recommendedHabits.slice(0, 3).join(' · ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="shop-name-input">
                2. {t(locale, 'shop.nameLabel')}
              </label>
              <input
                id="shop-name-input"
                type="text"
                className="text-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={MAX_SHOP_NAME_LENGTH}
                placeholder={t(locale, 'shop.namePlaceholder')}
              />
            </div>

            <div className="field-group">
              <span className="field-label">3. {t(locale, 'shop.paletteLabel')}</span>
              <div className="swatch-row">
                {PALETTE_LIST.map((pid) => {
                  const p = PALETTE_VARIANTS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      className={`swatch-btn${paletteVariant === pid ? ' is-selected' : ''}`}
                      onClick={() => setPaletteVariant(pid)}
                    >
                      <span className="swatch-dot" style={{ background: p.swatch }} />
                      <span>{getLocalizedPaletteLabel(pid, locale)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">4. {t(locale, 'shop.scheduleLabel')}</span>
              <div className="row-actions">
                <button
                  type="button"
                  className={`pill-btn${scheduleType === 'daily' ? ' is-active' : ''}`}
                  onClick={() => setScheduleType('daily')}
                >
                  {t(locale, 'shop.scheduleDaily')}
                </button>
                <button
                  type="button"
                  className={`pill-btn${scheduleType === 'weekly_n' ? ' is-active' : ''}`}
                  onClick={() => setScheduleType('weekly_n')}
                >
                  {t(locale, 'shop.scheduleWeeklyN')}
                </button>
                <button
                  type="button"
                  className={`pill-btn${scheduleType === 'weekdays' ? ' is-active' : ''}`}
                  onClick={() => setScheduleType('weekdays')}
                >
                  {t(locale, 'shop.scheduleWeekdays')}
                </button>
              </div>

              {scheduleType === 'weekly_n' && (
                <div className="row-actions" style={{ marginTop: 4 }}>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`pill-btn${weeklyTarget === n ? ' is-active' : ''}`}
                      onClick={() => setWeeklyTarget(n)}
                    >
                      {t(locale, 'shop.weeklyTarget', { n })}
                    </button>
                  ))}
                </div>
              )}

              {scheduleType === 'weekdays' && (
                <div className="weekday-row" style={{ marginTop: 4 }}>
                  {weekdayLabels.map((label, dayIdx) => (
                    <button
                      key={dayIdx}
                      type="button"
                      className={`weekday-btn${weekdays.includes(dayIdx) ? ' is-selected' : ''}`}
                      onClick={() => toggleWeekday(dayIdx)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="row-actions row-actions--end" style={{ marginTop: 4 }}>
              {!isCreating && (
                <button type="button" className="pill-btn pill-btn--ghost" onClick={() => setEditing(false)}>
                  {t(locale, 'hud.cancel')}
                </button>
              )}
              <button type="submit" className="pill-btn pill-btn--primary" style={{ minHeight: 38, padding: '6px 18px' }}>
                {isCreating ? `✨ ${t(locale, 'shop.createAction')}` : t(locale, 'shop.saveChanges')}
              </button>
            </div>
          </form>
        ) : (
          shop && (
            <>
              <div className="checkin-hero">
                {!readOnly && (
                  <div className="row-actions" style={{ width: '100%' }}>
                    <button
                      type="button"
                      className={`checkin-btn${dailyStatus === 'open' ? ' is-lit' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => {
                        if (dailyStatus === 'open') {
                          onUnlightShop(shop.id);
                        } else {
                          onLightShop(shop.id);
                        }
                      }}
                    >
                      {dailyStatus === 'open'
                        ? `${t(locale, 'shop.litToday')} · ${t(locale, 'shop.unlightToday')}`
                        : `🏮 ${t(locale, 'shop.lightUp')}`}
                    </button>
                  </div>
                )}

                {levelProgress && (
                  <div className="level-progress-wrap">
                    <div className="level-progress-meta">
                      <span>
                        Lv.{levelProgress.level} {localizedMeta.tierNames[levelProgress.level]}
                      </span>
                      <span>
                        {nextLevel === null
                          ? t(locale, 'shop.maxLevelHint')
                          : t(locale, 'shop.nextLevelHint', {
                              remaining: levelProgress.remaining,
                              next: nextLevel,
                              tier: localizedMeta.tierNames[nextLevel],
                            })}
                      </span>
                    </div>
                    <div className="level-bar-track" aria-hidden="true">
                      <div
                        className="level-bar-fill"
                        style={{ width: `${Math.round(Math.max(6, levelProgress.ratio * 100))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
                  {formatLocalizedScheduleLabel(shop.schedule, locale)}
                  {shop.schedule.type === 'weekly_n'
                    ? ` · ${t(locale, 'shop.weeklyProgress', {
                        done: weeklyCount,
                        target: shop.schedule.target,
                      })}`
                    : ''}
                </div>
              </div>

              {!readOnly && (
                <div className="field-group">
                  <span className="field-label">
                    📝 {t(locale, 'shop.blackboardTitle')} ({shopMemos.length})
                  </span>

                  <form onSubmit={handleAddMemoSubmit} style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      className="text-input"
                      value={memoDraft}
                      onChange={(e) => setMemoDraft(e.target.value)}
                      maxLength={MAX_MEMO_LENGTH}
                      placeholder={t(locale, 'memo.placeholderShop', { name: shop.name })}
                      style={{ fontSize: 13, padding: '7px 10px' }}
                    />
                    <button
                      type="submit"
                      className="pill-btn pill-btn--primary"
                      disabled={!memoDraft.trim()}
                      style={{ flexShrink: 0 }}
                    >
                      {t(locale, 'memo.submit')}
                    </button>
                  </form>

                  {shopMemos.length === 0 ? (
                    <div className="empty-hint">{t(locale, 'shop.blackboardEmpty')}</div>
                  ) : (
                    <div className="memo-list">
                      {shopMemos.slice(0, 8).map((memo) => (
                        <article key={memo.id} className="memo-item">
                          <div className="memo-item-head">
                            <span>{memo.date}</span>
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
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!readOnly && (
                <div className="row-actions" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
                  {confirmDelete ? (
                    <div className="row-actions">
                      <span style={{ fontSize: 11.5, color: 'var(--brick-red)', fontWeight: 600 }}>
                        {t(locale, 'shop.deleteConfirm', { name: shop.name })}
                      </span>
                      <button
                        type="button"
                        className="pill-btn pill-btn--danger"
                        onClick={() => {
                          onDeleteShop(shop.id);
                          onClose();
                        }}
                      >
                        {t(locale, 'shop.confirmDelete')}
                      </button>
                      <button
                        type="button"
                        className="pill-btn pill-btn--ghost"
                        onClick={() => setConfirmDelete(false)}
                      >
                        {t(locale, 'hud.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="pill-btn pill-btn--danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t(locale, 'shop.deleteShop')}
                    </button>
                  )}

                  <button type="button" className="pill-btn" onClick={() => setEditing(true)}>
                    ✎ {t(locale, 'shop.editButton')}
                  </button>
                </div>
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}
