import { getDefaultStreetName, t } from './i18n';
import { sanitizeMemoContent, sanitizeStreetName } from './rules';
import type { Locale, PostcardRenderOptions, ReceiptRenderOptions } from './types';

const FONT_MONO = "'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'Noto Sans Mono CJK TC', monospace";

const INK_COLOR = '#2E2925';
const MUTED_INK = '#6E6358';
const VERMILION = '#C23B2B';

function getSansFont(locale: Locale): string {
  if (locale === 'ja') {
    return "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Yu Gothic', 'Noto Sans JP', 'PingFang TC', sans-serif";
  }
  if (locale === 'en') {
    return "'-apple-system', 'BlinkMacSystemFont', 'SF Pro Rounded', 'Hiragino Sans', 'Noto Sans', sans-serif";
  }
  return "'PingFang TC', 'Noto Sans TC', 'Hiragino Sans TC', 'Microsoft JhengHei', sans-serif";
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 繪製暖米方格紙底面＋細緻紙紋噪點 */
function drawGraphPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isNight = false
): void {
  const bg = isNight ? '#ECE5D8' : '#F4EFE6';
  const grid = isNight ? '#DDD3C2' : '#E3DACB';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const step = 36;
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = step; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = step; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.fillStyle = 'rgba(46, 41, 37, 0.032)';
  for (let i = 0; i < 650; i += 1) {
    const px = nextRand() * width;
    const py = nextRand() * height;
    const sz = 1 + nextRand() * 2;
    ctx.fillRect(px, py, sz, sz);
  }
}

/** 將來源街景圖以 cover 模式裁切繪入指定矩形 */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  locale: Locale,
  isNight = false
): void {
  ctx.save();
  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    if (isNight) {
      grad.addColorStop(0, '#2B3347');
      grad.addColorStop(1, '#444F68');
    } else {
      grad.addColorStop(0, '#F5EBDC');
      grad.addColorStop(1, '#E6D6BE');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = isNight ? '#FFE29A' : '#8C7A68';
    ctx.font = `600 28px ${getSansFont(locale)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t(locale, 'canvas.fallbackScene'), x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }

  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

const NO_LINE_START_PUNCT = new Set([
  '，',
  '。',
  '、',
  '！',
  '？',
  '：',
  '；',
  '」',
  '』',
  '）',
  '》',
  '】',
  '…',
  '・',
  'ー',
  '〜',
  'っ',
  'ゃ',
  'ゅ',
  'ょ',
  'ッ',
  'ャ',
  'ュ',
  'ョ',
  ',',
  '.',
  '!',
  '?',
  ':',
  ';',
  ')',
]);

/** 繪製多語友善自動換行文字（中／日避頭點禁則處理 ＋ 英文單詞邊界斷行），回傳最終 Y */
function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4,
  locale: Locale = 'zh-TW'
): number {
  const lines: string[] = [];
  let truncated = false;

  const isLatinWordWrap = locale === 'en' && /^[\x00-\xFF\u2010-\u2027\s]+$/.test(text);

  if (isLatinWordWrap) {
    const paragraphs = text.split('\n');
    for (let p = 0; p < paragraphs.length; p += 1) {
      const words = paragraphs[p].split(/\s+/).filter(Boolean);
      let current = '';
      for (let wIdx = 0; wIdx < words.length; wIdx += 1) {
        const word = words[wIdx];
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
          if (lines.length >= maxLines) {
            truncated = true;
            current = '';
            break;
          }
        } else {
          current = test;
        }
      }
      if (current && lines.length < maxLines) {
        lines.push(current);
      }
      if (lines.length >= maxLines) {
        if (p < paragraphs.length - 1) truncated = true;
        break;
      }
    }
  } else {
    const chars = Array.from(text);
    let current = '';

    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      if (ch === '\n') {
        lines.push(current);
        current = '';
        if (lines.length >= maxLines) {
          truncated = i < chars.length - 1;
          break;
        }
        continue;
      }

      const test = current + ch;
      const width = ctx.measureText(test).width;
      if (width > maxWidth && current.length > 0) {
        if (NO_LINE_START_PUNCT.has(ch)) {
          // 中日避頭點：僅允許微幅行尾懸掛，超寬則拉前一字一同換行，絕不讓標點孤立行首或貼近右印章
          if (width <= maxWidth + 14) {
            current = test;
            continue;
          }
          const currChars = Array.from(current);
          const carry = currChars.length > 1 ? currChars.pop() : undefined;
          if (carry !== undefined) {
            lines.push(currChars.join(''));
            current = carry + ch;
          } else {
            lines.push(current);
            current = ch;
          }
        } else {
          lines.push(current);
          current = ch;
        }

        if (lines.length >= maxLines) {
          truncated = true;
          current = '';
          break;
        }
      } else {
        current = test;
      }
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }
  }

  let cursorY = y;
  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    if (truncated && i === lines.length - 1) {
      const lineChars = Array.from(line);
      line = lineChars.slice(0, Math.max(1, lineChars.length - 1)).join('') + '…';
    }
    ctx.fillText(line, x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

/** 繪製角落品牌小印章（明信片用） */
function drawCornerStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  locale: Locale,
  radius = 48
): void {
  const fontSans = getSansFont(locale);
  const topText = t(locale, 'canvas.cornerStampTop');
  const bottomText = t(locale, 'canvas.cornerStampBottom');

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.16);
  ctx.strokeStyle = 'rgba(194, 59, 43, 0.82)';
  ctx.fillStyle = 'rgba(194, 59, 43, 0.85)';
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const topSize = locale === 'ja' ? 14 : locale === 'en' ? 13 : 18;
  ctx.font = `700 ${topSize}px ${fontSans}`;
  ctx.fillText(topText, 0, -7);
  ctx.font = `600 ${locale === 'en' ? 9.5 : 11}px ${FONT_MONO}`;
  ctx.fillText(bottomText, 0, 14);
  ctx.restore();
}

/** 繪製斜蓋朱紅圓形復古人格印章（《小街營業收據》專用，支援繁中／日文／英文） */
function drawVermilionPersonaStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  stampLabel: string,
  locale: Locale,
  radius = 86
): void {
  const fontSans = getSansFont(locale);
  const topCaption = t(locale, 'canvas.stampTop');
  const bottomCaption = t(locale, 'canvas.stampBottom');

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);

  ctx.strokeStyle = 'rgba(194, 59, 43, 0.86)';
  ctx.fillStyle = 'rgba(194, 59, 43, 0.88)';

  // 外粗圈
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // 內細圈
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 10, 0, Math.PI * 2);
  ctx.stroke();

  // 橫隔線
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-radius + 18, -28);
  ctx.lineTo(radius - 18, -28);
  ctx.moveTo(-radius + 18, 28);
  ctx.lineTo(radius - 18, 28);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${locale === 'en' ? 14 : 17}px ${fontSans}`;
  ctx.fillText(topCaption, 0, -47);

  // 主印章人格名：英文兩詞採雙行堆疊，中日文 4 字大字呈現
  const isAscii = /^[\x20-\x7e]+$/.test(stampLabel);
  if (isAscii && stampLabel.includes(' ')) {
    const parts = stampLabel.split(/\s+/).filter(Boolean);
    ctx.font = `800 18px ${fontSans}`;
    ctx.fillText(parts[0], 0, -10);
    ctx.fillText(parts.slice(1).join(' '), 0, 12);
  } else {
    const chars = Array.from(stampLabel);
    const fontSize = isAscii
      ? chars.length <= 7
        ? 22
        : 17
      : chars.length <= 4
        ? 30
        : chars.length <= 6
          ? 24
          : 20;
    ctx.font = `800 ${fontSize}px ${fontSans}`;
    ctx.fillText(stampLabel, 0, 1);
  }

  ctx.font = `700 ${locale === 'ja' ? 13 : 14}px ${fontSans}`;
  ctx.fillText(bottomCaption, 0, 49);

  // 模擬手工蓋章微微缺墨紋理
  let seed = 9103;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.fillStyle = 'rgba(252, 249, 242, 0.45)';
  for (let i = 0; i < 42; i += 1) {
    const a = rand() * Math.PI * 2;
    const dist = rand() * radius;
    const sx = Math.cos(a) * dist;
    const sy = Math.sin(a) * dist;
    ctx.fillRect(sx, sy, 2 + rand() * 3.5, 2 + rand() * 2.5);
  }

  ctx.restore();
}

/** 繪製台日老店感熱紙鋸齒邊外框路徑 */
function buildSerratedReceiptPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  toothWidth = 22,
  toothHeight = 11
): void {
  const teethCount = Math.max(8, Math.floor(w / toothWidth));
  const actualToothW = w / teethCount;

  ctx.beginPath();
  ctx.moveTo(x, y + toothHeight);
  for (let i = 0; i < teethCount; i += 1) {
    const tx = x + i * actualToothW;
    ctx.lineTo(tx + actualToothW * 0.5, y);
    ctx.lineTo(tx + actualToothW, y + toothHeight);
  }
  ctx.lineTo(x + w, y + h - toothHeight);
  for (let i = teethCount - 1; i >= 0; i -= 1) {
    const tx = x + i * actualToothW;
    ctx.lineTo(tx + actualToothW * 0.5, y + h);
    ctx.lineTo(tx, y + h - toothHeight);
  }
  ctx.closePath();
}

/** 繪製手繪感條碼 */
function drawHandcraftedBarcode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seedNumber: number
): void {
  ctx.save();
  ctx.fillStyle = INK_COLOR;
  let seed = Math.max(17, seedNumber * 97 + 421);
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let cursor = x;
  while (cursor < x + w - 4) {
    const barW = next() > 0.68 ? 6 : next() > 0.35 ? 3.5 : 2;
    const gapW = next() > 0.65 ? 5 : 3;
    const jitterH = (next() - 0.5) * 4;
    if (cursor + barW <= x + w) {
      ctx.fillRect(cursor, y, barW, h + jitterH);
    }
    cursor += barW + gapW;
  }
  ctx.restore();
}

/**
 * 頁籤 A：純街景明信片 PNG（支援 9:16 ＆ 4:5，完整支援 zh-TW / ja / en）
 * - 暖米方格紙框 ＋ 街名 ＋ 日期天氣 ＋ 角落小印章
 * - 嚴格絕不印出任何個人備忘文字
 */
export async function renderPostcardPng(options: PostcardRenderOptions): Promise<string> {
  const locale: Locale = options.locale ?? 'zh-TW';
  const fontSans = getSansFont(locale);
  const width = 1080;
  const height = options.aspect === '9:16' ? 1920 : 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to initialize Canvas 2D context');
  }

  const streetName = sanitizeStreetName(options.streetName, getDefaultStreetName(locale));
  const isNight = Boolean(options.isNight);

  drawGraphPaperBackground(ctx, width, height, isNight);

  const padX = 72;
  const padTop = options.aspect === '9:16' ? 118 : 76;
  const padBottom = options.aspect === '9:16' ? 118 : 76;
  const cardX = padX;
  const cardY = padTop;
  const cardW = width - padX * 2;
  const cardH = height - padTop - padBottom;

  ctx.save();
  ctx.shadowColor = 'rgba(46, 41, 37, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#FCF9F2';
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 3;
  ctx.stroke();

  const photoMargin = 38;
  const photoX = cardX + photoMargin;
  const photoY = cardY + photoMargin;
  const photoW = cardW - photoMargin * 2;
  const footerHeight = options.aspect === '9:16' ? 310 : 250;
  const photoH = cardH - photoMargin - footerHeight;

  const img = await loadImage(options.sceneDataUrl);
  ctx.save();
  drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 18);
  ctx.clip();
  drawImageCover(ctx, img, photoX, photoY, photoW, photoH, locale, isNight);
  ctx.restore();

  drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 18);
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const textX = photoX + 8;
  const titleY = photoY + photoH + (options.aspect === '9:16' ? 88 : 68);

  ctx.fillStyle = INK_COLOR;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 46px ${fontSans}`;
  ctx.fillText(streetName, textX, titleY);

  ctx.fillStyle = MUTED_INK;
  ctx.font = `500 25px ${fontSans}`;
  const metaLine = `${options.dateLabel}  ·  ${options.weatherLabel}`;
  ctx.fillText(metaLine, textX, titleY + 52);

  const allLit = options.scheduledCount > 0 && options.litCount >= options.scheduledCount;
  const totalDisplay = Math.max(options.scheduledCount, options.litCount);
  const pillText = allLit
    ? t(locale, 'canvas.allLitPill', { lit: options.litCount, total: options.scheduledCount })
    : t(locale, 'canvas.litCountPill', { lit: options.litCount, total: totalDisplay });

  const pillFontSize = locale === 'en' ? 21 : 23;
  ctx.font = `600 ${pillFontSize}px ${fontSans}`;
  const maxPillW = cardW - 220;
  const pillTextW = Math.min(ctx.measureText(pillText).width, maxPillW - 44);
  const pillW = pillTextW + 44;
  const pillH = 48;
  const pillY = titleY + 84;

  drawRoundedRectPath(ctx, textX, pillY, pillW, pillH, 24);
  ctx.fillStyle = allLit ? '#FFF0C8' : '#F2E9DA';
  ctx.fill();
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = INK_COLOR;
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, textX + 22, pillY + pillH / 2 + 1, maxPillW - 44);

  if (options.showBrandStamp !== false) {
    drawCornerStamp(ctx, cardX + cardW - 102, cardY + cardH - 104, locale, 48);
  }

  return canvas.toDataURL('image/png');
}

/**
 * 頁籤 B：《小街營業收據》/《路地裏の営業レシート》/《ALLEYDAY RECEIPT》PNG
 * - 台日復古感熱紙鋸齒邊 ＋ 暖米方格紙襯底 ＋ 繁中／日文／英文三語適配
 * - 零失敗天數、零完成率百分比
 * - 隱私硬規則：includeQuote 預設 false（隱藏摘錄），僅用戶手動開啟才印出
 */
export async function renderReceiptPng(options: ReceiptRenderOptions): Promise<string> {
  const locale: Locale = options.locale ?? 'zh-TW';
  const fontSans = getSansFont(locale);
  const width = 1080;
  const includeQuote = options.includeQuote === true;
  const sanitizedQuote = includeQuote && options.quoteText ? sanitizeMemoContent(options.quoteText) : '';
  const hasQuoteBox = sanitizedQuote.length > 0;
  const height = hasQuoteBox ? 1740 : 1580;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to initialize Canvas 2D context');
  }

  const streetName = sanitizeStreetName(options.streetName, getDefaultStreetName(locale));

  drawGraphPaperBackground(ctx, width, height, Boolean(options.isNight));

  const receiptW = 840;
  const receiptX = (width - receiptW) / 2;
  const receiptY = 82;
  const receiptH = height - 164;

  ctx.save();
  ctx.shadowColor = 'rgba(46, 41, 37, 0.16)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 16;
  buildSerratedReceiptPath(ctx, receiptX, receiptY, receiptW, receiptH, 24, 12);
  ctx.fillStyle = '#FCF9F2';
  ctx.fill();
  ctx.restore();

  buildSerratedReceiptPath(ctx, receiptX, receiptY, receiptW, receiptH, 24, 12);
  ctx.strokeStyle = 'rgba(46, 41, 37, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const innerX = receiptX + 60;
  const innerW = receiptW - 120;
  let y = receiptY + 68;

  // 收據標頭
  ctx.fillStyle = MUTED_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillText(t(locale, 'canvas.receiptSubheader'), width / 2, y);

  y += 52;
  ctx.fillStyle = INK_COLOR;
  const titleSize = locale === 'ja' ? 40 : locale === 'en' ? 42 : 44;
  ctx.font = `800 ${titleSize}px ${fontSans}`;
  ctx.fillText(t(locale, 'canvas.receiptTitle'), width / 2, y);

  y += 38;
  ctx.fillStyle = MUTED_INK;
  ctx.font = `500 23px ${fontSans}`;
  ctx.fillText(`${streetName}  ·  ${options.dateLabel}`, width / 2, y);

  y += 28;
  ctx.strokeStyle = 'rgba(46, 41, 37, 0.32)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerX + innerW, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 頂部 16:7 街景橫幅
  y += 30;
  const bannerH = Math.round((innerW * 7) / 16);
  const img = await loadImage(options.sceneDataUrl);

  ctx.save();
  drawRoundedRectPath(ctx, innerX, y, innerW, bannerH, 12);
  ctx.clip();
  drawImageCover(ctx, img, innerX, y, innerW, bannerH, locale, Boolean(options.isNight));
  ctx.restore();

  drawRoundedRectPath(ctx, innerX, y, innerW, bannerH, 12);
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  y += bannerH + 48;

  // 等寬字體溫暖營業事實明細（零焦慮、零完成率百分比）
  const drawRow = (label: string, value: string) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED_INK;
    ctx.font = `600 ${locale === 'en' ? 21 : 24}px ${FONT_MONO}`;
    ctx.fillText(label, innerX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = INK_COLOR;
    ctx.font = `700 ${locale === 'en' ? 24 : 26}px ${fontSans}`;
    ctx.fillText(value, innerX + innerW, y);

    const labelW = ctx.measureText(label).width;
    const valW = ctx.measureText(value).width;
    const dotStart = innerX + labelW + 22;
    const dotEnd = innerX + innerW - valW - 18;
    if (dotEnd > dotStart + 20) {
      ctx.save();
      ctx.strokeStyle = 'rgba(110, 99, 88, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(dotStart, y - 6);
      ctx.lineTo(dotEnd, y - 6);
      ctx.stroke();
      ctx.restore();
    }

    y += 54;
  };

  drawRow(
    t(locale, 'canvas.rowTotalLights'),
    t(locale, 'canvas.valTotalLights', { count: options.totalStreetLights })
  );
  drawRow(
    t(locale, 'canvas.rowActiveDays'),
    t(locale, 'canvas.valActiveDays', { count: Math.max(1, options.activeDaysCount) })
  );
  drawRow(
    t(locale, 'canvas.rowTopShop'),
    t(locale, 'canvas.valTopShop', {
      emoji: options.topShopEmoji,
      name: options.topShopName,
      count: options.topShopLights,
    })
  );
  drawRow(t(locale, 'canvas.rowUsualTime'), options.usualTimeLabel);

  y += 6;
  ctx.strokeStyle = 'rgba(46, 41, 37, 0.32)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerX + innerW, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 巷口人格診斷區（左側文字，右側斜蓋朱紅圓章）
  y += 48;
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED_INK;
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillText(t(locale, 'canvas.personaHeader'), innerX, y);

  y += 46;
  ctx.fillStyle = VERMILION;
  const formattedPersonaTitle = t(locale, 'canvas.personaTitleWrap', { title: options.persona.title });
  const maxPersonaTitleW = innerW - 208;
  let personaFontSize = 38;
  ctx.font = `800 ${personaFontSize}px ${fontSans}`;
  while (ctx.measureText(formattedPersonaTitle).width > maxPersonaTitleW && personaFontSize > 26) {
    personaFontSize -= 2;
    ctx.font = `800 ${personaFontSize}px ${fontSans}`;
  }
  ctx.fillText(formattedPersonaTitle, innerX, y, maxPersonaTitleW);

  y += 40;
  ctx.fillStyle = INK_COLOR;
  ctx.font = `500 ${locale === 'en' ? 22 : 23}px ${fontSans}`;
  const taglineEndY = drawWrappedText(
    ctx,
    options.persona.tagline,
    innerX,
    y,
    innerW - 218,
    36,
    3,
    locale
  );

  drawVermilionPersonaStamp(
    ctx,
    innerX + innerW - 88,
    y + 8,
    options.persona.stampLabel,
    locale,
    84
  );

  y = Math.max(taglineEndY + 26, y + 128);

  // 可選「精選一句話摘錄」（預設隱藏，僅當 includeQuote === true 才繪製）
  if (hasQuoteBox) {
    const boxPad = 24;
    const boxH = 148;
    drawRoundedRectPath(ctx, innerX, y, innerW, boxH, 14);
    ctx.fillStyle = '#F6EFE2';
    ctx.fill();
    ctx.strokeStyle = 'rgba(46, 41, 37, 0.25)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = MUTED_INK;
    ctx.textAlign = 'left';
    ctx.font = `600 19px ${fontSans}`;
    const quoteSource = options.quoteShopName
      ? t(locale, 'canvas.quoteFromShop', { shop: options.quoteShopName })
      : t(locale, 'canvas.quoteFromBulletin');
    ctx.fillText(`✎ ${quoteSource}`, innerX + boxPad, y + 36);

    ctx.fillStyle = INK_COLOR;
    ctx.font = `500 23px ${fontSans}`;
    drawWrappedText(
      ctx,
      t(locale, 'canvas.quoteWrap', { text: sanitizedQuote }),
      innerX + boxPad,
      y + 76,
      innerW - boxPad * 2,
      34,
      2,
      locale
    );

    y += boxH + 34;
  }

  // 底部手繪條碼與感謝語
  ctx.strokeStyle = 'rgba(46, 41, 37, 0.26)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerX + innerW, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 34;
  const barcodeW = 460;
  const barcodeX = (width - barcodeW) / 2;
  drawHandcraftedBarcode(ctx, barcodeX, y, barcodeW, 68, options.totalStreetLights + options.activeDaysCount);

  y += 98;
  ctx.fillStyle = MUTED_INK;
  ctx.textAlign = 'center';
  ctx.font = `600 20px ${FONT_MONO}`;
  const serial = String(options.totalStreetLights).padStart(5, '0');
  ctx.fillText(t(locale, 'canvas.barcodeFooter', { serial }), width / 2, y);

  return canvas.toDataURL('image/png');
}

/** 觸發瀏覽器下載 PNG 檔案 */
export function downloadPngDataUrl(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const safeName = filename.endsWith('.png') ? filename : `${filename}.png`;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
