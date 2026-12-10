import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// ~35 行核心數學假內裝窗（暖橘窗光 #FFCA6B、木吧檯、雙吊燈、2.5fps 抽幀老闆暖剪影、細木格）
const FRAGMENT_SHADER = /* glsl */ `
uniform float uLit;
uniform float uAnimTime;
uniform float uNightFactor;
uniform vec3 uInkColor;
uniform vec2 uMullions;

varying vec2 vUv;

void main() {
  vec2 uv = vUv;

  // 2.5fps 手繪抽幀剪影（防雷 1：靜止時 uAnimTime 鎖定於最溫馨定格幀）
  float stepFrame = floor(uAnimTime * 2.5);
  float bob = sin(stepFrame * 1.45) * 0.018;
  float sway = cos(stepFrame * 0.95) * 0.022;

  // 暖室內背景漸層（天花板暖褐 → 中央暖橘 #FFCA6B → 下方深木吧檯）
  vec3 warmGlow = vec3(1.0, 0.792, 0.420); // #FFCA6B
  vec3 warmDeep = vec3(0.84, 0.50, 0.24);
  vec3 interior = mix(warmDeep, warmGlow, smoothstep(0.18, 0.62, uv.y) * smoothstep(1.02, 0.58, uv.y));

  // 兩盞小吊燈與燈線
  float cord1 = step(abs(uv.x - 0.30), 0.012) * step(0.74, uv.y);
  float cord2 = step(abs(uv.x - 0.70), 0.012) * step(0.76, uv.y);
  float bulb1 = smoothstep(0.10, 0.02, length((uv - vec2(0.30, 0.72)) * vec2(1.1, 1.4)));
  float bulb2 = smoothstep(0.10, 0.02, length((uv - vec2(0.70, 0.74)) * vec2(1.1, 1.4)));
  interior += vec3(0.28, 0.22, 0.10) * (bulb1 + bulb2);
  interior = mix(interior, vec3(0.38, 0.23, 0.14), clamp(cord1 + cord2, 0.0, 1.0) * 0.7);

  // 老闆暖剪影（頭＋肩，於吧檯後微幅點頭煮麵）
  float head = 1.0 - smoothstep(0.068, 0.078, length((uv - vec2(0.46 + sway, 0.50 + bob)) * vec2(1.0, 1.15)));
  float body = 1.0 - smoothstep(0.13, 0.15, length((uv - vec2(0.46 + sway * 0.6, 0.31 + bob * 0.5)) * vec2(0.95, 1.25)));
  float chef = clamp(head + body, 0.0, 1.0);
  // 右側小蒸氣鍋剪影
  float pot = step(abs(uv.x - 0.74), 0.08) * step(0.24, uv.y) * step(uv.y, 0.34);
  interior = mix(interior, vec3(0.47, 0.26, 0.16), clamp(chef + pot * 0.85, 0.0, 1.0) * 0.72);

  // 下方木吧檯橫帶
  float counter = step(uv.y, 0.26);
  interior = mix(interior, vec3(0.42, 0.24, 0.14), counter * 0.85);

  // 熄燈狀態：溫潤暗窗玻璃＋斜向柔反光
  vec3 offGlass = mix(vec3(0.48, 0.53, 0.58), vec3(0.18, 0.22, 0.30), uNightFactor);
  float sheen = smoothstep(0.03, 0.0, abs((uv.x + uv.y * 0.8) - 0.92)) * 0.14;
  offGlass += sheen;

  vec3 glassColor = mix(offGlass, interior, clamp(uLit, 0.0, 1.0));

  // 木框窗格（外框＋十字木格）
  float border = max(
    max(step(uv.x, 0.055), step(0.945, uv.x)),
    max(step(uv.y, 0.065), step(0.935, uv.y))
  );
  float vGrid = uMullions.x > 0.5 ? step(abs(fract(uv.x * uMullions.x) - 0.5), 0.038) : 0.0;
  float hGrid = uMullions.y > 0.5 ? step(abs(fract(uv.y * uMullions.y) - 0.5), 0.045) : 0.0;
  float frameMask = clamp(border + max(vGrid, hGrid) * (1.0 - border), 0.0, 1.0);

  vec3 woodFrame = mix(vec3(0.45, 0.31, 0.22), vec3(0.24, 0.18, 0.16), uNightFactor);
  vec3 finalColor = mix(glassColor, woodFrame, frameMask);
  // 最外層 1 圈細炭棕墨線收邊（將線性 uInkColor 轉為 sRGB 對齊）
  vec3 inkSrgb = pow(max(uInkColor, vec3(0.0)), vec3(1.0 / 2.2));
  float inkRim = max(max(step(uv.x, 0.018), step(0.982, uv.x)), max(step(uv.y, 0.022), step(0.978, uv.y)));
  finalColor = mix(finalColor, inkSrgb, inkRim * 0.85);

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

export function createWindowInteriorMaterial(options: {
  nightFactorUniform: { value: number };
  inkColorUniform: { value: THREE.Color };
  animTimeUniform: { value: number };
  mullions?: [number, number];
  initialLit?: number;
}): THREE.ShaderMaterial {
  const [mx, my] = options.mullions ?? [2, 1];
  return new THREE.ShaderMaterial({
    uniforms: {
      uLit: { value: options.initialLit ?? 1.0 },
      uAnimTime: options.animTimeUniform,
      uNightFactor: options.nightFactorUniform,
      uInkColor: options.inkColorUniform,
      uMullions: { value: new THREE.Vector2(mx, my) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}
