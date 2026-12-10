import { useCallback, useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import { t, type Locale } from '../domain/i18n';
import type { ShopAnchor, StreetAnchorsPayload } from '../engine/types';

export interface ShopTagOverlayProps {
  locale: Locale;
  /** 標籤結構狀態（店名、營業狀態、便條角標、可見性） */
  anchors: ShopAnchor[];
  /** 橘貓雨夜回音是否啟用（非強制彈窗，只亮出溫柔迷你信封角標） */
  echoActive: boolean;
  /** 直接接收最新 RAF 場景錨點以零延遲同步 translate3d */
  latestSceneAnchorsRef: MutableRefObject<StreetAnchorsPayload | null>;
  /** 註冊供 RAF 直接呼叫之位置同步回呼 */
  positionSyncRef: MutableRefObject<((payload: StreetAnchorsPayload) => void) | null>;
  onSelectShop: (shopId: string) => void;
  onOpenEcho: () => void;
}

const VIEWPORT_EDGE_PAD = 12;
const TAG_GAP_X = 6;
const TAG_GAP_Y = 5;

interface TagLayout {
  id: string;
  rawX: number;
  rawY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

function getStatusBadgeText(anchor: ShopAnchor, locale: Locale): string {
  if (anchor.isOpen) return t(locale, 'tag.open');
  if (anchor.dailyStatus === 'scheduled_rest') return t(locale, 'tag.scheduledRest');
  return t(locale, 'tag.todayRest');
}

function measureTopHudSafeY(): number {
  if (typeof document === 'undefined') return 96;
  const row = document.querySelector<HTMLElement>('.top-hud-row');
  const banners = document.querySelector<HTMLElement>('.top-banners');
  const rowBottom = row ? row.getBoundingClientRect().bottom : 56;
  const bannersBottom = banners ? banners.getBoundingClientRect().bottom : rowBottom;
  return Math.ceil(Math.max(rowBottom, bannersBottom)) + 8;
}

function layoutTags(
  anchors: ShopAnchor[],
  elements: Map<string, HTMLDivElement>
): Map<string, { x: number; y: number; nubOffset: number }> {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const topHudSafeY = measureTopHudSafeY();

  const items: TagLayout[] = anchors.map((anchor) => {
    const el = elements.get(anchor.id);
    const width = el ? el.offsetWidth : 148;
    const height = el ? el.offsetHeight : 32;
    const halfW = width * 0.5;
    const minX = Math.min(vw * 0.5, halfW + VIEWPORT_EDGE_PAD);
    const maxX = Math.max(vw * 0.5, vw - halfW - VIEWPORT_EDGE_PAD);

    const clampedX = anchor.visible ? Math.max(minX, Math.min(maxX, anchor.x)) : anchor.x;
    const clampedY = anchor.visible ? Math.max(topHudSafeY + height, anchor.y) : anchor.y;

    return {
      id: anchor.id,
      rawX: anchor.x,
      rawY: anchor.y,
      x: clampedX,
      y: clampedY,
      width,
      height,
      visible: anchor.visible,
    };
  });

  const visible = items.filter((item) => item.visible).sort((a, b) => a.rawX - b.rawX);
  const availWidth = Math.max(120, vw - VIEWPORT_EDGE_PAD * 2);
  const totalWidth = visible.reduce(
    (sum, item, idx) => sum + item.width + (idx > 0 ? TAG_GAP_X : 0),
    0
  );

  if (visible.length >= 2 && totalWidth <= availWidth) {
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < visible.length - 1; i++) {
        const left = visible[i];
        const right = visible[i + 1];
        const requiredX = (left.width + right.width) * 0.5 + TAG_GAP_X;
        const dx = right.x - left.x;
        const overlapY =
          Math.min(left.y, right.y) - Math.max(left.y - left.height, right.y - right.height);
        if (dx < requiredX && overlapY > -TAG_GAP_Y) {
          const deficit = requiredX - dx;
          const leftMinX = Math.min(vw * 0.5, left.width * 0.5 + VIEWPORT_EDGE_PAD);
          const rightMaxX = Math.max(vw * 0.5, vw - right.width * 0.5 - VIEWPORT_EDGE_PAD);
          const pushL = Math.min(Math.max(0, left.x - leftMinX), deficit * 0.5);
          const pushR = Math.min(Math.max(0, rightMaxX - right.x), deficit - pushL);
          left.x -= pushL;
          right.x += pushR;
        }
      }
    }
  }

  const boxesOverlap = (a: TagLayout, b: TagLayout): boolean => {
    const horiz = Math.abs(a.x - b.x) < (a.width + b.width) * 0.5 + TAG_GAP_X;
    if (!horiz) return false;
    const vert = Math.min(a.y, b.y) - Math.max(a.y - a.height, b.y - b.height) > -TAG_GAP_Y;
    return vert;
  };

  const placed: TagLayout[] = [];
  for (const item of visible) {
    let guard = 0;
    while (guard < 12) {
      const hit = placed.find((other) => boxesOverlap(item, other));
      if (!hit) break;
      const liftedY = hit.y - hit.height - TAG_GAP_Y;
      if (liftedY - item.height >= topHudSafeY) {
        item.y = liftedY;
      } else {
        item.y = hit.y + item.height + TAG_GAP_Y;
      }
      guard++;
    }
    placed.push(item);
  }

  const result = new Map<string, { x: number; y: number; nubOffset: number }>();
  for (const item of items) {
    const maxNubShift = Math.max(0, item.width * 0.5 - 16);
    const nubOffset = Math.max(-maxNubShift, Math.min(maxNubShift, item.rawX - item.x));
    result.set(item.id, { x: item.x, y: item.y, nubOffset });
  }
  return result;
}

export function ShopTagOverlay({
  locale,
  anchors,
  echoActive,
  latestSceneAnchorsRef,
  positionSyncRef,
  onSelectShop,
  onOpenEcho,
}: ShopTagOverlayProps) {
  const anchorElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const echoElRef = useRef<HTMLDivElement | null>(null);

  const applyPositions = useCallback((payload: StreetAnchorsPayload) => {
    const positions = layoutTags(payload.shops, anchorElsRef.current);
    for (const anchor of payload.shops) {
      const el = anchorElsRef.current.get(anchor.id);
      const pos = positions.get(anchor.id);
      if (!el || !pos) continue;
      const rx = Math.round(pos.x * 2) / 2;
      const ry = Math.round(pos.y * 2) / 2;
      const rnub = Math.round(pos.nubOffset * 2) / 2;
      el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`;
      el.style.setProperty('--nub-offset', `${rnub}px`);
    }

    const echoEl = echoElRef.current;
    if (echoEl) {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
      const rawEcho = payload.catEcho;
      const ex = rawEcho.visible
        ? Math.max(70, Math.min(vw - 70, rawEcho.x))
        : Math.max(76, vw * 0.62);
      const ey = rawEcho.visible
        ? Math.max(96, Math.min(vh - 175, rawEcho.y))
        : Math.max(180, vh * 0.56);
      echoEl.style.transform = `translate3d(${Math.round(ex)}px, ${Math.round(ey)}px, 0) translate(-50%, -115%)`;
    }
  }, []);

  useEffect(() => {
    positionSyncRef.current = applyPositions;
    if (latestSceneAnchorsRef.current) {
      applyPositions(latestSceneAnchorsRef.current);
    }
    return () => {
      if (positionSyncRef.current === applyPositions) {
        positionSyncRef.current = null;
      }
    };
  }, [applyPositions, latestSceneAnchorsRef, positionSyncRef]);

  useLayoutEffect(() => {
    if (latestSceneAnchorsRef.current) {
      applyPositions(latestSceneAnchorsRef.current);
    }
  }, [anchors, echoActive, locale, applyPositions, latestSceneAnchorsRef]);

  useEffect(() => {
    const syncNow = () => {
      if (latestSceneAnchorsRef.current) {
        applyPositions(latestSceneAnchorsRef.current);
      }
    };
    window.addEventListener('resize', syncNow);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncNow);
      const row = document.querySelector<HTMLElement>('.top-hud-row');
      const banners = document.querySelector<HTMLElement>('.top-banners');
      if (row) ro.observe(row);
      if (banners) ro.observe(banners);
    }

    return () => {
      window.removeEventListener('resize', syncNow);
      ro?.disconnect();
    };
  }, [applyPositions, latestSceneAnchorsRef]);

  const initialShops = latestSceneAnchorsRef.current?.shops ?? anchors;

  return (
    <div className="shop-tag-layer" aria-label={t(locale, 'app.name')}>
      {anchors.map((anchor) => {
        const src = initialShops.find((a) => a.id === anchor.id) ?? anchor;
        const rx = Math.round(src.x * 2) / 2;
        const ry = Math.round(src.y * 2) / 2;
        const statusText = getStatusBadgeText(anchor, locale);

        return (
          <div
            key={anchor.id}
            ref={(el) => {
              if (el) {
                anchorElsRef.current.set(anchor.id, el);
              } else {
                anchorElsRef.current.delete(anchor.id);
              }
            }}
            className={`shop-tag-anchor${anchor.visible ? '' : ' is-hidden'}`}
            style={{
              transform: `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -100%)`,
            }}
          >
            <button
              type="button"
              className={`shop-tag-btn ${anchor.isOpen ? 'is-open' : 'is-closed'}`}
              onClick={() => onSelectShop(anchor.id)}
              aria-label={`${anchor.displayName} Lv.${anchor.level} · ${statusText}`}
            >
              <span className="shop-tag-status-dot" aria-hidden="true" />
              <span className="shop-tag-emoji" aria-hidden="true">
                {anchor.emoji}
              </span>
              <span className="shop-tag-name">{anchor.displayName}</span>
              <span className="shop-tag-badge">{statusText}</span>
              {anchor.hasTodayMemo && (
                <span
                  className="shop-tag-memo-pin"
                  title={t(locale, 'tag.memoBadge')}
                  aria-label={t(locale, 'tag.memoBadge')}
                >
                  ✎
                </span>
              )}
            </button>
          </div>
        );
      })}

      {/* 橘貓雨夜舊便條回音：微微發亮的迷你信封角標，絕不強制彈窗 */}
      {echoActive && (
        <div
          ref={echoElRef}
          className="echo-envelope-anchor"
          style={{
            transform: 'translate3d(60vw, 55vh, 0) translate(-50%, -115%)',
          }}
        >
          <button
            type="button"
            className="echo-envelope-btn"
            onClick={onOpenEcho}
            aria-label={t(locale, 'tag.echoEnvelope')}
          >
            <span aria-hidden="true">✉️</span>
            <span>{t(locale, 'echo.badge')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
