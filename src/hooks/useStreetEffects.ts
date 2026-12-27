import { useCallback, useEffect, useRef, useState } from 'react';
import type { PostLightToast } from '../components/BottomDock';
import type { AppMode, NeighborVisitEvent } from '../domain/types';
import type { AnimalKind, StreetAnchorsPayload } from '../engine/types';

export interface FloatingReaction {
  id: number;
  x: number;
  y: number;
  kind: AnimalKind | 'heart';
  whisper?: string;
}

export interface FlyingNote {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface StreetEffectsController {
  reactions: FloatingReaction[];
  flyingNotes: FlyingNote[];
  toast: PostLightToast | null;
  neighborVisit: NeighborVisitEvent | null;
  spawnReactionAt: (
    x: number,
    y: number,
    kind?: AnimalKind | 'heart',
    whisper?: string
  ) => void;
  spawnFlyingNote: (
    targetShopId: string | null,
    anchors: StreetAnchorsPayload | null
  ) => void;
  showToast: (next: Omit<PostLightToast, 'id'>, durationMs?: number) => void;
  dismissToast: () => void;
  showNeighborVisit: (event: NeighborVisitEvent, durationMs?: number) => void;
  dismissNeighborVisit: () => void;
}

export interface UseRainyNightEchoOptions {
  hydrated: boolean;
  mode: AppMode;
  isRaining: boolean;
  timeOfDay: number;
  memoCount: number;
  evaluateMemoryEcho: (args: { isRaining: boolean; timeOfDay: number }) => void;
}

const REACTION_DURATION_MS = 1450;
const FLYING_NOTE_DURATION_MS = 740;
const DEFAULT_TOAST_DURATION_MS = 4200;
const DEFAULT_NEIGHBOR_VISIT_DURATION_MS = 5600;

export function useStreetEffects(): StreetEffectsController {
  const [toast, setToast] = useState<PostLightToast | null>(null);
  const [neighborVisit, setNeighborVisit] = useState<NeighborVisitEvent | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [flyingNotes, setFlyingNotes] = useState<FlyingNote[]>([]);

  const toastIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const neighborTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(0);
  const fxTimersRef = useRef<Set<number>>(new Set());

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number): number => {
    const handle = window.setTimeout(() => {
      fxTimersRef.current.delete(handle);
      fn();
    }, delayMs);
    fxTimersRef.current.add(handle);
    return handle;
  }, []);

  const spawnReactionAt = useCallback(
    (x: number, y: number, kind: AnimalKind | 'heart' = 'heart', whisper?: string) => {
      const id = ++fxIdRef.current;
      setReactions((prev) => [...prev.slice(-6), { id, x, y, kind, whisper }]);
      scheduleTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== id));
      }, REACTION_DURATION_MS);
    },
    [scheduleTimeout]
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (next: Omit<PostLightToast, 'id'>, durationMs = DEFAULT_TOAST_DURATION_MS) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = ++toastIdRef.current;
      setToast({ ...next, id });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const dismissNeighborVisit = useCallback(() => {
    if (neighborTimerRef.current !== null) {
      window.clearTimeout(neighborTimerRef.current);
      neighborTimerRef.current = null;
    }
    setNeighborVisit(null);
  }, []);

  const showNeighborVisit = useCallback(
    (event: NeighborVisitEvent, durationMs = DEFAULT_NEIGHBOR_VISIT_DURATION_MS) => {
      if (neighborTimerRef.current !== null) {
        window.clearTimeout(neighborTimerRef.current);
      }
      setNeighborVisit(event);
      neighborTimerRef.current = window.setTimeout(() => {
        setNeighborVisit((curr) => (curr?.triggeredAt === event.triggeredAt ? null : curr));
        neighborTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const spawnFlyingNote = useCallback(
    (targetShopId: string | null, anchors: StreetAnchorsPayload | null) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let toX = vw * 0.5;
      let toY = vh * 0.45;
      if (anchors) {
        if (targetShopId) {
          const shop = anchors.shops.find((s) => s.id === targetShopId);
          if (shop && shop.visible) {
            toX = shop.x;
            toY = shop.y + 24;
          }
        } else if (anchors.bulletinBoard.visible) {
          toX = anchors.bulletinBoard.x;
          toY = anchors.bulletinBoard.y;
        }
      }
      const id = ++fxIdRef.current;
      setFlyingNotes((prev) => [
        ...prev.slice(-4),
        { id, fromX: Math.max(40, vw - 74), fromY: Math.max(80, vh - 58), toX, toY },
      ]);
      scheduleTimeout(() => {
        setFlyingNotes((prev) => prev.filter((note) => note.id !== id));
      }, FLYING_NOTE_DURATION_MS);
    },
    [scheduleTimeout]
  );

  // 卸載時確保清除所有計時器，避免記憶體洩漏與卸載後 setState
  useEffect(() => {
    const fxTimers = fxTimersRef.current;
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (neighborTimerRef.current !== null) {
        window.clearTimeout(neighborTimerRef.current);
        neighborTimerRef.current = null;
      }
      for (const timer of fxTimers) {
        window.clearTimeout(timer);
      }
      fxTimers.clear();
    };
  }, []);

  return {
    reactions,
    flyingNotes,
    toast,
    neighborVisit,
    spawnReactionAt,
    spawnFlyingNote,
    showToast,
    dismissToast,
    showNeighborVisit,
    dismissNeighborVisit,
  };
}

// 評估雨夜舊便條回音
export function useRainyNightEcho({
  hydrated,
  mode,
  isRaining,
  timeOfDay,
  memoCount,
  evaluateMemoryEcho,
}: UseRainyNightEchoOptions): void {
  useEffect(() => {
    if (!hydrated || mode === 'visit') return;
    evaluateMemoryEcho({ isRaining, timeOfDay });
  }, [hydrated, mode, isRaining, timeOfDay, memoCount, evaluateMemoryEcho]);
}
