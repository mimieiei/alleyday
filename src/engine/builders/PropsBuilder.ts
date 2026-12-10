import * as THREE from 'three';
import {
  createToonPaperMaterial,
  type SharedSceneUniforms,
} from '../renderer/shaders/toonPaper.glsl';
import { buildJitterEdges } from '../renderer/shaders/edgeJitter.glsl';
import { PUBLIC_PROP_POSITIONS } from '../recipes/streetSlots';

export interface MeshHelperContext {
  sharedUniforms: SharedSceneUniforms;
  edgeMaterial: THREE.ShaderMaterial;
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
 * 折疊小黑板（附 1 張 #FFE066 迷你黃便條）
 */
export function buildChalkboardProp(ctx: MeshHelperContext): THREE.Group {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  // 前板（微傾）
  addStylizedPart(group, new THREE.BoxGeometry(0.32, 0.44, 0.03), ctx, {
    color: '#9F744F',
    objectId: oid,
    position: [0, 0.24, 0.06],
    rotation: [-0.18, 0, 0],
  });
  // 深綠黑板面
  addStylizedPart(group, new THREE.BoxGeometry(0.25, 0.34, 0.015), ctx, {
    color: '#34403B',
    objectId: oid,
    position: [0, 0.26, 0.078],
    rotation: [-0.18, 0, 0],
    withEdges: false,
  });
  // 後支撐板
  addStylizedPart(group, new THREE.BoxGeometry(0.30, 0.42, 0.025), ctx, {
    color: '#8C6342',
    objectId: oid,
    position: [0, 0.23, -0.06],
    rotation: [0.18, 0, 0],
  });
  // 迷你亮黃便利貼 #FFE066（微微歪斜超可愛）
  addStylizedPart(group, new THREE.BoxGeometry(0.085, 0.085, 0.008), ctx, {
    color: '#FFE066',
    objectId: ctx.nextObjectId(),
    position: [0.055, 0.31, 0.092],
    rotation: [-0.18, 0, -0.14],
    withEdges: false,
  });

  return group;
}

/**
 * 外掛白色冷氣室外機（墨線圓扇格柵＋L 形托架）
 */
export function buildAcUnitProp(ctx: MeshHelperContext): THREE.Group {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  // 白色機箱
  addStylizedPart(group, new THREE.BoxGeometry(0.46, 0.32, 0.22), ctx, {
    color: '#ECE9E2',
    objectId: oid,
  });
  // 深灰圓形風扇凹槽
  addStylizedPart(group, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), ctx, {
    color: '#5B626B',
    objectId: oid,
    position: [-0.07, 0.0, 0.112],
    rotation: [Math.PI / 2, 0, 0],
  });
  // 圓扇格柵外環線與十字扇葉
  addStylizedPart(group, new THREE.BoxGeometry(0.18, 0.02, 0.015), ctx, {
    color: '#3A3E42',
    objectId: oid,
    position: [-0.07, 0, 0.122],
    rotation: [0, 0, 0.5],
    withEdges: false,
  });
  addStylizedPart(group, new THREE.BoxGeometry(0.18, 0.02, 0.015), ctx, {
    color: '#3A3E42',
    objectId: oid,
    position: [-0.07, 0, 0.122],
    rotation: [0, 0, -1.0],
    withEdges: false,
  });
  // 底部兩支 L 形鐵支架
  addStylizedPart(group, new THREE.BoxGeometry(0.03, 0.03, 0.24), ctx, {
    color: '#55585C',
    objectId: oid,
    position: [-0.16, -0.175, 0],
  });
  addStylizedPart(group, new THREE.BoxGeometry(0.03, 0.03, 0.24), ctx, {
    color: '#55585C',
    objectId: oid,
    position: [0.16, -0.175, 0],
  });

  return group;
}

/**
 * 屋頂迷你銀灰圓柱水塔（台式老宅必備靈魂件）
 */
export function buildWaterTankProp(ctx: MeshHelperContext): THREE.Group {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  // 三根小腳架
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + 0.4;
    addStylizedPart(group, new THREE.CylinderGeometry(0.018, 0.02, 0.18, 6), ctx, {
      color: '#737B82',
      objectId: oid,
      position: [Math.cos(ang) * 0.14, 0.09, Math.sin(ang) * 0.14],
    });
  }
  // 圓柱不鏽鋼桶身
  addStylizedPart(group, new THREE.CylinderGeometry(0.19, 0.19, 0.34, 12), ctx, {
    color: '#C2C8CE',
    objectId: oid,
    position: [0, 0.33, 0],
  });
  // 圓錐頂蓋
  addStylizedPart(group, new THREE.ConeGeometry(0.20, 0.09, 12), ctx, {
    color: '#AEB5BC',
    objectId: oid,
    position: [0, 0.545, 0],
  });

  return group;
}

/**
 * 莫蘭迪綠植盆栽 (#7A9A7E)
 */
export function buildPottedPlantProp(ctx: MeshHelperContext, scale = 1.0): THREE.Group {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  // 紅陶小花盆
  addStylizedPart(group, new THREE.CylinderGeometry(0.085, 0.062, 0.12, 8), ctx, {
    color: '#C47B5A',
    objectId: oid,
    position: [0, 0.06, 0],
  });
  // Q 版三團莫蘭迪葉叢
  addStylizedPart(group, new THREE.DodecahedronGeometry(0.10, 0), ctx, {
    color: '#7A9A7E',
    objectId: oid,
    position: [0, 0.18, 0],
  });
  addStylizedPart(group, new THREE.DodecahedronGeometry(0.07, 0), ctx, {
    color: '#698A6E',
    objectId: oid,
    position: [0.06, 0.15, 0.04],
    withEdges: false,
  });
  addStylizedPart(group, new THREE.DodecahedronGeometry(0.065, 0), ctx, {
    color: '#8DAE90',
    objectId: oid,
    position: [-0.055, 0.21, -0.02],
    withEdges: false,
  });

  group.scale.setScalar(scale);
  return group;
}

/**
 * 1 盞復古街角路燈（過 18:00 自動點亮暖光）
 */
export interface StreetLampHandle {
  group: THREE.Group;
  setGlow: (glow: number) => void;
}

export function buildStreetLamp(
  ctx: MeshHelperContext,
  position: [number, number, number] = PUBLIC_PROP_POSITIONS.lamps[0]
): StreetLampHandle {
  const group = new THREE.Group();
  group.position.set(...position);
  const oid = ctx.nextObjectId();

  // 鑄鐵底座
  addStylizedPart(group, new THREE.CylinderGeometry(0.09, 0.13, 0.24, 8), ctx, {
    color: '#3B4044',
    objectId: oid,
    position: [0, 0.12, 0],
  });
  // 細長燈柱
  addStylizedPart(group, new THREE.CylinderGeometry(0.032, 0.045, 1.95, 8), ctx, {
    color: '#43494E',
    objectId: oid,
    position: [0, 1.2, 0],
  });
  // 頂部彎臂（朝人行道／馬路彎出）
  addStylizedPart(group, new THREE.BoxGeometry(0.05, 0.05, 0.42), ctx, {
    color: '#3B4044',
    objectId: oid,
    position: [0, 2.16, 0.18],
  });
  // 復古小傘頂蓋
  addStylizedPart(group, new THREE.ConeGeometry(0.18, 0.10, 6), ctx, {
    color: '#3B4044',
    objectId: oid,
    position: [0, 2.10, 0.36],
  });
  // 暖玻璃燈籠體
  const glass = addStylizedPart(group, new THREE.CylinderGeometry(0.11, 0.08, 0.18, 6), ctx, {
    color: '#EDE4D3',
    objectId: oid,
    position: [0, 1.96, 0.36],
    emissiveColor: '#FFD678',
    emissiveStrength: 0,
  });

  return {
    group,
    setGlow: (glow: number) => {
      glass.material.uniforms.uEmissiveStrength.value = THREE.MathUtils.clamp(glow, 0, 1);
    },
  };
}

/**
 * 幾何上升蒸氣粒子群（咖啡攤車 2 顆、深夜食堂屋頂 3 顆）
 */
export interface SteamPuffHandle {
  group: THREE.Group;
  update: (activeAmount: number, time: number) => void;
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
  };
}

/**
 * 輕配角：極簡幾何橘貓 (#E89A54)
 * - 兩態避雨：暗處屋簷蜷縮 ↔ 食堂開張後沿直線小跑進暖光毯坐下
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
}

export function buildOrangeCat(ctx: MeshHelperContext, initiallyWarm: boolean): OrangeCatHandle {
  const group = new THREE.Group();
  const oid = ctx.nextObjectId();

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Q 版圓滾滾小胖橘身體 #E89A54（低面數橢圓球體，告別方塊烤麵包！）
  const body = addStylizedPart(bodyPivot, new THREE.SphereGeometry(0.145, 10, 8), ctx, {
    color: '#E89A54',
    objectId: oid,
    position: [0, 0.135, 0],
    scale: [0.95, 0.88, 1.18],
  });

  // 背部兩道焦糖橘虎斑紋
  addStylizedPart(bodyPivot, new THREE.BoxGeometry(0.18, 0.03, 0.045), ctx, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, 0.245, -0.02],
    withEdges: false,
  });
  addStylizedPart(bodyPivot, new THREE.BoxGeometry(0.16, 0.028, 0.04), ctx, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, 0.235, -0.085],
    withEdges: false,
  });

  // 奶白圓胸毛＋兩隻前小肉球爪 #F7EFE2
  addStylizedPart(bodyPivot, new THREE.SphereGeometry(0.085, 8, 6), ctx, {
    color: '#F7EFE2',
    objectId: oid,
    position: [0, 0.105, 0.11],
    scale: [1.0, 0.85, 0.72],
    withEdges: false,
  });
  for (const px of [-0.055, 0.055]) {
    addStylizedPart(bodyPivot, new THREE.SphereGeometry(0.036, 7, 6), ctx, {
      color: '#F7EFE2',
      objectId: oid,
      position: [px, 0.036, 0.12],
      withEdges: false,
    });
  }

  // 圓潤寬臉小橘頭
  const head = new THREE.Group();
  head.position.set(0, 0.255, 0.105);
  bodyPivot.add(head);

  addStylizedPart(head, new THREE.SphereGeometry(0.125, 10, 8), ctx, {
    color: '#E89A54',
    objectId: oid,
    scale: [1.08, 0.92, 0.96],
  });
  // 額頭小虎斑「M」條紋
  addStylizedPart(head, new THREE.BoxGeometry(0.022, 0.042, 0.015), ctx, {
    color: '#C76F2E',
    objectId: oid,
    position: [0, 0.068, 0.105],
    withEdges: false,
  });
  // 兩隻尖三角橘耳＋粉紅內耳
  addStylizedPart(head, new THREE.ConeGeometry(0.046, 0.085, 4), ctx, {
    color: '#E89A54',
    objectId: oid,
    position: [-0.075, 0.102, 0.005],
    rotation: [0, Math.PI / 4, 0.22],
  });
  addStylizedPart(head, new THREE.ConeGeometry(0.046, 0.085, 4), ctx, {
    color: '#E89A54',
    objectId: oid,
    position: [0.075, 0.102, 0.005],
    rotation: [0, Math.PI / 4, -0.22],
  });
  addStylizedPart(head, new THREE.ConeGeometry(0.024, 0.05, 4), ctx, {
    color: '#F2B2AE',
    objectId: oid,
    position: [-0.073, 0.098, 0.025],
    rotation: [0, Math.PI / 4, 0.22],
    withEdges: false,
  });
  addStylizedPart(head, new THREE.ConeGeometry(0.024, 0.05, 4), ctx, {
    color: '#F2B2AE',
    objectId: oid,
    position: [0.073, 0.098, 0.025],
    rotation: [0, Math.PI / 4, -0.22],
    withEdges: false,
  });

  // 奶白小嘴套、圓黑豆眼、粉紅小鼻與腮紅
  addStylizedPart(head, new THREE.SphereGeometry(0.045, 7, 6), ctx, {
    color: '#FAF2E6',
    objectId: oid,
    position: [0, -0.025, 0.098],
    scale: [1.25, 0.72, 0.65],
    withEdges: false,
  });
  addStylizedPart(head, new THREE.SphereGeometry(0.017, 6, 6), ctx, {
    color: '#2E2925',
    objectId: oid,
    position: [-0.048, 0.015, 0.108],
    withEdges: false,
  });
  addStylizedPart(head, new THREE.SphereGeometry(0.017, 6, 6), ctx, {
    color: '#2E2925',
    objectId: oid,
    position: [0.048, 0.015, 0.108],
    withEdges: false,
  });
  addStylizedPart(head, new THREE.SphereGeometry(0.014, 6, 6), ctx, {
    color: '#E88B8E',
    objectId: oid,
    position: [0, -0.012, 0.122],
    withEdges: false,
  });

  // 側邊斜翹小彎尾（從右側後方優雅斜伸而出，正面完全不重疊成頭頂天線！）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0.08, 0.11, -0.12);
  bodyPivot.add(tailPivot);
  addStylizedPart(tailPivot, new THREE.CylinderGeometry(0.024, 0.032, 0.16, 7), ctx, {
    color: '#DC863D',
    objectId: oid,
    position: [0.075, 0.045, -0.035],
    rotation: [-0.25, 0, -0.95],
  });
  // 尾巴微翹奶白尾尖
  addStylizedPart(tailPivot, new THREE.SphereGeometry(0.028, 7, 6), ctx, {
    color: '#F7EFE2',
    objectId: oid,
    position: [0.145, 0.095, -0.05],
    withEdges: false,
  });

  // 稍寬鬆的透明點擊感應盒（方便手機輕觸橘貓）
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.55, 0.58),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.22, 0.04);
  hitMesh.userData.isCatHitbox = true;
  group.add(hitMesh);

  const shelterPos = new THREE.Vector3(...PUBLIC_PROP_POSITIONS.catShelter);
  const warmPos = new THREE.Vector3(-4.75, 0, 1.02);
  let targetWarm = initiallyWarm;
  let progress = initiallyWarm ? 1 : 0; // 0 = shelter, 1 = warmCarpet
  let hopTimer = 0; // >0 代表正在開心輕跳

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
      body.mesh.scale.set(0.95, 0.88, 1.18);
    } else if (targetWarm) {
      // 暖光毯中坐姿朝向鏡頭微側，露出圓臉與側翹彎尾
      group.rotation.y = 0.28;
      bodyPivot.position.y = 0;
      bodyPivot.scale.set(1, 1.04, 0.94);
      tailPivot.rotation.z = 0.12;
    } else {
      // 暗處屋簷蜷縮躲雨態（身體壓低蜷成暖球）
      group.rotation.y = -0.35;
      bodyPivot.position.y = -0.025;
      bodyPivot.scale.set(1.06, 0.78, 0.88);
      tailPivot.rotation.z = -0.38;
    }

    // 點擊輕跳愛心動畫（0.55 秒拋物線輕跳＋搖尾巴）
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
          // 切換到新點亮店鋪時從當前位置平滑跑過去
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
  };
}
