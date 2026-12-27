import * as THREE from 'three';
import {
  createToonPaperMaterial,
  type SharedSceneUniforms,
} from '../renderer/shaders/toonPaper.glsl';
import { buildJitterEdges } from '../renderer/shaders/edgeJitter.glsl';
import { PUBLIC_PROP_POSITIONS } from '../recipes/streetSlots';
import { StaticBatchBuilder } from './StaticBatchBuilder';

export interface MeshHelperContext {
  sharedUniforms: SharedSceneUniforms;
  edgeMaterial: THREE.ShaderMaterial;
  /** Shared vertex-color toonPaper material for static batches (owned by StreetRenderer). */
  batchMaterial?: THREE.ShaderMaterial;
  /** Shared breeze-animated edge material for awning scallops & noren (owned by StreetRenderer). */
  breezeEdgeMaterial?: THREE.ShaderMaterial;
  nextObjectId: () => number;
}

export function addStylizedPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  ctx: MeshHelperContext,
  options: {
    color: string;
    objectId?: number;
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: [number, number, number];
    stripeColor?: string;
    stripeFreq?: number;
    breezeAmp?: number;
    emissiveColor?: string;
    emissiveStrength?: number;
    side?: THREE.Side;
    withEdges?: boolean;
    edgeThreshold?: number;
    edgeMatOverride?: THREE.ShaderMaterial;
  }
): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const oid = options.objectId ?? ctx.nextObjectId();
  const material = createToonPaperMaterial(ctx.sharedUniforms, {
    color: options.color,
    stripeColor: options.stripeColor,
    stripeFreq: options.stripeFreq,
    breezeAmp: options.breezeAmp,
    emissiveColor: options.emissiveColor,
    emissiveStrength: options.emissiveStrength,
    side: options.side,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.objectId = oid;
  if (options.breezeAmp) {
    mesh.userData.breezeAmp = options.breezeAmp;
  }
  if (options.position) mesh.position.set(...options.position);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);

  if (options.withEdges !== false) {
    const lines = buildJitterEdges(
      geometry,
      options.edgeMatOverride ?? ctx.edgeMaterial,
      options.edgeThreshold ?? 28
    );
    mesh.add(lines);
  }

  parent.add(mesh);
  return { mesh, material };
}

/**
 * 幾何上升蒸氣粒子群（咖啡攤車 2 顆、深夜食堂屋頂 3 顆）
 */
export interface SteamPuffHandle {
  group: THREE.Group;
  update: (activeAmount: number, time: number) => void;
  dispose: () => void;
}

export function buildSteamPuffs(
  origin: [number, number, number],
  count: number,
  maxRise: number,
  puffRadius: number
): SteamPuffHandle {
  const group = new THREE.Group();
  group.position.set(...origin);

  const puffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; driftX: number }> = [];
  const geo = new THREE.IcosahedronGeometry(puffRadius, 1);

  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff8ee,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    group.add(mesh);
    puffs.push({
      mesh,
      mat,
      phase: i / count,
      driftX: (i % 2 === 0 ? 1 : -1) * 0.055,
    });
  }

  return {
    group,
    update: (activeAmount: number, time: number) => {
      group.visible = activeAmount > 0.02;
      if (!group.visible) return;
      for (const p of puffs) {
        const cycle = (time * 0.42 + p.phase) % 1;
        p.mesh.position.set(
          Math.sin(cycle * Math.PI * 2) * p.driftX,
          cycle * maxRise,
          Math.cos(cycle * Math.PI) * 0.02
        );
        const s = 0.55 + cycle * 0.75;
        p.mesh.scale.setScalar(s);
        const fadeIn = Math.min(1, cycle * 4);
        const fadeOut = 1 - Math.max(0, (cycle - 0.55) / 0.45);
        p.mat.opacity = fadeIn * fadeOut * 0.72 * activeAmount;
      }
    },
    dispose: () => {
      geo.dispose();
      for (const p of puffs) p.mat.dispose();
    },
  };
}

/**
 * 輕配角：極簡幾何小胖橘貓 (#E89A54)
 * - 兩態避雨：暗處屋簷蜷縮 ↔ 營業店鋪點燈後直線小跑進暖光毯坐下
 * - 支援 Raycaster 點擊輕跳並觸發冒小愛心
 */
export interface OrangeCatHandle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  setVisible: (visible: boolean) => void;
  setTargetWarm: (toWarm: boolean) => void;
  setWarmDestination: (x: number, z: number) => void;
  triggerHop: () => void;
  update: (dt: number) => boolean;
  getHeadWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

export function buildOrangeCat(ctx: MeshHelperContext, initiallyWarm: boolean): OrangeCatHandle {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // 批次合併貓身＋斑紋＋胸毛＋雙爪＋貓頭＋雙耳＋五官（原本 15 個獨立 Mesh = 36 Draw Calls → 僅 1 Mesh + 1 Edges = 3 Draw Calls）
  const bodyBatch = new StaticBatchBuilder();

  bodyBatch.addSphere(0.145, 10, 8, {
    color: '#E89A54',
    objectId: oid,
    position: [0, 0.135, 0],
    scale: [0.95, 0.88, 1.18],
  });

  // 背部兩道焦糖橘虎斑紋
  bodyBatch.addBox(0.18, 0.03, 0.045, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, 0.245, -0.02],
    withEdges: false,
  });
  bodyBatch.addBox(0.16, 0.028, 0.04, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, 0.235, -0.085],
    withEdges: false,
  });

  // 奶白圓胸毛＋前小肉球爪 #F7EFE2
  bodyBatch.addSphere(0.085, 8, 6, {
    color: '#F7EFE2',
    objectId: oid,
    position: [0, 0.105, 0.11],
    scale: [1.0, 0.85, 0.72],
    withEdges: false,
  });
  for (const px of [-0.055, 0.055]) {
    bodyBatch.addSphere(0.036, 7, 6, {
      color: '#F7EFE2',
      objectId: oid,
      position: [px, 0.036, 0.12],
      withEdges: false,
    });
  }

  // 圓潤寬臉小橘頭（原 head offset: [0, 0.255, 0.105]）
  const hy = 0.255;
  const hz = 0.105;

  bodyBatch.addSphere(0.125, 10, 8, {
    color: '#E89A54',
    objectId: oid,
    position: [0, hy, hz],
    scale: [1.08, 0.92, 0.96],
  });
  bodyBatch.addBox(0.022, 0.042, 0.015, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, hy + 0.068, hz + 0.105],
    withEdges: false,
  });
  bodyBatch.addCone(0.046, 0.085, 4, {
    color: '#E89A54',
    objectId: oid,
    position: [-0.075, hy + 0.102, hz + 0.005],
    rotation: [0, Math.PI / 4, 0.22],
  });
  bodyBatch.addCone(0.046, 0.085, 4, {
    color: '#E89A54',
    objectId: oid,
    position: [0.075, hy + 0.102, hz + 0.005],
    rotation: [0, Math.PI / 4, -0.22],
  });
  bodyBatch.addCone(0.024, 0.05, 4, {
    color: '#F2B2AE',
    objectId: oid,
    position: [-0.073, hy + 0.098, hz + 0.025],
    rotation: [0, Math.PI / 4, 0.22],
    withEdges: false,
  });
  bodyBatch.addCone(0.024, 0.05, 4, {
    color: '#F2B2AE',
    objectId: oid,
    position: [0.073, hy + 0.098, hz + 0.025],
    rotation: [0, Math.PI / 4, -0.22],
    withEdges: false,
  });

  // 奶白小嘴套、圓黑豆眼、粉紅小鼻
  bodyBatch.addSphere(0.045, 7, 6, {
    color: '#FAF2E6',
    objectId: oid,
    position: [0, hy - 0.025, hz + 0.098],
    scale: [1.25, 0.72, 0.65],
    withEdges: false,
  });
  bodyBatch.addSphere(0.017, 6, 6, {
    color: '#2E2925',
    objectId: oid,
    position: [-0.048, hy + 0.015, hz + 0.108],
    withEdges: false,
  });
  bodyBatch.addSphere(0.017, 6, 6, {
    color: '#2E2925',
    objectId: oid,
    position: [0.048, hy + 0.015, hz + 0.108],
    withEdges: false,
  });
  bodyBatch.addSphere(0.014, 6, 6, {
    color: '#E88B8E',
    objectId: oid,
    position: [0, hy - 0.012, hz + 0.122],
    withEdges: false,
  });

  const bodyBuilt = bodyBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  bodyPivot.add(bodyBuilt.group);

  // 側邊斜翹小彎尾（批次合併尾段＋尾尖）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0.08, 0.11, -0.12);
  bodyPivot.add(tailPivot);
  const tailBatch = new StaticBatchBuilder();
  tailBatch.addCylinder(0.024, 0.032, 0.16, 7, {
    color: '#DC863D',
    objectId: oid,
    position: [0.075, 0.045, -0.035],
    rotation: [-0.25, 0, -0.95],
  });
  tailBatch.addSphere(0.028, 7, 6, {
    color: '#F7EFE2',
    objectId: oid,
    position: [0.145, 0.095, -0.05],
    withEdges: false,
  });
  const tailBuilt = tailBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  tailPivot.add(tailBuilt.group);

  const hitGeo = new THREE.BoxGeometry(0.58, 0.55, 0.58);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.22, 0.04);
  hitMesh.userData.isCatHitbox = true;
  group.add(hitMesh);

  const shelterPos = new THREE.Vector3(...PUBLIC_PROP_POSITIONS.catShelter);
  const warmPos = new THREE.Vector3(-4.75, 0, 1.02);
  let targetWarm = initiallyWarm;
  let progress = initiallyWarm ? 1 : 0;
  let hopTimer = 0;

  const applyPose = () => {
    group.position.lerpVectors(shelterPos, warmPos, progress);
    const isMoving = Math.abs(progress - (targetWarm ? 1 : 0)) > 0.002;

    if (isMoving) {
      const dir = targetWarm ? 1 : -1;
      const moveAngle = Math.atan2(
        (warmPos.x - shelterPos.x) * dir,
        (warmPos.z - shelterPos.z) * dir
      );
      group.rotation.y = moveAngle;
      const bounce = Math.abs(Math.sin(progress * Math.PI * 6)) * 0.09;
      bodyPivot.position.y = bounce;
      bodyPivot.scale.set(1, 1, 1);
      tailPivot.rotation.z = Math.sin(progress * Math.PI * 10) * 0.35;
    } else if (targetWarm) {
      group.rotation.y = 0.28;
      bodyPivot.position.y = 0;
      bodyPivot.scale.set(1, 1.04, 0.94);
      tailPivot.rotation.z = 0.12;
    } else {
      group.rotation.y = -0.35;
      bodyPivot.position.y = -0.025;
      bodyPivot.scale.set(1.06, 0.78, 0.88);
      tailPivot.rotation.z = -0.38;
    }

    if (hopTimer > 0) {
      const t = 1 - hopTimer / 0.55;
      const jumpY = Math.sin(t * Math.PI) * 0.26;
      bodyPivot.position.y += jumpY;
      tailPivot.rotation.z = Math.sin(t * Math.PI * 4) * 0.45;
    }
  };

  applyPose();

  return {
    group,
    hitMesh,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setTargetWarm: (toWarm: boolean) => {
      targetWarm = toWarm;
    },
    setWarmDestination: (x: number, z: number) => {
      if (Math.hypot(warmPos.x - x, warmPos.z - z) > 0.08) {
        warmPos.set(x, 0, z);
        if (targetWarm) {
          shelterPos.copy(group.position);
          progress = 0;
        }
      }
    },
    triggerHop: () => {
      hopTimer = 0.55;
    },
    update: (dt: number) => {
      let animating = false;
      const goal = targetWarm ? 1 : 0;
      if (Math.abs(progress - goal) > 0.001) {
        const speed = 1.15;
        if (progress < goal) {
          progress = Math.min(goal, progress + dt * speed);
        } else {
          progress = Math.max(goal, progress - dt * speed);
        }
        animating = true;
      }
      if (hopTimer > 0) {
        hopTimer = Math.max(0, hopTimer - dt);
        animating = true;
      }
      applyPose();
      return animating;
    },
    getHeadWorldPosition: (out: THREE.Vector3) => {
      out.set(0, 0.46, 0.10);
      return group.localToWorld(out);
    },
    dispose: () => {
      bodyBuilt.dispose();
      tailBuilt.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}
