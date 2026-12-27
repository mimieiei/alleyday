import * as THREE from 'three';
import type { EngineArchetypeId } from '../types';

// 優先涵蓋日文圓潤黑體與繁體中文系統字型（零 WebFont 體積，日/中/英皆清晰精緻）
const FONT_STACK =
  "'Hiragino Maru Gothic ProN', 'Yu Gothic', 'PingFang TC', 'Noto Sans JP', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";

/** 日文直排需順時針旋轉 90° 的長音與破折號 */
const VERTICAL_ROTATE_CHARS = new Set(['ー', '〜', '～', '—', '－', '−', '─']);
/** 日文直排需略往右上微偏縮小的促音與小假名 */
const SMALL_KANA_CHARS = new Set([
  'っ', 'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ',
  'ッ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヶ', 'ヵ',
]);

export interface SignboardToken {
  text: string;
  isAsciiCluster: boolean;
  rotateVertical?: boolean;
  isSmallKana?: boolean;
}

export interface ParsedSignboard {
  tokens: SignboardToken[];
  truncatedText: string;
}

/**
 * 嚴格落實防雷 3 ＋ 日英多語直排配適：
 * - 物理燈箱限定 2–6 個視覺槽位（超過自動截斷取前 6 槽）
 * - 連續 ASCII 英數字依空白分詞拆成獨立橫排詞塊（如 "Midnight Ramen" → ["Midnight", "Ramen"]），
 *   避免英文長店名擠成一團或裁字
 * - 日文長音「ー」標記為直排旋轉 90°；促音／小假名標記微縮右上對齊
 */
export function parseSignboardTokens(rawText: string, maxSlots = 6): ParsedSignboard {
  const cleaned = rawText.trim().replace(/\s+/g, ' ');
  const fallback = cleaned.length === 0 ? '小街小店' : cleaned;

  const tokens: SignboardToken[] = [];
  let i = 0;
  while (i < fallback.length && tokens.length < maxSlots) {
    const ch = fallback[i];
    if (ch === ' ') {
      i++;
      continue;
    }
    if (/^[A-Za-z0-9.&'\-+%]$/.test(ch)) {
      let end = i + 1;
      while (end < fallback.length && /^[A-Za-z0-9.&'\-+%]$/.test(fallback[end])) {
        end++;
      }
      const cluster = fallback.slice(i, Math.min(end, i + 10));
      tokens.push({ text: cluster, isAsciiCluster: true });
      i = end;
    } else {
      const cp = fallback.codePointAt(i);
      if (cp === undefined) break;
      const charStr = String.fromCodePoint(cp);
      tokens.push({
        text: charStr,
        isAsciiCluster: false,
        rotateVertical: VERTICAL_ROTATE_CHARS.has(charStr),
        isSmallKana: SMALL_KANA_CHARS.has(charStr),
      });
      i += charStr.length;
    }
  }

  return {
    tokens,
    truncatedText: tokens
      .map((t, idx) =>
        idx > 0 && t.isAsciiCluster && tokens[idx - 1].isAsciiCluster ? ` ${t.text}` : t.text
      )
      .join(''),
  };
}

function drawArchetypeIcon(
  ctx: CanvasRenderingContext2D,
  archetype: EngineArchetypeId,
  cx: number,
  cy: number,
  scale = 1.0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (archetype === 'coffee') {
    ctx.strokeStyle = '#8C6242';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, -14);
    ctx.quadraticCurveTo(-11, -20, -6, -25);
    ctx.moveTo(6, -15);
    ctx.quadraticCurveTo(2, -21, 7, -26);
    ctx.stroke();

    ctx.fillStyle = '#FFF9F0';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-17, -8);
    ctx.lineTo(15, -8);
    ctx.lineTo(11, 16);
    ctx.quadraticCurveTo(-1, 22, -13, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(16, 3, 7, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-21, 21);
    ctx.quadraticCurveTo(-1, 26, 19, 21);
    ctx.stroke();
  } else if (archetype === 'diner') {
    ctx.strokeStyle = '#C45B49';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.quadraticCurveTo(-11, -17, -7, -22);
    ctx.moveTo(8, -10);
    ctx.quadraticCurveTo(5, -17, 9, -22);
    ctx.stroke();

    ctx.fillStyle = '#D95B43';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -1, 18, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-9, 19);
    ctx.lineTo(9, 19);
    ctx.stroke();
  } else if (archetype === 'bookstore') {
    ctx.fillStyle = '#FFF9EE';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(-11, -18, -22, -11);
    ctx.lineTo(-22, 14);
    ctx.quadraticCurveTo(-11, 8, 0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(11, -18, 22, -11);
    ctx.lineTo(22, 14);
    ctx.quadraticCurveTo(11, 8, 0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D95B43';
    ctx.fillRect(6, -12, 5, 16);
  } else if (archetype === 'record') {
    // 復古黑膠唱片圖示
    ctx.fillStyle = '#2E2925';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 1, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 244, 220, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 1, 13.5, -0.4, Math.PI * 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1, 10.5, Math.PI * 0.85, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = '#E69F4E';
    ctx.beginPath();
    ctx.arc(0, 1, 6.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF5D6';
    ctx.beginPath();
    ctx.arc(0, 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (archetype === 'florist') {
    // 五瓣粉嫩小花束圖示
    ctx.strokeStyle = '#6D8B74';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, 20);
    ctx.stroke();

    ctx.fillStyle = '#7A9A7E';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-9, 13, 7, 3.6, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(9, 13, 7, 3.6, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F0A8A0';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 2.4;
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 9.5, -4 + Math.sin(a) * 9.5, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#FFE07D';
    ctx.beginPath();
    ctx.arc(0, -4, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#7A9A7E';
    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(-9, -11, 10, 6, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(9, -13, 10, 6, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 2);
    ctx.stroke();

    ctx.fillStyle = '#C47B5A';
    ctx.beginPath();
    ctx.moveTo(-14, 1);
    ctx.lineTo(14, 1);
    ctx.lineTo(10, 19);
    ctx.lineTo(-10, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 128×128 方形招牌小木牌（支援繁中／日文／英文動態縮放不裁切）
 */
export function createSquareSignTexture(
  archetype: EngineArchetypeId,
  borderColor: string,
  initialLabel: string
): {
  texture: THREE.CanvasTexture;
  redraw: (label: string) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const redraw = (label: string) => {
    if (!ctx) return;
    ctx.clearRect(0, 0, 128, 128);

    ctx.fillStyle = '#EFE3CF';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(184, 138, 96, 0.25)';
    ctx.lineWidth = 2;
    for (let y = 18; y < 120; y += 22) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(120, y + 2);
      ctx.stroke();
    }

    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 118, 118);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(13, 13, 102, 102);

    drawArchetypeIcon(ctx, archetype, 64, 52, 1.02);

    const raw = label.trim() || 'Alleyday';
    const isLatin = /^[\x20-\x7E]+$/.test(raw);
    const shortLabel = isLatin ? raw.slice(0, 14) : raw.slice(0, 6);

    ctx.fillStyle = '#2E2925';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let fontSize = isLatin ? 16 : 18;
    const maxW = 92;
    ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
    while (ctx.measureText(shortLabel).width > maxW && fontSize > 10) {
      fontSize -= 1;
      ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
    }
    ctx.fillText(shortLabel, 64, 102);

    texture.needsUpdate = true;
  };

  redraw(initialLabel);

  return {
    texture,
    redraw,
    dispose: () => texture.dispose(),
  };
}

/**
 * Lv.3 & Lv.4 台日直式發光燈箱（128×256 動態直排中文／日文含長音旋轉／英文詞塊）
 */
export function createVerticalSignboardTexture(
  archetype: EngineArchetypeId,
  borderColor: string,
  initialText: string
): {
  texture: THREE.CanvasTexture;
  redraw: (text: string) => string;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const redraw = (rawText: string): string => {
    const parsed = parseSignboardTokens(rawText, 6);
    const { tokens, truncatedText } = parsed;
    if (!ctx) return truncatedText;

    ctx.clearRect(0, 0, 128, 256);

    const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 145);
    grad.addColorStop(0, '#FFF5D6');
    grad.addColorStop(0.58, '#FFE29A');
    grad.addColorStop(1, '#F2C56D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);

    ctx.strokeStyle = '#2E2925';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 248);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(13, 13, 102, 230);

    drawArchetypeIcon(ctx, archetype, 64, 39, 0.72);

    ctx.strokeStyle = 'rgba(46, 41, 37, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(26, 63);
    ctx.lineTo(102, 63);
    ctx.stroke();

    const areaTop = 68;
    const areaHeight = 168;
    const count = Math.max(1, tokens.length);
    const slotHeight = areaHeight / count;

    ctx.fillStyle = '#2E2925';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const allAscii = tokens.every((t) => t.isAsciiCluster);
    const baseCjkSize = Math.min(40, Math.max(24, Math.floor(slotHeight * 0.78)));

    tokens.forEach((tok, idx) => {
      const cy = areaTop + slotHeight * (idx + 0.5);
      if (tok.isAsciiCluster) {
        // 英文單詞塊或英數組合：依實際 measureText 動態縮放並保留安全左右內距
        const maxWidth = 76;
        let fontSize = Math.min(allAscii ? 26 : 22, Math.floor(slotHeight * (allAscii ? 0.48 : 0.52)));
        ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
        let measured = ctx.measureText(tok.text).width;
        while (measured > maxWidth && fontSize > 11) {
          fontSize -= 1;
          ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
          measured = ctx.measureText(tok.text).width;
        }
        const pillW = Math.min(88, measured + 12);
        const pillH = fontSize + 9;
        ctx.fillStyle = 'rgba(196, 91, 73, 0.14)';
        ctx.beginPath();
        ctx.roundRect(64 - pillW / 2, cy - pillH / 2, pillW, pillH, 6);
        ctx.fill();

        ctx.fillStyle = '#2E2925';
        ctx.fillText(tok.text, 64, cy + 1);
      } else if (tok.rotateVertical) {
        // 日文片假名長音符「ー」順時針旋轉 90° 成道地直排豎線！
        ctx.save();
        ctx.translate(64, cy);
        ctx.rotate(Math.PI / 2);
        ctx.font = `800 ${baseCjkSize}px ${FONT_STACK}`;
        ctx.fillStyle = '#2E2925';
        ctx.fillText(tok.text, 0, 1);
        ctx.restore();
      } else if (tok.isSmallKana) {
        // 日文促音／小假名略縮小並往右上偏移
        const smallSize = Math.max(18, Math.round(baseCjkSize * 0.84));
        ctx.font = `800 ${smallSize}px ${FONT_STACK}`;
        ctx.fillStyle = '#2E2925';
        ctx.fillText(tok.text, 64 + Math.round(baseCjkSize * 0.12), cy - Math.round(baseCjkSize * 0.06));
      } else {
        ctx.font = `800 ${baseCjkSize}px ${FONT_STACK}`;
        ctx.fillStyle = '#2E2925';
        ctx.fillText(tok.text, 64, cy + 1);
      }
    });

    texture.needsUpdate = true;
    return truncatedText;
  };

  redraw(initialText);

  return {
    texture,
    redraw,
    dispose: () => texture.dispose(),
  };
}

export function createSignboardLitMaterial(options: {
  map: THREE.Texture;
  nightFactorUniform: { value: number };
  initialGlow?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: options.map },
      uGlow: { value: options.initialGlow ?? 1.0 },
      uNightFactor: options.nightFactorUniform,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uGlow;
      uniform float uNightFactor;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float offBrightness = mix(0.68, 0.30, uNightFactor);
        vec3 offCol = tex.rgb * offBrightness * vec3(0.88, 0.90, 0.96);
        float onBoost = mix(1.02, 1.14, uNightFactor);
        vec3 onCol = tex.rgb * onBoost;

        vec3 finalCol = mix(offCol, onCol, clamp(uGlow, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}
