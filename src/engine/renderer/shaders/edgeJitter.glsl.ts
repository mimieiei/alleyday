import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
uniform float uJitterAmount;
uniform float uBreezeEnabled;
uniform float uBreezeAmp;
uniform float uBreezeTime;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 pos = position;

  // 若為隨風擺動之物件，邊線同步微擺避免分離
  if (uBreezeEnabled > 0.5 && uBreezeAmp > 0.0001) {
    float wave = sin(uBreezeTime * 3.1 + pos.x * 4.5 + pos.z * 3.0) * 0.65;
    pos.z += wave * uBreezeAmp * 0.5;
  }

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);

  // 靜態確定性世界座標微抖動（不隨時間亂跳，保留手繪沾水筆自然抖動感）
  vec3 q = floor(worldPos.xyz * 48.0 + 0.5);
  vec3 jitter = vec3(
    hash31(q + vec3(1.7, 0.0, 0.0)) - 0.5,
    hash31(q + vec3(0.0, 2.3, 0.0)) - 0.5,
    hash31(q + vec3(0.0, 0.0, 3.1)) - 0.5
  ) * uJitterAmount;

  worldPos.xyz += jitter;
  vec4 clipPos = projectionMatrix * viewMatrix * worldPos;
  // 微量 Depth Bias 防止與模型表面 Z-fighting 造成斷線
  clipPos.z -= 0.0012 * clipPos.w;
  gl_Position = clipPos;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uInkColor;
uniform float uOpacity;

void main() {
  vec3 srgb = pow(max(uInkColor, vec3(0.0)), vec3(1.0 / 2.2));
  gl_FragColor = vec4(srgb, uOpacity);
}
`;

export function createEdgeJitterMaterial(options: {
  inkColorUniform: { value: THREE.Color };
  breezeEnabledUniform?: { value: number };
  breezeTimeUniform?: { value: number };
  breezeAmp?: number;
  jitterAmount?: number;
  opacity?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInkColor: options.inkColorUniform,
      uJitterAmount: { value: options.jitterAmount ?? 0.0045 },
      uOpacity: { value: options.opacity ?? 0.92 },
      uBreezeEnabled: options.breezeEnabledUniform ?? { value: 0.0 },
      uBreezeAmp: { value: options.breezeAmp ?? 0.0 },
      uBreezeTime: options.breezeTimeUniform ?? { value: 0.0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * 依據規格書 8.1：以 EdgesGeometry(28°) 為硬邊幾何產生靜態微抖動暖炭棕墨線
 */
export function buildJitterEdges(
  geometry: THREE.BufferGeometry,
  material: THREE.ShaderMaterial,
  thresholdAngle = 28
): THREE.LineSegments {
  const edgesGeo = new THREE.EdgesGeometry(geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edgesGeo, material);
  lines.renderOrder = 2;
  lines.userData.isInkEdge = true;
  return lines;
}
