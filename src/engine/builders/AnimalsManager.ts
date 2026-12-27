import * as THREE from 'three';
import type { AnimalKind } from '../types';
import { StaticBatchBuilder } from './StaticBatchBuilder';
import { addStylizedPart, type MeshHelperContext } from './PropsBuilder';

export interface AnimalHitEntry {
  kind: Exclude<AnimalKind, 'cat'>;
  hitMesh: THREE.Mesh;
  triggerReact: () => void;
  getHeadWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
}

export interface AnimalsManagerHandle {
  group: THREE.Group;
  hitEntries: AnimalHitEntry[];
  update: (dt: number, animTime: number, hour: number, isRaining: boolean) => boolean;
  dispose: () => void;
}

/**
 * 呆萌小柴犬（暖金毛＋奶白圓頰與眉毛豆豆＋紅小領巾＋捲尾；微雨自動躲進對街候車亭！）
 */
function buildShibaInu(ctx: MeshHelperContext): {
  group: THREE.Group;
  hitEntry: AnimalHitEntry;
  update: (dt: number, isRaining: boolean) => boolean;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const oid = ctx.nextObjectId();
  const batch = new StaticBatchBuilder();

  // 圓胖柴犬身體 #E29E54 ＋ 奶白胸腹 #FAF3E6 ＋ 4 隻小白襪短腿
  batch.addSphere(0.16, 10, 8, {
    color: '#E29E54',
    objectId: oid,
    position: [0, 0.16, 0],
    scale: [0.96, 0.90, 1.24],
  });
  batch.addSphere(0.105, 8, 6, {
    color: '#FAF3E6',
    objectId: oid,
    position: [0, 0.13, 0.125],
    scale: [0.95, 0.88, 0.72],
    withEdges: false,
  });
  for (const [lx, lz] of [
    [-0.072, 0.12],
    [0.072, 0.12],
    [-0.075, -0.10],
    [0.075, -0.10],
  ]) {
    batch.addCylinder(0.032, 0.028, 0.095, 7, {
      color: '#FAF3E6',
      objectId: oid,
      position: [lx, 0.048, lz],
      withEdges: false,
    });
  }

  // 脖子上的超萌朱紅小領巾 #D65445
  batch.addCylinder(0.112, 0.122, 0.055, 10, {
    color: '#D65445',
    objectId: oid,
    position: [0, 0.23, 0.105],
    rotation: [0.35, 0, 0],
  });
  batch.addCone(0.055, 0.08, 4, {
    color: '#D65445',
    objectId: oid,
    position: [0, 0.185, 0.19],
    rotation: [Math.PI, Math.PI / 4, 0],
    withEdges: false,
  });

  // 圓圓寬臉柴犬頭＋奶白腮幫＋招牌白眉毛豆豆（麻呂眉）＋立耳
  const hx = 0;
  const hy = 0.305;
  const hz = 0.145;
  batch.addSphere(0.132, 10, 8, {
    color: '#E29E54',
    objectId: oid,
    position: [hx, hy, hz],
    scale: [1.10, 0.96, 0.98],
  });
  // 奶白圓腮幫與嘴套
  batch.addSphere(0.088, 8, 6, {
    color: '#FAF3E6',
    objectId: oid,
    position: [hx, hy - 0.03, hz + 0.082],
    scale: [1.18, 0.72, 0.75],
    withEdges: false,
  });
  // 尖三角立耳
  batch.addCone(0.048, 0.095, 4, {
    color: '#E29E54',
    objectId: oid,
    position: [hx - 0.085, hy + 0.115, hz - 0.01],
    rotation: [0.1, Math.PI / 4, 0.25],
  });
  batch.addCone(0.048, 0.095, 4, {
    color: '#E29E54',
    objectId: oid,
    position: [hx + 0.085, hy + 0.115, hz - 0.01],
    rotation: [0.1, Math.PI / 4, -0.25],
  });
  // 招牌兩顆奶白麻呂眉豆豆
  batch.addSphere(0.017, 6, 5, { color: '#FFF8EE', objectId: oid, position: [hx - 0.048, hy + 0.048, hz + 0.115], withEdges: false });
  batch.addSphere(0.017, 6, 5, { color: '#FFF8EE', objectId: oid, position: [hx + 0.048, hy + 0.048, hz + 0.115], withEdges: false });
  // 圓黑豆眼＋小黑鼻＋小粉舌
  batch.addSphere(0.018, 6, 5, { color: '#2E2925', objectId: oid, position: [hx - 0.052, hy + 0.012, hz + 0.122], withEdges: false });
  batch.addSphere(0.018, 6, 5, { color: '#2E2925', objectId: oid, position: [hx + 0.052, hy + 0.012, hz + 0.122], withEdges: false });
  batch.addSphere(0.019, 6, 5, { color: '#2E2925', objectId: oid, position: [hx, hy - 0.016, hz + 0.150], withEdges: false });
  batch.addSphere(0.016, 6, 5, { color: '#F08B8E', objectId: oid, position: [hx, hy - 0.052, hz + 0.142], withEdges: false });

  const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  bodyPivot.add(built.group);

  // 獨立可愛柴犬捲捲尾（點擊時開心快速搖擺！）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.20, -0.17);
  bodyPivot.add(tailPivot);
  const tailPart = addStylizedPart(tailPivot, new THREE.TorusGeometry(0.055, 0.025, 6, 10, Math.PI * 1.45), ctx, {
    color: '#E29E54',
    objectId: oid,
    position: [0.02, 0.05, -0.02],
    rotation: [0.2, Math.PI / 2, 0.3],
  });

  const hitGeo = new THREE.BoxGeometry(0.62, 0.62, 0.62);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.25, 0.05);
  group.add(hitMesh);

  const sunnyPos = new THREE.Vector3(-4.35, 0, 4.52); // 對街花箱旁愜意坐著面向鏡頭微笑
  const rainShelterPos = new THREE.Vector3(-2.12, 0, 4.96); // 微雨小跑躲進候車亭左側雨棚下不遮臉
  let rainProgress = 0;
  let hopTimer = 0;

  const applyPose = () => {
    group.position.lerpVectors(sunnyPos, rainShelterPos, rainProgress);
    const goal = rainProgress;
    const isMoving = goal > 0.002 && goal < 0.998;
    if (isMoving) {
      const bounce = Math.abs(Math.sin(rainProgress * Math.PI * 7)) * 0.095;
      bodyPivot.position.y = bounce;
      tailPivot.rotation.z = Math.sin(rainProgress * Math.PI * 14) * 0.55;
    } else {
      // 朝向 2:1 等角鏡頭斜前方，完整露出朱紅小領巾＋招牌白眉毛豆豆＋小粉舌！
      group.rotation.y = rainProgress > 0.5 ? 0.52 : 0.46;
      bodyPivot.position.y = 0;
      tailPivot.rotation.z = 0.15;
    }

    if (hopTimer > 0) {
      const t = 1 - hopTimer / 0.65;
      bodyPivot.position.y += Math.sin(t * Math.PI) * 0.28;
      tailPivot.rotation.z = Math.sin(t * Math.PI * 8) * 0.68;
    }
  };
  applyPose();

  const hitEntry: AnimalHitEntry = {
    kind: 'shiba',
    hitMesh,
    triggerReact: () => {
      hopTimer = 0.65;
    },
    getHeadWorldPosition: (out: THREE.Vector3) => {
      out.set(0, 0.52, 0.14);
      return group.localToWorld(out);
    },
  };

  return {
    group,
    hitEntry,
    update: (dt: number, isRaining: boolean) => {
      let animating = false;
      const goal = isRaining ? 1 : 0;
      if (Math.abs(rainProgress - goal) > 0.001) {
        const speed = 0.95;
        const dir = goal > rainProgress ? 1 : -1;
        group.rotation.y = Math.atan2(
          (rainShelterPos.x - sunnyPos.x) * dir,
          (rainShelterPos.z - sunnyPos.z) * dir
        );
        rainProgress =
          dir > 0
            ? Math.min(goal, rainProgress + dt * speed)
            : Math.max(goal, rainProgress - dt * speed);
        animating = true;
      }
      if (hopTimer > 0) {
        hopTimer = Math.max(0, hopTimer - dt);
        animating = true;
      }
      applyPose();
      return animating;
    },
    dispose: () => {
      built.dispose();
      tailPart.mesh.geometry.dispose();
      tailPart.material.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}

/**
 * 慵懶三花小貓（奶白底＋不對稱暖橘與炭棕三花斑塊，蜷縮於對街候車亭旁打盹，點擊冒愛心）
 */
function buildCalicoCat(ctx: MeshHelperContext): {
  group: THREE.Group;
  hitEntry: AnimalHitEntry;
  update: (dt: number) => boolean;
  dispose: () => void;
} {
  const group = new THREE.Group();
  // 挪至候車亭右方寬敞人行道並斜面向鏡頭，完整露出異色雙耳與三花萌臉（零花盆遮擋）
  group.position.set(0.14, 0, 5.04);
  group.rotation.y = 0.42;

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const oid = ctx.nextObjectId();
  const batch = new StaticBatchBuilder();

  // 奶白圓滾滾身體＋暖橘＆炭棕三花大斑塊
  batch.addSphere(0.135, 10, 8, {
    color: '#FAF4E8',
    objectId: oid,
    position: [0, 0.12, 0],
    scale: [1.02, 0.84, 1.12],
  });
  batch.addSphere(0.085, 8, 6, {
    color: '#E5954E',
    objectId: oid,
    position: [-0.065, 0.155, -0.02],
    withEdges: false,
  });
  batch.addSphere(0.075, 8, 6, {
    color: '#463C37',
    objectId: oid,
    position: [0.068, 0.15, -0.06],
    withEdges: false,
  });

  // 奶白圓臉＋異色雙尖耳（左耳暖橘、右耳炭棕！）
  const hy = 0.235;
  const hz = 0.095;
  batch.addSphere(0.115, 10, 8, {
    color: '#FAF4E8',
    objectId: oid,
    position: [0, hy, hz],
    scale: [1.08, 0.90, 0.94],
  });
  batch.addSphere(0.055, 7, 5, {
    color: '#E5954E',
    objectId: oid,
    position: [-0.062, hy + 0.045, hz + 0.02],
    withEdges: false,
  });
  batch.addCone(0.042, 0.078, 4, {
    color: '#E5954E',
    objectId: oid,
    position: [-0.070, hy + 0.095, hz],
    rotation: [0, Math.PI / 4, 0.22],
  });
  batch.addCone(0.042, 0.078, 4, {
    color: '#463C37',
    objectId: oid,
    position: [0.070, hy + 0.095, hz],
    rotation: [0, Math.PI / 4, -0.22],
  });
  // 瞇瞇眼＋粉紅小鼻
  batch.addBox(0.032, 0.012, 0.014, { color: '#2E2925', objectId: oid, position: [-0.044, hy + 0.01, hz + 0.102], withEdges: false });
  batch.addBox(0.032, 0.012, 0.014, { color: '#2E2925', objectId: oid, position: [0.044, hy + 0.01, hz + 0.102], withEdges: false });
  batch.addSphere(0.013, 6, 5, { color: '#EA8D90', objectId: oid, position: [0, hy - 0.014, hz + 0.108], withEdges: false });

  // 環繞側邊的白尾＋炭棕尾尖
  batch.addCylinder(0.022, 0.028, 0.16, 7, {
    color: '#FAF4E8',
    objectId: oid,
    position: [0.11, 0.09, -0.08],
    rotation: [0.25, 0.3, -1.05],
  });
  batch.addSphere(0.026, 6, 5, {
    color: '#463C37',
    objectId: oid,
    position: [0.18, 0.125, -0.06],
    withEdges: false,
  });

  const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  bodyPivot.add(built.group);

  const hitGeo = new THREE.BoxGeometry(0.56, 0.52, 0.56);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.22, 0.04);
  group.add(hitMesh);

  let hopTimer = 0;

  const hitEntry: AnimalHitEntry = {
    kind: 'calico',
    hitMesh,
    triggerReact: () => {
      hopTimer = 0.55;
    },
    getHeadWorldPosition: (out: THREE.Vector3) => {
      out.set(0, 0.44, 0.09);
      return group.localToWorld(out);
    },
  };

  return {
    group,
    hitEntry,
    update: (dt: number) => {
      if (hopTimer > 0) {
        hopTimer = Math.max(0, hopTimer - dt);
        const t = 1 - hopTimer / 0.55;
        bodyPivot.position.y = Math.sin(t * Math.PI) * 0.24;
        const stretch = 1 + Math.sin(t * Math.PI) * 0.14;
        bodyPivot.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
        return true;
      }
      bodyPivot.position.y = 0;
      bodyPivot.scale.set(1, 1, 1);
      return false;
    },
    dispose: () => {
      built.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}

/**
 * 白天小麻雀群（3 隻圓滾滾小胖鳥，僅 06:00–17:30 現身花叢與花箱旁，入夜飛回樹巢睡覺！）
 */
function buildDaytimeSparrows(ctx: MeshHelperContext): {
  group: THREE.Group;
  hitEntries: AnimalHitEntry[];
  update: (dt: number, animTime: number, hour: number, isRaining: boolean) => boolean;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const spots: Array<{ pos: [number, number, number]; rotY: number; phase: number }> = [
    { pos: [-3.68, 0.43, 4.46], rotY: -2.1, phase: 0.0 },
    { pos: [0.35, 0.43, 4.46], rotY: -2.8, phase: 1.7 },
    { pos: [-6.76, 0.36, 1.18], rotY: 0.55, phase: 3.1 },
  ];

  const disposables: Array<{ dispose: () => void }> = [];
  const birds: Array<{
    pivot: THREE.Group;
    baseY: number;
    phase: number;
    hopTimer: number;
    hitMesh: THREE.Mesh;
  }> = [];
  const hitEntries: AnimalHitEntry[] = [];

  for (const spot of spots) {
    const birdRoot = new THREE.Group();
    birdRoot.position.set(...spot.pos);
    birdRoot.rotation.y = spot.rotY;
    group.add(birdRoot);

    const pivot = new THREE.Group();
    birdRoot.add(pivot);

    const oid = ctx.nextObjectId();
    const batch = new StaticBatchBuilder();

    // 圓滾滾暖褐胖小鳥身體＋淺奶白肚皮＋深褐雙翅＋翹尾＋亮橘小尖喙
    batch.addSphere(0.072, 8, 6, { color: '#9D7351', objectId: oid, position: [0, 0.075, 0], scale: [0.95, 0.92, 1.18] });
    batch.addSphere(0.056, 7, 5, { color: '#F5EDE0', objectId: oid, position: [0, 0.062, 0.025], withEdges: false });
    batch.addBox(0.022, 0.052, 0.088, { color: '#6F4E37', objectId: oid, position: [-0.062, 0.075, -0.01], rotation: [0.12, 0, -0.15], withEdges: false });
    batch.addBox(0.022, 0.052, 0.088, { color: '#6F4E37', objectId: oid, position: [0.062, 0.075, -0.01], rotation: [0.12, 0, 0.15], withEdges: false });
    batch.addBox(0.036, 0.02, 0.085, { color: '#5E412D', objectId: oid, position: [0, 0.095, -0.095], rotation: [0.35, 0, 0] });
    // 小橘喙＋黑豆眼
    batch.addCone(0.018, 0.042, 5, {
      color: '#E89242',
      objectId: oid,
      position: [0, 0.088, 0.092],
      rotation: [Math.PI / 2, 0, 0],
      withEdges: false,
    });
    batch.addSphere(0.011, 5, 4, { color: '#2E2925', objectId: oid, position: [-0.036, 0.102, 0.058], withEdges: false });
    batch.addSphere(0.011, 5, 4, { color: '#2E2925', objectId: oid, position: [0.036, 0.102, 0.058], withEdges: false });

    const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
    pivot.add(built.group);
    disposables.push(built);

    const hitGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0.12, 0);
    birdRoot.add(hitMesh);
    disposables.push(hitGeo, hitMat);

    const birdRecord = { pivot, baseY: 0, phase: spot.phase, hopTimer: 0, hitMesh };
    birds.push(birdRecord);

    hitEntries.push({
      kind: 'sparrow',
      hitMesh,
      triggerReact: () => {
        birdRecord.hopTimer = 0.58;
      },
      getHeadWorldPosition: (out: THREE.Vector3) => {
        out.set(0, 0.28, 0);
        return birdRoot.localToWorld(out);
      },
    });
  }

  return {
    group,
    hitEntries,
    update: (dt: number, animTime: number, hour: number, isRaining: boolean) => {
      // 嚴格白天生態：06:00–17:30 且非大雨時現身，入夜飛回樹巢睡覺
      const isDaytime = hour >= 6.0 && hour <= 17.5 && !isRaining;
      group.visible = isDaytime;
      if (!isDaytime) return false;

      let animating = false;
      for (const b of birds) {
        if (b.hopTimer > 0) {
          b.hopTimer = Math.max(0, b.hopTimer - dt);
          const t = 1 - b.hopTimer / 0.58;
          // 啾啾雙連跳！
          const doubleHop = Math.abs(Math.sin(t * Math.PI * 2)) * 0.18;
          b.pivot.position.y = b.baseY + doubleHop;
          b.pivot.rotation.x = Math.sin(t * Math.PI * 4) * 0.25;
          animating = true;
        } else {
          // 活躍幀輕微點頭啄食（靜止 0fps 停幀自動定格）
          const peck = Math.max(0, Math.sin(animTime * 2.4 + b.phase)) * 0.018;
          b.pivot.position.y = b.baseY + peck;
          b.pivot.rotation.x = peck * 4.5;
        }
      }
      return animating;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildAnimalsManager(ctx: MeshHelperContext): AnimalsManagerHandle {
  const group = new THREE.Group();
  const shiba = buildShibaInu(ctx);
  const calico = buildCalicoCat(ctx);
  const sparrows = buildDaytimeSparrows(ctx);

  group.add(shiba.group);
  group.add(calico.group);
  group.add(sparrows.group);

  const hitEntries: AnimalHitEntry[] = [shiba.hitEntry, calico.hitEntry, ...sparrows.hitEntries];

  return {
    group,
    hitEntries,
    update: (dt: number, animTime: number, hour: number, isRaining: boolean) => {
      const a1 = shiba.update(dt, isRaining);
      const a2 = calico.update(dt);
      const a3 = sparrows.update(dt, animTime, hour, isRaining);
      return a1 || a2 || a3;
    },
    dispose: () => {
      shiba.dispose();
      calico.dispose();
      sparrows.dispose();
    },
  };
}
