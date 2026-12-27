import * as THREE from 'three';
import type { EngineLocale, PublicPropId, SlotStatus } from '../types';
import {
  BULLETIN_BOARD_POSITION,
  PUBLIC_PROP_POSITIONS,
  STREET_SLOT_POSITIONS,
} from '../recipes/streetSlots';
import { StaticBatchBuilder } from './StaticBatchBuilder';
import {
  addStylizedPart,
  buildOrangeCat,
  type MeshHelperContext,
  type OrangeCatHandle,
} from './PropsBuilder';

/**
 * 固定免費「街角公佈欄」（有便條時貼上迷你黃紙片，支援點擊）
 */
export interface BulletinBoardHandle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  setNoteCount: (count: number) => void;
  getWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

export function buildBulletinBoard(ctx: MeshHelperContext): BulletinBoardHandle {
  const group = new THREE.Group();
  group.position.set(...BULLETIN_BOARD_POSITION);
  const oid = ctx.nextObjectId();
  const batch = new StaticBatchBuilder();

  // 兩支原木立柱＋木質小雨遮＋軟木公佈板面
  batch.addBox(0.08, 1.24, 0.08, { color: '#8C6242', objectId: oid, position: [-0.46, 0.62, 0] });
  batch.addBox(0.08, 1.24, 0.08, { color: '#8C6242', objectId: oid, position: [0.46, 0.62, 0] });
  batch.addBox(0.98, 0.66, 0.06, { color: '#A67A52', objectId: oid, position: [0, 0.90, 0] });
  batch.addBox(0.86, 0.54, 0.025, { color: '#D7B98E', objectId: oid, position: [0, 0.90, 0.032], withEdges: false });
  // 小斜木屋頂（適度出挑不遮擋上方軟木板面）
  batch.addBox(1.12, 0.065, 0.24, { color: '#6D8B74', objectId: oid, position: [0, 1.28, 0.02], rotation: [0.16, 0, 0] });
  // 底座花槽小草
  batch.addBox(0.92, 0.14, 0.22, { color: '#C47B5A', objectId: oid, position: [0, 0.07, 0] });
  batch.addDodecahedron(0.11, { color: '#7A9A7E', objectId: oid, position: [-0.28, 0.20, 0] });
  batch.addDodecahedron(0.10, { color: '#6D8B74', objectId: oid, position: [0.26, 0.19, 0.02] });

  const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  group.add(built.group);

  // 最多顯示 5 張清晰可愛之歪斜迷你便利貼（單一批次 + drawRange 動態控制，25 Draw Calls → 3 Draw Calls）
  const noteColors = ['#FFE066', '#FFD1A9', '#FFF099', '#D9ECC7', '#FFE066'];
  const noteOffsets: Array<[number, number, number]> = [
    [-0.14, 0.87, -0.09],
    [0.18, 0.85, 0.08],
    [-0.26, 0.72, 0.07],
    [0.04, 0.73, -0.06],
    [0.27, 0.72, -0.10],
  ];
  const notesBatch = new StaticBatchBuilder();
  const noteVertexEnds: number[] = [];
  const noteEdgeEnds: number[] = [];

  for (let i = 0; i < noteOffsets.length; i++) {
    const [nx, ny, rotZ] = noteOffsets[i];
    notesBatch.addBox(0.185, 0.185, 0.022, {
      color: noteColors[i],
      objectId: ctx.nextObjectId(),
      position: [nx, ny, 0.056],
      rotation: [0, 0, rotZ],
    });
    const pinX = nx - Math.sin(rotZ) * 0.065;
    const pinY = ny + Math.cos(rotZ) * 0.065;
    notesBatch.addSphere(0.024, 6, 5, {
      color: '#D95B43',
      objectId: ctx.nextObjectId(),
      position: [pinX, pinY, 0.072],
      withEdges: false,
    });
    noteVertexEnds.push(notesBatch.vertexCount);
    noteEdgeEnds.push(notesBatch.edgeVertexCount);
  }

  const notesBuilt = notesBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    emissiveColor: '#FFE8A0',
    emissiveStrength: 0.16,
  });
  notesBuilt.group.visible = false;
  group.add(notesBuilt.group);

  const hitGeo = new THREE.BoxGeometry(1.25, 1.45, 0.65);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.72, 0.05);
  hitMesh.userData.isBulletinHitbox = true;
  group.add(hitMesh);

  return {
    group,
    hitMesh,
    setNoteCount: (count: number) => {
      const visibleCount = Math.min(noteOffsets.length, Math.max(0, count));
      if (visibleCount === 0) {
        notesBuilt.group.visible = false;
        return;
      }
      notesBuilt.group.visible = true;
      notesBuilt.mesh?.geometry.setDrawRange(0, noteVertexEnds[visibleCount - 1]);
      notesBuilt.edges?.geometry.setDrawRange(0, noteEdgeEnds[visibleCount - 1]);
    },
    getWorldPosition: (out: THREE.Vector3) => {
      return out.set(BULLETIN_BOARD_POSITION[0], 1.15, BULLETIN_BOARD_POSITION[2]);
    },
    dispose: () => {
      built.dispose();
      notesBuilt.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}

/**
 * 空槽位可愛「木質招租空地」（木質矮圍籬＋手寫感招租小木牌＋零星小花草）
 */
export interface VacantLotHandle {
  slotIndex: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  setVisible: (visible: boolean, status?: Exclude<SlotStatus, 'occupied'>) => void;
  setLocale: (locale: EngineLocale) => void;
  getAnchorWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

const VACANT_SIGN_COPY: Record<EngineLocale, { title: string; sub: string }> = {
  'zh-TW': { title: '招租中', sub: '＋ 點此開新店' },
  ja: { title: '募集中', sub: '＋ 新規出店' },
  en: { title: 'FOR RENT', sub: '+ Open Shop' },
};

export function buildVacantLot(slotIndex: number, ctx: MeshHelperContext): VacantLotHandle {
  const pos = STREET_SLOT_POSITIONS[slotIndex];
  const group = new THREE.Group();
  group.position.set(...pos);

  const oid = ctx.nextObjectId();
  const batch = new StaticBatchBuilder();

  // 柔和草皮空地薄墊＋兩塊可愛小踏腳石
  batch.addBox(2.04, 0.04, 1.72, { color: '#CDD6BE', objectId: oid, position: [0, 0.02, 0.05] });
  batch.addCylinder(0.18, 0.20, 0.03, 7, { color: '#DCD4C6', objectId: oid, position: [-0.28, 0.045, 0.56], withEdges: false });
  batch.addCylinder(0.14, 0.16, 0.03, 7, { color: '#D6CEBF', objectId: oid, position: [0.12, 0.045, 0.66], withEdges: false });

  // 三邊可愛木質矮圍籬
  const fenceColor = '#D8C3A5';
  const postColor = '#B6946E';
  for (let i = -2; i <= 2; i++) {
    batch.addBox(0.065, 0.36, 0.065, { color: postColor, objectId: oid, position: [i * 0.46, 0.20, -0.76] });
  }
  batch.addBox(1.94, 0.055, 0.035, { color: fenceColor, objectId: oid, position: [0, 0.28, -0.76] });
  batch.addBox(1.94, 0.055, 0.035, { color: fenceColor, objectId: oid, position: [0, 0.14, -0.76] });

  for (const sx of [-0.94, 0.94]) {
    for (const sz of [-0.24, 0.34, 0.82]) {
      batch.addBox(0.065, 0.36, 0.065, { color: postColor, objectId: oid, position: [sx, 0.20, sz] });
    }
    batch.addBox(0.035, 0.055, 1.56, { color: fenceColor, objectId: oid, position: [sx, 0.28, 0.04] });
    batch.addBox(0.035, 0.055, 1.56, { color: fenceColor, objectId: oid, position: [sx, 0.14, 0.04] });
  }

  // 更豐富的溫馨野花與小灌木群（消除空地空虛感，保持清新手帳留白）
  const flowerCols = ['#FFE066', '#F4CEC9', '#FFF6DF', '#D4C4E2', '#FFE066', '#F4CEC9'];
  const gardenSpots: Array<[number, number, number, string]> = [
    [-0.64, -0.44, 1.15, '#7A9A7E'],
    [0.60, -0.46, 1.05, '#6D8B74'],
    [-0.62, 0.42, 0.92, '#87A688'],
    [0.58, 0.44, 1.10, '#7A9A7E'],
    [-0.22, -0.52, 0.88, '#87A688'],
    [0.26, -0.48, 0.95, '#6D8B74'],
  ];
  gardenSpots.forEach(([fx, fz, s, bushCol], idx) => {
    batch.addDodecahedron(0.115 * s, { color: bushCol, objectId: oid, position: [fx, 0.10, fz] });
    batch.addSphere(0.038 * s, 5, 4, {
      color: flowerCols[idx % flowerCols.length],
      objectId: oid,
      position: [fx + 0.05, 0.18 * s, fz + 0.04],
      withEdges: false,
    });
    batch.addSphere(0.03 * s, 5, 4, {
      color: flowerCols[(idx + 2) % flowerCols.length],
      objectId: oid,
      position: [fx - 0.05, 0.16 * s, fz - 0.03],
      withEdges: false,
    });
  });

  // 中央手寫感「招租中 / 募集中 / FOR RENT」小木牌支架
  batch.addCylinder(0.028, 0.032, 0.62, 6, { color: '#8C6242', objectId: oid, position: [0, 0.32, 0.14] });
  batch.addBox(0.62, 0.36, 0.045, { color: '#F3E7D3', objectId: ctx.nextObjectId(), position: [0, 0.62, 0.15], rotation: [-0.08, 0, 0.03] });

  const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  group.add(built.group);

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const c2d = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const redrawSign = (locale: EngineLocale) => {
    if (!c2d) return;
    const copy = VACANT_SIGN_COPY[locale];
    c2d.clearRect(0, 0, 160, 96);
    c2d.fillStyle = '#F3E7D3';
    c2d.fillRect(0, 0, 160, 96);
    c2d.strokeStyle = '#2E2925';
    c2d.lineWidth = 6;
    c2d.strokeRect(5, 5, 150, 86);

    const fontStack =
      "'Hiragino Maru Gothic ProN', 'Yu Gothic', 'PingFang TC', 'Noto Sans JP', 'Noto Sans TC', sans-serif";
    c2d.fillStyle = '#6D8B74';
    c2d.font = `800 ${locale === 'en' ? 24 : 30}px ${fontStack}`;
    c2d.textAlign = 'center';
    c2d.textBaseline = 'middle';
    c2d.fillText(copy.title, 80, 38);

    c2d.fillStyle = '#8C6242';
    c2d.font = `700 ${locale === 'en' ? 17 : 18}px ${fontStack}`;
    c2d.fillText(copy.sub, 80, 70);
    tex.needsUpdate = true;
  };
  redrawSign('zh-TW');

  const signMat = new THREE.MeshBasicMaterial({ map: tex });
  const signGeo = new THREE.PlaneGeometry(0.58, 0.33);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0, 0.62, 0.178);
  signMesh.rotation.set(-0.08, 0, 0.03);
  group.add(signMesh);

  const hitGeo = new THREE.BoxGeometry(2.05, 0.95, 1.75);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.45, 0.05);
  hitMesh.userData.vacantSlotIndex = slotIndex;
  group.add(hitMesh);

  return {
    slotIndex,
    group,
    hitMesh,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setLocale: (locale: EngineLocale) => {
      redrawSign(locale);
    },
    getAnchorWorldPosition: (out: THREE.Vector3) => {
      return out.set(pos[0], 1.15, pos[2] + 0.15);
    },
    dispose: () => {
      built.dispose();
      tex.dispose();
      signMat.dispose();
      signGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}

/**
 * 4 件全街公共小物管理器（5:lamp, 15:bench, 35:cat, 70:vending）
 */
export interface PublicPropsHandle {
  group: THREE.Group;
  cat: OrangeCatHandle;
  setUnlockedProps: (props: PublicPropId[]) => void;
  update: (
    dt: number,
    lampGlow: number,
    nightFactor: number,
    openShopXs: number[]
  ) => { catAnimating: boolean; lampActive: boolean; vendingActive: boolean };
  dispose: () => void;
}

export function buildPublicProps(ctx: MeshHelperContext): PublicPropsHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. 復古街角路燈群（5 次點燈解鎖；3 顆發光燈罩合併為單一批次，9 DC → 3 DC）
  const lampsGroup = new THREE.Group();
  const lampBatch = new StaticBatchBuilder();
  const lampGlassBatch = new StaticBatchBuilder();
  for (const pos of PUBLIC_PROP_POSITIONS.lamps) {
    const oid = ctx.nextObjectId();
    const [x, , z] = pos;
    lampBatch.addCylinder(0.085, 0.125, 0.22, 8, { color: '#3B4044', objectId: oid, position: [x, 0.11, z] });
    lampBatch.addCylinder(0.03, 0.042, 1.92, 8, { color: '#43494E', objectId: oid, position: [x, 1.18, z] });
    lampBatch.addBox(0.048, 0.048, 0.40, { color: '#3B4044', objectId: oid, position: [x, 2.12, z + 0.17] });
    lampBatch.addCone(0.17, 0.095, 6, { color: '#3B4044', objectId: oid, position: [x, 2.06, z + 0.34] });

    lampGlassBatch.addCylinder(0.105, 0.075, 0.17, 6, {
      color: '#EDE4D3',
      objectId: oid,
      position: [x, 1.93, z + 0.34],
    });
  }
  const lampBuilt = lampBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  const lampGlassBuilt = lampGlassBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    emissiveColor: '#FFD678',
    emissiveStrength: 0,
  });
  lampsGroup.add(lampBuilt.group, lampGlassBuilt.group);
  group.add(lampsGroup);
  disposables.push(lampBuilt, lampGlassBuilt);

  // 2. 街角木質長椅（15 次點燈解鎖）
  const benchGroup = new THREE.Group();
  benchGroup.position.set(...PUBLIC_PROP_POSITIONS.bench);
  const benchBatch = new StaticBatchBuilder();
  const oidBench = ctx.nextObjectId();
  // 鑄鐵兩側椅腳＋扶手
  for (const bx of [-0.46, 0.46]) {
    benchBatch.addBox(0.05, 0.26, 0.34, { color: '#3A3E42', objectId: oidBench, position: [bx, 0.13, 0] });
    benchBatch.addBox(0.045, 0.36, 0.045, { color: '#3A3E42', objectId: oidBench, position: [bx, 0.36, -0.15] });
  }
  // 溫潤原木椅面與靠背木條
  benchBatch.addBox(1.12, 0.05, 0.14, { color: '#B88A60', objectId: oidBench, position: [0, 0.27, 0.08] });
  benchBatch.addBox(1.12, 0.05, 0.14, { color: '#B08056', objectId: oidBench, position: [0, 0.27, -0.07] });
  benchBatch.addBox(1.12, 0.11, 0.045, { color: '#B88A60', objectId: oidBench, position: [0, 0.48, -0.15], rotation: [-0.15, 0, 0] });
  // 旁側迷你小花盆
  benchBatch.addCylinder(0.08, 0.06, 0.12, 7, { color: '#C47B5A', objectId: oidBench, position: [0.72, 0.06, 0] });
  benchBatch.addDodecahedron(0.10, { color: '#7A9A7E', objectId: oidBench, position: [0.72, 0.17, 0] });
  const benchBuilt = benchBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  benchGroup.add(benchBuilt.group);
  group.add(benchGroup);
  disposables.push(benchBuilt);

  // 3. 騎樓打盹幾何小胖橘貓（35 次點燈解鎖）
  const cat = buildOrangeCat(ctx, true);
  group.add(cat.group);
  disposables.push(cat);

  // 4. 台式復古暖光自動販賣機（70 次點燈解鎖；機身與兩排汽水罐合併為單一靜態批次）
  const vendingGroup = new THREE.Group();
  vendingGroup.position.set(...PUBLIC_PROP_POSITIONS.vending);
  const vendBatch = new StaticBatchBuilder();
  const oidVend = ctx.nextObjectId();
  // 莫蘭迪復古白紅機身
  vendBatch.addBox(0.72, 1.32, 0.48, { color: '#F2EBE0', objectId: oidVend, position: [0, 0.66, 0] });
  vendBatch.addBox(0.73, 0.28, 0.49, { color: '#C95D4B', objectId: oidVend, position: [0, 0.16, 0], withEdges: false });
  vendBatch.addBox(0.74, 0.14, 0.50, { color: '#C95D4B', objectId: oidVend, position: [0, 1.25, 0] });
  // 下方取物口
  vendBatch.addBox(0.46, 0.18, 0.04, { color: '#3B3F45', objectId: oidVend, position: [-0.04, 0.20, 0.24] });
  // 投幣區按鈕條
  vendBatch.addBox(0.11, 0.22, 0.03, { color: '#6E747B', objectId: oidVend, position: [0.24, 0.55, 0.24] });
  // 兩排彩色迷你汽水罐（直接併入主批次，零額外 Draw Call）
  const canColors = ['#D95B43', '#6D8B74', '#E8A854', '#5B7C99', '#D95B43'];
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 5; c++) {
      vendBatch.addCylinder(0.032, 0.032, 0.10, 6, {
        color: canColors[(c + row * 2) % canColors.length],
        objectId: oidVend,
        position: [-0.18 + c * 0.09, 0.78 + row * 0.21, 0.26],
        withEdges: false,
      });
    }
  }
  const vendBuilt = vendBatch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
    sharedMaterial: ctx.batchMaterial,
  });
  vendingGroup.add(vendBuilt.group);
  disposables.push(vendBuilt);

  // 發光飲料櫥窗（暖白微亮）
  const vendGlass = addStylizedPart(vendingGroup, new THREE.BoxGeometry(0.56, 0.52, 0.03), ctx, {
    color: '#FFF4DC',
    objectId: oidVend,
    position: [0, 0.90, 0.235],
    emissiveColor: '#FFE8B0',
    emissiveStrength: 0.5,
  });
  disposables.push(vendGlass.mesh.geometry, vendGlass.material);
  group.add(vendingGroup);

  let unlocked = new Set<PublicPropId>();

  return {
    group,
    cat,
    setUnlockedProps: (props: PublicPropId[]) => {
      unlocked = new Set(props);
      lampsGroup.visible = unlocked.has('lamp');
      benchGroup.visible = unlocked.has('bench');
      cat.setVisible(unlocked.has('cat'));
      vendingGroup.visible = unlocked.has('vending');
    },
    update: (dt: number, lampGlow: number, nightFactor: number, openShopXs: number[]) => {
      const lampActive = unlocked.has('lamp');
      const vendingActive = unlocked.has('vending');

      if (lampActive && lampGlassBuilt.material) {
        lampGlassBuilt.material.uniforms.uEmissiveStrength.value = THREE.MathUtils.clamp(lampGlow, 0, 1);
      }
      if (vendingActive) {
        vendGlass.material.uniforms.uEmissiveStrength.value = THREE.MathUtils.lerp(0.35, 0.92, nightFactor);
      }

      let catAnimating = false;
      if (unlocked.has('cat')) {
        if (openShopXs.length > 0) {
          // 挑選距離橘貓最近的一間營業中店鋪暖光毯小跑過去打盹
          let bestX = openShopXs[0];
          let bestDist = Infinity;
          for (const sx of openShopXs) {
            const d = Math.abs(sx - cat.group.position.x);
            if (d < bestDist) {
              bestDist = d;
              bestX = sx;
            }
          }
          cat.setWarmDestination(bestX - 0.12, 1.02);
          cat.setTargetWarm(true);
        } else {
          cat.setTargetWarm(false);
        }
        catAnimating = cat.update(dt);
      }

      return { catAnimating, lampActive, vendingActive };
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 全街亮燈跨巷暖串燈（嚴格防罪惡感規則：未全亮時完全隱藏，絕不顯示暗掉的燈泡或空電線！）
 */
export interface StreetStringLightsHandle {
  group: THREE.Group;
  setActive: (active: boolean, occupiedSlots: number[]) => void;
  update: (dt: number, nightFactor: number) => boolean;
  dispose: () => void;
}

export function buildStreetStringLights(ctx: MeshHelperContext): StreetStringLightsHandle {
  const group = new THREE.Group();
  group.visible = false;

  const wireMat = new THREE.LineBasicMaterial({ color: 0x3b3532, transparent: true, opacity: 0.72 });
  const bulbGeo = new THREE.SphereGeometry(0.068, 7, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0 });

  let wireLine: THREE.Line | null = null;
  let bulbsInst: THREE.InstancedMesh | null = null;
  let active = false;
  let fade = 0;
  let cachedSignature = '';

  const rebuildSpan = (occupiedSlots: number[]) => {
    const sorted = [...occupiedSlots].sort((a, b) => a - b);
    const sig = sorted.join(',');
    if (sig === cachedSignature) return;
    cachedSignature = sig;

    if (wireLine) {
      group.remove(wireLine);
      wireLine.geometry.dispose();
      wireLine = null;
    }
    if (bulbsInst) {
      group.remove(bulbsInst);
      bulbsInst.dispose();
      bulbsInst = null;
    }

    if (sorted.length < 1) return;

    const minSlot = sorted[0];
    const maxSlot = sorted[sorted.length - 1];
    const startX = STREET_SLOT_POSITIONS[minSlot][0] - 1.1;
    const endX = STREET_SLOT_POSITIONS[maxSlot][0] + 1.1;
    const segments = Math.max(1, maxSlot - minSlot + 1);
    const spanLen = endX - startX;

    const curvePoints: THREE.Vector3[] = [];
    const bulbPositions: THREE.Vector3[] = [];
    const totalSamples = segments * 10;

    for (let i = 0; i <= totalSamples; i++) {
      const u = i / totalSamples;
      const x = startX + u * spanLen;
      const segU = (u * segments) % 1;
      const sag = Math.sin(segU * Math.PI) * 0.28;
      const y = 2.68 - sag;
      const z = 0.78 + Math.sin(u * Math.PI) * 0.22;
      const pt = new THREE.Vector3(x, y, z);
      curvePoints.push(pt);
      if (i > 0 && i < totalSamples && i % 2 === 0) {
        bulbPositions.push(pt.clone().add(new THREE.Vector3(0, -0.055, 0)));
      }
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePoints);
    wireLine = new THREE.Line(lineGeo, wireMat);
    wireLine.renderOrder = 3;
    group.add(wireLine);

    if (bulbPositions.length > 0) {
      const inst = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
      const dummy = new THREE.Object3D();
      const palette = [new THREE.Color('#FFE082'), new THREE.Color('#FFC66B'), new THREE.Color('#FFF2C6')];
      bulbPositions.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.scale.setScalar(idx % 2 === 0 ? 1.05 : 0.88);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        inst.setColorAt(idx, palette[idx % palette.length]);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.renderOrder = 4;
      bulbsInst = inst;
      group.add(inst);
    }
  };

  void ctx;

  return {
    group,
    setActive: (isActive: boolean, occupiedSlots: number[]) => {
      active = isActive && occupiedSlots.length > 0;
      if (active) {
        rebuildSpan(occupiedSlots);
      } else {
        fade = 0;
        group.visible = false;
      }
    },
    update: (dt: number, nightFactor: number) => {
      if (!active) {
        group.visible = false;
        return false;
      }
      group.visible = true;
      let animating = false;
      if (fade < 1) {
        fade = Math.min(1, fade + dt * 1.8);
        animating = true;
      }
      wireMat.opacity = fade * THREE.MathUtils.lerp(0.65, 0.82, nightFactor);
      bulbMat.opacity = fade * THREE.MathUtils.lerp(0.88, 1.0, nightFactor);
      return animating;
    },
    dispose: () => {
      if (wireLine) wireLine.geometry.dispose();
      if (bulbsInst) bulbsInst.dispose();
      wireMat.dispose();
      bulbGeo.dispose();
      bulbMat.dispose();
    },
  };
}

/**
 * Lv.3+ 營業中店門口極簡膠囊排隊小人（上限 ≤ 8 隻，規格書 5.4）
 */
export interface StreetVisitorsHandle {
  group: THREE.Group;
  syncTargets: (lv3OpenShopXs: number[]) => void;
  update: (animTime: number) => void;
  dispose: () => void;
}

export function buildStreetVisitors(ctx: MeshHelperContext): StreetVisitorsHandle {
  const group = new THREE.Group();
  const maxVisitors = 8;
  const coatColors = ['#6D8B74', '#C46D5E', '#5B7387', '#D49A5A', '#8E7A65', '#7A8B95'];
  const disposables: Array<{ dispose: () => void }> = [];
  const visitors: Array<{ pivot: THREE.Group; baseX: number; baseZ: number; phase: number; active: boolean }> = [];

  for (let i = 0; i < maxVisitors; i++) {
    const pivot = new THREE.Group();
    pivot.visible = false;
    const oid = ctx.nextObjectId();
    const batch = new StaticBatchBuilder();

    // 可愛低飽和膠囊外套身體
    batch.addCylinder(0.085, 0.11, 0.28, 8, {
      color: coatColors[i % coatColors.length],
      objectId: oid,
      position: [0, 0.16, 0],
    });
    // 圓暖白小頭＋小帽沿/髮頂
    batch.addSphere(0.088, 8, 6, { color: '#F3DEC8', objectId: oid, position: [0, 0.36, 0] });
    batch.addSphere(0.09, 7, 5, {
      color: i % 2 === 0 ? '#3E3632' : '#6B4F3D',
      objectId: oid,
      position: [0, 0.39, -0.015],
      scale: [1, 0.72, 1],
      withEdges: false,
    });

    const built = batch.build(ctx.sharedUniforms, ctx.edgeMaterial, {
      sharedMaterial: ctx.batchMaterial,
    });
    pivot.add(built.group);
    disposables.push(built);
    group.add(pivot);

    visitors.push({
      pivot,
      baseX: 0,
      baseZ: 0.95,
      phase: i * 1.15,
      active: false,
    });
  }

  return {
    group,
    syncTargets: (lv3OpenShopXs: number[]) => {
      let idx = 0;
      for (const sx of lv3OpenShopXs) {
        const countForShop = Math.min(2, maxVisitors - idx);
        for (let k = 0; k < countForShop; k++) {
          const v = visitors[idx++];
          v.active = true;
          v.baseX = sx + (k === 0 ? 0.56 : 0.88);
          v.baseZ = 0.86 + k * 0.20;
          v.pivot.position.set(v.baseX, 0, v.baseZ);
          v.pivot.rotation.y = k === 0 ? -0.35 : -0.65;
          v.pivot.visible = true;
        }
        if (idx >= maxVisitors) break;
      }
      for (; idx < maxVisitors; idx++) {
        visitors[idx].active = false;
        visitors[idx].pivot.visible = false;
      }
    },
    update: (animTime: number) => {
      // 僅於活躍幀微幅愉快點頭跳動，靜止 0fps 時優雅定格
      for (const v of visitors) {
        if (!v.active) continue;
        const hop = Math.abs(Math.sin(animTime * 2.2 + v.phase)) * 0.032;
        v.pivot.position.y = hop;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
