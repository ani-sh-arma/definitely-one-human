import { buildIncidentBullets, computeVerdictStamp } from '../gameplay/chaosCapture.ts';
import type { ChaosSnapshot, ScenarioId, TelemetryLog } from '../types.ts';

const CARD_W = 900;
const CARD_H = 1120;

const INK = '#1B1A17';
const PAPER = '#F4EFE3';
const PAPER_SHADOW = '#E6DEC9';
const MANILA = '#DEC99D';
const CRIMSON = '#C45034';
const SAGE = '#2F5D50';
const BRASS = '#D7A33A';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(clipped.length < rest.length ? `${clipped}…` : clipped);
        return lines;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(null), 1800);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = dataUrl;
  });
}

function addPaperTexture(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  let seed = 4242;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(60, 48, 32, ${0.02 + rand() * 0.04})`
        : `rgba(255, 252, 244, ${0.04 + rand() * 0.05})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawDepartmentSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = SAGE;
  ctx.fillStyle = 'rgba(47, 93, 80, 0.1)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Tiny suspicious fedora icon inside seal
  ctx.fillStyle = SAGE;
  ctx.beginPath();
  ctx.ellipse(0, -1, 18, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.lineTo(-7, -14);
  ctx.lineTo(7, -14);
  ctx.lineTo(10, -2);
  ctx.closePath();
  ctx.fill();
  // Eyes beneath brim
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(-5, 8, 2.5, 0, Math.PI * 2);
  ctx.arc(5, 8, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = SAGE;
  ctx.font = 'bold 7.5px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VERIFIED*', 0, 24);
  ctx.restore();
}

function drawFallbackExhibit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = '#E5DEC9';
  ctx.fillRect(x, y, w, h);

  // Subtle hatched editorial cartoon placeholder
  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.5);

  // Wobbly trench coat silhouette
  ctx.fillStyle = '#D4B98C';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-34, -44);
  ctx.lineTo(34, -44);
  ctx.lineTo(50, 96);
  ctx.lineTo(-50, 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flying fedora
  ctx.save();
  ctx.translate(42, -72);
  ctx.rotate(0.45);
  ctx.fillStyle = '#6B5038';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-16, -20, 32, 20);
  ctx.strokeRect(-16, -20, 32, 20);
  ctx.restore();

  // Raccoon eyes peeking out
  ctx.fillStyle = '#2D3136';
  ctx.beginPath();
  ctx.ellipse(0, -64, 24, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-8, -64, 5, 0, Math.PI * 2);
  ctx.arc(8, -64, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-8, -64, 2.2, 0, Math.PI * 2);
  ctx.arc(8, -64, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#5D5346';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EVIDENCE TOO FAST FOR FILM', 0, 128);
  ctx.restore();
}

function drawPawSignature(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Shaky cursive "Hugh" attempt that degenerates into a pawprint
  ctx.strokeStyle = '#263348';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(2, -20);
  ctx.moveTo(2, -10);
  ctx.quadraticCurveTo(10, -14, 12, -2);
  ctx.quadraticCurveTo(22, -12, 26, -3);
  ctx.quadraticCurveTo(38, 6, 48, -10);
  ctx.quadraticCurveTo(58, -18, 68, -4);
  ctx.stroke();

  // Suspicious inked pawprint stamped next to signature!
  ctx.save();
  ctx.translate(106, -12);
  ctx.rotate(0.24);
  ctx.fillStyle = '#263348';
  ctx.beginPath();
  ctx.ellipse(0, 5, 9, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const toes = [
    [-9, -4],
    [-3, -8],
    [4, -8],
    [10, -3],
  ];
  for (const [tx, ty] of toes) {
    ctx.beginPath();
    ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawDistressedStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  verdict: string,
  subtitle: string,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.18);

  const sw = 304;
  const sh = 104;

  // Translucent ink wash inside stamp
  ctx.fillStyle = 'rgba(244, 239, 227, 0.72)';
  roundedRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 8);
  ctx.fill();

  // Outer & inner double rubber-stamp borders
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  roundedRect(ctx, -sw * 0.5, -sh * 0.5, sw, sh, 8);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  roundedRect(ctx, -sw * 0.5 + 9, -sh * 0.5 + 9, sw - 18, sh - 18, 4);
  ctx.stroke();

  // Auto-scale verdict text to fit crisply inside stamp box
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontSize = 30;
  ctx.font = `900 ${fontSize}px Georgia, "Times New Roman", serif`;
  while (fontSize > 16 && ctx.measureText(verdict.toUpperCase()).width > sw - 42) {
    fontSize -= 2;
    ctx.font = `900 ${fontSize}px Georgia, "Times New Roman", serif`;
  }
  ctx.fillText(verdict.toUpperCase(), 0, -10);

  // Subtitle
  ctx.font = 'bold 12px "Courier New", monospace';
  let subText = subtitle.toUpperCase();
  if (ctx.measureText(subText).width > sw - 38) {
    while (subText.length > 6 && ctx.measureText(`${subText}…`).width > sw - 38) {
      subText = subText.slice(0, -1).trimEnd();
    }
    subText = `${subText}…`;
  }
  ctx.fillText(subText, 0, 22);

  // Distressed wet-ink cutout flecks
  let seed = 909;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.fillStyle = PAPER;
  for (let i = 0; i < 95; i++) {
    const px = (rand() - 0.5) * sw;
    const py = (rand() - 0.5) * sh;
    ctx.globalAlpha = 0.25 + rand() * 0.4;
    ctx.fillRect(px, py, 2 + rand() * 3, 1.5 + rand() * 2);
  }
  ctx.restore();
}

export async function renderScorecardDataUrl(
  telemetry: TelemetryLog,
  snapshot: ChaosSnapshot,
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create scorecard offscreen canvas.');
  }

  // Outer desk mat border
  ctx.fillStyle = '#2B2721';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Manila file tab protruding at top-left
  ctx.fillStyle = MANILA;
  roundedRect(ctx, 36, 16, 286, 48, 10);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  const caseNum = 1040 + Math.round(telemetry.durationSec * 7 + telemetry.finalSuspicion * 3);
  ctx.fillText(`FILE #${caseNum}-BIPED  •  CONFIDENTIAL`, 56, 39);

  // Main warm parchment sheet
  const sheetX = 24;
  const sheetY = 44;
  const sheetW = CARD_W - 48;
  const sheetH = CARD_H - 68;
  ctx.fillStyle = PAPER;
  roundedRect(ctx, sheetX, sheetY, sheetW, sheetH, 6);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Subtle paper grain across parchment
  addPaperTexture(ctx, CARD_W, CARD_H);

  // Inner double-ruled formal stationery frame
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(sheetX + 18, sheetY + 18, sheetW - 36, sheetH - 36);

  // Hole-punch circles down left margin
  for (const hy of [220, 560, 900]) {
    ctx.fillStyle = '#2B2721';
    ctx.beginPath();
    ctx.arc(sheetX + 36, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9D927E';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Official Letterhead
  const contentX = sheetX + 64;
  const contentW = sheetW - 104;
  drawDepartmentSeal(ctx, contentX + 46, sheetY + 86);

  ctx.fillStyle = INK;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('FORM 1099-BIPED  •  OFFICIAL HR AUDIT & REJECTION LETTER', contentX + 112, sheetY + 60);

  ctx.font = '900 28px Georgia, "Times New Roman", serif';
  ctx.fillText('DEPARTMENT OF', contentX + 112, sheetY + 92);
  ctx.fillText('HUMAN VERIFICATION', contentX + 112, sheetY + 122);

  // Horizontal divider under header
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(contentX, sheetY + 148);
  ctx.lineTo(contentX + contentW, sheetY + 148);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(contentX, sheetY + 154);
  ctx.lineTo(contentX + contentW, sheetY + 154);
  ctx.stroke();

  // Candidate Metadata Strip
  ctx.fillStyle = PAPER_SHADOW;
  roundedRect(ctx, contentX, sheetY + 168, contentW, 74, 4);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#5B5144';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText('CANDIDATE:', contentX + 16, sheetY + 190);
  ctx.fillText('SCENARIO / VENUE:', contentX + 16, sheetY + 212);
  ctx.fillText('AUDIT DURATION:', contentX + 16, sheetY + 232);

  ctx.fillStyle = INK;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('HUGH MANN (ALLEGEDLY ONE ADULT)', contentX + 178, sheetY + 190);
  ctx.fillText(
    `${telemetry.scenarioTitle.toUpperCase()} (${telemetry.scenarioId.toUpperCase()})`,
    contentX + 178,
    sheetY + 212,
  );
  ctx.fillText(
    `${telemetry.durationSec.toFixed(1)}s  •  TASKS COMPLETED: ${telemetry.tasksCompleted}/${telemetry.totalTasks}`,
    contentX + 178,
    sheetY + 232,
  );

  // Exhibit A: Tilted Polaroid Snapshot Photo
  const px = contentX + 18;
  const py = sheetY + 266;
  const pw = 512;
  const ph = 338;

  ctx.save();
  ctx.translate(px + pw * 0.5, py + ph * 0.5);
  ctx.rotate(-0.028);

  // Polaroid drop shadow
  ctx.fillStyle = 'rgba(27, 26, 23, 0.2)';
  ctx.fillRect(-pw * 0.5 + 8, -ph * 0.5 + 10, pw, ph);

  // Polaroid cream photo card
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);

  const imgX = -pw * 0.5 + 16;
  const imgY = -ph * 0.5 + 16;
  const imgW = pw - 32;
  const imgH = ph - 74;

  const img = snapshot.dataUrl ? await loadImage(snapshot.dataUrl) : null;
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(imgX, imgY, imgW, imgH);
    ctx.clip();
    // Cover fit nicely inside photo frame
    const scale = Math.max(imgW / img.width, imgH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, imgX + (imgW - drawW) * 0.5, imgY + (imgH - drawH) * 0.5, drawW, drawH);
    ctx.restore();
  } else {
    drawFallbackExhibit(ctx, imgX, imgY, imgW, imgH);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(imgX, imgY, imgW, imgH);

  // Photo caption under polaroid
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('EXHIBIT A — PEAK CHAOS EVIDENCE PHOTO:', imgX, imgY + imgH + 22);
  ctx.font = 'italic 14px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#4A3F33';
  const captionLines = wrapLines(
    ctx,
    snapshot.caption || telemetry.peakChaosReason || 'Unexplained trench coat turbulence.',
    imgW,
    1,
  );
  ctx.fillText(captionLines[0] || '', imgX, imgY + imgH + 42);

  // Masking tape strips holding top corners
  const tapePositions = [
    [-pw * 0.5 + 4, -ph * 0.5 + 2, -0.58],
    [pw * 0.5 - 4, -ph * 0.5 + 2, 0.58],
  ];
  for (const [tx, ty, trot] of tapePositions) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(trot);
    ctx.fillStyle = 'rgba(232, 212, 162, 0.8)';
    ctx.fillRect(-38, -11, 76, 22);
    ctx.strokeStyle = 'rgba(130, 108, 68, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-38, -11, 76, 22);
    ctx.restore();
  }

  ctx.restore();

  // Giant Humanity Score Readout & Segmented Bar
  const scoreY = sheetY + 642;
  const accentColor = telemetry.won
    ? SAGE
    : telemetry.humanityScore >= 50
      ? BRASS
      : CRIMSON;

  ctx.fillStyle = '#5B5144';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('FINAL HUMANITY ASSESSMENT:', contentX, scoreY);

  ctx.fillStyle = accentColor;
  ctx.font = '900 54px Georgia, "Times New Roman", serif';
  ctx.fillText(`${telemetry.humanityScore}% HUMAN`, contentX, scoreY + 54);

  // Segmented 20-block score meter bar
  const barX = contentX;
  const barY = scoreY + 72;
  const barW = contentW;
  const barH = 22;
  const segments = 20;
  const filledSegs = Math.round((telemetry.humanityScore / 100) * segments);
  const gap = 5;
  const segW = (barW - gap * (segments - 1)) / segments;
  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < filledSegs ? accentColor : '#DED6C3';
    roundedRect(ctx, barX + i * (segW + gap), barY, segW, barH, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Rotated rubber stamp from computeVerdictStamp
  const stamp = computeVerdictStamp(telemetry);
  const stampColor = telemetry.won ? SAGE : CRIMSON;
  drawDistressedStamp(
    ctx,
    contentX + contentW - 172,
    sheetY + 566,
    stamp.verdict,
    stamp.subtitle,
    stampColor,
  );

  // Compact telemetry stat chips
  const chips = [
    `SUSPICION: ${Math.round(telemetry.finalSuspicion)}%`,
    `BUTTONS POPPED: ${telemetry.buttonsPopped}`,
    `SPILLS: ${telemetry.spillsOnNpc}`,
    `SHUSHES: ${telemetry.feralShushes}`,
  ];
  const chipY = barY + 34;
  let cx = contentX;
  ctx.font = 'bold 11.5px "Courier New", monospace';
  for (const label of chips) {
    const cw = ctx.measureText(label).width + 20;
    ctx.fillStyle = PAPER_SHADOW;
    roundedRect(ctx, cx, chipY, cw, 26, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(label, cx + 10, chipY + 17);
    cx += cw + 10;
  }

  // Typewriter-style Incident Report Bullet List
  const reportY = chipY + 52;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, reportY);
  ctx.lineTo(contentX + contentW, reportY);
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('INCIDENT REPORT & FIELD OBSERVATIONS:', contentX, reportY + 26);

  const rawBullets = buildIncidentBullets(telemetry);
  const bullets = rawBullets.length
    ? rawBullets.slice(0, 6)
    : ['Candidate behaved within nominal bipedal parameters (suspiciously so).'];

  ctx.font = '15px "Courier New", monospace';
  let cursorY = reportY + 56;
  const maxReportY = sheetY + sheetH - 122;

  for (const raw of bullets) {
    if (cursorY > maxReportY) break;
    const clean = raw.replace(/^[•\-*\s]+/, '').trim();
    const lines = wrapLines(ctx, clean, contentW - 28, 2);
    ctx.fillStyle = stampColor;
    ctx.fillText('■', contentX + 4, cursorY);
    ctx.fillStyle = INK;
    for (let i = 0; i < lines.length; i++) {
      if (cursorY > maxReportY) break;
      ctx.fillText(lines[i], contentX + 24, cursorY);
      cursorY += 22;
    }
    cursorY += 7;
  }

  // Footer: Applicant Signature & Game Watermark
  const footY = sheetY + sheetH - 94;
  ctx.strokeStyle = 'rgba(27, 26, 23, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(contentX, footY);
  ctx.lineTo(contentX + 286, footY);
  ctx.moveTo(contentX + contentW - 240, footY);
  ctx.lineTo(contentX + contentW, footY);
  ctx.stroke();

  drawPawSignature(ctx, contentX + 18, footY - 8);

  ctx.fillStyle = '#5B5144';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('APPLICANT SIGNATURE (SUSPICIOUS PAWPRINT)', contentX, footY + 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = SAGE;
  ctx.font = 'italic bold 16px Georgia, serif';
  ctx.fillText('Dept. of Bipeds, HR', contentX + contentW - 12, footY - 10);
  ctx.fillStyle = '#5B5144';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText('AUTHORIZING HUMAN CLERK', contentX + contentW, footY + 18);

  // Bottom bar
  ctx.fillStyle = INK;
  ctx.fillRect(sheetX + 18, sheetY + sheetH - 52, sheetW - 36, 34);
  ctx.fillStyle = '#EFE9DB';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    'DEFINITELY ONE HUMAN  •  definitelyonehuman.game',
    sheetX + sheetW * 0.5,
    sheetY + sheetH - 31,
  );

  return canvas.toDataURL('image/png');
}

export function downloadScorecardPng(dataUrl: string, scenarioId: ScenarioId): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `human-audit-${scenarioId}.png`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
