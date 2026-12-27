import * as THREE from 'three';
import type { NormalizedThemeId } from '../types';

interface ParticleState {
  x: number;
  y: number;
  z: number;
  fallSpeed: number;
  driftX: number;
  swayPhase: number;
  swayAmp: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  scale: number;
  paletteIdx: number;
}

const THEME_PALETTES: Record<Exclude<NormalizedThemeId, 'taipei-daily'>, string[]> = {
  'sakura-breeze': ['#F7B7C4', '#FAD2DB', '#F29EB0', '#FFE4EA'],
  'autumn-sun': ['#D97843', '#E6A94E', '#C45B43', '#B86B3B'],
  'snowy-night': ['#F4F8FF', '#DCE8F8', '#FFFFFF', '#CFE0F5'],
};

/**
 * 輕量季節粒子系統：單一 InstancedMesh（72 顆、僅 1 Draw Call），
 * 鎖定 30fps 更新；`'taipei-daily'` 時完全隱藏以維持 0fps 停幀節能。
 */
export class SeasonalParticles {
  public readonly mesh: THREE.InstancedMesh;
  private readonly count = 72;
  private readonly particles: ParticleState[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly material: THREE.MeshBasicMaterial;
  private themeId: NormalizedThemeId = 'taipei-daily';
  private stepAccum = 0;
  private readonly stepInterval = 1 / 30;
  private elapsed = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(0.11, 0.085);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, this.count);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < this.count; i++) {
      this.particles.push({
        x: (rand() - 0.5) * 24.0,
        y: rand() * 5.8 + 0.2,
        z: (rand() - 0.5) * 8.5 + 1.4,
        fallSpeed: 0.42 + rand() * 0.48,
        driftX: 0.28 + rand() * 0.35,
        swayPhase: rand() * Math.PI * 2,
        swayAmp: 0.22 + rand() * 0.30,
        rotSpeedX: (rand() - 0.5) * 2.4,
        rotSpeedY: (rand() - 0.5) * 2.0,
        rotSpeedZ: (rand() - 0.5) * 2.6,
        scale: 0.72 + rand() * 0.65,
        paletteIdx: i % 4,
      });
    }

    this.applyThemeColors('sakura-breeze');
    this.syncMatrices();
  }

  public isActive(): boolean {
    return this.themeId !== 'taipei-daily';
  }

  public setTheme(themeId: NormalizedThemeId): void {
    if (this.themeId === themeId) return;
    this.themeId = themeId;
    if (themeId === 'taipei-daily') {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.applyThemeColors(themeId);
    this.material.opacity = themeId === 'snowy-night' ? 0.82 : 0.88;
    this.syncMatrices();
  }

  public update(dt: number): void {
    if (this.themeId === 'taipei-daily') {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;

    this.stepAccum += dt;
    if (this.stepAccum < this.stepInterval) return;

    const stepDt = Math.min(0.1, this.stepAccum);
    this.stepAccum = 0;
    this.elapsed += stepDt;

    const speedMul =
      this.themeId === 'snowy-night' ? 0.78 : this.themeId === 'autumn-sun' ? 1.15 : 0.95;
    const windMul =
      this.themeId === 'snowy-night' ? 0.35 : this.themeId === 'autumn-sun' ? 1.25 : 0.92;

    for (const p of this.particles) {
      p.y -= p.fallSpeed * speedMul * stepDt;
      p.x += (p.driftX * windMul + Math.sin(this.elapsed * 1.4 + p.swayPhase) * p.swayAmp) * stepDt;

      if (p.y < 0.05) {
        p.y = 5.6 + (p.y + 0.05);
        p.x -= 2.2;
      }
      if (p.x > 12.5) p.x -= 24.5;
      if (p.x < -12.5) p.x += 24.5;
    }

    this.syncMatrices();
  }

  private applyThemeColors(themeId: Exclude<NormalizedThemeId, 'taipei-daily'>): void {
    const palette = THEME_PALETTES[themeId];
    for (let i = 0; i < this.count; i++) {
      this.tmpColor.set(palette[this.particles[i].paletteIdx % palette.length]);
      this.mesh.setColorAt(i, this.tmpColor);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  private syncMatrices(): void {
    const isSnow = this.themeId === 'snowy-night';
    const isAutumn = this.themeId === 'autumn-sun';
    const sx = isSnow ? 0.65 : isAutumn ? 1.18 : 0.92;
    const sy = isSnow ? 0.85 : isAutumn ? 1.12 : 0.78;

    for (let i = 0; i < this.count; i++) {
      const p = this.particles[i];
      this.dummy.position.set(p.x, p.y, p.z);
      if (isSnow) {
        this.dummy.rotation.set(0.2, this.elapsed * 0.6 + p.swayPhase, this.elapsed * 0.4);
      } else {
        this.dummy.rotation.set(
          this.elapsed * p.rotSpeedX + p.swayPhase,
          this.elapsed * p.rotSpeedY,
          this.elapsed * p.rotSpeedZ
        );
      }
      this.dummy.scale.set(p.scale * sx, p.scale * sy, p.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
