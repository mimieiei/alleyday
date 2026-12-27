import * as THREE from 'three';
import type { AtmosphereUniforms, EngineStreetId, NormalizedThemeId } from '../types';

interface SkyKeyframe {
  hour: number;
  nightFactor: number;
  duskFactor: number;
  paper: string;
  grid: string;
  fog: string;
  shadow: string;
  shadowAlpha: number;
  asphalt: string;
  sidewalk: string;
  ink: string;
  ambientTint: string;
  ambientIntensity: number;
  sunTint: string;
  sunIntensity: number;
}

// 嚴格對應規格書第 8.2 節全域色票表：
// 午後暖陽 14.5 與深夜微雨 22.5 為精確錨點，清晨與黃昏平滑過渡
const KEYFRAMES: SkyKeyframe[] = [
  {
    hour: 0.0,
    nightFactor: 1.0,
    duskFactor: 0.0,
    paper: '#2C3449',
    grid: '#3C4662',
    fog: '#232A3C',
    shadow: '#1B2130',
    shadowAlpha: 0.28,
    asphalt: '#3E4554',
    sidewalk: '#50586B',
    ink: '#1A1718',
    ambientTint: '#7A8EB5',
    ambientIntensity: 0.62,
    sunTint: '#99B0DE',
    sunIntensity: 0.38,
  },
  {
    hour: 5.5,
    nightFactor: 0.88,
    duskFactor: 0.15,
    paper: '#373D52',
    grid: '#454C64',
    fog: '#2C3244',
    shadow: '#272C3D',
    shadowAlpha: 0.26,
    asphalt: '#4B505D',
    sidewalk: '#616675',
    ink: '#201C1D',
    ambientTint: '#8C95B4',
    ambientIntensity: 0.62,
    sunTint: '#E5AE8A',
    sunIntensity: 0.45,
  },
  {
    hour: 7.5,
    nightFactor: 0.18,
    duskFactor: 0.28,
    paper: '#F1E9DD',
    grid: '#DFD4C3',
    fog: '#EAE1D4',
    shadow: '#BFB4A5',
    shadowAlpha: 0.32,
    asphalt: '#898682',
    sidewalk: '#D8CFC1',
    ink: '#2E2925',
    ambientTint: '#FFF6E8',
    ambientIntensity: 0.85,
    sunTint: '#FFD8A8',
    sunIntensity: 0.85,
  },
  {
    hour: 12.0,
    nightFactor: 0.0,
    duskFactor: 0.0,
    paper: '#F5F0E8',
    grid: '#E4DBCC',
    fog: '#F0EAE0',
    shadow: '#C8BEB0',
    shadowAlpha: 0.32,
    asphalt: '#8E8B86',
    sidewalk: '#DFD8CA',
    ink: '#2E2925',
    ambientTint: '#FFF9F0',
    ambientIntensity: 0.9,
    sunTint: '#FFF1D6',
    sunIntensity: 0.96,
  },
  {
    // 規格書錨點：午後暖陽 14.5
    hour: 14.5,
    nightFactor: 0.0,
    duskFactor: 0.05,
    paper: '#F4EFE6',
    grid: '#E3DACB',
    fog: '#EFE8DC',
    shadow: '#C6BBA8',
    shadowAlpha: 0.35,
    asphalt: '#8C8984',
    sidewalk: '#DDD5C7',
    ink: '#2E2925',
    ambientTint: '#FFF5E6',
    ambientIntensity: 0.88,
    sunTint: '#FFE8C2',
    sunIntensity: 0.98,
  },
  {
    // 黃昏餘暉 17.75
    hour: 17.75,
    nightFactor: 0.35,
    duskFactor: 1.0,
    paper: '#EAD4BC',
    grid: '#D7BEA2',
    fog: '#E0C6AC',
    shadow: '#9F867D',
    shadowAlpha: 0.4,
    asphalt: '#726C6C',
    sidewalk: '#C5B19D',
    ink: '#2A2320',
    ambientTint: '#F5C49E',
    ambientIntensity: 0.78,
    sunTint: '#FFA966',
    sunIntensity: 0.92,
  },
  {
    // 傍晚藍調時刻 19.0（過 18:00 路燈與店家已亮起）
    hour: 19.0,
    nightFactor: 0.78,
    duskFactor: 0.45,
    paper: '#4C5069',
    grid: '#5A5F7A',
    fog: '#3E4259',
    shadow: '#31344A',
    shadowAlpha: 0.34,
    asphalt: '#4A4E5B',
    sidewalk: '#646778',
    ink: '#201C1D',
    ambientTint: '#9098B8',
    ambientIntensity: 0.65,
    sunTint: '#D18B70',
    sunIntensity: 0.48,
  },
  {
    // 規格書錨點＋Phase 1 美感微提亮 ~8%：溫潤藏青手帳深夜微雨 22.5
    hour: 22.5,
    nightFactor: 1.0,
    duskFactor: 0.0,
    paper: '#2C3449',
    grid: '#3C4662',
    fog: '#232A3C',
    shadow: '#1B2130',
    shadowAlpha: 0.28,
    asphalt: '#3E4554',
    sidewalk: '#50586B',
    ink: '#1A1718',
    ambientTint: '#7A8EB5',
    ambientIntensity: 0.62,
    sunTint: '#99B0DE',
    sunIntensity: 0.38,
  },
  {
    hour: 24.0,
    nightFactor: 1.0,
    duskFactor: 0.0,
    paper: '#2C3449',
    grid: '#3C4662',
    fog: '#232A3C',
    shadow: '#1B2130',
    shadowAlpha: 0.28,
    asphalt: '#3E4554',
    sidewalk: '#50586B',
    ink: '#1A1718',
    ambientTint: '#7A8EB5',
    ambientIntensity: 0.62,
    sunTint: '#99B0DE',
    sunIntensity: 0.38,
  },
];

const cA = new THREE.Color();
const cB = new THREE.Color();

function lerpColor(hexA: string, hexB: string, t: number, out: THREE.Color): THREE.Color {
  cA.set(hexA);
  cB.set(hexB);
  return out.copy(cA).lerp(cB, t);
}

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function createAtmosphereUniforms(): AtmosphereUniforms {
  const uniforms: AtmosphereUniforms = {
    timeOfDay: 14.5,
    nightFactor: 0,
    duskFactor: 0,
    isLampTime: false,
    isNightHud: false,
    paperColor: new THREE.Color('#F4EFE6'),
    gridColor: new THREE.Color('#E3DACB'),
    fogColor: new THREE.Color('#EFE8DC'),
    shadowColor: new THREE.Color('#C6BBA8'),
    shadowAlpha: 0.35,
    asphaltColor: new THREE.Color('#8C8984'),
    sidewalkColor: new THREE.Color('#DDD5C7'),
    inkColor: new THREE.Color('#2E2925'),
    sunDir: new THREE.Vector3(0.55, 0.78, 0.32).normalize(),
    shadowDir2D: new THREE.Vector2(-0.8, -0.45),
    lightCarpetAlpha: 0.2,
    ambientTint: new THREE.Color('#FFF5E6'),
    ambientIntensity: 0.88,
    sunTint: new THREE.Color('#FFE8C2'),
    sunIntensity: 0.98,
  };
  evaluateAtmosphere(14.5, false, uniforms);
  return uniforms;
}

export function evaluateAtmosphere(
  rawHour: number,
  isRaining: boolean,
  out: AtmosphereUniforms,
  themeId: NormalizedThemeId = 'taipei-daily',
  streetId: EngineStreetId = 'main'
): AtmosphereUniforms {
  const hour = ((rawHour % 24) + 24) % 24;
  out.timeOfDay = hour;

  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (hour >= KEYFRAMES[i].hour && hour <= KEYFRAMES[i + 1].hour) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, k1.hour - k0.hour);
  const t = smoothstep01((hour - k0.hour) / span);

  out.nightFactor = THREE.MathUtils.lerp(k0.nightFactor, k1.nightFactor, t);
  out.duskFactor = THREE.MathUtils.lerp(k0.duskFactor, k1.duskFactor, t);
  out.isLampTime = hour >= 18.0 || hour < 5.5;
  out.isNightHud = out.nightFactor >= 0.55;

  lerpColor(k0.paper, k1.paper, t, out.paperColor);
  lerpColor(k0.grid, k1.grid, t, out.gridColor);
  lerpColor(k0.fog, k1.fog, t, out.fogColor);
  lerpColor(k0.shadow, k1.shadow, t, out.shadowColor);
  lerpColor(k0.asphalt, k1.asphalt, t, out.asphaltColor);
  lerpColor(k0.sidewalk, k1.sidewalk, t, out.sidewalkColor);
  lerpColor(k0.ink, k1.ink, t, out.inkColor);
  lerpColor(k0.ambientTint, k1.ambientTint, t, out.ambientTint);
  lerpColor(k0.sunTint, k1.sunTint, t, out.sunTint);

  out.shadowAlpha = THREE.MathUtils.lerp(k0.shadowAlpha, k1.shadowAlpha, t);
  out.ambientIntensity = THREE.MathUtils.lerp(k0.ambientIntensity, k1.ambientIntensity, t);
  out.sunIntensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, t);

  // 微雨時稍微壓低白天高光與紙面彩度，強化手繪雨天氛圍
  if (isRaining) {
    const rainCool = new THREE.Color('#3C485C');
    const rainMix = THREE.MathUtils.lerp(0.16, 0.08, out.nightFactor);
    out.paperColor.lerp(rainCool, rainMix);
    out.gridColor.lerp(rainCool, rainMix * 0.9);
    out.asphaltColor.lerp(new THREE.Color('#2E3440'), 0.14);
    out.shadowAlpha *= 0.68;
    out.sunIntensity *= 0.82;
  }

  // 太陽軌道與斜影旋轉（06:00 東升 → 12:30 高掛 → 18:30 西斜拉長 → 深夜柔和月影）
  const dayProgress = THREE.MathUtils.clamp((hour - 6.0) / 12.5, 0, 1);
  const sunAzimuth = THREE.MathUtils.lerp(-1.15, 1.35, dayProgress);
  const sunElev =
    hour >= 6.0 && hour <= 18.8
      ? Math.max(0.24, Math.sin(dayProgress * Math.PI) * 0.92 + 0.24)
      : 0.65;

  const cosE = Math.cos(sunElev);
  out.sunDir.set(Math.sin(sunAzimuth) * cosE, Math.sin(sunElev), Math.cos(sunAzimuth) * cosE).normalize();

  // 投射到地面的 2D 斜影向量（隨時間旋轉並於清晨/黃昏拉長）
  const shadowLen =
    hour >= 6.0 && hour <= 19.0
      ? THREE.MathUtils.clamp(0.88 / Math.max(0.32, Math.sin(sunElev)), 0.85, 2.35)
      : 0.95;
  out.shadowDir2D.set(-Math.sin(sunAzimuth) * shadowLen, -Math.cos(sunAzimuth) * shadowLen * 0.72);

  // 規格書 8.2：貼地暖橘光毯 alpha 午後 0.20 → 深夜 0.38（微雨時額外 +0.04 濕地倒影感）
  out.lightCarpetAlpha =
    THREE.MathUtils.lerp(0.2, 0.38, out.nightFactor) + (isRaining ? 0.04 : 0.0);

  // 季節主題色票微調（保留暖紙手帳基底，讓四季氣氛一眼辨識）
  if (themeId === 'sakura-breeze') {
    const dayBlush = new THREE.Color('#FCECEF');
    const nightPlum = new THREE.Color('#342E46');
    out.paperColor.lerp(out.nightFactor > 0.5 ? nightPlum : dayBlush, 0.34);
    out.gridColor.lerp(out.nightFactor > 0.5 ? new THREE.Color('#473E5C') : new THREE.Color('#EBD2D8'), 0.32);
    out.fogColor.lerp(out.nightFactor > 0.5 ? nightPlum : dayBlush, 0.30);
    out.ambientTint.lerp(new THREE.Color('#FFE6EE'), 0.24 * (1 - out.nightFactor * 0.5));
    out.sunTint.lerp(new THREE.Color('#FFD9E2'), 0.22);
    out.sidewalkColor.lerp(new THREE.Color('#E8D6D4'), 0.18 * (1 - out.nightFactor * 0.6));
  } else if (themeId === 'autumn-sun') {
    const dayAmber = new THREE.Color('#F3E2C7');
    const nightWarm = new THREE.Color('#362D3B');
    out.paperColor.lerp(out.nightFactor > 0.5 ? nightWarm : dayAmber, 0.36);
    out.gridColor.lerp(out.nightFactor > 0.5 ? new THREE.Color('#4A3D4F') : new THREE.Color('#DEC6A2'), 0.34);
    out.shadowColor.lerp(new THREE.Color('#9E7A65'), 0.26 * (1 - out.nightFactor * 0.5));
    out.ambientTint.lerp(new THREE.Color('#FFE0B8'), 0.28);
    out.sunTint.lerp(new THREE.Color('#FFB86C'), 0.35);
    out.lightCarpetAlpha += 0.03;
  } else if (themeId === 'snowy-night') {
    const dayFrost = new THREE.Color('#E6EEF7');
    const nightFrost = new THREE.Color('#222E46');
    out.paperColor.lerp(out.nightFactor > 0.5 ? nightFrost : dayFrost, 0.44);
    out.gridColor.lerp(out.nightFactor > 0.5 ? new THREE.Color('#344566') : new THREE.Color('#CDD9EA'), 0.42);
    out.fogColor.lerp(out.nightFactor > 0.5 ? nightFrost : dayFrost, 0.40);
    out.sidewalkColor.lerp(out.nightFactor > 0.5 ? new THREE.Color('#5A6780') : new THREE.Color('#DCE4F0'), 0.32);
    out.asphaltColor.lerp(new THREE.Color('#58657A'), 0.22);
    out.ambientTint.lerp(new THREE.Color('#C9DCF5'), 0.30);
    out.sunTint.lerp(new THREE.Color('#DCEBFF'), 0.26);
    out.lightCarpetAlpha += 0.08;
  }

  // 延伸巷弄（'alley'）：微幅暖磚石道色調，與主街做出溫柔區隔
  if (streetId === 'alley') {
    out.sidewalkColor.lerp(new THREE.Color('#D4BCA6'), 0.22 * (1 - out.nightFactor * 0.45));
    out.asphaltColor.lerp(new THREE.Color('#7C6F68'), 0.20 * (1 - out.nightFactor * 0.45));
    out.paperColor.lerp(new THREE.Color('#EFE3D2'), 0.12 * (1 - out.nightFactor * 0.6));
  }

  return out;
}

export function formatTimeOfDay(hour: number): string {
  const norm = ((hour % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
