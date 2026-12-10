import * as THREE from 'three';

/**
 * 微雨模式：單一 InstancedMesh 100 條斜雨絲，嚴格鎖定 30fps 更新（規格書 8.1 / 8.6）
 */
export class RainSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly count = 104;
  private readonly drops: Array<{
    x: number;
    y: number;
    z: number;
    speed: number;
    length: number;
  }> = [];
  private readonly dummy = new THREE.Object3D();
  private readonly material: THREE.MeshBasicMaterial;
  private stepAccum = 0;
  private readonly stepInterval = 1 / 30; // 鎖 30fps

  constructor() {
    // 柔細手繪雨絲（減細 45%，告別粗灰色火柴棒感）
    const geo = new THREE.BoxGeometry(0.0085, 0.34, 0.0085);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xd9e4f5,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, this.count);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    // 決定性分佈雨絲涵蓋雙店與街道區
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < this.count; i++) {
      this.drops.push({
        x: (rand() - 0.5) * 11.5,
        y: rand() * 5.8,
        z: (rand() - 0.5) * 7.5 + 0.6,
        speed: 5.8 + rand() * 2.4,
        length: 0.75 + rand() * 0.55,
      });
    }

    this.syncMatrices();
  }

  public setEnabled(enabled: boolean): void {
    this.mesh.visible = enabled;
  }

  public setNightFactor(nightFactor: number): void {
    // 白天微雨偏淡灰藍墨線、深夜微雨偏輕盈柔亮細絲
    const dayCol = new THREE.Color('#6F7C8C');
    const nightCol = new THREE.Color('#BBD0EE');
    this.material.color.copy(dayCol).lerp(nightCol, nightFactor);
    this.material.opacity = THREE.MathUtils.lerp(0.22, 0.30, nightFactor);
  }

  public update(dt: number, enabled: boolean): void {
    this.mesh.visible = enabled;
    if (!enabled) return;

    this.stepAccum += dt;
    if (this.stepAccum < this.stepInterval) return;

    const stepDt = Math.min(0.1, this.stepAccum);
    this.stepAccum = 0;

    for (const d of this.drops) {
      d.y -= d.speed * stepDt;
      d.x -= d.speed * 0.16 * stepDt; // 微斜雨絲
      if (d.y < -0.15) {
        d.y = 5.4 + (d.y + 0.15);
        d.x += 0.95;
        if (d.x > 6.0) d.x -= 11.5;
        if (d.x < -6.0) d.x += 11.5;
      }
    }

    this.syncMatrices();
  }

  private syncMatrices(): void {
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(0, 0, -0.16);
      this.dummy.scale.set(1, d.length, 1);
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
