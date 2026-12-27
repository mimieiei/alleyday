import * as THREE from 'three';
import type { NormalizedThemeId } from '../types';
import { StaticBatchBuilder } from './StaticBatchBuilder';
import { addStylizedPart, type MeshHelperContext } from './PropsBuilder';

export interface StreetSceneryHandle {
  group: THREE.Group;
  setNightLampGlow: (glow: number) => void;
  setTheme: (themeId: NormalizedThemeId) => void;
  dispose: () => void;
}

const FLOWER_COLORS = ['#F4CEC9', '#FFE182', '#D4C4E2', '#FFF6DF'];

function batchRoundTree(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  z: number,
  scale = 1.0,
  foliageVariant = 0
): void {
  const leafMain = foliageVariant % 3 === 0 ? '#6F8F75' : foliageVariant % 3 === 1 ? '#7B9B7E' : '#63826A';
  const leafSub = foliageVariant % 3 === 0 ? '#84A488' : foliageVariant % 3 === 1 ? '#6A8B6F' : '#7A997D';

  // 紅磚方框樹穴＋鬆土
  batch.addBox(0.76 * scale, 0.09, 0.76 * scale, {
    color: '#B56E59',
    objectId: oid,
    position: [x, 0.045, z],
  });
  batch.addBox(0.60 * scale, 0.04, 0.60 * scale, {
    color: '#7C624D',
    objectId: oid,
    position: [x, 0.085, z],
    withEdges: false,
  });

  // 樹幹（溫潤暖褐）
  batch.addCylinder(0.085 * scale, 0.12 * scale, 0.88 * scale, 7, {
    color: '#8D6648',
    objectId: oid,
    position: [x, 0.50 * scale, z],
  });

  // 莫蘭迪綠低飽和多層圓球冠（羅斯福路手繪微縮美學）
  batch.addDodecahedron(0.46 * scale, {
    color: leafMain,
    objectId: oid,
    position: [x, 1.18 * scale, z],
  });
  batch.addDodecahedron(0.32 * scale, {
    color: leafSub,
    objectId: oid,
    position: [x + 0.25 * scale, 1.05 * scale, z + 0.14 * scale],
    withEdges: false,
  });
  batch.addDodecahedron(0.28 * scale, {
    color: leafSub,
    objectId: oid,
    position: [x - 0.24 * scale, 1.12 * scale, z - 0.12 * scale],
    withEdges: false,
  });

  // 樹穴旁小草與小花點綴
  batch.addDodecahedron(0.11 * scale, {
    color: '#86A587',
    objectId: oid,
    position: [x + 0.22 * scale, 0.14, z + 0.22 * scale],
    withEdges: false,
  });
  batch.addSphere(0.036 * scale, 5, 4, {
    color: FLOWER_COLORS[foliageVariant % FLOWER_COLORS.length],
    objectId: oid,
    position: [x + 0.26 * scale, 0.20, z + 0.24 * scale],
    withEdges: false,
  });
}

function batchFlowerPlanter(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  z: number,
  width = 0.88,
  seed = 0
): void {
  // 原木長花箱
  batch.addBox(width, 0.24, 0.30, { color: '#B4875D', objectId: oid, position: [x, 0.12, z] });
  batch.addBox(width + 0.04, 0.045, 0.34, { color: '#9E744E', objectId: oid, position: [x, 0.24, z] });

  const bushCount = width > 0.7 ? 3 : 2;
  for (let i = 0; i < bushCount; i++) {
    const bx = x - width * 0.28 + (i * width * 0.56) / Math.max(1, bushCount - 1);
    batch.addDodecahedron(0.15, {
      color: i % 2 === 0 ? '#79997C' : '#6A8B6F',
      objectId: oid,
      position: [bx, 0.33, z + (i % 2 === 0 ? 0.02 : -0.02)],
    });
    // 2 朵粉白／暖黃／淡紫幾何小花
    batch.addSphere(0.042, 5, 4, {
      color: FLOWER_COLORS[(seed + i) % FLOWER_COLORS.length],
      objectId: oid,
      position: [bx + 0.05, 0.43, z + 0.05],
      withEdges: false,
    });
    batch.addSphere(0.035, 5, 4, {
      color: FLOWER_COLORS[(seed + i + 2) % FLOWER_COLORS.length],
      objectId: oid,
      position: [bx - 0.06, 0.40, z - 0.03],
      withEdges: false,
    });
  }
}

function batchTerracottaFlowerPot(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  z: number,
  seed = 0
): void {
  batch.addCylinder(0.12, 0.085, 0.18, 8, { color: '#C47B5A', objectId: oid, position: [x, 0.09, z] });
  batch.addDodecahedron(0.145, { color: '#7A9A7E', objectId: oid, position: [x, 0.25, z] });
  batch.addSphere(0.042, 5, 4, {
    color: FLOWER_COLORS[seed % FLOWER_COLORS.length],
    objectId: oid,
    position: [x + 0.05, 0.35, z + 0.04],
    withEdges: false,
  });
  batch.addSphere(0.036, 5, 4, {
    color: FLOWER_COLORS[(seed + 1) % FLOWER_COLORS.length],
    objectId: oid,
    position: [x - 0.05, 0.33, z - 0.03],
    withEdges: false,
  });
}

function batchMailbox(batch: StaticBatchBuilder, oid: number, x: number, z: number): void {
  // 經典台日復古暖紅小郵筒
  batch.addCylinder(0.06, 0.08, 0.42, 8, { color: '#45494E', objectId: oid, position: [x, 0.21, z] });
  batch.addBox(0.28, 0.44, 0.24, { color: '#C85847', objectId: oid, position: [x, 0.62, z] });
  batch.addCylinder(0.14, 0.14, 0.24, 10, {
    color: '#C85847',
    objectId: oid,
    position: [x, 0.84, z],
    rotation: [Math.PI / 2, 0, 0],
  });
  // 投遞口小雨簷
  batch.addBox(0.20, 0.035, 0.06, { color: '#2E2925', objectId: oid, position: [x, 0.72, z + 0.135], withEdges: false });
  // 郵筒小貼紙
  batch.addBox(0.16, 0.12, 0.015, { color: '#F5EFE6', objectId: oid, position: [x, 0.56, z + 0.124], withEdges: false });
}

function batchBollard(batch: StaticBatchBuilder, oid: number, x: number, z: number): void {
  batch.addCylinder(0.048, 0.055, 0.44, 7, { color: '#4B5158', objectId: oid, position: [x, 0.22, z] });
  batch.addCylinder(0.051, 0.051, 0.055, 7, { color: '#EFE8DC', objectId: oid, position: [x, 0.35, z], withEdges: false });
}

function batchBikeRackWithBike(batch: StaticBatchBuilder, oid: number, x: number, z: number): void {
  // 三座倒 U 型細鐵腳踏車架
  for (let i = 0; i < 3; i++) {
    const rx = x + (i - 1) * 0.44;
    batch.addCylinder(0.018, 0.018, 0.36, 6, { color: '#5A6168', objectId: oid, position: [rx - 0.12, 0.18, z] });
    batch.addCylinder(0.018, 0.018, 0.36, 6, { color: '#5A6168', objectId: oid, position: [rx + 0.12, 0.18, z] });
    batch.addBox(0.26, 0.032, 0.032, { color: '#5A6168', objectId: oid, position: [rx, 0.36, z] });
  }
  // 停放一台可愛莫蘭迪藍復古小單車
  const bx = x - 0.22;
  const bz = z + 0.08;
  for (const wx of [-0.21, 0.21]) {
    batch.addCylinder(0.145, 0.145, 0.04, 10, {
      color: '#34302E',
      objectId: oid,
      position: [bx + wx, 0.145, bz],
      rotation: [Math.PI / 2, 0, 0],
    });
    batch.addCylinder(0.07, 0.07, 0.045, 8, {
      color: '#EFE8DC',
      objectId: oid,
      position: [bx + wx, 0.145, bz],
      rotation: [Math.PI / 2, 0, 0],
      withEdges: false,
    });
  }
  batch.addBox(0.36, 0.032, 0.032, { color: '#5A768C', objectId: oid, position: [bx, 0.24, bz], rotation: [0, 0, 0.12] });
  batch.addCylinder(0.016, 0.016, 0.24, 6, { color: '#5A768C', objectId: oid, position: [bx + 0.17, 0.27, bz], rotation: [0, 0, 0.2] });
  batch.addBox(0.04, 0.028, 0.22, { color: '#8C6242', objectId: oid, position: [bx + 0.14, 0.38, bz] });
  batch.addBox(0.11, 0.03, 0.055, { color: '#7B543E', objectId: oid, position: [bx - 0.12, 0.32, bz] });
}

/**
 * 街景全區造景（全部靜態批次合併，僅花 ~3 Draw Calls！）：
 * - 馬路對側與兩端共 8 棵圓球行道樹（紅磚樹穴＋莫蘭迪綠球冠）
 * - 對街迷你公車候車亭（含圓形站牌、時刻表背板、候車長椅、入夜微亮小燈）
 * - 原木花箱、紅陶盆栽、野花草叢、復古紅郵筒、斑馬線防撞柱、對街腳踏車架
 */
export function buildStreetScenery(ctx: MeshHelperContext): StreetSceneryHandle {
  const group = new THREE.Group();
  const batch = new StaticBatchBuilder();

  // 1. 圓球行道樹群（錯開 6 店正面視線，營造綠意包覆的療癒街角）
  const treeSpecs: Array<[number, number, number, number]> = [
    [-11.0, -0.35, 1.08, 0], // 主街最左端守門大樹
    [10.15, -0.35, 1.05, 1], // 主街最右端大樹
    [9.95, 1.08, 0.82, 2],   // 主街右前小樹
    [-9.20, 4.78, 1.02, 1],  // 對街左端樹
    [-5.40, 4.82, 1.12, 0],  // 對街中左樹
    [1.95, 4.82, 1.06, 2],   // 對街中右樹
    [5.65, 4.80, 0.96, 0],   // 對街偏右樹
    [9.10, 4.78, 1.04, 1],   // 對街最右樹
  ];
  for (const [tx, tz, sc, variant] of treeSpecs) {
    batchRoundTree(batch, ctx.nextObjectId(), tx, tz, sc, variant);
  }

  // 2. 對街迷你公車候車亭（位於 X = -1.55, Z = 5.08，面朝馬路 -Z，正面與斜側面都超可愛）
  const oidBus = ctx.nextObjectId();
  const bx = -1.55;
  const bz = 5.08;
  // 淺灰石候車基座
  batch.addBox(2.10, 0.08, 0.96, { color: '#D4CCC0', objectId: oidBus, position: [bx, 0.04, bz] });
  // 後側背板＋三支炭灰鐵柱
  for (const px of [-0.90, 0, 0.90]) {
    batch.addBox(0.065, 1.38, 0.065, { color: '#4A525A', objectId: oidBus, position: [bx + px, 0.74, bz + 0.34] });
  }
  batch.addBox(1.86, 1.10, 0.045, { color: '#C6D4DB', objectId: oidBus, position: [bx, 0.74, bz + 0.35] });
  // 路線時刻表暖白海報框
  batch.addBox(0.62, 0.44, 0.025, { color: '#FFF7E8', objectId: oidBus, position: [bx - 0.38, 0.84, bz + 0.315], withEdges: false });
  batch.addBox(0.46, 0.06, 0.028, { color: '#6D8B74', objectId: oidBus, position: [bx - 0.38, 0.98, bz + 0.31], withEdges: false });
  // 莫蘭迪青灰斜切候車雨棚
  batch.addBox(2.26, 0.08, 1.06, {
    color: '#6D7F8C',
    objectId: oidBus,
    position: [bx, 1.46, bz + 0.02],
    rotation: [-0.14, 0, 0],
  });
  // 原木候車長椅
  batch.addBox(1.36, 0.055, 0.34, { color: '#B88A60', objectId: oidBus, position: [bx + 0.08, 0.34, bz + 0.08] });
  batch.addBox(0.06, 0.30, 0.28, { color: '#4A525A', objectId: oidBus, position: [bx - 0.48, 0.18, bz + 0.08] });
  batch.addBox(0.06, 0.30, 0.28, { color: '#4A525A', objectId: oidBus, position: [bx + 0.64, 0.18, bz + 0.08] });
  // 復古台日圓形公車站牌（立於候車亭左側）
  const oidSign = ctx.nextObjectId();
  batch.addCylinder(0.09, 0.11, 0.12, 8, { color: '#646A70', objectId: oidSign, position: [bx - 1.28, 0.06, bz - 0.12] });
  batch.addCylinder(0.026, 0.026, 1.42, 7, { color: '#4A525A', objectId: oidSign, position: [bx - 1.28, 0.78, bz - 0.12] });
  batch.addCylinder(0.22, 0.22, 0.045, 12, {
    color: '#F5EFE6',
    objectId: oidSign,
    position: [bx - 1.28, 1.46, bz - 0.12],
    rotation: [Math.PI / 2, 0, 0],
  });
  batch.addCylinder(0.16, 0.16, 0.052, 12, {
    color: '#D95B43',
    objectId: oidSign,
    position: [bx - 1.28, 1.46, bz - 0.12],
    rotation: [Math.PI / 2, 0, 0],
    withEdges: false,
  });

  // 3. 沿街與對側原木花箱＋紅陶盆栽（滿滿低飽和療癒花花草草！）
  const planterSpecs: Array<[number, number, number, number]> = [
    [-7.30, 4.46, 0.92, 0],
    [-3.72, 4.46, 0.86, 1],
    [0.42, 4.46, 0.96, 2],
    [7.40, 4.46, 0.90, 3],
    [-10.6, 1.05, 0.84, 1],
    [3.42, 1.16, 0.72, 2],
  ];
  for (const [fx, fz, w, seed] of planterSpecs) {
    batchFlowerPlanter(batch, ctx.nextObjectId(), fx, fz, w, seed);
  }

  const potSpecs: Array<[number, number, number]> = [
    [-6.78, 1.18, 0],
    [-0.18, 1.20, 1],
    [6.22, 1.18, 2],
    [-2.78, 4.82, 3],
    [-0.48, 5.58, 0],
    [2.78, 5.15, 2],
  ];
  for (const [px, pz, seed] of potSpecs) {
    batchTerracottaFlowerPot(batch, ctx.nextObjectId(), px, pz, seed);
  }

  // 4. 復古小郵筒（公佈欄右側）、斑馬線旁防撞柱、對街腳踏車架與單車
  batchMailbox(batch, ctx.nextObjectId(), -8.88, 1.24);
  batchBollard(batch, ctx.nextObjectId(), -3.82, 1.38);
  batchBollard(batch, ctx.nextObjectId(), -2.42, 1.38);
  batchBollard(batch, ctx.nextObjectId(), -3.82, 4.10);
  batchBollard(batch, ctx.nextObjectId(), -2.42, 4.10);
  batchBikeRackWithBike(batch, ctx.nextObjectId(), 3.85, 4.92);

  const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  group.add(built.group);

  // 季節限定樹冠與候車亭屋頂點綴（各僅 1 靜態批次，預設 'taipei-daily' 全隱藏 0 Draw Call）
  const sakuraBatch = new StaticBatchBuilder();
  const autumnBatch = new StaticBatchBuilder();
  const snowBatch = new StaticBatchBuilder();
  const oidSeason = ctx.nextObjectId();

  for (const [tx, tz, sc, variant] of treeSpecs) {
    const sakuraCol = variant % 2 === 0 ? '#F4BCC6' : '#F8D2DA';
    sakuraBatch.addDodecahedron(0.47 * sc, {
      color: sakuraCol,
      objectId: oidSeason,
      position: [tx, 1.21 * sc, tz],
      withEdges: false,
    });
    sakuraBatch.addDodecahedron(0.30 * sc, {
      color: '#FCE3E8',
      objectId: oidSeason,
      position: [tx + 0.24 * sc, 1.10 * sc, tz + 0.14 * sc],
      withEdges: false,
    });

    const autumnCol = variant % 3 === 0 ? '#D4834A' : variant % 3 === 1 ? '#DF9E52' : '#C46848';
    autumnBatch.addDodecahedron(0.47 * sc, {
      color: autumnCol,
      objectId: oidSeason,
      position: [tx, 1.21 * sc, tz],
      withEdges: false,
    });
    autumnBatch.addDodecahedron(0.30 * sc, {
      color: '#E8B563',
      objectId: oidSeason,
      position: [tx - 0.22 * sc, 1.15 * sc, tz - 0.10 * sc],
      withEdges: false,
    });

    snowBatch.addSphere(0.38 * sc, 8, 6, {
      color: '#F2F6FC',
      objectId: oidSeason,
      position: [tx, 1.46 * sc, tz],
      scale: [1.15, 0.42, 1.15],
      withEdges: false,
    });
  }
  // 候車亭雪帽
  snowBatch.addBox(2.22, 0.055, 1.02, {
    color: '#F2F6FC',
    objectId: oidSeason,
    position: [bx, 1.52, bz + 0.02],
    rotation: [-0.14, 0, 0],
    withEdges: false,
  });

  const sakuraBuilt = sakuraBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  const autumnBuilt = autumnBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  const snowBuilt = snowBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  sakuraBuilt.group.visible = false;
  autumnBuilt.group.visible = false;
  snowBuilt.group.visible = false;
  group.add(sakuraBuilt.group, autumnBuilt.group, snowBuilt.group);

  // 對街公車候車亭入夜暖黃頂燈＋柔和暖橘光暈球（夜晚對街溫暖平衡）
  const busLamp = addStylizedPart(group, new THREE.BoxGeometry(1.12, 0.065, 0.16), ctx, {
    color: '#F4EAD5',
    objectId: oidBus,
    position: [bx, 1.37, bz - 0.14],
    emissiveColor: '#FFE08A',
    emissiveStrength: 0,
    withEdges: false,
  });
  const busHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffc864,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const busHaloMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), busHaloMat);
  busHaloMesh.position.set(bx, 1.28, bz - 0.14);
  busHaloMesh.scale.set(1.8, 0.72, 0.9);
  busHaloMesh.renderOrder = 3;
  busHaloMesh.visible = false;
  group.add(busHaloMesh);

  return {
    group,
    setNightLampGlow: (glow: number) => {
      const g = THREE.MathUtils.clamp(glow, 0, 1);
      busLamp.material.uniforms.uEmissiveStrength.value = g;
      busHaloMat.opacity = g * 0.28;
      busHaloMesh.visible = g > 0.02;
    },
    setTheme: (themeId: NormalizedThemeId) => {
      sakuraBuilt.group.visible = themeId === 'sakura-breeze';
      autumnBuilt.group.visible = themeId === 'autumn-sun';
      snowBuilt.group.visible = themeId === 'snowy-night';
    },
    dispose: () => {
      built.dispose();
      sakuraBuilt.dispose();
      autumnBuilt.dispose();
      snowBuilt.dispose();
      busLamp.mesh.geometry.dispose();
      busLamp.material.dispose();
      busHaloMesh.geometry.dispose();
      busHaloMat.dispose();
    },
  };
}
