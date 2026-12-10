import * as THREE from 'three';

export interface SharedSceneUniforms {
  uSunDir: { value: THREE.Vector3 };
  uSunTint: { value: THREE.Color };
  uSunIntensity: { value: number };
  uAmbientTint: { value: THREE.Color };
  uAmbientIntensity: { value: number };
  uNightFactor: { value: number };
  uInkColor: { value: THREE.Color };
  uHatchingEnabled: { value: number };
  uBreezeEnabled: { value: number };
  uBreezeTime: { value: number };
  /** 6 槽位暖光座標與強度（替代動態 PointLight） */
  uSlotLightX: { value: number[] };
  uSlotLightStrength: { value: number[] };
  uLampX: { value: number[] };
  uLampLightStrength: { value: number };
}

const VERTEX_SHADER = /* glsl */ `
uniform float uBreezeEnabled;
uniform float uBreezeAmp;
uniform float uBreezeTime;
uniform float uUseVertexColor;

#ifdef USE_BATCH_COLOR
attribute vec3 aColor;
#endif

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

void main() {
  vUv = uv;
  #ifdef USE_BATCH_COLOR
    vColor = aColor;
  #else
    vColor = vec3(1.0);
  #endif

  vec3 pos = position;

  // [Stretch B] 帆布雨棚下擺 / 暖簾 8 行微風頂點擺動（靜止時 uBreezeTime 停止推進）
  if (uBreezeEnabled > 0.5 && uBreezeAmp > 0.0001) {
    float hangWeight = clamp(1.0 - uv.y, 0.0, 1.0);
    float wave = sin(uBreezeTime * 3.1 + pos.x * 4.5 + pos.z * 3.0) * 0.65
               + sin(uBreezeTime * 5.2 + pos.x * 8.0) * 0.35;
    pos.z += wave * uBreezeAmp * hangWeight * hangWeight;
    pos.y += abs(wave) * uBreezeAmp * 0.25 * hangWeight;
  }

  vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBaseColor;
uniform vec3 uStripeColor;
uniform float uUseStripes;
uniform float uStripeFreq;
uniform float uUseVertexColor;
uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform float uSunIntensity;
uniform vec3 uAmbientTint;
uniform float uAmbientIntensity;
uniform float uNightFactor;
uniform vec3 uInkColor;
uniform float uHatchingEnabled;
uniform vec3 uEmissiveColor;
uniform float uEmissiveStrength;

uniform float uSlotLightX[6];
uniform float uSlotLightStrength[6];
uniform float uLampX[3];
uniform float uLampLightStrength;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 warmPointBounce(vec3 worldPos, vec3 n, vec3 lightPos, float strength, float radius) {
  if (strength <= 0.001) return vec3(0.0);
  vec3 toLight = lightPos - worldPos;
  float dist = length(toLight);
  if (dist >= radius) return vec3(0.0);
  float atten = 1.0 - dist / radius;
  atten = atten * atten;
  float ndotl = max(0.28, dot(n, normalize(toLight)) * 0.65 + 0.35);
  return vec3(1.0, 0.56, 0.18) * strength * atten * ndotl;
}

void main() {
  vec3 n = normalize(vWorldNormal);

  vec3 albedo = uUseVertexColor > 0.5 ? vColor : uBaseColor;
  if (uUseStripes > 0.5) {
    float stripe = step(0.5, fract(vUv.x * uStripeFreq));
    albedo = mix(uBaseColor, uStripeColor, stripe);
  }

  // 2 階暖調 Cel-Shading（線性空間）
  float ndl = dot(n, normalize(uSunDir));
  float cel = smoothstep(-0.08, 0.16, ndl);

  float topBoost = mix(0.94, 1.05, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  float groundAo = mix(0.88, 1.0, smoothstep(0.0, 0.42, vWorldPos.y));

  vec3 shadowTint = mix(vec3(0.64, 0.56, 0.50), vec3(0.22, 0.27, 0.42), uNightFactor);
  vec3 litTint = mix(vec3(1.02, 0.96, 0.87), vec3(0.45, 0.53, 0.72), uNightFactor);

  vec3 lighting = mix(shadowTint * uAmbientIntensity, litTint * (0.58 + uSunIntensity * 0.46), cel);
  lighting = mix(lighting, lighting * uSunTint, 0.22 * cel);
  lighting *= topBoost * groundAo;

  // 6 槽位＋路燈暖橘漫射包覆（0 動態 PointLight）
  float nightBoost = mix(0.28, 1.05, uNightFactor);
  vec3 warmBounce = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float str = uSlotLightStrength[i];
    if (str > 0.01 && abs(vWorldPos.x - uSlotLightX[i]) < 3.4) {
      warmBounce += warmPointBounce(vWorldPos, n, vec3(uSlotLightX[i], 1.12, 0.35), str * 0.68 * nightBoost, 3.1);
    }
  }
  if (uLampLightStrength > 0.01) {
    for (int i = 0; i < 3; i++) {
      if (abs(vWorldPos.x - uLampX[i]) < 3.0) {
        warmBounce += warmPointBounce(vWorldPos, n, vec3(uLampX[i], 1.95, 1.72), uLampLightStrength * 0.52 * nightBoost, 2.7);
      }
    }
  }

  vec3 color = albedo * (lighting + warmBounce * 0.82) + warmBounce * 0.075;

  // [Stretch A / 防雷 2] 45° 色鉛筆陰影斜線（獨立 Uniform 開關）
  if (uHatchingEnabled > 0.5 && cel < 0.55) {
    float diag = gl_FragCoord.x + gl_FragCoord.y;
    float wave = sin(diag * 0.85);
    float hatchMask = smoothstep(0.55, 0.82, wave) * (1.0 - cel);
    vec3 pencilColor = mix(vec3(0.48, 0.43, 0.38), vec3(0.10, 0.13, 0.20), uNightFactor);
    color = mix(color, color * pencilColor, hatchMask * 0.36);
  }

  // 自發光元素（吊燈泡、紅燈籠、屋頂串燈、自動販賣機櫥窗）
  if (uEmissiveStrength > 0.001) {
    color = mix(color, uEmissiveColor, clamp(uEmissiveStrength, 0.0, 1.0));
  }

  // 顯式 Linear → sRGB 轉換（確保 RenderTarget 中建築色票與規格 100% 精準還原）
  vec3 srgb = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  float paperGrain = (hash21(floor(gl_FragCoord.xy)) - 0.5) * mix(0.018, 0.010, uNightFactor);
  srgb += paperGrain;

  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

export function createToonPaperMaterial(
  shared: SharedSceneUniforms,
  options: {
    color?: string;
    stripeColor?: string;
    stripeFreq?: number;
    breezeAmp?: number;
    emissiveColor?: string;
    emissiveStrength?: number;
    side?: THREE.Side;
    useVertexColor?: boolean;
  }
): THREE.ShaderMaterial {
  const uniforms = {
    uBaseColor: { value: new THREE.Color(options.color ?? '#FFFFFF') },
    uStripeColor: { value: new THREE.Color(options.stripeColor ?? options.color ?? '#FFFFFF') },
    uUseStripes: { value: options.stripeColor ? 1.0 : 0.0 },
    uStripeFreq: { value: options.stripeFreq ?? 6.0 },
    uUseVertexColor: { value: options.useVertexColor ? 1.0 : 0.0 },
    uSunDir: shared.uSunDir,
    uSunTint: shared.uSunTint,
    uSunIntensity: shared.uSunIntensity,
    uAmbientTint: shared.uAmbientTint,
    uAmbientIntensity: shared.uAmbientIntensity,
    uNightFactor: shared.uNightFactor,
    uInkColor: shared.uInkColor,
    uHatchingEnabled: shared.uHatchingEnabled,
    uBreezeEnabled: shared.uBreezeEnabled,
    uBreezeAmp: { value: options.breezeAmp ?? 0.0 },
    uBreezeTime: shared.uBreezeTime,
    uEmissiveColor: { value: new THREE.Color(options.emissiveColor ?? '#FFCA6B') },
    uEmissiveStrength: { value: options.emissiveStrength ?? 0.0 },
    uSlotLightX: shared.uSlotLightX,
    uSlotLightStrength: shared.uSlotLightStrength,
    uLampX: shared.uLampX,
    uLampLightStrength: shared.uLampLightStrength,
  };

  return new THREE.ShaderMaterial({
    uniforms,
    defines: options.useVertexColor ? { USE_BATCH_COLOR: 1 } : {},
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: options.side ?? THREE.FrontSide,
  });
}
