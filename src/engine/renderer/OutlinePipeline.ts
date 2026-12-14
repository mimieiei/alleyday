import * as THREE from 'three';

const ID_VERTEX_SHADER = /* glsl */ `
uniform float uBreezeEnabled;
uniform float uBreezeAmp;
uniform float uBreezeTime;

#ifdef USE_VERTEX_OID
attribute float aObjectId;
varying float vObjectId;
#endif

varying float vViewDepth;

void main() {
  #ifdef USE_VERTEX_OID
    vObjectId = aObjectId;
  #endif
  vec3 pos = position;
  if (uBreezeEnabled > 0.5 && uBreezeAmp > 0.0001) {
    float hangWeight = clamp(1.0 - uv.y, 0.0, 1.0);
    float wave = sin(uBreezeTime * 3.1 + pos.x * 4.5 + pos.z * 3.0) * 0.65
               + sin(uBreezeTime * 5.2 + pos.x * 8.0) * 0.35;
    pos.z += wave * uBreezeAmp * hangWeight * hangWeight;
    pos.y += abs(wave) * uBreezeAmp * 0.25 * hangWeight;
  }
  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vViewDepth = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;

const ID_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uIdColor;
#ifdef USE_VERTEX_OID
varying float vObjectId;
#endif
varying float vViewDepth;

void main() {
  float normDepth = clamp(vViewDepth / 65.0, 0.0, 1.0);
  #ifdef USE_VERTEX_OID
    float oid = floor(vObjectId + 0.5);
    float r = (mod(oid * 37.0, 251.0) + 4.0) / 255.0;
    float g = (mod(oid * 91.0 + 53.0, 251.0) + 4.0) / 255.0;
    gl_FragColor = vec4(r, g, normDepth, 1.0);
  #else
    gl_FragColor = vec4(uIdColor.rg, normDepth, 1.0);
  #endif
}
`;

const COMPOSITE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const COMPOSITE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tIdDepth;
uniform vec2 uResolution;
uniform float uDpr;
uniform vec3 uInkColor;
uniform float uNightFactor;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

void main() {
  vec4 base = texture2D(tColor, vUv);
  vec4 center = texture2D(tIdDepth, vUv);

  // DPR 正規化細緻外輪廓步距（1x / 2x / 3x DPR 一致均勻無黑斑）
  vec2 stepUv = (vec2(1.15) * uDpr) / max(uResolution, vec2(1.0));

  vec4 nL = texture2D(tIdDepth, vUv + vec2(-stepUv.x, 0.0));
  vec4 nR = texture2D(tIdDepth, vUv + vec2( stepUv.x, 0.0));
  vec4 nT = texture2D(tIdDepth, vUv + vec2(0.0,  stepUv.y));
  vec4 nB = texture2D(tIdDepth, vUv + vec2(0.0, -stepUv.y));

  float idDiff = 0.0;
  idDiff = max(idDiff, length(center.rg - nL.rg));
  idDiff = max(idDiff, length(center.rg - nR.rg));
  idDiff = max(idDiff, length(center.rg - nT.rg));
  idDiff = max(idDiff, length(center.rg - nB.rg));

  float alphaDiff = max(
    max(abs(center.a - nL.a), abs(center.a - nR.a)),
    max(abs(center.a - nT.a), abs(center.a - nB.a))
  );

  float depthDiff = max(
    max(abs(center.b - nL.b), abs(center.b - nR.b)),
    max(abs(center.b - nT.b), abs(center.b - nB.b))
  );

  float hasObj = max(center.a, max(max(nL.a, nR.a), max(nT.a, nB.a)));
  float outerSilhouette = smoothstep(0.35, 0.85, alphaDiff);
  float innerObjectEdge = smoothstep(0.03, 0.09, idDiff) * step(0.5, center.a) * smoothstep(0.004, 0.02, depthDiff + idDiff * 0.15);

  float edgeStrength = max(outerSilhouette * 0.90, innerObjectEdge * 0.56) * hasObj;

  vec3 inkSrgb = pow(max(uInkColor, vec3(0.0)), vec3(1.0 / 2.2));
  vec3 col = mix(base.rgb, inkSrgb, clamp(edgeStrength, 0.0, 0.92));

  // 全畫面像素級溫潤手工手帳紙纖維柔化
  float grain = (hash21(floor(gl_FragCoord.xy)) - 0.5) * mix(0.015, 0.009, uNightFactor);
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class OutlinePipeline {
  private colorTarget: THREE.WebGLRenderTarget;
  private idTarget: THREE.WebGLRenderTarget;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private compositeMat: THREE.ShaderMaterial;
  private quadMesh: THREE.Mesh;
  private idMaterialCache = new Map<string, THREE.ShaderMaterial>();
  private batchedIdMaterial: THREE.ShaderMaterial;
  private width = 1;
  private height = 1;
  private clearColorTemp = new THREE.Color();

  constructor(
    private inkColorUniform: { value: THREE.Color },
    private nightFactorUniform: { value: number },
    private breezeEnabledUniform: { value: number },
    private breezeTimeUniform: { value: number }
  ) {
    this.colorTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });

    this.idTarget = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    });

    this.batchedIdMaterial = new THREE.ShaderMaterial({
      defines: { USE_VERTEX_OID: 1 },
      uniforms: {
        uIdColor: { value: new THREE.Vector3(0, 0, 0) },
        uBreezeEnabled: { value: 0 },
        uBreezeAmp: { value: 0 },
        uBreezeTime: { value: 0 },
      },
      vertexShader: ID_VERTEX_SHADER,
      fragmentShader: ID_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.colorTarget.texture },
        tIdDepth: { value: this.idTarget.texture },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uDpr: { value: 1 },
        uInkColor: this.inkColorUniform,
        uNightFactor: this.nightFactorUniform,
      },
      vertexShader: COMPOSITE_VERTEX_SHADER,
      fragmentShader: COMPOSITE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(quadGeo, this.compositeMat);
    this.postScene.add(this.quadMesh);
  }

  private getIdMaterial(objectId: number, breezeAmp: number): THREE.ShaderMaterial {
    const key = `${objectId}_${breezeAmp.toFixed(3)}`;
    let mat = this.idMaterialCache.get(key);
    if (!mat) {
      const r = ((objectId * 37) % 251 + 4) / 255;
      const g = ((objectId * 91 + 53) % 251 + 4) / 255;
      mat = new THREE.ShaderMaterial({
        uniforms: {
          uIdColor: { value: new THREE.Vector3(r, g, 0) },
          uBreezeEnabled: this.breezeEnabledUniform,
          uBreezeAmp: { value: breezeAmp },
          uBreezeTime: this.breezeTimeUniform,
        },
        vertexShader: ID_VERTEX_SHADER,
        fragmentShader: ID_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
      });
      this.idMaterialCache.set(key, mat);
    }
    return mat;
  }

  public setSize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.width = Math.max(1, Math.floor(cssWidth * dpr));
    this.height = Math.max(1, Math.floor(cssHeight * dpr));

    this.colorTarget.setSize(this.width, this.height);
    this.idTarget.setSize(this.width, this.height);
    this.compositeMat.uniforms.uResolution.value.set(this.width, this.height);
    this.compositeMat.uniforms.uDpr.value = dpr;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    bgColor: THREE.Color,
    outputTarget: THREE.WebGLRenderTarget | null = null
  ): number {
    let totalDrawCalls = 0;

    // Pass 1: 完整色彩場景渲染至 colorTarget
    renderer.setRenderTarget(this.colorTarget);
    renderer.setClearColor(bgColor, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    totalDrawCalls += renderer.info.render.calls;

    // Pass 2: ObjectID + Depth 渲染至 idTarget（try/finally 保證任何錯誤下必定還原材質與可見度）
    const hiddenObjects: THREE.Object3D[] = [];
    const swappedMeshes: Array<{ mesh: THREE.Mesh; origMat: THREE.Material | THREE.Material[] }> = [];

    try {
      scene.traverse((obj) => {
        if (!obj.visible) return;
        if (obj instanceof THREE.Mesh) {
          if (obj.userData.useVertexObjectId) {
            swappedMeshes.push({ mesh: obj, origMat: obj.material });
            obj.material = this.batchedIdMaterial;
          } else {
            const rawOid: unknown = obj.userData.objectId;
            if (typeof rawOid === 'number' && rawOid > 0) {
              const rawBreeze: unknown = obj.userData.breezeAmp;
              const breezeAmp = typeof rawBreeze === 'number' ? rawBreeze : 0;
              swappedMeshes.push({ mesh: obj, origMat: obj.material });
              obj.material = this.getIdMaterial(rawOid, breezeAmp);
            } else {
              hiddenObjects.push(obj);
              obj.visible = false;
            }
          }
        } else if (obj instanceof THREE.LineSegments || obj instanceof THREE.Points) {
          hiddenObjects.push(obj);
          obj.visible = false;
        }
      });

      renderer.setRenderTarget(this.idTarget);
      this.clearColorTemp.setRGB(0, 0, 0);
      renderer.setClearColor(this.clearColorTemp, 0);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      totalDrawCalls += renderer.info.render.calls;
    } finally {
      for (const item of swappedMeshes) {
        item.mesh.material = item.origMat;
      }
      for (const obj of hiddenObjects) {
        obj.visible = true;
      }
    }

    // Pass 3: 全螢幕外輪廓與紙紋合成至畫面或離屏快照目標
    renderer.setRenderTarget(outputTarget);
    renderer.render(this.postScene, this.postCamera);
    totalDrawCalls += renderer.info.render.calls;

    return totalDrawCalls;
  }

  public dispose(): void {
    this.colorTarget.dispose();
    this.idTarget.dispose();
    this.quadMesh.geometry.dispose();
    this.compositeMat.dispose();
    this.batchedIdMaterial.dispose();
    for (const mat of this.idMaterialCache.values()) {
      mat.dispose();
    }
    this.idMaterialCache.clear();
  }
}
