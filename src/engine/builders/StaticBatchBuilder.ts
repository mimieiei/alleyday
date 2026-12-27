import * as THREE from 'three';
import {
  createToonPaperMaterial,
  type SharedSceneUniforms,
} from '../renderer/shaders/toonPaper.glsl';

export interface StaticBatchBuildOptions {
  /** Optional shared vertex-color ShaderMaterial (caller owns disposal). */
  sharedMaterial?: THREE.ShaderMaterial;
  emissiveColor?: string;
  emissiveStrength?: number;
  breezeAmp?: number;
  /** When breezeAmp > 0, OutlinePipeline Pass 2 needs a single mesh objectId to animate silhouettes. */
  breezeObjectId?: number;
  side?: THREE.Side;
}

export interface StaticBatchBuildResult {
  group: THREE.Group;
  mesh: THREE.Mesh | null;
  edges: THREE.LineSegments | null;
  material: THREE.ShaderMaterial | null;
  dispose: () => void;
}

export interface BatchPartOptions {
  color: string;
  objectId: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  withEdges?: boolean;
  edgeThreshold?: number;
}

/**
 * 靜態幾何批次合併器（落實 Phase 0 效能建議）：
 * 將整棟建築或道具的數十個靜態零件合併為：
 * - 1 個 Vertex-Color + aObjectId BufferGeometry Mesh（1 Draw Call）
 * - 1 個合併後的 EdgesGeometry(28°) LineSegments（1 Draw Call）
 * 兼顧 100% 獨立零件外輪廓與 < 60 Draw Calls 極致省電目標！
 */
export class StaticBatchBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];
  private objectIds: number[] = [];
  private edgePositions: number[] = [];

  private readonly mat4 = new THREE.Matrix4();
  private readonly normalMat3 = new THREE.Matrix3();
  private readonly posVec = new THREE.Vector3();
  private readonly rotEuler = new THREE.Euler();
  private readonly quat = new THREE.Quaternion();
  private readonly scaleVec = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();

  public addGeometry(geometry: THREE.BufferGeometry, options: BatchPartOptions): this {
    const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!nonIndexed.getAttribute('normal')) {
      nonIndexed.computeVertexNormals();
    }

    const pos = options.position ?? [0, 0, 0];
    const rot = options.rotation ?? [0, 0, 0];
    const scl = options.scale ?? [1, 1, 1];

    this.posVec.set(pos[0], pos[1], pos[2]);
    this.rotEuler.set(rot[0], rot[1], rot[2]);
    this.quat.setFromEuler(this.rotEuler);
    this.scaleVec.set(scl[0], scl[1], scl[2]);
    this.mat4.compose(this.posVec, this.quat, this.scaleVec);
    this.normalMat3.getNormalMatrix(this.mat4);

    this.tmpColor.set(options.color);

    const posAttr = nonIndexed.getAttribute('position');
    const normAttr = nonIndexed.getAttribute('normal');
    const uvAttr = nonIndexed.getAttribute('uv');

    for (let i = 0; i < posAttr.count; i++) {
      this.tmpVec.fromBufferAttribute(posAttr, i).applyMatrix4(this.mat4);
      this.positions.push(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);

      this.tmpVec.fromBufferAttribute(normAttr, i).applyMatrix3(this.normalMat3).normalize();
      this.normals.push(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);

      if (uvAttr) {
        this.uvs.push(uvAttr.getX(i), uvAttr.getY(i));
      } else {
        this.uvs.push(0, 0);
      }

      this.colors.push(this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
      this.objectIds.push(options.objectId);
    }

    if (options.withEdges !== false) {
      const edgesGeo = new THREE.EdgesGeometry(geometry, options.edgeThreshold ?? 28);
      const ePos = edgesGeo.getAttribute('position');
      for (let i = 0; i < ePos.count; i++) {
        this.tmpVec.fromBufferAttribute(ePos, i).applyMatrix4(this.mat4);
        this.edgePositions.push(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z);
      }
      edgesGeo.dispose();
    }

    nonIndexed.dispose();
    geometry.dispose();
    return this;
  }

  public addBox(w: number, h: number, d: number, options: BatchPartOptions): this {
    return this.addGeometry(new THREE.BoxGeometry(w, h, d), options);
  }

  public addCylinder(
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    options: BatchPartOptions
  ): this {
    return this.addGeometry(new THREE.CylinderGeometry(rTop, rBot, h, segs), options);
  }

  public addCone(r: number, h: number, segs: number, options: BatchPartOptions): this {
    return this.addGeometry(new THREE.ConeGeometry(r, h, segs), options);
  }

  public addSphere(r: number, wSegs: number, hSegs: number, options: BatchPartOptions): this {
    return this.addGeometry(new THREE.SphereGeometry(r, wSegs, hSegs), options);
  }

  public addDodecahedron(r: number, options: BatchPartOptions): this {
    return this.addGeometry(new THREE.DodecahedronGeometry(r, 0), options);
  }

  public get vertexCount(): number {
    return this.positions.length / 3;
  }

  public get edgeVertexCount(): number {
    return this.edgePositions.length / 3;
  }

  public build(
    sharedUniforms: SharedSceneUniforms,
    edgeMaterial: THREE.ShaderMaterial,
    options?: StaticBatchBuildOptions
  ): StaticBatchBuildResult {
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];
    let mesh: THREE.Mesh | null = null;
    let edges: THREE.LineSegments | null = null;
    let material: THREE.ShaderMaterial | null = null;

    if (this.positions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
      geo.setAttribute('aColor', new THREE.Float32BufferAttribute(this.colors, 3));
      geo.setAttribute('aObjectId', new THREE.Float32BufferAttribute(this.objectIds, 1));

      const hasCustomMatProps =
        options?.emissiveColor !== undefined ||
        options?.emissiveStrength !== undefined ||
        options?.breezeAmp !== undefined ||
        options?.side !== undefined;

      if (options?.sharedMaterial && !hasCustomMatProps) {
        material = options.sharedMaterial;
      } else {
        material = createToonPaperMaterial(sharedUniforms, {
          useVertexColor: true,
          emissiveColor: options?.emissiveColor,
          emissiveStrength: options?.emissiveStrength,
          breezeAmp: options?.breezeAmp,
          side: options?.side,
        });
        disposables.push(material);
      }

      mesh = new THREE.Mesh(geo, material);
      if (options?.breezeAmp && options.breezeObjectId !== undefined) {
        mesh.userData.objectId = options.breezeObjectId;
        mesh.userData.breezeAmp = options.breezeAmp;
      } else {
        mesh.userData.useVertexObjectId = true;
      }
      group.add(mesh);
      disposables.push(geo);
    }

    if (this.edgePositions.length > 0) {
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(this.edgePositions, 3));
      edges = new THREE.LineSegments(edgeGeo, edgeMaterial);
      edges.renderOrder = 2;
      edges.userData.isInkEdge = true;
      group.add(edges);
      disposables.push(edgeGeo);
    }

    return {
      group,
      mesh,
      edges,
      material,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }
}
