import { t, type Locale } from '../domain/i18n';
import type { MemoryEcho } from '../domain/types';

export interface EchoModalProps {
  locale: Locale;
  echo: MemoryEcho;
  onClose: () => void;
  onPatPastSelf: (echo: MemoryEcho) => void;
}

export function EchoModal({ locale, echo, onClose, onPatPastSelf }: EchoModalProps) {
  const fromLine = echo.shopName
    ? t(locale, 'echo.fromShop', { when: echo.whenLabel, shop: echo.shopName })
    : t(locale, 'echo.fromBulletin', { when: echo.whenLabel });

  return (
    <div
      className="sheet-backdrop sheet-backdrop--center"
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'echo.badge')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-card echo-letter-card" style={{ maxWidth: 420 }}>
        <div className="sheet-header">
          <div className="sheet-title-group">
            <span style={{ fontSize: 22 }} aria-hidden="true">
              🐈✉️
            </span>
            <div>
              <h2 className="sheet-title" style={{ color: '#2e2925' }}>
                {t(locale, 'echo.badge')}
              </h2>
              <p className="echo-letter-meta">{fromLine}</p>
            </div>
          </div>
          <button
            type="button"
            className="close-icon-btn"
            onClick={onClose}
            aria-label={t(locale, 'echo.keepForLater')}
            style={{ background: '#fbf7f0', color: '#2e2925', borderColor: '#2e2925' }}
          >
            ✕
          </button>
        </div>

        <blockquote className="echo-letter-quote">
          {t(locale, 'canvas.quoteWrap', { text: echo.note.content })}
        </blockquote>

        <p style={{ margin: 0, fontSize: 11.5, color: '#6d5c49', textAlign: 'center' }}>
          {t(locale, 'echo.footerHint')}
        </p>

        <button type="button" className="echo-pat-btn" onClick={() => onPatPastSelf(echo)}>
          {t(locale, 'echo.patButton')}
        </button>
      </div>
    </div>
  );
}
