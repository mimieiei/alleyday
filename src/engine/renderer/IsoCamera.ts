import * as THREE from 'three';
import type { CameraPresetName, ZoomMode } from '../types';
import { CAMERA_PRESETS } from '../recipes/streetSlots';

/**
 * 固定 2:1 正交等角相機（Phase 1 單街 6 槽長卷版）：
 * - 支援單指／滑鼠沿街平移（帶平滑阻尼與邊界夾制）
 * - 鎖定 2 段縮放（全景 / 近景），並預埋 widgetSnapshot 相機預設
 * - 支援平滑聚焦指定店鋪（focusX）與離屏快照自動全景構圖
 */
export class IsoCamera {
  public readonly camera: THREE.OrthographicCamera;
  private mode: ZoomMode;
  private cssWidth = 1;
  private cssHeight = 1;

  // 沿街平移中心點（X 軸）
  private currentPanX = -4.75;
  private targetPanX = -4.75;
  private homePanX = -4.75;

  // 正交垂直半高度插值
  private currentHalfH = CAMERA_PRESETS.overview.frustumSize;
  private targetHalfH = CAMERA_PRESETS.overview.frustumSize;

  // 2:1 文青等角方向向量（方位 34°、俯角 27.5°）
  private readonly offsetDir = new THREE.Vector3(0.50, 0.46, 0.735).normalize().multiplyScalar(24);
  private readonly lookTarget = new THREE.Vector3(-4.75, 0.55, -0.10);
  private readonly projTemp = new THREE.Vector3();

  constructor(initialMode: ZoomMode = 'overview') {
    this.mode = initialMode;
    this.camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.1, 90);
    this.updateCameraTransform();
  }

  public setViewport(cssWidth: number, cssHeight: number, immediate = false): void {
    this.cssWidth = Math.max(1, cssWidth);
    this.cssHeight = Math.max(1, cssHeight);
    this.recomputeTargetFrustum();
    if (immediate) {
      this.currentHalfH = this.targetHalfH;
      this.currentPanX = this.targetPanX;
    }
    this.applyFrustum();
    this.updateCameraTransform();
  }

  public setHomePanX(x: number, snapNow = false): void {
    const preset = CAMERA_PRESETS[this.mode];
    this.homePanX = THREE.MathUtils.clamp(x, preset.panMin, preset.panMax);
    if (snapNow) {
      this.currentPanX = this.homePanX;
      this.targetPanX = this.homePanX;
      this.updateCameraTransform();
    }
  }

  public focusX(worldX: number): void {
    const preset = CAMERA_PRESETS[this.mode];
    this.targetPanX = THREE.MathUtils.clamp(worldX, preset.panMin, preset.panMax);
  }

  public setZoomMode(mode: ZoomMode): void {
    this.mode = mode;
    const preset = CAMERA_PRESETS[mode];
    if (mode === 'overview') {
      this.targetPanX = THREE.MathUtils.clamp(this.targetPanX, preset.panMin, preset.panMax);
    } else {
      this.targetPanX = THREE.MathUtils.clamp(this.targetPanX, preset.panMin, preset.panMax);
    }
    this.recomputeTargetFrustum();
  }

  public getZoomMode(): ZoomMode {
    return this.mode;
  }

  public panByPixels(deltaX: number): void {
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    const visibleWorldWidth = this.currentHalfH * 2 * aspect;
    const worldDelta = -(deltaX / Math.max(1, this.cssWidth)) * visibleWorldWidth * 1.08;
    const preset = CAMERA_PRESETS[this.mode];
    this.targetPanX = THREE.MathUtils.clamp(
      this.targetPanX + worldDelta,
      preset.panMin,
      preset.panMax
    );
  }

  public update(dt: number): boolean {
    const damp = 1 - Math.exp(-10.5 * Math.min(dt, 0.05));
    const panDiff = this.targetPanX - this.currentPanX;
    const zoomDiff = this.targetHalfH - this.currentHalfH;

    let moving = false;
    if (Math.abs(panDiff) > 0.0008) {
      this.currentPanX += panDiff * damp;
      moving = true;
    } else {
      this.currentPanX = this.targetPanX;
    }

    if (Math.abs(zoomDiff) > 0.0008) {
      this.currentHalfH += zoomDiff * damp;
      moving = true;
    } else {
      this.currentHalfH = this.targetHalfH;
    }

    this.applyFrustum();
    this.updateCameraTransform();
    return moving;
  }

  public projectWorldToScreen(worldPos: THREE.Vector3): {
    x: number;
    y: number;
    visible: boolean;
  } {
    this.projTemp.copy(worldPos).project(this.camera);
    const x = (this.projTemp.x * 0.5 + 0.5) * this.cssWidth;
    const y = (-this.projTemp.y * 0.5 + 0.5) * this.cssHeight;
    const visible =
      this.projTemp.z >= -1 &&
      this.projTemp.z <= 1 &&
      x >= -140 &&
      x <= this.cssWidth + 140 &&
      y >= -90 &&
      y <= this.cssHeight + 90;
    return { x, y, visible };
  }

  /**
   * 建構離屏快照專用正交相機（支援明信片 9:16 / 4:5、收據 16:7 橫幅、widgetSnapshot）
   */
  public buildSnapshotCamera(
    snapWidth: number,
    snapHeight: number,
    centerX: number,
    spanWorldX: number,
    presetName: CameraPresetName = 'overview'
  ): THREE.OrthographicCamera {
    const aspect = snapWidth / Math.max(1, snapHeight);
    const preset = CAMERA_PRESETS[presetName];

    // 依已建店鋪跨度自動算出舒適取景寬度（保證 1–6 店皆美觀置中不裁切）
    const desiredHalfW = Math.max(preset.minHalfWidth * 0.92, Math.min(7.8, spanWorldX * 0.48 + 2.35));
    const halfHByW = desiredHalfW / Math.max(0.35, aspect);
    const halfH = Math.max(preset.frustumSize * 0.78, halfHByW);
    const halfW = halfH * aspect;

    const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 90);
    const targetY = aspect < 0.85 ? 0.85 : 1.02;
    const target = new THREE.Vector3(centerX, targetY, -0.10);
    cam.position.copy(target).add(this.offsetDir);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    return cam;
  }

  private recomputeTargetFrustum(): void {
    const preset = CAMERA_PRESETS[this.mode];
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    const halfHForWidth = preset.minHalfWidth / Math.max(0.32, aspect);
    this.targetHalfH = Math.max(preset.frustumSize, halfHForWidth);
  }

  private applyFrustum(): void {
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    const halfH = this.currentHalfH;
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraTransform(): void {
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    const targetY = aspect < 0.75 ? 0.58 : this.mode === 'overview' ? 0.45 : 0.82;
    this.lookTarget.set(this.currentPanX, targetY, -0.10);
    this.camera.position.copy(this.lookTarget).add(this.offsetDir);
    this.camera.lookAt(this.lookTarget);
    this.camera.updateMatrixWorld();
  }
}
