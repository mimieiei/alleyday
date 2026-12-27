import * as THREE from 'three';
import type { AnimalTapEvent, ShopTapEvent, VacantSlotTapEvent } from '../types';
import type { IsoCamera } from './IsoCamera';
import type { AssembledShopHandle } from '../builders/ShopAssembler';
import type {
  BulletinBoardHandle,
  PublicPropsHandle,
  VacantLotHandle,
} from '../builders/StreetPropsManager';
import type { AnimalsManagerHandle } from '../builders/AnimalsManager';

export interface StreetPickerDeps {
  canvas: HTMLCanvasElement;
  isoCamera: IsoCamera;
  getShopsBySlot: () => ReadonlyMap<number, AssembledShopHandle>;
  vacantLots: readonly VacantLotHandle[];
  publicProps: PublicPropsHandle;
  animals: AnimalsManagerHandle;
  bulletinBoard: BulletinBoardHandle;
  onWake: () => void;
  onAnimalTap: (event: AnimalTapEvent) => void;
  onShopTap: (event: ShopTapEvent) => void;
  onVacantSlotTap: (event: VacantSlotTapEvent) => void;
  onBulletinTap: () => void;
}

/**
 * 處理畫布指標拖曳平移與 3D Raycaster 點擊拾取（貓／柴犬／麻雀／店鋪／招租空地／公佈欄）。
 */
export class StreetPicker {
  private isPointerDown = false;
  private pointerId: number | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tempVec3 = new THREE.Vector3();

  constructor(private readonly deps: StreetPickerDeps) {}

  public isDragging(): boolean {
    return this.isPointerDown;
  }

  public bind(): void {
    this.deps.canvas.style.touchAction = 'none';
    this.deps.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  public unbind(): void {
    this.deps.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isPointerDown = true;
    this.pointerId = e.pointerId;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    try {
      this.deps.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures on detached/synthetic events
    }
    this.deps.onWake();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDown || e.pointerId !== this.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    if (Math.abs(dx) > 0.25) {
      this.deps.isoCamera.panByPixels(dx);
      this.deps.onWake();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown || e.pointerId !== this.pointerId) return;
    this.isPointerDown = false;
    this.pointerId = null;

    const totalMove = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (totalMove < 10) {
      this.handleSceneTap(e.clientX, e.clientY);
    }
    this.deps.onWake();
  };

  private handleSceneTap(clientX: number, clientY: number): void {
    const rect = this.deps.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNdc.set(x, y);
    this.raycaster.setFromCamera(this.pointerNdc, this.deps.isoCamera.camera);

    // 1. 優先檢測橘貓（點擊輕跳冒愛心）
    if (this.deps.publicProps.cat.group.visible) {
      const catHits = this.raycaster.intersectObject(this.deps.publicProps.cat.hitMesh, false);
      if (catHits.length > 0) {
        this.deps.publicProps.cat.triggerHop();
        this.deps.publicProps.cat.getHeadWorldPosition(this.tempVec3);
        const screen = this.deps.isoCamera.projectWorldToScreen(this.tempVec3);
        this.deps.onAnimalTap({
          kind: 'cat',
          x: screen.x,
          y: screen.y,
          timestamp: performance.now(),
        });
        this.deps.onWake();
        return;
      }
    }

    // 1b. 檢測小柴犬、三花貓與白天小麻雀（點擊蹦跳冒愛心或小音符）
    for (const entry of this.deps.animals.hitEntries) {
      if (!entry.hitMesh.parent?.visible || !entry.hitMesh.parent.parent?.visible) continue;
      const hits = this.raycaster.intersectObject(entry.hitMesh, false);
      if (hits.length > 0) {
        entry.triggerReact();
        entry.getHeadWorldPosition(this.tempVec3);
        const screen = this.deps.isoCamera.projectWorldToScreen(this.tempVec3);
        this.deps.onAnimalTap({
          kind: entry.kind,
          x: screen.x,
          y: screen.y,
          timestamp: performance.now(),
        });
        this.deps.onWake();
        return;
      }
    }

    // 2. 檢測 3D 店鋪點擊
    const shopHitMeshes = Array.from(this.deps.getShopsBySlot().values()).map((s) => s.hitMesh);
    if (shopHitMeshes.length > 0) {
      const shopHits = this.raycaster.intersectObjects(shopHitMeshes, false);
      if (shopHits.length > 0) {
        const { shopId, slotIndex } = shopHits[0].object.userData;
        if (typeof shopId === 'string' && typeof slotIndex === 'number') {
          this.deps.onShopTap({
            shopId,
            slotIndex,
            x: clientX - rect.left,
            y: clientY - rect.top,
          });
        }
        return;
      }
    }

    // 3. 檢測木質招租空地點擊
    const visibleLots = this.deps.vacantLots.filter((l) => l.group.visible).map((l) => l.hitMesh);
    if (visibleLots.length > 0) {
      const lotHits = this.raycaster.intersectObjects(visibleLots, false);
      if (lotHits.length > 0) {
        const { vacantSlotIndex } = lotHits[0].object.userData;
        if (typeof vacantSlotIndex === 'number') {
          this.deps.onVacantSlotTap({
            slotIndex: vacantSlotIndex,
            x: clientX - rect.left,
            y: clientY - rect.top,
          });
        }
        return;
      }
    }

    // 4. 檢測街角公佈欄點擊
    const boardHits = this.raycaster.intersectObject(this.deps.bulletinBoard.hitMesh, false);
    if (boardHits.length > 0) {
      this.deps.onBulletinTap();
    }
  }
}
