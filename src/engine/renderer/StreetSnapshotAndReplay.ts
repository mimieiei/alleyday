import * as THREE from 'three';
import type { SnapshotOptions } from '../types';
import type { IsoCamera } from './IsoCamera';
import type { OutlinePipeline } from './OutlinePipeline';
import type { AssembledShopHandle } from '../builders/ShopAssembler';
import type { StreetStringLightsHandle } from '../builders/StreetPropsManager';

interface ReplayJob {
  shopIds: string[];
  triggersAt: number[];
  triggered: boolean[];
  elapsed: number;
  duration: number;
  restoreStringLights: boolean;
  occupiedSlots: number[];
  resolve: () => void;
}

/**
 * 3 秒「今日點燈微劇場」依序重播控制器。
 */
export class StreetReplayController {
  private job: ReplayJob | null = null;

  public isActive(): boolean {
    return this.job !== null;
  }

  public cancel(): void {
    if (this.job) {
      const done = this.job.resolve;
      this.job = null;
      done();
    }
  }

  public play(params: {
    shopsBySlot: ReadonlyMap<number, AssembledShopHandle>;
    stringLights: StreetStringLightsHandle;
    isoCamera: IsoCamera;
    occupiedCenterX: number;
    allOpen: boolean;
    occupiedSlots: readonly number[];
    onWake: (holdSeconds: number) => void;
  }): Promise<void> {
    this.cancel();

    const openShops = Array.from(params.shopsBySlot.values())
      .filter((s) => s.isOpen)
      .sort((a, b) => a.slotIndex - b.slotIndex);

    if (openShops.length === 0) {
      return Promise.resolve();
    }

    // 先暫時熄燈與隱藏串燈，接著在 3 秒內逐店依序重演 0.8s 點燈劇場
    for (const shop of openShops) {
      shop.setOpen(false, true);
    }
    params.stringLights.setActive(false, [...params.occupiedSlots]);

    // 將鏡頭溫柔對中今日營業街區
    params.isoCamera.focusX(params.occupiedCenterX);

    const stepInterval = openShops.length === 1 ? 0.35 : Math.min(0.62, 1.85 / openShops.length);
    const triggersAt = openShops.map((_, idx) => 0.18 + idx * stepInterval);

    return new Promise<void>((resolve) => {
      this.job = {
        shopIds: openShops.map((s) => s.id),
        triggersAt,
        triggered: openShops.map(() => false),
        elapsed: 0,
        duration: 3.0,
        restoreStringLights: params.allOpen,
        occupiedSlots: [...params.occupiedSlots],
        resolve,
      };
      params.onWake(3.5);
    });
  }

  public update(
    dt: number,
    shopsById: ReadonlyMap<string, AssembledShopHandle>,
    stringLights: StreetStringLightsHandle
  ): boolean {
    const job = this.job;
    if (!job) return false;

    job.elapsed += dt;
    let allTriggered = true;
    for (let i = 0; i < job.shopIds.length; i++) {
      if (!job.triggered[i]) {
        if (job.elapsed >= job.triggersAt[i]) {
          job.triggered[i] = true;
          const shop = shopsById.get(job.shopIds[i]);
          shop?.setOpen(true, false);
        } else {
          allTriggered = false;
        }
      }
    }

    if (allTriggered && job.restoreStringLights) {
      stringLights.setActive(true, job.occupiedSlots);
      job.restoreStringLights = false;
    }

    if (job.elapsed >= job.duration) {
      const done = job.resolve;
      this.job = null;
      done();
      return false;
    }
    return true;
  }
}

export interface SnapshotCaptureParams {
  width: number;
  height: number;
  options?: SnapshotOptions;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  isoCamera: IsoCamera;
  outlinePipeline: OutlinePipeline;
  currentTimeOfDay: number;
  currentRaining: boolean;
  currentCssW: number;
  currentCssH: number;
  currentDpr: number;
  bounds: { centerX: number; spanX: number };
  getPaperColor: () => THREE.Color;
  applyAtmosphere: (timeOfDay: number, isRaining: boolean) => void;
  restoreAndRender: () => void;
}

/**
 * 離屏高解析度街道明信片快照擷取（具備 try/finally 資源與大氣狀態還原保護）。
 */
export function captureStreetSnapshot(params: SnapshotCaptureParams): string {
  const w = Math.max(64, Math.min(2048, Math.round(params.width)));
  const h = Math.max(64, Math.min(2048, Math.round(params.height)));

  const prevTime = params.currentTimeOfDay;
  const prevRain = params.currentRaining;
  const useTime = params.options?.timeOfDay ?? prevTime;
  const useRain = params.options?.isRaining ?? prevRain;
  const atmosphereChanged = useTime !== prevTime || useRain !== prevRain;

  let outTarget: THREE.WebGLRenderTarget | null = null;
  try {
    if (atmosphereChanged) {
      params.applyAtmosphere(useTime, useRain);
    }

    const snapCam = params.isoCamera.buildSnapshotCamera(
      w,
      h,
      params.bounds.centerX,
      params.bounds.spanX,
      params.options?.preset ?? 'overview'
    );

    outTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    params.outlinePipeline.setSize(w, h, 1);
    params.outlinePipeline.render(
      params.renderer,
      params.scene,
      snapCam,
      params.getPaperColor(),
      outTarget
    );

    const pixels = new Uint8Array(w * h * 4);
    params.renderer.readRenderTargetPixels(outTarget, 0, 0, w, h, pixels);

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = w;
    snapCanvas.height = h;
    const ctx2d = snapCanvas.getContext('2d');
    if (!ctx2d) return '';

    const imgData = ctx2d.createImageData(w, h);
    const rowStride = w * 4;
    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * rowStride;
      const dstRow = y * rowStride;
      imgData.data.set(pixels.subarray(srcRow, srcRow + rowStride), dstRow);
    }
    ctx2d.putImageData(imgData, 0, 0);
    return snapCanvas.toDataURL('image/png');
  } finally {
    outTarget?.dispose();
    if (atmosphereChanged) {
      params.applyAtmosphere(prevTime, prevRain);
    }
    params.outlinePipeline.setSize(params.currentCssW, params.currentCssH, params.currentDpr);
    params.restoreAndRender();
  }
}
