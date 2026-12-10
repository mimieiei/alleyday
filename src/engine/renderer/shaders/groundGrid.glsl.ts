import * as THREE from 'three';
import { PUBLIC_PROP_POSITIONS, STREET_SLOT_POSITIONS } from '../../recipes/streetSlots';

const VERTEX_SHADER = /* glsl */ `
varying vec2 vWorldXZ;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldXZ = worldPos.xz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uPaperColor;
uniform vec3 uGridColor;
uniform vec3 uShadowColor;
uniform float uShadowAlpha;
uniform vec3 uAsphaltColor;
uniform vec3 uSidewalkColor;
uniform vec3 uInkColor;
uniform float uNightFactor;
uniform vec2 uShadowDir2D;
uniform float uLightCarpetAlpha;

// 單街 6 槽位動態光毯與建築斜影
uniform float uSlotX[6];
uniform float uSlotCarpet[6];
uniform float uSlotShadowScale[6];
uniform float uSlotIsCart[6];

// 公共小物光暈（3 盞路燈＋自動販賣機＋對街公車候車亭小夜燈）
uniform float uLampX[3];
uniform float uLampGlow;
uniform float uVendingGlow;
uniform float uBusStopGlow;

// 微雨漣漪 (0 Draw Call)
uniform float uRainAmount;
uniform float uRainTime;

varying vec2 vWorldXZ;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float projectedBoxShadow(vec2 p, vec2 center, vec2 halfSize, vec2 sDir, float heightScale) {
  if (heightScale <= 0.01) return 0.0;
  float acc = 0.0;
  for (int i = 1; i <= 4; i++) {
    float frac = float(i) * 0.25;
    vec2 c = center + sDir * (frac * heightScale);
    vec2 d = abs(p - c) - halfSize;
    float sdf = max(d.x, d.y);
    acc = max(acc, 1.0 - smoothstep(-0.04, 0.06, sdf));
  }
  return acc;
}

float projectedCircleShadow(vec2 p, vec2 center, float radius, vec2 sDir, float heightScale) {
  vec2 c = center + sDir * (heightScale * 0.55);
  return 1.0 - smoothstep(radius - 0.12, radius + 0.14, length(p - c));
}

float rainRipples(vec2 p, float time) {
  vec2 cell = floor(p * 1.15);
  vec2 local = fract(p * 1.15) - 0.5;
  float h = hash21(cell);
  float phase = fract(time * 0.85 + h * 6.2831);
  vec2 offset = (vec2(hash21(cell + 11.3), hash21(cell + 27.9)) - 0.5) * 0.45;
  float dist = length(local - offset);

  float radius1 = phase * 0.34;
  float ring1 = smoothstep(0.022, 0.005, abs(dist - radius1));
  float radius2 = max(0.0, (phase - 0.22) * 0.34);
  float ring2 = smoothstep(0.018, 0.004, abs(dist - radius2)) * step(0.22, phase);

  float fade = (1.0 - phase) * smoothstep(0.0, 0.12, phase);
  float activeCell = step(0.42, hash21(cell + floor(time * 0.85 + h)));
  return (ring1 + ring2 * 0.55) * fade * activeCell;
}

void main() {
  vec2 p = vWorldXZ;

  // 1. 暖米／藏青方格紙底＋1 單位均勻格線＋細緻像素級紙紋
  vec2 gridUv = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.001));
  float gridLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);
  float paperNoise = (hash21(floor(gl_FragCoord.xy)) - 0.5) * mix(0.014, 0.005, uNightFactor);

  vec3 color = mix(uPaperColor, uGridColor, gridLine * mix(0.86, 0.98, uNightFactor));
  color += paperNoise;

  // 2. 主人行道 (Z: -2.48..1.48) ＋ 柏油馬路 (Z: 1.48..4.00) ＋ 對側緣石人行道 (Z: 4.00..6.22)
  float streetMaskX = smoothstep(-12.2, -11.4, p.x) * (1.0 - smoothstep(10.6, 11.4, p.x));

  vec2 tileGrid = abs(fract(p * 1.25 - 0.5) - 0.5) / max(fwidth(p * 1.25), vec2(0.001));
  float tileLine = 1.0 - min(min(tileGrid.x, tileGrid.y), 1.0);
  vec3 swCol = uSidewalkColor + paperNoise * 0.7;
  swCol = mix(swCol, uInkColor, tileLine * 0.10);

  // 主街人行道
  float sidewalkNorth = smoothstep(-2.48, -2.36, p.y) * (1.0 - smoothstep(1.42, 1.50, p.y)) * streetMaskX;
  color = mix(color, swCol, sidewalkNorth);

  // 馬路對側人行道（承載圓球行道樹、花箱與對街迷你公車候車亭，消除畫面空虛感！）
  float sidewalkSouth = smoothstep(3.96, 4.06, p.y) * (1.0 - smoothstep(6.05, 6.20, p.y)) * streetMaskX;
  color = mix(color, swCol * 0.98, sidewalkSouth);

  // 柏油馬路＋虛線＋手繪巷口斑馬線
  float roadMask = smoothstep(1.48, 1.56, p.y) * (1.0 - smoothstep(3.92, 4.02, p.y)) * streetMaskX;
  vec3 rdCol = uAsphaltColor + paperNoise * 0.55;
  vec3 laneLineColor = mix(vec3(0.82, 0.77, 0.65), vec3(0.28, 0.33, 0.44), uNightFactor);

  // 巷口斑馬線（位於 X: -3.65..-2.60，連接木長椅與對街候車亭）
  float zebraMaskX = smoothstep(-3.70, -3.62, p.x) * (1.0 - smoothstep(-2.62, -2.54, p.x));
  float zebraMaskY = smoothstep(1.72, 1.78, p.y) * (1.0 - smoothstep(3.72, 3.78, p.y));
  float zebraStripes = step(0.42, fract((p.y - 1.72) * 2.25));
  float zebra = zebraMaskX * zebraMaskY * zebraStripes;

  // 道路中央虛線（避開斑馬線區）
  float dashY = 1.0 - smoothstep(0.045, 0.075, abs(p.y - 2.74));
  float dashX = step(0.32, fract(p.x * 0.65)) * (1.0 - smoothstep(-4.1, -3.85, p.x) * (1.0 - smoothstep(-2.4, -2.15, p.x)));
  rdCol = mix(rdCol, laneLineColor, max(dashY * dashX * 0.60, zebra * 0.66));
  color = mix(color, rdCol, roadMask);

  // 人行道緣石與街道炭棕手繪收邊線
  float curbNorth = (1.0 - smoothstep(0.025, 0.055, abs(p.y - 1.48))) * streetMaskX;
  float curbSouth = (1.0 - smoothstep(0.025, 0.055, abs(p.y - 3.98))) * streetMaskX;
  float southOuter = (1.0 - smoothstep(0.02, 0.05, abs(p.y - 6.14))) * streetMaskX;
  float northOuter = (1.0 - smoothstep(0.02, 0.05, abs(p.y + 2.42))) * streetMaskX;
  color = mix(color, uInkColor, max(max(curbNorth, curbSouth) * 0.52, max(southOuter, northOuter) * 0.32));

  // 3. 建築＋公佈欄＋對街候車亭＋圓球行道樹動態暖灰斜影
  float totalShadow = projectedBoxShadow(p, vec2(-9.95, 0.58), vec2(0.42, 0.16), uShadowDir2D, 0.72);
  // 對街公車候車亭斜影
  totalShadow = max(totalShadow, projectedBoxShadow(p, vec2(-1.55, 5.08), vec2(0.95, 0.42), uShadowDir2D, 0.92));
  // 對街圓球行道樹柔圓斜影
  totalShadow = max(totalShadow, projectedCircleShadow(p, vec2(-9.20, 4.78), 0.62, uShadowDir2D, 0.95));
  totalShadow = max(totalShadow, projectedCircleShadow(p, vec2(-5.40, 4.82), 0.66, uShadowDir2D, 1.02));
  totalShadow = max(totalShadow, projectedCircleShadow(p, vec2(1.95, 4.82), 0.64, uShadowDir2D, 0.98));
  totalShadow = max(totalShadow, projectedCircleShadow(p, vec2(5.65, 4.80), 0.60, uShadowDir2D, 0.92));
  totalShadow = max(totalShadow, projectedCircleShadow(p, vec2(9.10, 4.78), 0.64, uShadowDir2D, 0.95));

  for (int i = 0; i < 6; i++) {
    vec2 halfSz = uSlotIsCart[i] > 0.5 ? vec2(0.76, 0.58) : vec2(1.08, 0.96);
    float s = projectedBoxShadow(p, vec2(uSlotX[i], -0.85), halfSz, uShadowDir2D, uSlotShadowScale[i]);
    totalShadow = max(totalShadow, s);
  }
  color = mix(color, uShadowColor, clamp(totalShadow, 0.0, 1.0) * uShadowAlpha);

  // 4. 貼地暖橘光毯 #FF9E44（6 槽位動態展開＋路燈＋販賣機＋對街候車亭夜燈）
  vec3 warmOrange = vec3(1.0, 0.34, 0.06); // linear(#FF9E44)
  vec3 warmCore = vec3(1.0, 0.60, 0.19);
  float warmZoneMask = 0.0;

  for (int i = 0; i < 6; i++) {
    float cAmt = uSlotCarpet[i];
    if (cAmt > 0.001) {
      if (uSlotIsCart[i] > 0.5) {
        vec2 cd = (p - vec2(uSlotX[i], 0.18)) * vec2(0.88, 1.08);
        float cRadius = mix(0.25, 1.48, cAmt);
        float cGlow = smoothstep(cRadius, 0.05, length(cd)) * cAmt;
        warmZoneMask = max(warmZoneMask, cGlow);
        float alpha = cGlow * uLightCarpetAlpha * 1.04;
        color = mix(color, mix(warmOrange, warmCore, cGlow * 0.45), clamp(alpha, 0.0, 0.68));
      } else {
        float zRel = p.y - 0.06;
        float maxLen = mix(0.18, 2.22, cAmt);
        if (zRel > -0.22 && zRel < maxLen + 0.35) {
          float tLen = clamp(zRel / max(0.01, maxLen), 0.0, 1.0);
          float halfW = mix(0.92, 1.56, tLen);
          float edgeX = 1.0 - smoothstep(halfW - 0.28, halfW + 0.12, abs(p.x - uSlotX[i]));
          float edgeFront = 1.0 - smoothstep(maxLen - 0.45, maxLen + 0.15, zRel);
          float edgeBack = smoothstep(-0.22, 0.08, zRel);
          float falloff = pow(1.0 - tLen * 0.80, 1.25);
          float trap = edgeX * edgeFront * edgeBack * falloff * cAmt;
          warmZoneMask = max(warmZoneMask, trap);
          float alpha = trap * uLightCarpetAlpha * 1.15;
          color = mix(color, mix(warmOrange, warmCore, trap * 0.5), clamp(alpha, 0.0, 0.72));
        }
      }
    }
  }

  if (uLampGlow > 0.001) {
    for (int i = 0; i < 3; i++) {
      float lDist = length((p - vec2(uLampX[i], 1.56)) * vec2(0.92, 1.05));
      float lGlow = smoothstep(1.52, 0.1, lDist) * uLampGlow;
      warmZoneMask = max(warmZoneMask, lGlow * 0.8);
      float alpha = lGlow * uLightCarpetAlpha * 0.68;
      color = mix(color, mix(warmOrange, warmCore, lGlow * 0.4), clamp(alpha, 0.0, 0.46));
    }
  }

  if (uVendingGlow > 0.001) {
    float vDist = length((p - vec2(3.38, 0.32)) * vec2(0.95, 1.05));
    float vGlow = smoothstep(1.15, 0.1, vDist) * uVendingGlow;
    vec3 vendTint = vec3(0.95, 0.78, 0.52);
    color = mix(color, vendTint, clamp(vGlow * uLightCarpetAlpha * 0.65, 0.0, 0.42));
  }

  // 對街公車候車亭柔和暖黃夜燈光暈（過 18:00 自動亮起，讓深夜對街氛圍溫暖平衡）
  if (uBusStopGlow > 0.001) {
    float bDist = length((p - vec2(-1.55, 4.86)) * vec2(0.62, 1.02));
    float bGlow = smoothstep(2.05, 0.10, bDist) * uBusStopGlow;
    warmZoneMask = max(warmZoneMask, bGlow * 0.90);
    float alpha = bGlow * uLightCarpetAlpha * 1.12;
    color = mix(color, mix(warmOrange, warmCore, bGlow * 0.50), clamp(alpha, 0.0, 0.62));
  }

  // 5. 微雨地面 0 Draw Call 細墨線雨滴漣漪
  if (uRainAmount > 0.01) {
    float rip = rainRipples(p, uRainTime) * uRainAmount;
    vec3 ripColor = mix(uInkColor, vec3(0.48, 0.58, 0.76), uNightFactor * 0.76);
    ripColor = mix(ripColor, vec3(0.95, 0.66, 0.28), warmZoneMask * 0.68);
    color = mix(color, ripColor, clamp(rip * 0.44, 0.0, 0.58));
  }

  // 6. 遠處柔和融合回方格紙底
  float radialFade = smoothstep(15.5, 23.0, length(p * vec2(0.58, 1.02)));
  vec3 purePaper = mix(uPaperColor, uGridColor, gridLine * mix(0.86, 0.98, uNightFactor)) + paperNoise;
  color = mix(color, purePaper, radialFade);

  vec3 srgb = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

export function createGroundGridMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPaperColor: { value: new THREE.Color('#F4EFE6') },
      uGridColor: { value: new THREE.Color('#E3DACB') },
      uShadowColor: { value: new THREE.Color('#C6BBA8') },
      uShadowAlpha: { value: 0.35 },
      uAsphaltColor: { value: new THREE.Color('#8C8984') },
      uSidewalkColor: { value: new THREE.Color('#DDD5C7') },
      uInkColor: { value: new THREE.Color('#2E2925') },
      uNightFactor: { value: 0.0 },
      uShadowDir2D: { value: new THREE.Vector2(-0.8, -0.45) },
      uLightCarpetAlpha: { value: 0.2 },
      uSlotX: { value: STREET_SLOT_POSITIONS.map((p) => p[0]) },
      uSlotCarpet: { value: [0, 0, 0, 0, 0, 0] },
      uSlotShadowScale: { value: [0, 0, 0, 0, 0, 0] },
      uSlotIsCart: { value: [0, 0, 0, 0, 0, 0] },
      uLampX: { value: PUBLIC_PROP_POSITIONS.lamps.map((p) => p[0]) },
      uLampGlow: { value: 0.0 },
      uVendingGlow: { value: 0.0 },
      uBusStopGlow: { value: 0.0 },
      uRainAmount: { value: 0.0 },
      uRainTime: { value: 0.0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}
