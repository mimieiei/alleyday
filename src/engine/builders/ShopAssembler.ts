import * as THREE from 'three';
import type {
  ArchetypeId,
  ArchetypePalette,
  EngineSlotState,
  PaletteVariantId,
  ShopLevel,
} from '../types';
import {
  ARCHETYPE_EMOJI,
  getShopAnchorHeight,
  resolveArchetypePalette,
  STREET_SLOT_POSITIONS,
} from '../recipes/streetSlots';
import { StaticBatchBuilder } from './StaticBatchBuilder';
import { addStylizedPart, buildSteamPuffs, type MeshHelperContext, type SteamPuffHandle } from './PropsBuilder';
import {
  createSignboardLitMaterial,
  createSquareSignTexture,
  createVerticalSignboardTexture,
} from './SignboardCanvas';
import { createWindowInteriorMaterial } from '../renderer/shaders/windowInterior.glsl';
import { createEdgeJitterMaterial } from '../renderer/shaders/edgeJitter.glsl';

export interface AssembledShopHandle {
  id: string;
  slotIndex: number;
  archetype: ArchetypeId;
  level: ShopLevel;
  paletteVariant: PaletteVariantId;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  isOpen: boolean;
  displayName: string;
  signboardText: string;
  hasTodayMemo: boolean;
  totalLights: number;
  dailyStatus: 'open' | 'today_rest' | 'scheduled_rest';
  getAnchorWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  setOpen: (open: boolean, immediate?: boolean) => void;
  setSignboardText: (name: string) => string;
  setHasTodayMemo: (hasMemo: boolean) => void;
  triggerLevelUp: () => void;
  triggerHeartBurst: () => void;
  update: (
    dt: number,
    animTime: number,
    nightFactor: number
  ) => { animating: boolean; carpetAmount: number; lightStrength: number };
  dispose: () => void;
}

function easeOutBack(x: number): number {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function evaluateFluorescentFlicker(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < 0.18) return 0.88;
  if (u < 0.30) return 0.14;
  if (u < 0.48) return 0.96;
  if (u < 0.62) return 0.22;
  if (u < 0.74) return 0.92;
  return THREE.MathUtils.lerp(0.85, 1.0, (u - 0.74) / 0.26);
}

/** Merge multiple positioned/rotated planes sharing one material into a single BufferGeometry. */
function createMergedPlanesGeometry(
  width: number,
  height: number,
  placements: Array<{ position: [number, number, number]; rotationY?: number }>
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const mat4 = new THREE.Matrix4();
  const normalMat3 = new THREE.Matrix3();
  const posVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scaleVec = new THREE.Vector3(1, 1, 1);
  const tmpVec = new THREE.Vector3();

  const base = new THREE.PlaneGeometry(width, height);
  const nonIndexed = base.index ? base.toNonIndexed() : base.clone();
  base.dispose();

  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const uvAttr = nonIndexed.getAttribute('uv');

  for (const p of placements) {
    posVec.set(p.position[0], p.position[1], p.position[2]);
    euler.set(0, p.rotationY ?? 0, 0);
    quat.setFromEuler(euler);
    mat4.compose(posVec, quat, scaleVec);
    normalMat3.getNormalMatrix(mat4);

    for (let i = 0; i < posAttr.count; i++) {
      tmpVec.fromBufferAttribute(posAttr, i).applyMatrix4(mat4);
      positions.push(tmpVec.x, tmpVec.y, tmpVec.z);

      tmpVec.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat3).normalize();
      normals.push(tmpVec.x, tmpVec.y, tmpVec.z);

      uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    }
  }
  nonIndexed.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

// ==================== 靜態批次元件庫（零額外 Draw Call） ====================

function batchChalkboard(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  y: number,
  z: number,
  rotY: number
): { notePos: [number, number, number] } {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const offset = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + lx * cos + lz * sin,
    y + ly,
    z - lx * sin + lz * cos,
  ];
  batch.addBox(0.30, 0.42, 0.03, {
    color: '#9F744F',
    objectId: oid,
    position: offset(0, 0.23, 0.055),
    rotation: [-0.16, rotY, 0],
  });
  batch.addBox(0.24, 0.32, 0.016, {
    color: '#34403B',
    objectId: oid,
    position: offset(0, 0.25, 0.072),
    rotation: [-0.16, rotY, 0],
    withEdges: false,
  });
  batch.addBox(0.28, 0.40, 0.024, {
    color: '#8C6342',
    objectId: oid,
    position: offset(0, 0.22, -0.055),
    rotation: [0.16, rotY, 0],
  });
  return { notePos: offset(0.05, 0.30, 0.088) };
}

function batchAcUnit(batch: StaticBatchBuilder, oid: number, x: number, y: number, z: number): void {
  // 外掛於右側牆面 (+X)
  batch.addBox(0.22, 0.30, 0.44, { color: '#ECE9E2', objectId: oid, position: [x, y, z] });
  batch.addCylinder(0.105, 0.105, 0.02, 10, {
    color: '#5B626B',
    objectId: oid,
    position: [x + 0.112, y, z + 0.06],
    rotation: [0, 0, Math.PI / 2],
  });
  batch.addBox(0.014, 0.17, 0.022, {
    color: '#3A3E42',
    objectId: oid,
    position: [x + 0.122, y, z + 0.06],
    rotation: [0.6, 0, 0],
    withEdges: false,
  });
  batch.addBox(0.24, 0.028, 0.028, { color: '#55585C', objectId: oid, position: [x, y - 0.165, z - 0.15] });
  batch.addBox(0.24, 0.028, 0.028, { color: '#55585C', objectId: oid, position: [x, y - 0.165, z + 0.15] });
}

function batchWaterTank(batch: StaticBatchBuilder, oid: number, x: number, y: number, z: number): void {
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    batch.addCylinder(0.018, 0.02, 0.18, 6, {
      color: '#737B82',
      objectId: oid,
      position: [x + Math.cos(a) * 0.13, y + 0.09, z + Math.sin(a) * 0.13],
    });
  }
  batch.addCylinder(0.185, 0.185, 0.32, 10, { color: '#C2C8CE', objectId: oid, position: [x, y + 0.32, z] });
  batch.addCone(0.195, 0.085, 10, { color: '#AEB5BC', objectId: oid, position: [x, y + 0.525, z] });
}

function batchPottedPlant(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  potColor = '#C47B5A'
): void {
  batch.addCylinder(0.08 * scale, 0.058 * scale, 0.115 * scale, 7, {
    color: potColor,
    objectId: oid,
    position: [x, y + 0.058 * scale, z],
  });
  batch.addDodecahedron(0.095 * scale, {
    color: '#7A9A7E',
    objectId: oid,
    position: [x, y + 0.17 * scale, z],
  });
  batch.addDodecahedron(0.065 * scale, {
    color: '#67896C',
    objectId: oid,
    position: [x + 0.055 * scale, y + 0.145 * scale, z + 0.035 * scale],
    withEdges: false,
  });
}

function batchStool(
  batch: StaticBatchBuilder,
  oid: number,
  x: number,
  y: number,
  z: number,
  seatColor: string,
  height = 0.22
): void {
  batch.addCylinder(0.115, 0.115, 0.042, 10, {
    color: seatColor,
    objectId: oid,
    position: [x, y + height, z],
  });
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3 + 0.5;
    batch.addCylinder(0.015, 0.013, height, 6, {
      color: '#9C724E',
      objectId: oid,
      position: [x + Math.cos(a) * 0.07, y + height * 0.5, z + Math.sin(a) * 0.07],
      withEdges: false,
    });
  }
}

function batchBicycle(batch: StaticBatchBuilder, oid: number, x: number, y: number, z: number): void {
  // 復古迷你單車輪＋車架（用於單車植栽生活館 Lv.2+）
  for (const wx of [-0.22, 0.22]) {
    batch.addCylinder(0.15, 0.15, 0.045, 10, {
      color: '#34302E',
      objectId: oid,
      position: [x + wx, y + 0.15, z],
      rotation: [Math.PI / 2, 0, 0],
    });
    batch.addCylinder(0.075, 0.075, 0.05, 8, {
      color: '#EFE8DC',
      objectId: oid,
      position: [x + wx, y + 0.15, z],
      rotation: [Math.PI / 2, 0, 0],
      withEdges: false,
    });
  }
  // 莫蘭迪綠三角車架與手把
  batch.addBox(0.38, 0.035, 0.035, {
    color: '#6D8B74',
    objectId: oid,
    position: [x, y + 0.25, z],
    rotation: [0, 0, 0.12],
  });
  batch.addCylinder(0.018, 0.018, 0.24, 6, {
    color: '#6D8B74',
    objectId: oid,
    position: [x + 0.18, y + 0.28, z],
    rotation: [0, 0, 0.22],
  });
  batch.addBox(0.04, 0.03, 0.22, {
    color: '#8C6242',
    objectId: oid,
    position: [x + 0.15, y + 0.39, z],
  });
  // 車座
  batch.addBox(0.11, 0.035, 0.06, {
    color: '#7B543E',
    objectId: oid,
    position: [x - 0.12, y + 0.33, z],
  });
}

function batchBalconyRail(
  batch: StaticBatchBuilder,
  oid: number,
  cx: number,
  y: number,
  zFront: number,
  width: number,
  depth: number,
  railColor: string
): void {
  batch.addBox(width, 0.026, 0.026, {
    color: railColor,
    objectId: oid,
    position: [cx, y + 0.29, zFront],
    withEdges: false,
  });
  batch.addBox(0.026, 0.026, depth, {
    color: railColor,
    objectId: oid,
    position: [cx - width / 2, y + 0.29, zFront - depth / 2],
    withEdges: false,
  });
  batch.addBox(0.026, 0.026, depth, {
    color: railColor,
    objectId: oid,
    position: [cx + width / 2, y + 0.29, zFront - depth / 2],
    withEdges: false,
  });
  const bars = 7;
  for (let i = 0; i <= bars; i++) {
    const bx = cx - width / 2 + 0.04 + (i * (width - 0.08)) / bars;
    batch.addBox(0.022, 0.28, 0.022, {
      color: railColor,
      objectId: oid,
      position: [bx, y + 0.15, zFront],
      withEdges: false,
    });
  }
}

// ==================== 慶祝粒子與愛心群組 ====================

interface CelebrationRig {
  group: THREE.Group;
  triggerLevelUp: () => void;
  triggerHearts: () => void;
  update: (dt: number) => boolean;
  dispose: () => void;
}

function createCelebrationRig(roofY: number): CelebrationRig {
  const group = new THREE.Group();
  const confettiGeo = new THREE.BoxGeometry(0.075, 0.075, 0.025);
  const confettiColors = [0xffca6b, 0xd95b43, 0x6d8b74, 0xffe066, 0xf2a699];
  const confetti: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    vx: number;
    vy: number;
    vz: number;
    rotSpeed: number;
  }> = [];

  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: confettiColors[i % confettiColors.length],
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(confettiGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    const angle = (i / 10) * Math.PI * 2 + 0.2;
    confetti.push({
      mesh,
      mat,
      vx: Math.cos(angle) * (0.65 + (i % 3) * 0.22),
      vy: 1.55 + (i % 4) * 0.28,
      vz: Math.sin(angle) * (0.65 + (i % 2) * 0.22),
      rotSpeed: (i % 2 === 0 ? 1 : -1) * 5.2,
    });
  }

  // 3 顆真正圓潤飽滿之 3D 暖珊瑚小愛心（ExtrudeGeometry 心形，取代原本尖銳菱形）
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.085);
  heartShape.bezierCurveTo(-0.02, -0.06, -0.115, -0.005, -0.115, 0.052);
  heartShape.bezierCurveTo(-0.115, 0.102, -0.058, 0.122, 0, 0.068);
  heartShape.bezierCurveTo(0.058, 0.122, 0.115, 0.102, 0.115, 0.052);
  heartShape.bezierCurveTo(0.115, -0.005, 0.02, -0.06, 0, -0.085);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  heartGeo.center();

  const hearts: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offsetX: number; delay: number }> = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i === 1 ? 0xff756b : 0xff9a8b,
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(heartGeo, mat);
    mesh.rotation.y = 0.45;
    mesh.visible = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    hearts.push({ mesh, mat, offsetX: (i - 1) * 0.28, delay: i * 0.1 });
  }

  let levelUpTime = -1;
  let heartTime = -1;

  return {
    group,
    triggerLevelUp: () => {
      levelUpTime = 0;
    },
    triggerHearts: () => {
      heartTime = 0;
    },
    update: (dt: number) => {
      let active = false;
      if (levelUpTime >= 0) {
        levelUpTime += dt;
        const dur = 1.15;
        if (levelUpTime >= dur) {
          levelUpTime = -1;
          for (const c of confetti) c.mesh.visible = false;
        } else {
          active = true;
          const t = levelUpTime;
          const fade = 1 - Math.max(0, (t - 0.65) / (dur - 0.65));
          for (const c of confetti) {
            c.mesh.visible = true;
            c.mesh.position.set(
              c.vx * t,
              roofY * 0.8 + c.vy * t - 1.65 * t * t,
              c.vz * t
            );
            c.mesh.rotation.set(t * c.rotSpeed, t * c.rotSpeed * 0.7, 0);
            c.mat.opacity = fade;
          }
        }
      }

      if (heartTime >= 0) {
        heartTime += dt;
        const dur = 1.2;
        if (heartTime >= dur) {
          heartTime = -1;
          for (const h of hearts) h.mesh.visible = false;
        } else {
          active = true;
          for (const h of hearts) {
            const localT = heartTime - h.delay;
            if (localT <= 0 || localT >= 0.95) {
              h.mesh.visible = false;
            } else {
              const p = localT / 0.95;
              h.mesh.visible = true;
              h.mesh.position.set(
                h.offsetX + Math.sin(p * Math.PI * 2) * 0.08,
                roofY + 0.15 + p * 0.95,
                0.25
              );
              const s = Math.sin(Math.min(1, p * 4) * (Math.PI / 2)) * (1 - p * 0.22);
              h.mesh.scale.setScalar(s * 1.08);
              h.mat.opacity = 1 - Math.max(0, (p - 0.55) / 0.45);
            }
          }
        }
      }

      return active;
    },
    dispose: () => {
      confettiGeo.dispose();
      heartGeo.dispose();
      for (const c of confetti) c.mat.dispose();
      for (const h of hearts) h.mat.dispose();
    },
  };
}

// ==================== 16 組建築核心組裝器 ====================

export function assemblePhase1Shop(
  slotIndex: number,
  shopData: NonNullable<EngineSlotState['shop']>,
  ctx: MeshHelperContext,
  animTimeUniform: { value: number }
): AssembledShopHandle {
  const { id, archetype, level, name, paletteVariant, isOpen: initOpen, hasTodayMemo, dailyStatus, totalLights } =
    shopData;
  const slotPos = STREET_SLOT_POSITIONS[slotIndex] ?? [0, 0, -0.85];
  const pal: ArchetypePalette = resolveArchetypePalette(archetype, paletteVariant);

  const root = new THREE.Group();
  root.position.set(...slotPos);

  // 彈性縮放容器（用於升級慶祝 Q 彈跳躍與點燈微彈）
  const bounceGroup = new THREE.Group();
  root.add(bounceGroup);

  const batch = new StaticBatchBuilder();
  const disposables: Array<{ dispose: () => void }> = [];

  // 共用可動態更新之材質與控制節點
  const windowMats: THREE.ShaderMaterial[] = [];
  const emissiveMats: Array<{ mat: THREE.ShaderMaterial; maxStrength: number }> = [];
  let flapPivot: THREE.Group | null = null;
  let shutterPivot: THREE.Group | null = null;
  let haloMesh: THREE.Mesh | null = null;
  let haloMat: THREE.MeshBasicMaterial | null = null;
  let memoBadgeMesh: THREE.Mesh | null = null;
  let windmillBlades: THREE.Group | null = null;
  let turntableDisc: THREE.Group | null = null;
  let steam: SteamPuffHandle | null = null;

  let squareSign: ReturnType<typeof createSquareSignTexture> | null = null;
  let squareSignMat: THREE.ShaderMaterial | null = null;
  let verticalSign: ReturnType<typeof createVerticalSignboardTexture> | null = null;
  let verticalSignMat: THREE.ShaderMaterial | null = null;

  const breezeEdgeMat =
    ctx.breezeEdgeMaterial ??
    createEdgeJitterMaterial({
      inkColorUniform: ctx.sharedUniforms.uInkColor,
      breezeEnabledUniform: ctx.sharedUniforms.uBreezeEnabled,
      breezeTimeUniform: ctx.sharedUniforms.uBreezeTime,
      breezeAmp: 0.018,
    });
  if (!ctx.breezeEdgeMaterial) {
    disposables.push(breezeEdgeMat);
  }

  const oid1F = ctx.nextObjectId();
  const oid2F = ctx.nextObjectId();
  const oidRoof = ctx.nextObjectId();
  const oidProps = ctx.nextObjectId();
  const oidLandmark = ctx.nextObjectId();

  // ---------------- 依等級分流建造（Lv.1 攤車 vs Lv.2–4 店面／老宅／地標） ----------------

  if (level === 1) {
    // ★★★ LV.1 街邊攤車（4 原型各自有高辨識度專屬細節！） ★★★
    const oidWheel = ctx.nextObjectId();

    // 底座推車櫃體
    batch.addBox(1.36, 0.80, 0.86, { color: pal.wall1F, objectId: oid1F, position: [0, 0.50, 0] });
    batch.addBox(0.46, 0.56, 0.03, { color: pal.wall2F, objectId: oid1F, position: [-0.36, 0.49, 0.435] });
    batch.addBox(0.46, 0.56, 0.03, { color: pal.wall2F, objectId: oid1F, position: [0.36, 0.49, 0.435] });
    // 原木檯面
    batch.addBox(1.52, 0.09, 1.00, { color: pal.wood, objectId: oidProps, position: [0, 0.945, 0.02] });

    // 雙輪＋後腳＋推手把（botanical 額外在右側裝復古單車前輪與手把！）
    for (const xSide of [-0.48, 0.48]) {
      batch.addCylinder(0.18, 0.18, 0.09, 12, {
        color: '#34302E',
        objectId: oidWheel,
        position: [xSide, 0.18, 0.42],
        rotation: [Math.PI / 2, 0, 0],
      });
      batch.addCylinder(0.065, 0.065, 0.105, 8, {
        color: pal.wood,
        objectId: oidWheel,
        position: [xSide, 0.18, 0.42],
        rotation: [Math.PI / 2, 0, 0],
        withEdges: false,
      });
      batch.addBox(0.08, 0.14, 0.08, { color: pal.wood, objectId: oid1F, position: [xSide, 0.07, -0.34] });
    }
    batch.addBox(0.16, 0.045, 0.045, { color: pal.wood, objectId: oid1F, position: [-0.76, 0.88, -0.22] });
    batch.addBox(0.16, 0.045, 0.045, { color: pal.wood, objectId: oid1F, position: [-0.76, 0.88, 0.22] });
    batch.addCylinder(0.026, 0.026, 0.50, 8, {
      color: pal.wood,
      objectId: oid1F,
      position: [-0.84, 0.88, 0],
      rotation: [Math.PI / 2, 0, 0],
    });

    // 4 根木支柱
    for (const [px, pz] of [
      [-0.64, 0.40],
      [0.64, 0.40],
      [-0.64, -0.38],
      [0.64, -0.38],
    ]) {
      batch.addBox(0.06, 0.78, 0.06, { color: pal.wood, objectId: oid1F, position: [px, 1.37, pz] });
    }

    // 雙色條紋斜頂遮雨棚（獨立條紋材質）
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 1.79, 0.03);
    bounceGroup.add(roofGroup);
    const awningTop = addStylizedPart(roofGroup, new THREE.BoxGeometry(1.66, 0.09, 1.24), ctx, {
      color: pal.awningA,
      stripeColor: pal.awningB,
      stripeFreq: 5.0,
      objectId: oidRoof,
      rotation: [0.16, 0, 0],
    });
    disposables.push(awningTop.mesh.geometry, awningTop.material);

    // 7 瓣波浪垂邊（合併為單一微風批次，21 Draw Calls → 3 Draw Calls）
    const scallopBatch = new StaticBatchBuilder();
    const scallopW = 1.62 / 7;
    for (let i = 0; i < 7; i++) {
      const sx = -0.81 + scallopW * (i + 0.5);
      scallopBatch.addBox(scallopW - 0.016, 0.14, 0.026, {
        color: i % 2 === 0 ? pal.awningA : pal.awningB,
        objectId: oidRoof,
        position: [sx, -0.155, 0.625],
      });
    }
    const scallopBuilt = scallopBatch.build(ctx.sharedUniforms, breezeEdgeMat, {
      breezeAmp: 0.016,
      breezeObjectId: oidRoof,
    });
    roofGroup.add(scallopBuilt.group);
    disposables.push(scallopBuilt);

    // 前挑復古圓形暖黃吊燈＋柔光暈球
    batch.addBox(0.03, 0.03, 0.24, { color: '#2E2925', objectId: oidProps, position: [0.02, 1.55, 0.64], withEdges: false });
    batch.addCylinder(0.012, 0.012, 0.16, 6, { color: '#2E2925', objectId: oidProps, position: [0.02, 1.47, 0.74], withEdges: false });
    batch.addCone(0.115, 0.075, 10, { color: pal.accent, objectId: oidProps, position: [0.02, 1.39, 0.74] });
    const bulb = addStylizedPart(bounceGroup, new THREE.SphereGeometry(0.074, 10, 8), ctx, {
      color: '#F5E7CE',
      objectId: oidProps,
      position: [0.02, 1.32, 0.74],
      emissiveColor: '#FFE082',
      emissiveStrength: 0,
      withEdges: false,
    });
    emissiveMats.push({ mat: bulb.material, maxStrength: 1.0 });
    disposables.push(bulb.mesh.geometry, bulb.material);

    haloMat = new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    haloMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), haloMat);
    haloMesh.position.set(0.02, 1.32, 0.74);
    haloMesh.renderOrder = 3;
    bounceGroup.add(haloMesh);
    disposables.push(haloMesh.geometry, haloMat);

    // 原型專屬檯面小物（1 秒區分 4 原型！）
    if (archetype === 'coffee') {
      // 手沖壺＋2 小咖啡杯＋豆罐
      batch.addCylinder(0.062, 0.092, 0.16, 10, { color: '#46413E', objectId: oidProps, position: [-0.26, 1.07, 0.10] });
      batch.addSphere(0.024, 6, 5, { color: pal.wood, objectId: oidProps, position: [-0.26, 1.165, 0.10], withEdges: false });
      batch.addCylinder(0.012, 0.016, 0.13, 6, {
        color: '#46413E',
        objectId: oidProps,
        position: [-0.17, 1.08, 0.10],
        rotation: [0, 0, -0.58],
        withEdges: false,
      });
      for (const [cx, cz] of [
        [0.14, 0.18],
        [0.34, 0.14],
      ]) {
        batch.addCylinder(0.048, 0.038, 0.085, 8, { color: '#FBF7F0', objectId: oidProps, position: [cx, 1.035, cz] });
        batch.addCylinder(0.038, 0.038, 0.01, 8, { color: '#5C3A28', objectId: oidProps, position: [cx, 1.076, cz], withEdges: false });
      }
      batch.addCylinder(0.058, 0.058, 0.14, 8, { color: '#D5B28C', objectId: oidProps, position: [0.46, 1.06, -0.14] });
      steam = buildSteamPuffs([-0.24, 1.24, 0.46], 2, 0.90, 0.068);
      bounceGroup.add(steam.group);
    } else if (archetype === 'diner') {
      // 大湯鍋＋2 碗拉麵＋紅白三瓣小暖簾
      batch.addCylinder(0.14, 0.13, 0.15, 10, { color: '#9BA2A8', objectId: oidProps, position: [-0.28, 1.065, 0.05] });
      batch.addCylinder(0.13, 0.13, 0.02, 10, { color: '#E09A52', objectId: oidProps, position: [-0.28, 1.14, 0.05], withEdges: false });
      for (const bx of [0.12, 0.38]) {
        batch.addCylinder(0.09, 0.055, 0.075, 10, { color: '#D95B43', objectId: oidProps, position: [bx, 1.03, 0.16] });
        batch.addCylinder(0.078, 0.078, 0.012, 8, { color: '#F6E2B3', objectId: oidProps, position: [bx, 1.068, 0.16], withEdges: false });
      }
      steam = buildSteamPuffs([-0.28, 1.26, 0.42], 2, 0.92, 0.072);
      bounceGroup.add(steam.group);
    } else if (archetype === 'bookstore') {
      // 三階階梯式書架擺滿彩色精裝書脊
      const bookCols = ['#546E84', '#C45B49', '#D49A5A', '#6D8B74', '#8A6E8C', '#C47B5A'];
      for (let tier = 0; tier < 2; tier++) {
        batch.addBox(1.18, 0.05, 0.24, {
          color: pal.wood,
          objectId: oidProps,
          position: [0, 1.02 + tier * 0.18, 0.18 - tier * 0.28],
        });
        for (let b = 0; b < 6; b++) {
          batch.addBox(0.14, 0.22, 0.16, {
            color: bookCols[(b + tier * 2) % bookCols.length],
            objectId: oidProps,
            position: [-0.45 + b * 0.18, 1.14 + tier * 0.18, 0.18 - tier * 0.28],
            rotation: [0, 0, b === 5 ? -0.18 : 0],
          });
        }
      }
    } else if (archetype === 'record') {
      // 深夜唱片攤車：復古木箱黑膠唱片槽＋迷你唱盤機＋小音箱
      const sleeveCols = ['#D99148', '#4E677D', '#C45B49', '#E8D5B7', '#6D8B74'];
      batch.addBox(0.56, 0.20, 0.34, { color: pal.wood, objectId: oidProps, position: [-0.28, 1.09, 0.08] });
      for (let r = 0; r < 5; r++) {
        batch.addBox(0.05, 0.24, 0.26, {
          color: sleeveCols[r % sleeveCols.length],
          objectId: oidProps,
          position: [-0.48 + r * 0.10, 1.18, 0.08],
          rotation: [0, 0, r === 4 ? -0.16 : 0.06],
        });
      }
      // 迷你唱盤底座＋黑膠圓盤＋暖橘圓心＋小音箱
      batch.addBox(0.38, 0.07, 0.32, { color: '#5A4335', objectId: oidProps, position: [0.30, 1.025, 0.10] });
      batch.addCylinder(0.13, 0.13, 0.018, 12, { color: '#262322', objectId: oidProps, position: [0.28, 1.07, 0.10] });
      batch.addCylinder(0.045, 0.045, 0.022, 8, { color: '#E69F4E', objectId: oidProps, position: [0.28, 1.075, 0.10], withEdges: false });
      batch.addBox(0.20, 0.28, 0.18, { color: '#3F444E', objectId: oidProps, position: [0.54, 1.13, -0.16] });
      batch.addCylinder(0.06, 0.06, 0.02, 8, {
        color: '#D99148',
        objectId: oidProps,
        position: [0.54, 1.15, -0.065],
        rotation: [Math.PI / 2, 0, 0],
        withEdges: false,
      });
    } else if (archetype === 'florist') {
      // 花香手作推車：原木花桶盛滿粉嫩花束＋牛皮紙包花
      const bloomCols = ['#F2B2AE', '#FFE182', '#D4C4E2', '#FFF6DF', '#E89B96'];
      for (let i = 0; i < 4; i++) {
        const bx = -0.45 + i * 0.30;
        const bz = i % 2 === 0 ? 0.12 : -0.10;
        batch.addCylinder(0.095, 0.072, 0.18, 8, { color: '#C8B8A2', objectId: oidProps, position: [bx, 1.08, bz] });
        batch.addDodecahedron(0.105, { color: '#7A9A7E', objectId: oidProps, position: [bx, 1.21, bz] });
        batch.addSphere(0.048, 6, 5, { color: bloomCols[i], objectId: oidProps, position: [bx - 0.04, 1.29, bz + 0.03], withEdges: false });
        batch.addSphere(0.044, 6, 5, { color: bloomCols[(i + 2) % bloomCols.length], objectId: oidProps, position: [bx + 0.05, 1.28, bz - 0.02], withEdges: false });
      }
      // 檯面手作花束
      batch.addCone(0.09, 0.24, 6, { color: '#DFC8A6', objectId: oidProps, position: [0.46, 1.06, 0.20], rotation: [0.2, 0.3, -1.25] });
      batch.addSphere(0.075, 7, 5, { color: '#F0A8A0', objectId: oidProps, position: [0.56, 1.11, 0.22], withEdges: false });
    } else {
      // 單車花草推車：4 盆層次感莫蘭迪植栽＋右側可愛單車前輪手把
      batchPottedPlant(batch, oidProps, -0.38, 0.99, 0.10, 1.05, '#C47B5A');
      batchPottedPlant(batch, oidProps, -0.05, 0.99, -0.05, 1.25, '#B88A60');
      batchPottedPlant(batch, oidProps, 0.28, 0.99, 0.12, 0.95, '#D49A6A');
      batchPottedPlant(batch, oidProps, 0.48, 0.99, -0.14, 1.1, '#C47B5A');
      // 右側延伸復古單車車頭＋前輪
      batch.addCylinder(0.20, 0.20, 0.05, 10, {
        color: '#34302E',
        objectId: oidWheel,
        position: [0.92, 0.20, 0.08],
        rotation: [Math.PI / 2, 0, 0],
      });
      batch.addCylinder(0.022, 0.022, 0.65, 6, {
        color: pal.accent,
        objectId: oidProps,
        position: [0.85, 0.56, 0.08],
        rotation: [0, 0, 0.18],
      });
      batch.addBox(0.045, 0.035, 0.34, { color: pal.wood, objectId: oidProps, position: [0.78, 0.88, 0.08] });
    }

    // 正面 128×128 原型招牌小木牌
    squareSign = createSquareSignTexture(archetype, pal.signBorder, name);
    squareSignMat = createSignboardLitMaterial({
      map: squareSign.texture,
      nightFactorUniform: ctx.sharedUniforms.uNightFactor,
      initialGlow: initOpen ? 0.92 : 0,
    });
    const signGeo = new THREE.PlaneGeometry(0.46, 0.46);
    const signMesh = new THREE.Mesh(signGeo, squareSignMat);
    signMesh.position.set(0, 0.51, 0.456);
    signMesh.userData.objectId = ctx.nextObjectId();
    bounceGroup.add(signMesh);
    disposables.push(squareSign, squareSignMat, signGeo);

    // 公休前垂 ↔ 營業彈掀之帆布簾
    flapPivot = new THREE.Group();
    flapPivot.position.set(0, 1.56, 0.54);
    bounceGroup.add(flapPivot);
    const flapPart = addStylizedPart(flapPivot, new THREE.BoxGeometry(1.40, 0.58, 0.028), ctx, {
      color: pal.awningB,
      stripeColor: pal.awningA,
      stripeFreq: 5.0,
      objectId: ctx.nextObjectId(),
      position: [0, -0.29, 0],
      breezeAmp: 0.012,
    });
    disposables.push(flapPart.mesh.geometry, flapPart.material);
  } else {
    // ★★★ LV.2 騎樓小舖 / LV.3 二樓老宅 / LV.4 街區風格地標 ★★★

    // 0. 地面淺石基座
    batch.addBox(2.24, 0.08, 2.04, { color: '#CFC7BA', objectId: oid1F, position: [0, 0.04, 0] });

    // 1. 1F 退縮騎樓主體＋前柱＋橫樑
    batch.addBox(2.14, 1.18, 1.44, { color: pal.wall1F, objectId: oid1F, position: [0, 0.67, -0.26] });
    batch.addBox(2.16, 0.34, 1.46, { color: pal.wood, objectId: oid1F, position: [0, 0.25, -0.26], withEdges: false });
    for (const px of [-0.96, 0.96]) {
      batch.addBox(0.22, 1.18, 0.22, { color: pal.wall1F, objectId: ctx.nextObjectId(), position: [px, 0.67, 0.85] });
    }
    batch.addBox(2.16, 0.16, 0.60, { color: pal.wall1F, objectId: oid1F, position: [0, 1.18, 0.68] });

    // 1F 木框暖光假內裝大窗＋門窗
    const mainWinMat = createWindowInteriorMaterial({
      nightFactorUniform: ctx.sharedUniforms.uNightFactor,
      inkColorUniform: ctx.sharedUniforms.uInkColor,
      animTimeUniform,
      mullions: archetype === 'bookstore' || archetype === 'florist' ? [3, 2] : [3, 1],
      initialLit: initOpen ? 1 : 0,
    });
    windowMats.push(mainWinMat);
    const mainWinGeo = new THREE.PlaneGeometry(1.14, 0.68);
    const mainWinMesh = new THREE.Mesh(mainWinGeo, mainWinMat);
    mainWinMesh.position.set(-0.34, 0.72, 0.466);
    mainWinMesh.userData.objectId = oid1F;
    bounceGroup.add(mainWinMesh);
    disposables.push(mainWinMat, mainWinGeo);

    // 1F 原木窗台 / 外帶吧檯
    batch.addBox(1.24, 0.065, archetype === 'coffee' ? 0.24 : 0.13, {
      color: pal.wood,
      objectId: oidProps,
      position: [-0.34, 0.36, archetype === 'coffee' ? 0.56 : 0.51],
    });

    // 1F 右側木門＋玻璃暖窗
    const doorWinMat = createWindowInteriorMaterial({
      nightFactorUniform: ctx.sharedUniforms.uNightFactor,
      inkColorUniform: ctx.sharedUniforms.uInkColor,
      animTimeUniform,
      mullions: [1, 2],
      initialLit: initOpen ? 1 : 0,
    });
    windowMats.push(doorWinMat);
    batch.addBox(0.56, 0.96, 0.06, { color: pal.wood, objectId: oid1F, position: [0.58, 0.56, 0.45] });
    const doorGlassGeo = new THREE.PlaneGeometry(0.40, 0.48);
    const doorGlass = new THREE.Mesh(doorGlassGeo, doorWinMat);
    doorGlass.position.set(0.58, 0.72, 0.484);
    doorGlass.userData.objectId = oid1F;
    bounceGroup.add(doorGlass);
    disposables.push(doorWinMat, doorGlassGeo);

    // 1F 門口三瓣微風暖簾（diner & coffee；合併為單一微風批次，9 DC → 3 DC）
    if (archetype === 'diner' || archetype === 'coffee') {
      const norenBatch = new StaticBatchBuilder();
      for (let i = -1; i <= 1; i++) {
        norenBatch.addBox(0.16, 0.22, 0.02, {
          color: archetype === 'diner' ? '#4E5E73' : pal.awningA,
          objectId: oidProps,
          position: [0.58 + i * 0.185, 0.95, 0.53],
        });
      }
      const norenBuilt = norenBatch.build(ctx.sharedUniforms, breezeEdgeMat, {
        breezeAmp: 0.02,
        breezeObjectId: oidProps,
      });
      bounceGroup.add(norenBuilt.group);
      disposables.push(norenBuilt);
    }

    // 1F 騎樓各原型專屬特色道具
    if (archetype === 'coffee') {
      // 2 張高腳木凳＋小盆栽
      batchStool(batch, oidProps, -0.58, 0.08, 0.76, pal.wood, 0.30);
      batchStool(batch, oidProps, -0.14, 0.08, 0.76, pal.wood, 0.30);
      batchPottedPlant(batch, oidProps, 0.88, 0.08, 0.70, 0.88);
    } else if (archetype === 'diner') {
      // 2 張經典紅圓板凳＋小盆栽
      batchStool(batch, oidProps, -0.60, 0.08, 0.74, '#C95D4B', 0.22);
      batchStool(batch, oidProps, -0.14, 0.08, 0.74, '#C95D4B', 0.22);
      batchPottedPlant(batch, oidProps, 0.88, 0.08, 0.70, 0.85);
    } else if (archetype === 'bookstore') {
      // 門口露天木質雙層書架露台擺滿彩色書脊
      batch.addBox(0.96, 0.34, 0.28, { color: pal.wood, objectId: oidProps, position: [-0.36, 0.25, 0.72] });
      const bCols = ['#C45B49', '#D49A5A', '#546E84', '#6D8B74', '#8A6E8C'];
      for (let b = 0; b < 5; b++) {
        batch.addBox(0.14, 0.18, 0.18, {
          color: bCols[b],
          objectId: oidProps,
          position: [-0.68 + b * 0.16, 0.50, 0.72],
        });
      }
    } else if (archetype === 'record') {
      // 門口黑膠唱片木箱展架＋復古小音箱
      batch.addBox(0.82, 0.32, 0.32, { color: pal.wood, objectId: oidProps, position: [-0.36, 0.24, 0.74] });
      const lpCols = ['#D99148', '#4E677D', '#C45B49', '#F0DEC0'];
      for (let r = 0; r < 4; r++) {
        batch.addBox(0.14, 0.20, 0.18, {
          color: lpCols[r],
          objectId: oidProps,
          position: [-0.60 + r * 0.16, 0.48, 0.74],
        });
      }
      batch.addBox(0.24, 0.34, 0.22, { color: '#3E434D', objectId: oidProps, position: [0.86, 0.25, 0.74] });
      batch.addCylinder(0.07, 0.07, 0.02, 8, {
        color: '#D99148',
        objectId: oidProps,
        position: [0.86, 0.29, 0.855],
        rotation: [Math.PI / 2, 0, 0],
        withEdges: false,
      });
    } else if (archetype === 'florist') {
      // 門口雙層原木花架盛滿粉嫩花球＋莫蘭迪綠小澆花壺
      batch.addBox(0.96, 0.22, 0.32, { color: pal.wood, objectId: oidProps, position: [-0.36, 0.19, 0.74] });
      const fCols = ['#F2B2AE', '#FFE182', '#D4C4E2', '#FFF6DF'];
      for (let f = 0; f < 4; f++) {
        const fx = -0.68 + f * 0.21;
        batch.addCylinder(0.075, 0.06, 0.12, 7, { color: '#C8B8A2', objectId: oidProps, position: [fx, 0.36, 0.74] });
        batch.addSphere(0.082, 7, 5, { color: fCols[f], objectId: oidProps, position: [fx, 0.46, 0.74], withEdges: false });
      }
      batch.addCylinder(0.08, 0.09, 0.16, 8, { color: '#6D8B74', objectId: oidProps, position: [0.86, 0.16, 0.74] });
      batch.addCylinder(0.015, 0.024, 0.16, 6, {
        color: '#6D8B74',
        objectId: oidProps,
        position: [0.96, 0.20, 0.74],
        rotation: [0, 0, -0.75],
        withEdges: false,
      });
    } else {
      // 門口立體復古小單車＋紅色打氣筒＋紅陶盆栽
      batchBicycle(batch, oidProps, -0.34, 0.08, 0.78);
      batch.addCylinder(0.032, 0.038, 0.28, 7, { color: '#D95B43', objectId: oidProps, position: [0.22, 0.22, 0.76] });
      batch.addBox(0.12, 0.028, 0.028, { color: '#2E2925', objectId: oidProps, position: [0.22, 0.37, 0.76], withEdges: false });
      batchPottedPlant(batch, oidProps, 0.86, 0.08, 0.74, 1.05);
    }

    // 門口折疊小黑板（全原型 Lv.2+ 均解鎖；有便條時貼上 #FFE066 迷你黃便條！）
    const { notePos } = batchChalkboard(batch, oidProps, -1.12, 0.0, 0.90, 0.42);
    const memoGeo = new THREE.BoxGeometry(0.095, 0.095, 0.012);
    const memoPart = addStylizedPart(bounceGroup, memoGeo, ctx, {
      color: '#FFE066',
      objectId: ctx.nextObjectId(),
      position: notePos,
      rotation: [-0.16, 0.42, -0.14],
      withEdges: false,
    });
    memoBadgeMesh = memoPart.mesh;
    memoBadgeMesh.visible = hasTodayMemo;
    disposables.push(memoGeo, memoPart.material);

    // 1F 灰鐵捲門（公休半降 ↔ 開張收捲）
    shutterPivot = new THREE.Group();
    shutterPivot.position.set(0, 1.11, 0.78);
    bounceGroup.add(shutterPivot);
    const shutterMain = addStylizedPart(shutterPivot, new THREE.BoxGeometry(1.74, 0.86, 0.04), ctx, {
      color: '#8E9399',
      stripeColor: '#7F848A',
      stripeFreq: 1.0,
      objectId: ctx.nextObjectId(),
      position: [0, -0.43, 0],
    });
    const shutterBar = addStylizedPart(shutterPivot, new THREE.BoxGeometry(1.74, 0.05, 0.06), ctx, {
      color: '#63686E',
      objectId: oidProps,
      position: [0, -0.84, 0.01],
    });
    disposables.push(shutterMain.mesh.geometry, shutterMain.material, shutterBar.mesh.geometry, shutterBar.material);

    // 1F 出挑斜切鐵皮雨遮（或雙色布棚）
    if (archetype === 'coffee' || archetype === 'bookstore' || archetype === 'record' || archetype === 'florist') {
      const aw = addStylizedPart(bounceGroup, new THREE.BoxGeometry(2.34, 0.08, 0.64), ctx, {
        color: pal.awningA,
        stripeColor: pal.awningB,
        stripeFreq: 6.0,
        objectId: oidRoof,
        position: [0, 1.28, 0.94],
        rotation: [0.22, 0, 0],
      });
      disposables.push(aw.mesh.geometry, aw.material);
    } else {
      batch.addBox(2.34, 0.08, 0.64, { color: pal.roof, objectId: oidRoof, position: [0, 1.28, 0.94], rotation: [0.22, 0, 0] });
      for (const rx of [-0.85, -0.28, 0.28, 0.85]) {
        batch.addBox(0.035, 0.03, 0.62, {
          color: '#60707A',
          objectId: oidRoof,
          position: [rx, 1.325, 0.94],
          rotation: [0.22, 0, 0],
          withEdges: false,
        });
      }
    }

    // 1F 雨遮下方小燈（diner 掛紅白雙燈籠、其餘原型掛 2 顆暖黃騎樓圓燈泡；合併為單一發光批次）
    const lanternCount = level === 4 && archetype === 'diner' ? 4 : 2;
    const lanternBatch = new StaticBatchBuilder();
    for (let i = 0; i < lanternCount; i++) {
      const lx =
        lanternCount === 2 ? (i === 0 ? -0.74 : 0.74) : -0.88 + (i * 1.76) / 3;
      batch.addCylinder(0.008, 0.008, 0.14, 5, {
        color: '#2E2925',
        objectId: oidProps,
        position: [lx, 1.15, 1.12],
        withEdges: false,
      });
      if (archetype === 'diner') {
        lanternBatch.addSphere(0.09, 8, 7, {
          color: '#D95B43',
          objectId: oidProps,
          position: [lx, 1.02, 1.12],
          scale: [1, 1.15, 1],
        });
      } else {
        lanternBatch.addSphere(0.068, 8, 6, {
          color: '#F5E7CE',
          objectId: oidProps,
          position: [lx, 1.05, 1.12],
          withEdges: false,
        });
      }
    }
    const lanternBuilt = lanternBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
      emissiveColor: archetype === 'diner' ? '#FF8648' : '#FFE082',
      emissiveStrength: 0,
    });
    bounceGroup.add(lanternBuilt.group);
    if (lanternBuilt.material) {
      emissiveMats.push({ mat: lanternBuilt.material, maxStrength: 1.0 });
    }
    disposables.push(lanternBuilt);

    // Lv.2 封頂：單層可愛屋頂女兒牆＋招牌小木牌
    if (level === 2) {
      batch.addBox(2.22, 0.14, 1.92, { color: pal.wall2F, objectId: oidRoof, position: [0, 1.34, -0.02] });
      batch.addBox(2.00, 0.04, 1.70, { color: '#ACA59B', objectId: oidRoof, position: [0, 1.42, -0.02], withEdges: false });

      // Lv.2 正面小招牌木牌（置於屋頂女兒牆正面）
      squareSign = createSquareSignTexture(archetype, pal.signBorder, name);
      squareSignMat = createSignboardLitMaterial({
        map: squareSign.texture,
        nightFactorUniform: ctx.sharedUniforms.uNightFactor,
        initialGlow: initOpen ? 0.92 : 0,
      });
      const sGeo = new THREE.PlaneGeometry(0.46, 0.46);
      const sMesh = new THREE.Mesh(sGeo, squareSignMat);
      sMesh.position.set(0, 1.62, 0.94);
      sMesh.userData.objectId = ctx.nextObjectId();
      bounceGroup.add(sMesh);
      batch.addBox(0.50, 0.50, 0.06, { color: pal.wood, objectId: oidProps, position: [0, 1.62, 0.90] });
      disposables.push(squareSign, squareSignMat, sGeo);

      if (archetype === 'coffee' || archetype === 'diner') {
        steam = buildSteamPuffs([0.55, 1.56, -0.25], 2, 0.65, 0.065);
        bounceGroup.add(steam.group);
      }
    }

    // ---------------- LV.3 & LV.4：二樓文青老宅 ＋ 外懸台式直式發光燈箱 ----------------
    if (level >= 3) {
      batch.addBox(2.14, 1.06, 1.88, { color: pal.wall2F, objectId: oid2F, position: [0, 1.82, -0.02] });
      batch.addBox(2.20, 0.10, 1.94, { color: '#D9C5A8', objectId: oid2F, position: [0, 2.38, -0.02] });
      batch.addBox(1.98, 0.03, 1.72, { color: '#ACA59B', objectId: oid2F, position: [0, 2.43, -0.02], withEdges: false });

      // 2F 暖光窗（botanical / florist 採玻璃溫室大落地格窗）
      const upWinMat = createWindowInteriorMaterial({
        nightFactorUniform: ctx.sharedUniforms.uNightFactor,
        inkColorUniform: ctx.sharedUniforms.uInkColor,
        animTimeUniform,
        mullions: archetype === 'botanical' || archetype === 'florist' ? [4, 2] : [2, 1],
        initialLit: initOpen ? 0.88 : 0,
      });
      windowMats.push(upWinMat);
      if (archetype === 'botanical' || archetype === 'florist') {
        const ghGeo = new THREE.PlaneGeometry(1.48, 0.62);
        const ghMesh = new THREE.Mesh(ghGeo, upWinMat);
        ghMesh.position.set(-0.08, 1.88, 0.926);
        ghMesh.userData.objectId = oid2F;
        bounceGroup.add(ghMesh);
        disposables.push(ghGeo);
      } else {
        const upGeo = createMergedPlanesGeometry(0.56, 0.50, [
          { position: [-0.52, 1.88, 0.926] },
          { position: [0.36, 1.88, 0.926] },
        ]);
        const wm = new THREE.Mesh(upGeo, upWinMat);
        wm.userData.objectId = oid2F;
        bounceGroup.add(wm);
        disposables.push(upGeo);
      }
      disposables.push(upWinMat);

      // 2F 陽台底板＋欄杆＋植栽
      batch.addBox(1.46, 0.07, 0.34, { color: '#D5C3AA', objectId: oid2F, position: [-0.24, 1.48, 1.08] });
      batchBalconyRail(
        batch,
        oidProps,
        -0.24,
        1.50,
        1.24,
        1.42,
        0.34,
        archetype === 'bookstore' ? pal.wood : '#2E2925'
      );
      batchPottedPlant(batch, oidProps, -0.74, 1.515, 1.08, 0.92);
      batchPottedPlant(batch, oidProps, 0.22, 1.515, 1.08, 1.0);
      if (archetype === 'botanical' || archetype === 'florist') {
        batchPottedPlant(batch, oidProps, -0.26, 1.515, 1.08, 1.1);
      }
      if (archetype === 'florist') {
        // 2F 陽台粉嫩懸垂小花簇
        for (const [fx, col] of [
          [-0.68, '#F2B2AE'],
          [-0.24, '#FFE182'],
          [0.20, '#D4C4E2'],
        ] as const) {
          batch.addSphere(0.065, 6, 5, { color: col, objectId: oidProps, position: [fx, 1.72, 1.16], withEdges: false });
        }
      }
      if (archetype === 'record') {
        // 2F 牆面經典復古黑膠圓盤裝飾徽章
        batch.addCylinder(0.22, 0.22, 0.04, 12, {
          color: '#2B2828',
          objectId: oid2F,
          position: [-0.08, 2.22, 0.94],
          rotation: [Math.PI / 2, 0, 0],
        });
        batch.addCylinder(0.075, 0.075, 0.048, 8, {
          color: '#E69F4E',
          objectId: oid2F,
          position: [-0.08, 2.22, 0.945],
          rotation: [Math.PI / 2, 0, 0],
          withEdges: false,
        });
      }

      // 2F 外掛白色冷氣室外機（右側偏後）
      batchAcUnit(batch, oidProps, 1.18, 1.72, -0.40);

      // 屋頂銀灰水塔（diner 必備，其他 Lv.3 放小通氣管）
      if (archetype === 'diner') {
        batchWaterTank(batch, oidProps, -0.58, 2.44, -0.45);
      }
      if (archetype === 'coffee' || archetype === 'diner') {
        batch.addCylinder(0.075, 0.088, 0.26, 8, { color: '#737B82', objectId: oidProps, position: [0.54, 2.56, -0.34] });
        steam = buildSteamPuffs(
          level === 4 ? [0.0, 3.45, 0.0] : [0.54, 2.74, -0.34],
          3,
          0.78,
          0.078
        );
        bounceGroup.add(steam.group);
      }

      // ★ 靈魂件：右側外懸台式直式發光燈箱（128×256 動態直排中文，2–6 字防破版＋0.25s 微閃）
      const oidSign = ctx.nextObjectId();
      batch.addBox(0.32, 0.042, 0.042, { color: '#3A3D40', objectId: oidSign, position: [1.08, 2.00, 0.56] });
      batch.addBox(0.32, 0.042, 0.042, { color: '#3A3D40', objectId: oidSign, position: [1.08, 1.36, 0.56] });
      batch.addBox(0.46, 0.94, 0.14, { color: '#46494E', objectId: oidSign, position: [1.36, 1.68, 0.56] });

      verticalSign = createVerticalSignboardTexture(archetype, pal.signBorder, name);
      verticalSignMat = createSignboardLitMaterial({
        map: verticalSign.texture,
        nightFactorUniform: ctx.sharedUniforms.uNightFactor,
        initialGlow: initOpen ? 1 : 0,
      });
      const faceGeo = createMergedPlanesGeometry(0.42, 0.88, [
        { position: [1.36, 1.68, 0.634] },
        { position: [1.36, 1.68, 0.486], rotationY: Math.PI },
      ]);
      const signFaces = new THREE.Mesh(faceGeo, verticalSignMat);
      signFaces.userData.objectId = oidSign;
      bounceGroup.add(signFaces);
      disposables.push(verticalSign, verticalSignMat, faceGeo);
    }

    // ---------------- LV.4 街區風格地標（4 原型專屬屋頂巨型地標＋暖串燈！） ----------------
    if (level === 4) {
      // 屋頂 4 顆發光暖串燈點綴（合併為單一發光批次，8 DC → 2 DC）
      const roofBulbBatch = new StaticBatchBuilder();
      for (let i = 0; i < 4; i++) {
        const bx = -0.82 + i * 0.55;
        roofBulbBatch.addSphere(0.052, 7, 6, {
          color: '#FFF4D2',
          objectId: oidLandmark,
          position: [bx, 2.52, 0.90],
          withEdges: false,
        });
      }
      const roofBulbBuilt = roofBulbBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
        emissiveColor: '#FFD678',
        emissiveStrength: 0,
      });
      bounceGroup.add(roofBulbBuilt.group);
      if (roofBulbBuilt.material) {
        emissiveMats.push({ mat: roofBulbBuilt.material, maxStrength: 1.0 });
      }
      disposables.push(roofBulbBuilt);

      if (archetype === 'coffee') {
        // 2.5F 斜頂閣樓＋屋頂巨大幾何冒煙咖啡杯地標
        batch.addBox(1.52, 0.48, 1.24, { color: pal.wall2F, objectId: oidLandmark, position: [0, 2.68, -0.08] });
        batch.addCone(1.16, 0.46, 4, {
          color: pal.roof,
          objectId: oidLandmark,
          position: [0, 3.15, -0.08],
          rotation: [0, Math.PI / 4, 0],
        });
        // 屋頂巨型咖啡杯地標（置於前側閣樓平台）
        batch.addCylinder(0.30, 0.24, 0.05, 12, { color: '#F5EFE6', objectId: oidLandmark, position: [0, 2.94, 0.56] });
        batch.addCylinder(0.24, 0.18, 0.34, 12, { color: '#FFF8EE', objectId: oidLandmark, position: [0, 3.13, 0.56] });
        batch.addCylinder(0.21, 0.21, 0.02, 10, { color: '#5C3A28', objectId: oidLandmark, position: [0, 3.30, 0.56], withEdges: false });
        batch.addBox(0.14, 0.20, 0.05, { color: '#FFF8EE', objectId: oidLandmark, position: [0.27, 3.13, 0.56] });
      } else if (archetype === 'diner') {
        // 屋頂巨型冒蒸氣熱湯碗地標（含雙筷子）＋ 騎樓外露天暖木小桌
        batch.addCylinder(0.42, 0.22, 0.34, 12, { color: '#D95B43', objectId: oidLandmark, position: [0.05, 2.66, 0.08] });
        batch.addCylinder(0.38, 0.38, 0.03, 12, { color: '#F7DF9C', objectId: oidLandmark, position: [0.05, 2.83, 0.08], withEdges: false });
        // 碗口雙筷子
        batch.addCylinder(0.016, 0.016, 0.78, 6, {
          color: '#B88A60',
          objectId: oidLandmark,
          position: [0.08, 2.90, 0.12],
          rotation: [0, 0.12, Math.PI / 2 - 0.15],
        });
        batch.addCylinder(0.016, 0.016, 0.78, 6, {
          color: '#B88A60',
          objectId: oidLandmark,
          position: [0.08, 2.92, 0.20],
          rotation: [0, 0.04, Math.PI / 2 - 0.12],
        });
        // 騎樓前小露天桌
        batch.addCylinder(0.22, 0.22, 0.04, 10, { color: '#B88A60', objectId: oidProps, position: [0.58, 0.36, 1.18] });
        batch.addCylinder(0.035, 0.045, 0.34, 6, { color: '#7E563F', objectId: oidProps, position: [0.58, 0.18, 1.18] });
      } else if (archetype === 'bookstore') {
        // 斜頂閣樓＋屋頂巨型翻開書本地標（含金紅書籤）
        batch.addBox(1.66, 0.44, 1.36, { color: pal.wall2F, objectId: oidLandmark, position: [0, 2.66, -0.04] });
        batch.addCone(1.24, 0.48, 4, {
          color: pal.roof,
          objectId: oidLandmark,
          position: [0, 3.12, -0.04],
          rotation: [0, Math.PI / 4, 0],
        });
        // 巨型翻開精裝書地標（左右張開書頁＋硬皮書封＋紅書籤）
        batch.addBox(0.46, 0.06, 0.56, {
          color: '#465B6E',
          objectId: oidLandmark,
          position: [-0.22, 3.18, 0.42],
          rotation: [0.22, 0, -0.26],
        });
        batch.addBox(0.46, 0.06, 0.56, {
          color: '#465B6E',
          objectId: oidLandmark,
          position: [0.22, 3.18, 0.42],
          rotation: [0.22, 0, 0.26],
        });
        batch.addBox(0.42, 0.055, 0.50, {
          color: '#FFF9EE',
          objectId: oidLandmark,
          position: [-0.21, 3.23, 0.42],
          rotation: [0.22, 0, -0.26],
        });
        batch.addBox(0.42, 0.055, 0.50, {
          color: '#FFF9EE',
          objectId: oidLandmark,
          position: [0.21, 3.23, 0.42],
          rotation: [0.22, 0, 0.26],
        });
        batch.addBox(0.06, 0.02, 0.34, {
          color: '#D95B43',
          objectId: oidLandmark,
          position: [0.10, 3.28, 0.52],
          rotation: [0.22, 0, 0.26],
          withEdges: false,
        });
      } else if (archetype === 'record') {
        // 屋頂巨型復古黑膠唱盤機地標（緩轉黑膠盤＋唱臂＋旁側復古雙單體音箱）
        batch.addBox(1.36, 0.22, 1.08, { color: pal.wood, objectId: oidLandmark, position: [-0.14, 2.55, 0.04] });
        batch.addBox(1.26, 0.06, 0.98, { color: '#3E434D', objectId: oidLandmark, position: [-0.14, 2.69, 0.04] });
        // 唱臂支架與金屬臂
        batch.addCylinder(0.055, 0.065, 0.14, 8, { color: '#C2C8CE', objectId: oidLandmark, position: [0.36, 2.77, -0.22] });
        batch.addBox(0.032, 0.028, 0.52, {
          color: '#D4DAE0',
          objectId: oidLandmark,
          position: [0.24, 2.83, 0.02],
          rotation: [0, -0.45, 0],
        });
        // 緩轉黑膠大唱片（獨立轉軸，靜止 0fps 時定格）
        turntableDisc = new THREE.Group();
        turntableDisc.position.set(-0.24, 2.76, 0.06);
        bounceGroup.add(turntableDisc);
        const discBatch = new StaticBatchBuilder();
        discBatch.addCylinder(0.42, 0.42, 0.035, 16, { color: '#262426', objectId: oidLandmark, position: [0, 0, 0] });
        discBatch.addCylinder(0.145, 0.145, 0.042, 12, { color: '#E69F4E', objectId: oidLandmark, position: [0, 0.004, 0], withEdges: false });
        discBatch.addBox(0.22, 0.012, 0.022, { color: '#46444A', objectId: oidLandmark, position: [0.24, 0.02, 0], withEdges: false });
        const discBuilt = discBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
          sharedMaterial: ctx.batchMaterial,
        });
        turntableDisc.add(discBuilt.group);
        disposables.push(discBuilt);

        // 右側屋頂復古音箱
        batch.addBox(0.42, 0.62, 0.36, { color: '#4B505A', objectId: oidLandmark, position: [0.76, 2.75, -0.06] });
        batch.addCylinder(0.11, 0.11, 0.03, 10, {
          color: '#D99148',
          objectId: oidLandmark,
          position: [0.76, 2.88, 0.125],
          rotation: [Math.PI / 2, 0, 0],
          withEdges: false,
        });
        batch.addCylinder(0.135, 0.135, 0.03, 10, {
          color: '#2E2925',
          objectId: oidLandmark,
          position: [0.76, 2.62, 0.125],
          rotation: [Math.PI / 2, 0, 0],
          withEdges: false,
        });
      } else if (archetype === 'florist') {
        // 屋頂法式玻璃花房溫室地標（斜頂白框溫室＋滿溢粉嫩屋頂花床）
        batch.addBox(1.56, 0.58, 1.28, { color: '#DCE8E4', objectId: oidLandmark, position: [0, 2.73, -0.04] });
        // 奶油白溫室立框
        for (const gx of [-0.76, -0.26, 0.26, 0.76]) {
          batch.addBox(0.045, 0.60, 0.045, { color: '#FAF4EB', objectId: oidLandmark, position: [gx, 2.73, 0.60], withEdges: false });
        }
        batch.addCone(1.14, 0.52, 4, {
          color: '#B8D4CC',
          objectId: oidLandmark,
          position: [0, 3.28, -0.04],
          rotation: [0, Math.PI / 4, 0],
        });
        // 屋頂溫室前側滿開粉嫩花團
        const roofBlooms: Array<[number, number, string]> = [
          [-0.54, 0.72, '#F2B2AE'],
          [-0.20, 0.74, '#FFE182'],
          [0.16, 0.72, '#D4C4E2'],
          [0.50, 0.74, '#F5C4BE'],
        ];
        for (const [rx, rz, col] of roofBlooms) {
          batch.addDodecahedron(0.12, { color: '#7A9A7E', objectId: oidLandmark, position: [rx, 2.52, rz] });
          batch.addSphere(0.075, 6, 5, { color: col, objectId: oidLandmark, position: [rx, 2.64, rz + 0.03], withEdges: false });
        }
      } else {
        // 轉角玻璃花屋＋屋頂緩轉木質小風車地標＋街角大樹小長凳
        batch.addBox(1.52, 0.54, 1.32, { color: '#D7E6D8', objectId: oidLandmark, position: [-0.12, 2.71, -0.02] });
        batch.addCone(1.12, 0.40, 4, {
          color: pal.roof,
          objectId: oidLandmark,
          position: [-0.12, 3.18, -0.02],
          rotation: [0, Math.PI / 4, 0],
        });
        // 風車塔柱
        batch.addCylinder(0.08, 0.14, 0.58, 8, { color: pal.wood, objectId: oidLandmark, position: [0.62, 2.72, 0.25] });
        // 可轉動 4 葉木質小風車葉片（合併為單一批次，12 DC → 3 DC）
        windmillBlades = new THREE.Group();
        windmillBlades.position.set(0.62, 2.98, 0.38);
        bounceGroup.add(windmillBlades);
        const bladeBatch = new StaticBatchBuilder();
        for (let b = 0; b < 4; b++) {
          bladeBatch.addBox(0.11, 0.42, 0.024, {
            color: b % 2 === 0 ? '#F5EFE6' : '#7A9A7E',
            objectId: oidLandmark,
            position: [Math.sin((b * Math.PI) / 2) * 0.22, Math.cos((b * Math.PI) / 2) * 0.22, 0],
            rotation: [0, 0, -(b * Math.PI) / 2],
          });
        }
        const bladeBuilt = bladeBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
          sharedMaterial: ctx.batchMaterial,
        });
        windmillBlades.add(bladeBuilt.group);
        disposables.push(bladeBuilt);
        // 街角迷你大樹
        batchPottedPlant(batch, oidProps, 1.18, 0.0, 0.96, 1.65, '#B88A60');
      }
    }
  }

  // 將所有靜態幾何一次性合併成 1 Mesh + 1 LineSegments（僅 2 Draw Calls！）
  const batched = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  bounceGroup.add(batched.group);
  disposables.push(batched);
  if (steam) {
    disposables.push(steam);
  }

  // 升級慶祝＆愛心爆發粒子系統
  const roofTopY = level === 1 ? 1.95 : level === 2 ? 1.75 : level === 3 ? 2.65 : 3.45;
  const celebration = createCelebrationRig(roofTopY);
  root.add(celebration.group);
  disposables.push(celebration);

  // 透明點擊碰撞盒（方便點 3D 建築開啟詳情卡片）
  const hitH = level === 1 ? 1.9 : level === 2 ? 1.85 : level === 3 ? 2.75 : 3.45;
  const hitW = level === 1 ? 1.7 : 2.35;
  const hitGeo = new THREE.BoxGeometry(hitW, hitH, 1.85);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, hitH * 0.5, 0);
  hitMesh.userData.shopId = id;
  hitMesh.userData.slotIndex = slotIndex;
  root.add(hitMesh);
  disposables.push(hitGeo, hitMat);

  // 動態狀態變數
  let isOpen = initOpen;
  let timeline = initOpen ? 0.8 : 0.0;
  let displayName = name;
  let signboardText = verticalSign ? verticalSign.redraw(name) : name.slice(0, 6);
  let memoFlag = hasTodayMemo;
  let levelUpBounce = 0;

  const applyTimeline = (t: number, animTime: number, nightFactor: number) => {
    // 0.00–0.30s: 帆布彈掀 或 鐵捲門收捲
    if (flapPivot) {
      const flapU = smoothstep(0.0, 0.32, t);
      const flapEase = flapU > 0 && flapU < 1 ? easeOutBack(flapU) : flapU;
      flapPivot.rotation.x = -flapEase * 1.48;
      flapPivot.scale.y = THREE.MathUtils.lerp(1.0, 0.12, flapU);
      flapPivot.visible = flapU < 0.88;
    }
    if (shutterPivot) {
      const shU = smoothstep(0.0, 0.28, t);
      shutterPivot.scale.y = THREE.MathUtils.lerp(0.76, 0.08, shU);
      shutterPivot.visible = shU < 0.97;
    }

    // 0.24–0.44s: 室內暖光假內裝窗亮起
    const winLit = smoothstep(0.24, 0.44, t);
    for (let i = 0; i < windowMats.length; i++) {
      windowMats[i].uniforms.uLit.value = i === 0 ? winLit : smoothstep(0.28, 0.48, t) * 0.92;
    }

    // 0.36–0.61s (0.25s 精準區間): 直式燈箱日光燈微閃穩亮＋吊燈／燈籠／屋頂串燈點亮
    const flickerU = THREE.MathUtils.clamp((t - 0.36) / 0.25, 0, 1);
    const signGlow = isOpen ? evaluateFluorescentFlicker(flickerU) : smoothstep(0.30, 0.55, t);
    if (verticalSignMat) {
      verticalSignMat.uniforms.uGlow.value = signGlow;
    }
    if (squareSignMat) {
      squareSignMat.uniforms.uGlow.value = smoothstep(0.26, 0.48, t) * 0.94;
    }

    const lampLit = smoothstep(0.32, 0.56, t) * THREE.MathUtils.lerp(0.84, 1.0, nightFactor);
    for (const em of emissiveMats) {
      em.mat.uniforms.uEmissiveStrength.value = lampLit * em.maxStrength;
    }
    if (haloMat && haloMesh) {
      haloMat.opacity = lampLit * THREE.MathUtils.lerp(0.16, 0.34, nightFactor);
      haloMesh.visible = lampLit > 0.02;
    }

    // 0.48–0.74s: 貼地暖橘光毯展開
    const carpetAmount = smoothstep(0.48, 0.74, t);

    // 0.60–0.80s: 上升蒸氣粒子飄起
    if (steam) {
      const steamAmt = smoothstep(0.60, 0.80, t);
      steam.update(steamAmt, animTime);
    }

    // Lv.4 植栽風車葉片與黑膠大唱片緩轉（僅於活躍幀推進，0fps 時定格）
    if (windmillBlades) {
      windmillBlades.rotation.z = -animTime * 0.85;
    }
    if (turntableDisc) {
      turntableDisc.rotation.y = -animTime * 0.95;
    }

    const lightStrength = Math.max(winLit * 0.65, signGlow * 0.85, lampLit * 0.85, carpetAmount);
    return { carpetAmount, lightStrength };
  };

  applyTimeline(timeline, 0.8, 0);

  return {
    id,
    slotIndex,
    archetype,
    level,
    paletteVariant,
    group: root,
    hitMesh,
    get isOpen() {
      return isOpen;
    },
    get displayName() {
      return displayName;
    },
    get signboardText() {
      return signboardText;
    },
    get hasTodayMemo() {
      return memoFlag;
    },
    totalLights,
    dailyStatus,
    getAnchorWorldPosition: (out: THREE.Vector3) => {
      return out.set(slotPos[0] + (level >= 3 ? 0.10 : 0), getShopAnchorHeight(level), slotPos[2]);
    },
    setOpen: (open: boolean, immediate = false) => {
      isOpen = open;
      if (immediate) {
        timeline = open ? 0.8 : 0.0;
      }
    },
    setSignboardText: (newName: string) => {
      displayName = newName.trim() || ARCHETYPE_EMOJI[archetype];
      if (verticalSign) {
        signboardText = verticalSign.redraw(displayName);
      } else if (squareSign) {
        squareSign.redraw(displayName);
        signboardText = displayName.slice(0, 6);
      }
      return signboardText;
    },
    setHasTodayMemo: (hasMemo: boolean) => {
      memoFlag = hasMemo;
      if (memoBadgeMesh) {
        memoBadgeMesh.visible = hasMemo;
      }
    },
    triggerLevelUp: () => {
      levelUpBounce = 0.85;
      celebration.triggerLevelUp();
    },
    triggerHeartBurst: () => {
      celebration.triggerHearts();
    },
    update: (dt: number, animTime: number, nightFactor: number) => {
      const target = isOpen ? 0.8 : 0.0;
      let animating = false;
      if (Math.abs(timeline - target) > 0.001) {
        const speed = isOpen ? 1.0 : 1.5;
        if (timeline < target) {
          timeline = Math.min(target, timeline + dt * speed);
        } else {
          timeline = Math.max(target, timeline - dt * speed);
        }
        animating = true;
      }

      // 升級 Q 彈縮放動畫
      if (levelUpBounce > 0) {
        levelUpBounce = Math.max(0, levelUpBounce - dt);
        const p = 1 - levelUpBounce / 0.85;
        const pulse = Math.sin(p * Math.PI * 3) * (1 - p) * 0.16;
        bounceGroup.scale.set(1 - pulse * 0.5, 1 + pulse, 1 - pulse * 0.5);
        animating = true;
      } else {
        bounceGroup.scale.set(1, 1, 1);
      }

      const celebAnim = celebration.update(dt);
      const { carpetAmount, lightStrength } = applyTimeline(timeline, animTime, nightFactor);
      return { animating: animating || celebAnim, carpetAmount, lightStrength };
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
