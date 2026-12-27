import * as THREE from 'three';
import { StaticBatchBuilder } from './StaticBatchBuilder';
import type { MeshHelperContext } from './PropsBuilder';

export interface AlleyAccentHandle {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  setLampGlow: (glow: number) => void;
  dispose: () => void;
}

/**
 * 延伸巷弄（`'alley'`）專屬溫馨視覺識別（僅於切換至第二條街時顯示，主街 0 Draw Call）：
 * - 巷口原木與暖磚小牌坊拱門＋雙顆暖紅入夜發光燈籠
 * - 街尾溫潤紅磚矮牆與點綴小綠植
 */
export function buildAlleyAccent(ctx: MeshHelperContext): AlleyAccentHandle {
  const group = new THREE.Group();
  group.visible = false;

  const batch = new StaticBatchBuilder();
  const oidArch = ctx.nextObjectId();

  // 巷口溫馨原木拱門牌坊（位於街道左端人行道口 X = -10.45, Z = 1.65）
  const ax = -10.45;
  const az = 1.65;
  for (const dz of [-0.62, 0.62]) {
    batch.addBox(0.18, 0.24, 0.18, { color: '#B56E59', objectId: oidArch, position: [ax, 0.12, az + dz] });
    batch.addBox(0.11, 2.24, 0.11, { color: '#7E5438', objectId: oidArch, position: [ax, 1.32, az + dz] });
  }
  // 拱門雙層木橫樑＋小斜木瓦頂
  batch.addBox(0.15, 0.12, 1.56, { color: '#7E5438', objectId: oidArch, position: [ax, 2.28, az] });
  batch.addBox(0.10, 0.08, 1.34, { color: '#9C6D49', objectId: oidArch, position: [ax, 2.04, az] });
  batch.addBox(0.42, 0.07, 1.72, { color: '#6D8B74', objectId: oidArch, position: [ax, 2.42, az] });
  // 中央小木匾額
  batch.addBox(0.16, 0.22, 0.44, { color: '#F3E7D3', objectId: oidArch, position: [ax + 0.02, 2.16, az] });

  // 街尾紅磚矮牆與小植栽點綴（右端 X = 9.75）
  const oidWall = ctx.nextObjectId();
  batch.addBox(0.24, 0.56, 2.30, { color: '#B86E58', objectId: oidWall, position: [9.75, 0.28, -0.55] });
  batch.addBox(0.28, 0.06, 2.36, { color: '#D6C8B6', objectId: oidWall, position: [9.75, 0.58, -0.55] });
  batch.addDodecahedron(0.14, { color: '#7A9A7E', objectId: oidWall, position: [9.75, 0.69, -0.95] });
  batch.addDodecahedron(0.12, { color: '#6D8B74', objectId: oidWall, position: [9.75, 0.67, -0.15] });

  // 拱門掛燈細繩
  for (const dz of [-0.36, 0.36]) {
    batch.addCylinder(0.008, 0.008, 0.16, 5, {
      color: '#2E2925',
      objectId: oidArch,
      position: [ax, 1.94, az + dz],
      withEdges: false,
    });
  }

  const staticBuilt = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  group.add(staticBuilt.group);

  // 巷口雙顆暖紅發光燈籠（單一發光批次）
  const lanternBatch = new StaticBatchBuilder();
  for (const dz of [-0.36, 0.36]) {
    lanternBatch.addSphere(0.10, 8, 7, {
      color: '#D95B43',
      objectId: oidArch,
      position: [ax, 1.79, az + dz],
      scale: [1, 1.18, 1],
    });
  }
  const lanternBuilt = lanternBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    emissiveColor: '#FF9A52',
    emissiveStrength: 0,
  });
  group.add(lanternBuilt.group);

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setLampGlow: (glow: number) => {
      if (lanternBuilt.material) {
        lanternBuilt.material.uniforms.uEmissiveStrength.value = THREE.MathUtils.clamp(glow, 0, 1);
      }
    },
    dispose: () => {
      staticBuilt.dispose();
      lanternBuilt.dispose();
    },
  };
}
