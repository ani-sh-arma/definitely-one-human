import {
  FLOOR_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
  dist,
  type FeralEvent,
  type FloatingToast,
  type GameState,
  type LiquidDroplet,
  type NpcState,
  type Particle,
  type PropState,
  type ScatteredRaccoon,
  type TrenchCoatState,
  type Vec2,
} from '../types.ts';

// Editorial New-Yorker-meets-Untitled-Goose-Game Palette
const INK = '#1B1A17';
const MAT_BG = '#24211D';
const PAPER_BG = '#EFE9DB';
const PAPER_WARM = '#E5DEC9';
const COAT_BEIGE = '#D4B98C';
const COAT_SHADOW = '#B99A6B';
const COAT_LIGHT = '#E3CAA0';
const COAT_BUTTON = '#4A3728';
const FUR_SLATE = '#6B747E';
const FUR_DARK = '#2D3136';
const FUR_LIGHT = '#EAE6DF';
const CRIMSON = '#C45034';
const SAGE = '#2F5D50';
const BRASS = '#E9B44C';
const BRASS_LIGHT = '#FCE29B';

function roundedRectPath(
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

function setInk(ctx: CanvasRenderingContext2D, width = 2.6): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color = BRASS_LIGHT,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  const inner = size * 0.24;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? size : inner;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.16,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(27, 26, 23, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaperGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 140;
  tile.height = 140;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  // Deterministic pseudo-random speckle & delicate cotton fibers
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 900; i++) {
    const x = rand() * tile.width;
    const y = rand() * tile.height;
    const dark = rand() > 0.45;
    const alpha = dark ? 0.03 + rand() * 0.045 : 0.035 + rand() * 0.04;
    tctx.fillStyle = dark ? `rgba(54, 44, 30, ${alpha})` : `rgba(255, 252, 244, ${alpha})`;
    const sz = rand() > 0.85 ? 2 : 1;
    tctx.fillRect(x, y, sz, sz);
  }

  tctx.lineWidth = 0.6;
  for (let i = 0; i < 28; i++) {
    const x = rand() * tile.width;
    const y = rand() * tile.height;
    const len = 5 + rand() * 14;
    const ang = rand() * Math.PI * 2;
    tctx.strokeStyle =
      rand() > 0.5 ? 'rgba(90, 74, 52, 0.04)' : 'rgba(255, 250, 238, 0.055)';
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    tctx.stroke();
  }

  return ctx.createPattern(tile, 'repeat');
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  if (current) {
    // Handle remaining words if we hit maxLines
    const used = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const rest = words.slice(used).join(' ');
    if (rest && lines.length === maxLines - 1 && rest !== current) {
      let truncated = rest;
      while (truncated.length > 4 && ctx.measureText(`${truncated}…`).width > maxWidth) {
        truncated = truncated.slice(0, -1).trimEnd();
      }
      lines.push(truncated.length < rest.length ? `${truncated}…` : truncated);
    } else {
      lines.push(current);
    }
  }
  return lines;
}

export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private paperPattern: CanvasPattern | null = null;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private cssWidth = WORLD_WIDTH;
  private cssHeight = WORLD_HEIGHT;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize Canvas 2D context.');
    }
    this.ctx = context;
    this.paperPattern = drawPaperGrainPattern(this.ctx);
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const fallbackW = this.canvas.parentElement?.clientWidth || window.innerWidth || WORLD_WIDTH;
    const fallbackH = this.canvas.parentElement?.clientHeight || window.innerHeight || WORLD_HEIGHT;
    const cssW = Math.max(1, rect.width || fallbackW);
    const cssH = Math.max(1, rect.height || fallbackH);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.cssWidth = cssW;
    this.cssHeight = cssH;

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.scale = Math.min(cssW / WORLD_WIDTH, cssH / WORLD_HEIGHT);
    this.offsetX = (cssW - WORLD_WIDTH * this.scale) * 0.5;
    this.offsetY = (cssH - WORLD_HEIGHT * this.scale) * 0.5;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const safeScale = this.scale || 1;
    return {
      x: (localX - this.offsetX) / safeScale,
      y: (localY - this.offsetY) / safeScale,
    };
  }

  public render(state: GameState): void {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Letterbox mat background
    ctx.fillStyle = MAT_BG;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // Map into logical 1280x720 world with camera shake
    const shakeMag = Math.min(18, state.cameraShake * 1.15);
    const shakeX = shakeMag > 0.05 ? Math.sin(state.elapsedSec * 97.3) * shakeMag : 0;
    const shakeY = shakeMag > 0.05 ? Math.cos(state.elapsedSec * 113.7) * shakeMag * 0.72 : 0;

    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    // Clip to logical editorial illustration frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.clip();

    ctx.translate(shakeX, shakeY);

    // 1. Scenario Background Environment
    this.drawScenarioEnvironment(ctx, state);

    // 2. Floor shadows beneath desk, NPC, coat
    this.drawSceneShadows(ctx, state);

    // 3. Back props (conveyor mat, chairs behind desk edge)
    const backProps = state.props.filter(
      (p) =>
        p.grabbedBy === null &&
        (p.kind === 'conveyor_zone' || p.kind === 'chair' || p.kind === 'date_chair'),
    );
    for (const prop of backProps) {
      this.drawProp(ctx, prop, state);
    }

    // 4. Expressive NPC behind desk/counter
    this.drawNpc(ctx, state.npc, state);

    // 5. Desk / Checkout Counter / Dining Table
    this.drawDeskSurface(ctx, state);

    // 6. Un-grabbed table/scene props
    const midProps = state.props.filter(
      (p) =>
        p.grabbedBy === null &&
        p.kind !== 'conveyor_zone' &&
        p.kind !== 'chair' &&
        p.kind !== 'date_chair',
    );
    // Draw flat resting props first so upright props overlap cleanly
    midProps.sort((a, b) => {
      const aFlat = a.kind === 'contract' || a.kind === 'hand_npc' ? 0 : 1;
      const bFlat = b.kind === 'contract' || b.kind === 'hand_npc' ? 0 : 1;
      if (aFlat !== bFlat) return aFlat - bFlat;
      return a.y - b.y;
    });
    for (const prop of midProps) {
      this.drawProp(ctx, prop, state);
    }

    // 7. Feral distraction arc behind coat/hands
    if (state.feralEvent && !state.coat.coatExploded) {
      this.drawFeralTelegraph(ctx, state.feralEvent, state);
    }

    // 8. Hugh Mann (3 raccoons in a trench coat) OR exploded raccoons
    if (!state.coat.coatExploded) {
      this.drawTrenchCoat(ctx, state.coat, state);
    } else {
      this.drawExplodedScene(ctx, state.coat, state);
    }

    // 9. Detached flying/fallen fedora rendered separately
    if (state.coat.fedora.detached || !state.coat.fedora.worn) {
      this.drawFedora(
        ctx,
        state.coat.fedora.x,
        state.coat.fedora.y,
        state.coat.fedora.angle,
        1.0,
      );
    }

    // 10. Grabbed props on top of coat/gloves so player always sees them clearly
    const grabbedProps = state.props.filter((p) => p.grabbedBy !== null);
    for (const prop of grabbedProps) {
      this.drawProp(ctx, prop, state);
    }

    // 11. Subtle hand grab / hover rings (rendered cleanly above props when active)
    if (!state.coat.coatExploded) {
      this.drawHandIndicators(ctx, state.coat, state);
    }

    // 12. Liquid droplets & Particles
    this.drawDroplets(ctx, state.droplets);
    this.drawParticles(ctx, state.particles);

    // 13. NPC comic speech bubble
    if (state.npc.speechTimer > 0 && state.npc.speechText) {
      this.drawSpeechBubble(ctx, state.npc, state);
    }

    // 14. Floating feedback toasts
    this.drawToasts(ctx, state.toasts);

    // 15. Subtle tension vignette when suspicion runs hot
    if (state.suspicion > 60) {
      this.drawSuspicionVignette(ctx, state);
    }

    // 16. Editorial paper grain texture overlay
    if (this.paperPattern) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = this.paperPattern;
      ctx.fillRect(-30, -30, WORLD_WIDTH + 60, WORLD_HEIGHT + 60);
      ctx.restore();
    }

    ctx.restore(); // end clip

    // Crisp editorial plate border around 1280x720 frame
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Environments
  // ---------------------------------------------------------------------------

  private drawScenarioEnvironment(ctx: CanvasRenderingContext2D, state: GameState): void {
    switch (state.scenarioId) {
      case 'grocery':
        this.drawGroceryEnvironment(ctx, state);
        break;
      case 'date':
        this.drawDateEnvironment(ctx, state);
        break;
      case 'interview':
      case 'endless':
      default:
        this.drawOfficeEnvironment(ctx, state);
        break;
    }
  }

  private drawOfficeEnvironment(ctx: CanvasRenderingContext2D, state: GameState): void {
    // Upper warm cream wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    wallGrad.addColorStop(0, '#F3EEE2');
    wallGrad.addColorStop(1, PAPER_WARM);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(-30, -30, WORLD_WIDTH + 60, FLOOR_Y + 30);

    // Subtle vertical architectural wall paneling
    ctx.strokeStyle = 'rgba(138, 122, 95, 0.22)';
    ctx.lineWidth = 2;
    for (let x = 40; x < WORLD_WIDTH; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 420);
      ctx.stroke();
    }

    // Lower wainscoting band
    ctx.fillStyle = '#DBD0B8';
    ctx.fillRect(-30, 412, WORLD_WIDTH + 60, FLOOR_Y - 412);
    setInk(ctx, 2.2);
    ctx.beginPath();
    ctx.moveTo(-30, 412);
    ctx.lineTo(WORLD_WIDTH + 30, 412);
    ctx.stroke();

    // Wainscoting recessed frames
    ctx.strokeStyle = '#B7AA8F';
    ctx.lineWidth = 2;
    for (let x = 28; x < WORLD_WIDTH - 40; x += 156) {
      roundedRectPath(ctx, x, 434, 128, 152, 4);
      ctx.stroke();
    }

    // Floor: warm matte oak planks
    ctx.fillStyle = '#C9B391';
    ctx.fillRect(-30, FLOOR_Y, WORLD_WIDTH + 60, WORLD_HEIGHT - FLOOR_Y + 40);
    ctx.strokeStyle = 'rgba(74, 55, 40, 0.26)';
    ctx.lineWidth = 1.6;
    for (let y = FLOOR_Y + 22; y < WORLD_HEIGHT + 20; y += 24) {
      ctx.beginPath();
      ctx.moveTo(-30, y);
      ctx.lineTo(WORLD_WIDTH + 30, y);
      ctx.stroke();
    }
    // Baseboard molding
    ctx.fillStyle = '#8C7A60';
    ctx.fillRect(-30, FLOOR_Y - 16, WORLD_WIDTH + 60, 16);
    setInk(ctx, 2.6);
    ctx.beginPath();
    ctx.moveTo(-30, FLOOR_Y - 16);
    ctx.lineTo(WORLD_WIDTH + 30, FLOOR_Y - 16);
    ctx.moveTo(-30, FLOOR_Y);
    ctx.lineTo(WORLD_WIDTH + 30, FLOOR_Y);
    ctx.stroke();

    // Tall office window with deadpan grey city skyline
    const wx = 78;
    const wy = 74;
    const ww = 300;
    const wh = 290;
    ctx.fillStyle = '#DCE3E1';
    roundedRectPath(ctx, wx, wy, ww, wh, 4);
    ctx.fill();

    // Soft distant clouds
    ctx.fillStyle = '#EEF2F0';
    ctx.beginPath();
    ctx.ellipse(wx + 95, wy + 68, 52, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(wx + 128, wy + 62, 34, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(wx + 235, wy + 96, 44, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Skyline silhouettes (deadpan corporate boxes)
    const buildings = [
      { x: 10, w: 48, h: 145, c: '#B4BCBF' },
      { x: 50, w: 62, h: 205, c: '#9BA5AA' },
      { x: 106, w: 44, h: 120, c: '#C2C9CC' },
      { x: 142, w: 68, h: 225, c: '#8B959C' },
      { x: 204, w: 42, h: 165, c: '#A9B2B7' },
      { x: 238, w: 54, h: 190, c: '#959FA6' },
    ];
    for (const b of buildings) {
      ctx.fillStyle = b.c;
      ctx.fillRect(wx + b.x, wy + wh - b.h, b.w, b.h);
      ctx.fillStyle = 'rgba(239, 233, 219, 0.42)';
      for (let ry = wy + wh - b.h + 14; ry < wy + wh - 16; ry += 20) {
        for (let rx = wx + b.x + 8; rx < wx + b.x + b.w - 10; rx += 14) {
          if (((rx + ry) % 5) !== 0) {
            ctx.fillRect(rx, ry, 7, 10);
          }
        }
      }
    }

    // Window mullions & sill
    setInk(ctx, 3);
    roundedRectPath(ctx, wx, wy, ww, wh, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.54);
    ctx.lineTo(wx + ww, wy + wh * 0.54);
    ctx.stroke();

    // Venetians valance bar at top of window
    ctx.fillStyle = '#EFE9DB';
    ctx.fillRect(wx - 4, wy - 4, ww + 8, 22);
    setInk(ctx, 2.5);
    ctx.strokeRect(wx - 4, wy - 4, ww + 8, 22);
    // Window sill
    ctx.fillStyle = '#DFD6C2';
    ctx.fillRect(wx - 10, wy + wh, ww + 20, 14);
    ctx.strokeRect(wx - 10, wy + wh, ww + 20, 14);

    // Framed Motivational Poster: "SYNERGY"
    const px = 492;
    const py = 104;
    const pw = 178;
    const ph = 224;
    drawShadow(ctx, px + pw * 0.5 + 4, py + ph + 2, pw * 0.46, 5, 0.08);
    ctx.fillStyle = '#3B342C';
    roundedRectPath(ctx, px, py, pw, ph, 3);
    ctx.fill();
    setInk(ctx, 2.6);
    ctx.stroke();
    ctx.fillStyle = '#F7F3E8';
    ctx.fillRect(px + 12, py + 12, pw - 24, ph - 24);
    ctx.strokeRect(px + 12, py + 12, pw - 24, ph - 24);
    // Poster graphic box
    ctx.fillStyle = '#DCE4DF';
    ctx.fillRect(px + 24, py + 28, pw - 48, 114);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(px + 24, py + 28, pw - 48, 114);
    // Clipart upward arrow chart
    ctx.strokeStyle = SAGE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 38, py + 120);
    ctx.lineTo(px + 68, py + 94);
    ctx.lineTo(px + 94, py + 104);
    ctx.lineTo(px + 134, py + 50);
    ctx.stroke();
    ctx.fillStyle = SAGE;
    ctx.beginPath();
    ctx.moveTo(px + 140, py + 44);
    ctx.lineTo(px + 122, py + 48);
    ctx.lineTo(px + 134, py + 62);
    ctx.closePath();
    ctx.fill();
    // Tiny baseline ticks
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText('SYNERGY', px + pw * 0.5, py + 174);
    ctx.font = 'italic 10px Georgia, serif';
    ctx.fillStyle = '#5B5349';
    ctx.fillText('"Definitely human output"', px + pw * 0.5, py + 193);

    // Wall Clock (top right)
    const cx = 1096;
    const cy = 148;
    const cr = 46;
    drawShadow(ctx, cx + 3, cy + 5, cr, cr, 0.1);
    ctx.fillStyle = '#F7F3E8';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 3.2);
    ctx.stroke();
    // Hour ticks
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r0 = i % 3 === 0 ? cr - 12 : cr - 7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (cr - 3), cy + Math.sin(a) * (cr - 3));
      ctx.stroke();
    }
    const secAngle = -Math.PI / 2 + (state.elapsedSec * 0.18) % (Math.PI * 2);
    const minAngle = -Math.PI / 2 + 1.05 + state.elapsedSec * 0.01;
    // Hour hand
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(-Math.PI * 0.15) * 20, cy + Math.sin(-Math.PI * 0.15) * 20);
    ctx.stroke();
    // Minute hand
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(minAngle) * 30, cy + Math.sin(minAngle) * 30);
    ctx.stroke();
    // Crimson second hand
    ctx.strokeStyle = CRIMSON;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(secAngle) * 34, cy + Math.sin(secAngle) * 34);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Small company plaque near right wall
    if (state.scenarioId === 'endless') {
      ctx.fillStyle = '#EFE9DB';
      roundedRectPath(ctx, 796, 134, 184, 52, 6);
      ctx.fill();
      setInk(ctx, 2.2);
      ctx.stroke();
      ctx.fillStyle = CRIMSON;
      ctx.font = 'bold 13px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`AUDIT WAVE #${state.endlessWave}`, 888, 158);
      ctx.fillStyle = '#554E44';
      ctx.font = 'bold 10px Georgia, serif';
      ctx.fillText('ENDLESS HUMANITY EXAM', 888, 174);
    }

    // Potted Ficus Plant (far right behind desk)
    this.drawPottedFicus(ctx, 1188, FLOOR_Y - 12);

    // Subtle soft sunlit cast from window across wall
    ctx.save();
    ctx.fillStyle = 'rgba(255, 248, 224, 0.22)';
    ctx.beginPath();
    ctx.moveTo(wx + ww, wy);
    ctx.lineTo(wx + ww + 120, FLOOR_Y);
    ctx.lineTo(wx + 40, FLOOR_Y);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawPottedFicus(ctx: CanvasRenderingContext2D, x: number, baseY: number): void {
    // Trunk
    setInk(ctx, 4.5);
    ctx.strokeStyle = '#6A4E38';
    ctx.beginPath();
    ctx.moveTo(x, baseY - 68);
    ctx.quadraticCurveTo(x - 6, baseY - 124, x + 2, baseY - 178);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 2, baseY - 128);
    ctx.quadraticCurveTo(x - 28, baseY - 154, x - 34, baseY - 174);
    ctx.moveTo(x, baseY - 118);
    ctx.quadraticCurveTo(x + 28, baseY - 144, x + 36, baseY - 166);
    ctx.stroke();

    // Leaf clusters
    const leaves = [
      { ox: -36, oy: -182, r: 26, c: '#3B6E5C' },
      { ox: 34, oy: -176, r: 24, c: '#2F5D50' },
      { ox: 0, oy: -206, r: 30, c: '#487E6B' },
      { ox: -20, oy: -162, r: 22, c: '#2A5247' },
      { ox: 22, oy: -158, r: 20, c: '#3F7361' },
      { ox: -6, oy: -232, r: 20, c: '#548A77' },
    ];
    for (const l of leaves) {
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.ellipse(x + l.ox, baseY + l.oy, l.r, l.r * 0.78, -0.25, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 2.2);
      ctx.stroke();
    }

    // Terracotta pot
    ctx.fillStyle = '#B86246';
    ctx.beginPath();
    ctx.moveTo(x - 30, baseY - 70);
    ctx.lineTo(x + 30, baseY - 70);
    ctx.lineTo(x + 22, baseY);
    ctx.lineTo(x - 22, baseY);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 2.5);
    ctx.stroke();
    ctx.fillStyle = '#C97254';
    roundedRectPath(ctx, x - 34, baseY - 82, 68, 16, 4);
    ctx.fill();
    ctx.stroke();
  }

  private drawGroceryEnvironment(ctx: CanvasRenderingContext2D, state: GameState): void {
    // Upper mint-cream tiled wall
    ctx.fillStyle = '#E4ECE5';
    ctx.fillRect(-30, -30, WORLD_WIDTH + 60, FLOOR_Y + 30);

    // Mint ceramic tile backsplash band
    const tileTop = 185;
    const tileBottom = 465;
    ctx.fillStyle = '#CFE0D7';
    ctx.fillRect(-30, tileTop, WORLD_WIDTH + 60, tileBottom - tileTop);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    for (let y = tileTop; y <= tileBottom; y += 35) {
      ctx.beginPath();
      ctx.moveTo(-30, y);
      ctx.lineTo(WORLD_WIDTH + 30, y);
      ctx.stroke();
    }
    for (let y = tileTop, row = 0; y < tileBottom; y += 35, row++) {
      const xShift = row % 2 === 0 ? 0 : 28;
      for (let x = -30 + xShift; x < WORLD_WIDTH + 30; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 35);
        ctx.stroke();
      }
    }
    // Tile border strip
    ctx.fillStyle = SAGE;
    ctx.fillRect(-30, tileTop - 10, WORLD_WIDTH + 60, 10);
    setInk(ctx, 2.2);
    ctx.beginPath();
    ctx.moveTo(-30, tileTop - 10);
    ctx.lineTo(WORLD_WIDTH + 30, tileTop - 10);
    ctx.moveTo(-30, tileTop);
    ctx.lineTo(WORLD_WIDTH + 30, tileTop);
    ctx.stroke();

    // Checkered linoleum floor
    const tileSize = 48;
    for (let y = FLOOR_Y; y < WORLD_HEIGHT + tileSize; y += tileSize) {
      for (let x = -48; x < WORLD_WIDTH + tileSize; x += tileSize) {
        const even = (Math.floor(x / tileSize) + Math.floor(y / tileSize)) % 2 === 0;
        ctx.fillStyle = even ? '#EBE3CE' : '#D4CCB4';
        ctx.fillRect(x, y, tileSize, tileSize);
      }
    }
    ctx.fillStyle = SAGE;
    ctx.fillRect(-30, FLOOR_Y - 12, WORLD_WIDTH + 60, 12);
    setInk(ctx, 2.6);
    ctx.beginPath();
    ctx.moveTo(-30, FLOOR_Y);
    ctx.lineTo(WORLD_WIDTH + 30, FLOOR_Y);
    ctx.stroke();

    // Ceiling fluorescent glow bar
    ctx.fillStyle = '#FBFDF7';
    roundedRectPath(ctx, 220, 18, 280, 16, 6);
    ctx.fill();
    setInk(ctx, 2);
    ctx.stroke();
    roundedRectPath(ctx, 780, 18, 280, 16, 6);
    ctx.fill();
    ctx.stroke();

    // Hanging Aisle 4 Sign: "NORMAL HUMAN FOOD"
    const sx = 528;
    const sy = 62;
    const sw = 278;
    const sh = 74;
    setInk(ctx, 2.5);
    ctx.beginPath();
    ctx.moveTo(sx + 36, 0);
    ctx.lineTo(sx + 36, sy);
    ctx.moveTo(sx + sw - 36, 0);
    ctx.lineTo(sx + sw - 36, sy);
    ctx.stroke();
    drawShadow(ctx, sx + sw * 0.5 + 4, sy + sh + 5, sw * 0.44, 6, 0.08);
    ctx.fillStyle = SAGE;
    roundedRectPath(ctx, sx, sy, sw, sh, 8);
    ctx.fill();
    setInk(ctx, 3);
    ctx.stroke();
    ctx.strokeStyle = '#EFE9DB';
    ctx.lineWidth = 1.6;
    roundedRectPath(ctx, sx + 6, sy + 6, sw - 12, sh - 12, 5);
    ctx.stroke();
    ctx.fillStyle = BRASS_LIGHT;
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('AISLE 4  •  EXPRESS', sx + sw * 0.5, sy + 28);
    ctx.fillStyle = '#F7F3E8';
    ctx.font = 'bold 20px Georgia, "Times New Roman", serif';
    ctx.fillText('NORMAL HUMAN FOOD', sx + sw * 0.5, sy + 54);

    // Glowing Rotisserie Heat-Lamp Warmer Shelf (back left)
    const rx = 56;
    const ry = 262;
    const rw = 216;
    const rh = 190;
    // Warm amber aura behind warmer
    const glow = ctx.createRadialGradient(rx + rw * 0.5, ry + 78, 12, rx + rw * 0.5, ry + 90, 150);
    glow.addColorStop(0, 'rgba(233, 180, 76, 0.52)');
    glow.addColorStop(1, 'rgba(233, 180, 76, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(rx + rw * 0.5, ry + 90, 150, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3E3834';
    roundedRectPath(ctx, rx, ry, rw, rh, 8);
    ctx.fill();
    setInk(ctx, 2.8);
    ctx.stroke();
    ctx.fillStyle = '#F7DA96';
    roundedRectPath(ctx, rx + 12, ry + 34, rw - 24, rh - 52, 5);
    ctx.fill();
    ctx.stroke();
    // Header strip
    ctx.fillStyle = CRIMSON;
    roundedRectPath(ctx, rx + 8, ry + 8, rw - 16, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#FFF4DA';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HOT ROTISSERIE • DO NOT TOUCH', rx + rw * 0.5, ry + 23);
    // Heat lamp bulbs
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#FFEFA8';
      ctx.beginPath();
      ctx.arc(rx + 46 + i * 62, ry + 42, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Shelf lines & silhouettes of chickens
    for (let row = 0; row < 2; row++) {
      const sy2 = ry + 104 + row * 48;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rx + 14, sy2);
      ctx.lineTo(rx + rw - 14, sy2);
      ctx.stroke();
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = '#BA6F2A';
        ctx.beginPath();
        ctx.ellipse(rx + 46 + col * 62, sy2 - 12, 19, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // Magazine Rack ("BIPED WEEKLY") far right
    const mx = 1094;
    const my = 310;
    const mw = 138;
    const mh = 230;
    ctx.fillStyle = '#8C7A60';
    roundedRectPath(ctx, mx, my, mw, mh, 6);
    ctx.fill();
    setInk(ctx, 2.5);
    ctx.stroke();
    // Magazines row 1
    const mags = [
      { x: 10, c: '#EFE9DB', t: 'BIPED', sub: 'WEEKLY' },
      { x: 70, c: '#E6B89C', t: 'TAX', sub: 'DIGEST' },
    ];
    for (const m of mags) {
      ctx.fillStyle = m.c;
      roundedRectPath(ctx, mx + m.x, my + 18, 56, 76, 3);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = CRIMSON;
      ctx.font = 'bold 9px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.t, mx + m.x + 28, my + 34);
      ctx.fillStyle = INK;
      ctx.font = 'bold 7px "Courier New", monospace';
      ctx.fillText(m.sub, mx + m.x + 28, my + 45);
      // tiny walking stick figure icon on BIPED WEEKLY
      if (m.t === 'BIPED') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx + m.x + 28, my + 58, 5, 0, Math.PI * 2);
        ctx.moveTo(mx + m.x + 28, my + 63);
        ctx.lineTo(mx + m.x + 28, my + 76);
        ctx.moveTo(mx + m.x + 28, my + 76);
        ctx.lineTo(mx + m.x + 22, my + 86);
        ctx.moveTo(mx + m.x + 28, my + 76);
        ctx.lineTo(mx + m.x + 34, my + 86);
        ctx.stroke();
      }
    }
    // Lower magazines
    ctx.fillStyle = '#B8CBD0';
    roundedRectPath(ctx, mx + 12, my + 112, 54, 72, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E8D5A8';
    roundedRectPath(ctx, mx + 72, my + 112, 54, 72, 3);
    ctx.fill();
    ctx.stroke();
    // Shelf lip bars
    ctx.fillStyle = '#5D4F3B';
    ctx.fillRect(mx - 2, my + 88, mw + 4, 14);
    ctx.strokeRect(mx - 2, my + 88, mw + 4, 14);
    ctx.fillRect(mx - 2, my + 180, mw + 4, 14);
    ctx.strokeRect(mx - 2, my + 180, mw + 4, 14);

    // Subtle NormalMart ticker sign on wall
    ctx.fillStyle = '#F7F3E8';
    roundedRectPath(ctx, 886, 198, 164, 38, 5);
    ctx.fill();
    setInk(ctx, 2);
    ctx.stroke();
    ctx.fillStyle = state.suspicion > 60 ? CRIMSON : SAGE;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.suspicion > 60 ? 'WATCH FOR RACCOONS' : 'NO TRASH BANDITS',
      968,
      221,
    );
  }

  private drawDateEnvironment(ctx: CanvasRenderingContext2D, state: GameState): void {
    // Upper candlelit warm blush plaster wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, 400);
    wallGrad.addColorStop(0, '#44262A');
    wallGrad.addColorStop(0.55, '#6B363A');
    wallGrad.addColorStop(1, '#7D4243');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(-30, -30, WORLD_WIDTH + 60, FLOOR_Y + 30);

    // Lower rich burgundy wainscoting
    ctx.fillStyle = '#4A2025';
    ctx.fillRect(-30, 396, WORLD_WIDTH + 60, FLOOR_Y - 396);
    // Brass rail trim
    ctx.fillStyle = BRASS;
    ctx.fillRect(-30, 392, WORLD_WIDTH + 60, 10);
    setInk(ctx, 2.2);
    ctx.beginPath();
    ctx.moveTo(-30, 392);
    ctx.lineTo(WORLD_WIDTH + 30, 392);
    ctx.moveTo(-30, 402);
    ctx.lineTo(WORLD_WIDTH + 30, 402);
    ctx.stroke();

    // Wainscoting panels
    ctx.strokeStyle = 'rgba(233, 180, 76, 0.25)';
    ctx.lineWidth = 2;
    for (let x = 28; x < WORLD_WIDTH - 20; x += 150) {
      roundedRectPath(ctx, x, 422, 122, 174, 4);
      ctx.stroke();
    }

    // Dark herringbone parlor floor
    ctx.fillStyle = '#3B2823';
    ctx.fillRect(-30, FLOOR_Y, WORLD_WIDTH + 60, WORLD_HEIGHT - FLOOR_Y + 40);
    ctx.strokeStyle = 'rgba(233, 180, 76, 0.12)';
    ctx.lineWidth = 1.5;
    for (let y = FLOOR_Y + 20; y < WORLD_HEIGHT + 20; y += 22) {
      ctx.beginPath();
      ctx.moveTo(-30, y);
      ctx.lineTo(WORLD_WIDTH + 30, y);
      ctx.stroke();
    }
    setInk(ctx, 2.8);
    ctx.beginPath();
    ctx.moveTo(-30, FLOOR_Y);
    ctx.lineTo(WORLD_WIDTH + 30, FLOOR_Y);
    ctx.stroke();

    // Arched Bistro Window with crescent moon & starry indigo night
    const wx = 86;
    const wy = 78;
    const ww = 290;
    const wh = 270;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + 120);
    ctx.arc(wx + ww * 0.5, wy + 120, ww * 0.5, Math.PI, 0, false);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, '#1B2233');
    sky.addColorStop(1, '#313D55');
    ctx.fillStyle = sky;
    ctx.fill();
    ctx.clip();

    // Twinkling stars
    const stars = [
      [130, 120],
      [182, 92],
      [285, 118],
      [330, 152],
      [152, 185],
      [304, 210],
    ];
    for (let i = 0; i < stars.length; i++) {
      const [sx, sy] = stars[i];
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsedSec * 2.4 + i * 1.7);
      ctx.fillStyle = `rgba(255, 240, 196, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent Moon
    ctx.fillStyle = '#F7E5B4';
    ctx.beginPath();
    ctx.arc(wx + 216, wy + 88, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20283B';
    ctx.beginPath();
    ctx.arc(wx + 228, wy + 81, 24, 0, Math.PI * 2);
    ctx.fill();

    // Distant Parisian rooftops
    ctx.fillStyle = '#151925';
    ctx.fillRect(wx, wy + 214, ww, 60);
    ctx.fillRect(wx + 20, wy + 190, 58, 40);
    ctx.fillRect(wx + 170, wy + 184, 72, 46);
    ctx.restore();

    // Window arch frame
    setInk(ctx, 3.6);
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + 120);
    ctx.arc(wx + ww * 0.5, wy + 120, ww * 0.5, Math.PI, 0, false);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.5, wy - 25);
    ctx.lineTo(wx + ww * 0.5, wy + wh);
    ctx.moveTo(wx, wy + 185);
    ctx.lineTo(wx + ww, wy + 185);
    ctx.stroke();

    // String lights draped across upper wall
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 88);
    ctx.quadraticCurveTo(320, 168, 640, 84);
    ctx.quadraticCurveTo(960, 168, 1290, 82);
    ctx.stroke();
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const lx = -10 + t * 1300;
      const seg = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      const ly = 86 + Math.sin(seg * Math.PI) * 40;
      const flicker = 0.8 + 0.2 * Math.sin(state.elapsedSec * 3.1 + i * 2.1);
      ctx.fillStyle = `rgba(252, 226, 155, ${0.28 * flicker})`;
      ctx.beginPath();
      ctx.arc(lx, ly + 8, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = BRASS_LIGHT;
      ctx.beginPath();
      ctx.arc(lx, ly + 7, 5, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 1.4);
      ctx.stroke();
    }

    // Framed Eiffel Tower ink sketch (right-center)
    const fx = 982;
    const fy = 132;
    const fw = 152;
    const fh = 196;
    ctx.fillStyle = BRASS;
    roundedRectPath(ctx, fx, fy, fw, fh, 3);
    ctx.fill();
    setInk(ctx, 2.4);
    ctx.stroke();
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(fx + 10, fy + 10, fw - 20, fh - 20);
    ctx.strokeRect(fx + 10, fy + 10, fw - 20, fh - 20);
    // Sketchy Eiffel Tower
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fx + 76, fy + 28);
    ctx.lineTo(fx + 62, fy + 104);
    ctx.quadraticCurveTo(fx + 52, fy + 148, fx + 36, fy + 168);
    ctx.moveTo(fx + 76, fy + 28);
    ctx.lineTo(fx + 90, fy + 104);
    ctx.quadraticCurveTo(fx + 100, fy + 148, fx + 116, fy + 168);
    // Deck lines & arch
    ctx.moveTo(fx + 62, fy + 104);
    ctx.lineTo(fx + 90, fy + 104);
    ctx.moveTo(fx + 50, fy + 134);
    ctx.lineTo(fx + 102, fy + 134);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx + 76, fy + 168, 22, Math.PI, 0, false);
    ctx.stroke();
    ctx.fillStyle = '#5B5349';
    ctx.font = 'italic 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chez Bistro', fx + fw * 0.5, fy + 180);

    // Warm ambient candle glow centered near candle/table
    const candle = state.props.find((p) => p.kind === 'candle');
    const gx = candle ? candle.x : state.worldBounds.deskX + state.worldBounds.deskWidth * 0.5;
    const gy = candle ? candle.y - 20 : state.worldBounds.deskY - 30;
    const pulse = 1 + Math.sin(state.elapsedSec * 7.2) * 0.04;
    const radGlow = ctx.createRadialGradient(gx, gy, 18, gx, gy, 380 * pulse);
    radGlow.addColorStop(0, 'rgba(255, 214, 130, 0.28)');
    radGlow.addColorStop(0.5, 'rgba(233, 180, 76, 0.11)');
    radGlow.addColorStop(1, 'rgba(233, 180, 76, 0)');
    ctx.fillStyle = radGlow;
    ctx.beginPath();
    ctx.arc(gx, gy, 380 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSceneShadows(ctx: CanvasRenderingContext2D, state: GameState): void {
    const b = state.worldBounds;
    // Shadow beneath desk/counter
    drawShadow(
      ctx,
      b.deskX + b.deskWidth * 0.5,
      FLOOR_Y + 6,
      b.deskWidth * 0.54,
      18,
      0.22,
    );
    // Shadow beneath coat
    if (!state.coat.coatExploded) {
      drawShadow(ctx, state.coat.bottom.x, FLOOR_Y + 5, 58, 12, 0.25);
    } else {
      for (const r of state.coat.scatteredRaccoons) {
        if (r.y > FLOOR_Y - 140) {
          drawShadow(ctx, r.x, FLOOR_Y + 4, 28, 7, 0.18);
        }
      }
    }
  }

  private drawDeskSurface(ctx: CanvasRenderingContext2D, state: GameState): void {
    const b = state.worldBounds;
    const x = b.deskX;
    const y = b.deskY;
    const w = b.deskWidth;
    const h = b.deskHeight;

    if (state.scenarioId === 'grocery') {
      // Checkout counter cabinet
      ctx.fillStyle = '#3F6B5D';
      roundedRectPath(ctx, x, y + 18, w, Math.max(h - 18, FLOOR_Y - y - 16), 6);
      ctx.fill();
      setInk(ctx, 3);
      ctx.stroke();

      // Side stainless bumper strip
      ctx.fillStyle = '#D6D9D6';
      ctx.fillRect(x, y + 18, w, 12);
      ctx.strokeRect(x, y + 18, w, 12);

      // Conveyor belt top
      ctx.fillStyle = '#3A3E42';
      roundedRectPath(ctx, x - 12, y - 4, w + 24, 26, 5);
      ctx.fill();
      setInk(ctx, 2.8);
      ctx.stroke();

      // Animated conveyor tread ticks
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 6, y, w + 12, 18);
      ctx.clip();
      ctx.strokeStyle = 'rgba(235, 232, 224, 0.34)';
      ctx.lineWidth = 3;
      const scroll = (state.elapsedSec * 42) % 34;
      for (let tx = x - 34 + scroll; tx < x + w + 34; tx += 34) {
        ctx.beginPath();
        ctx.moveTo(tx, y + 1);
        ctx.lineTo(tx - 8, y + 17);
        ctx.stroke();
      }
      ctx.restore();

      // Front panel graphic
      ctx.fillStyle = '#EFE9DB';
      roundedRectPath(ctx, x + 28, y + 48, 178, 52, 5);
      ctx.fill();
      setInk(ctx, 2);
      ctx.stroke();
      ctx.fillStyle = SAGE;
      ctx.font = 'bold 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('NORMALMART', x + 117, y + 72);
      ctx.fillStyle = '#6A6256';
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.fillText('LANE #4 • VERIFIED BIPEDS', x + 117, y + 89);

      // Cash register monitor on right side of counter
      const mx = x + w - 92;
      const my = y - 62;
      ctx.fillStyle = '#50565B';
      ctx.fillRect(mx + 22, my + 40, 14, 22);
      ctx.strokeRect(mx + 22, my + 40, 14, 22);
      ctx.fillStyle = '#40454A';
      roundedRectPath(ctx, mx, my, 62, 42, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = state.suspicion > 65 ? '#5E241C' : '#1E3C31';
      ctx.fillRect(mx + 6, my + 6, 50, 26);
      ctx.fillStyle = state.suspicion > 65 ? '#FF9D85' : '#96E8B8';
      ctx.font = 'bold 10px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.suspicion > 65 ? 'SUS!' : '$4.20', mx + 31, my + 23);
      return;
    }

    if (state.scenarioId === 'date') {
      // Wooden table base peeking underneath cloth
      ctx.fillStyle = '#523428';
      ctx.fillRect(x + w * 0.44, y + 36, w * 0.12, FLOOR_Y - y - 42);
      ctx.fillRect(x + w * 0.25, FLOOR_Y - 12, w * 0.5, 14);
      setInk(ctx, 2.5);
      ctx.strokeRect(x + w * 0.44, y + 36, w * 0.12, FLOOR_Y - y - 42);
      ctx.strokeRect(x + w * 0.25, FLOOR_Y - 12, w * 0.5, 14);

      // Draped Red-and-White Checkered Tablecloth
      const cx = x - 12;
      const cy = y - 4;
      const cw = w + 24;
      const drapeH = 74;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 8);
      ctx.lineTo(cx + cw, cy + 8);
      ctx.lineTo(cx + cw + 4, cy + drapeH);
      // Scalloped hem
      const waves = 10;
      const segW = (cw + 8) / waves;
      for (let i = waves - 1; i >= 0; i--) {
        const wx = cx - 4 + i * segW;
        ctx.quadraticCurveTo(wx + segW * 0.5, cy + drapeH + 14, wx, cy + drapeH);
      }
      ctx.closePath();
      ctx.fillStyle = '#FAF6EE';
      ctx.fill();
      ctx.clip();

      // Checkered gingham grid
      const sq = 22;
      ctx.fillStyle = 'rgba(196, 80, 52, 0.78)';
      for (let gy = cy; gy < cy + drapeH + 20; gy += sq * 2) {
        ctx.fillRect(cx - 10, gy, cw + 24, sq);
      }
      ctx.fillStyle = 'rgba(196, 80, 52, 0.58)';
      for (let gx = cx; gx < cx + cw + 20; gx += sq * 2) {
        ctx.fillRect(gx, cy - 10, sq, drapeH + 36);
      }
      ctx.restore();

      // Tablecloth ink outline
      ctx.beginPath();
      ctx.moveTo(cx, cy + 8);
      ctx.lineTo(cx + cw, cy + 8);
      ctx.lineTo(cx + cw + 4, cy + drapeH);
      for (let i = waves - 1; i >= 0; i--) {
        const wx = cx - 4 + i * segW;
        ctx.quadraticCurveTo(wx + segW * 0.5, cy + drapeH + 14, wx, cy + drapeH);
      }
      ctx.closePath();
      setInk(ctx, 2.8);
      ctx.stroke();

      // Table top surface strip
      ctx.fillStyle = '#F7F1E5';
      roundedRectPath(ctx, cx + 2, cy - 2, cw - 4, 14, 4);
      ctx.fill();
      ctx.stroke();
      return;
    }

    // Default: Mahogany Executive Desk ('interview' / 'endless')
    // Modesty panel & legs
    ctx.fillStyle = '#5D3D2B';
    roundedRectPath(ctx, x + 8, y + 14, w - 16, Math.max(h - 10, FLOOR_Y - y - 16), 4);
    ctx.fill();
    setInk(ctx, 3);
    ctx.stroke();

    // Recessed drawer panels
    ctx.fillStyle = '#4B3022';
    ctx.fillRect(x + 26, y + 32, 118, FLOOR_Y - y - 62);
    ctx.strokeRect(x + 26, y + 32, 118, FLOOR_Y - y - 62);
    ctx.fillRect(x + w - 144, y + 32, 118, FLOOR_Y - y - 62);
    ctx.strokeRect(x + w - 144, y + 32, 118, FLOOR_Y - y - 62);

    // Subtle brass drawer pulls
    ctx.fillStyle = BRASS;
    roundedRectPath(ctx, x + 68, y + 58, 34, 8, 3);
    ctx.fill();
    ctx.stroke();
    roundedRectPath(ctx, x + w - 102, y + 58, 34, 8, 3);
    ctx.fill();
    ctx.stroke();

    // Desk slab top
    ctx.fillStyle = '#754C35';
    roundedRectPath(ctx, x - 14, y - 4, w + 28, 22, 4);
    ctx.fill();
    setInk(ctx, 3);
    ctx.stroke();

    // Subtle desk top sheen line
    ctx.strokeStyle = 'rgba(233, 180, 76, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 2);
    ctx.lineTo(x + w + 4, y + 2);
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // Expressive NPC
  // ---------------------------------------------------------------------------

  private drawNpc(ctx: CanvasRenderingContext2D, npc: NpcState, state: GameState): void {
    const bob = Math.sin(state.elapsedSec * 2.2) * 2.5;
    const panicJitter =
      npc.expression === 'security' ? Math.sin(state.elapsedSec * 40) * 2.2 : 0;
    const lean =
      npc.expression === 'squint'
        ? -0.04
        : npc.expression === 'dread'
          ? 0.05
          : npc.expression === 'security'
            ? 0.08
            : 0;

    ctx.save();
    ctx.translate(npc.x + panicJitter, npc.y + bob);
    ctx.rotate(lean);

    // Torso / Jacket / Apron
    ctx.fillStyle = npc.jacketColor;
    ctx.beginPath();
    ctx.moveTo(-58, 128);
    ctx.lineTo(-50, 20);
    ctx.quadraticCurveTo(-48, -4, 0, -6);
    ctx.quadraticCurveTo(48, -4, 50, 20);
    ctx.lineTo(58, 128);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 2.8);
    ctx.stroke();

    // Scenario outfit accents
    if (state.scenarioId === 'grocery') {
      // White-sage cashier apron & name badge
      ctx.fillStyle = '#EFE9DB';
      ctx.beginPath();
      ctx.moveTo(-28, 22);
      ctx.lineTo(28, 22);
      ctx.lineTo(34, 126);
      ctx.lineTo(-34, 126);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = BRASS;
      roundedRectPath(ctx, 8, 42, 22, 12, 2);
      ctx.fill();
      setInk(ctx, 1.4);
      ctx.stroke();
    } else if (state.scenarioId === 'date') {
      // Evening V-neck & subtle pearl necklace
      ctx.fillStyle = '#F7F1E5';
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.lineTo(0, 42);
      ctx.lineTo(20, -4);
      ctx.closePath();
      ctx.fill();
      setInk(ctx, 2);
      ctx.stroke();
      ctx.fillStyle = '#FAF6EE';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(i * 6, 12 + Math.abs(i) * -2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 1.1);
        ctx.stroke();
      }
    } else {
      // Executive crisp shirt V & tie
      ctx.fillStyle = '#F7F3E8';
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.lineTo(0, 56);
      ctx.lineTo(20, -4);
      ctx.closePath();
      ctx.fill();
      setInk(ctx, 2);
      ctx.stroke();
      // Tie
      ctx.fillStyle = CRIMSON;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(6, 4);
      ctx.lineTo(9, 44);
      ctx.lineTo(0, 56);
      ctx.lineTo(-9, 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Lapels
      ctx.fillStyle = npc.jacketColor;
      ctx.beginPath();
      ctx.moveTo(-22, -4);
      ctx.lineTo(-34, 24);
      ctx.lineTo(-4, 52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, -4);
      ctx.lineTo(34, 24);
      ctx.lineTo(4, 52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Wetness blotches on NPC jacket
    if (npc.wetness > 0.05) {
      const wAlpha = clamp(npc.wetness * 0.72, 0.12, 0.72);
      ctx.fillStyle = `rgba(38, 72, 86, ${wAlpha})`;
      ctx.beginPath();
      ctx.ellipse(-18, 52, 16 * (0.6 + npc.wetness * 0.5), 24, 0.2, 0, Math.PI * 2);
      ctx.ellipse(22, 62, 14 * (0.6 + npc.wetness * 0.5), 20, -0.15, 0, Math.PI * 2);
      ctx.fill();
      // Animated drips
      ctx.fillStyle = '#7FB7C8';
      const dripOff = (state.elapsedSec * 28) % 24;
      ctx.beginPath();
      ctx.ellipse(-16, 46 + dripOff, 2.8, 5.2, 0, 0, Math.PI * 2);
      ctx.ellipse(18, 56 + ((dripOff + 10) % 24), 2.5, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Neck
    ctx.fillStyle = npc.skinTone;
    roundedRectPath(ctx, -12, -26, 24, 28, 6);
    ctx.fill();
    setInk(ctx, 2.4);
    ctx.stroke();

    // Head
    ctx.save();
    ctx.translate(0, -56);
    // Hair back volume for date/longer style
    if (state.scenarioId === 'date') {
      ctx.fillStyle = npc.hairColor;
      ctx.beginPath();
      ctx.ellipse(2, 6, 42, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 2.6);
      ctx.stroke();
    }
    // Ears
    ctx.fillStyle = npc.skinTone;
    ctx.beginPath();
    ctx.arc(-34, 4, 8, 0, Math.PI * 2);
    ctx.arc(34, 4, 8, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2.2);
    ctx.stroke();

    // Face shape
    ctx.fillStyle = npc.skinTone;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2.8);
    ctx.stroke();

    // Hair cap
    ctx.fillStyle = npc.hairColor;
    ctx.beginPath();
    ctx.arc(0, -8, 35, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.quadraticCurveTo(22, -24, 0, -28);
    ctx.quadraticCurveTo(-20, -20, -35, -8);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 2.6);
    ctx.stroke();

    // Subtle wetness droplets on face
    if (npc.wetness > 0.2) {
      ctx.fillStyle = '#8CC4D4';
      ctx.beginPath();
      ctx.ellipse(-19, 14, 2.4, 4.6, 0, 0, Math.PI * 2);
      ctx.ellipse(21, 18, 2.2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live Procedural Facial Expression
    this.drawNpcFace(ctx, npc, state.elapsedSec);

    ctx.restore(); // end head

    // Security panic phone!
    if (npc.expression === 'security') {
      ctx.save();
      ctx.translate(-56, -24);
      // Sleeve raising phone
      ctx.strokeStyle = npc.jacketColor;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(14, 48);
      ctx.lineTo(0, 6);
      ctx.stroke();
      setInk(ctx, 2.4);
      ctx.stroke();
      // Little phone
      ctx.fillStyle = '#2B2F36';
      roundedRectPath(ctx, -10, -28, 16, 28, 3);
      ctx.fill();
      setInk(ctx, 2);
      ctx.stroke();
      // Radiating alarm lines
      ctx.strokeStyle = CRIMSON;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-14, -18, 10 + i * 7, Math.PI * 0.72, Math.PI * 1.32);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore(); // end NPC body

    // Extended handshake arm in Interview / Endless when handshake prop is active
    if (state.scenarioId === 'interview' || state.scenarioId === 'endless') {
      const handProp = state.props.find((p) => p.kind === 'hand_npc');
      const handshakeTask = state.tasks.find((t) =>
        t.id.toLowerCase().includes('hand') || t.title.toLowerCase().includes('hand'),
      );
      if (handProp && (!handshakeTask || !handshakeTask.completed)) {
        const shoulderX = npc.x - 44;
        const shoulderY = npc.y + bob + 26;
        const targetX = handProp.x;
        const targetY = handProp.y;
        const elbowX = (shoulderX + targetX) * 0.5;
        const elbowY = Math.max(shoulderY, targetY) + 26;

        ctx.save();
        // Outer ink stroke for arm
        ctx.strokeStyle = INK;
        ctx.lineWidth = 26;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.quadraticCurveTo(elbowX, elbowY, targetX, targetY);
        ctx.stroke();

        // Jacket sleeve fill
        ctx.strokeStyle = npc.jacketColor;
        ctx.lineWidth = 20;
        ctx.stroke();

        // Cuff & reaching open hand
        ctx.fillStyle = '#F7F3E8';
        ctx.beginPath();
        ctx.arc(targetX + 8, targetY + 1, 9, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();

        ctx.fillStyle = npc.skinTone;
        roundedRectPath(ctx, targetX - 18, targetY - 10, 26, 20, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawNpcFace(
    ctx: CanvasRenderingContext2D,
    npc: NpcState,
    elapsedSec: number,
  ): void {
    const leftEyeX = -13;
    const rightEyeX = 11;
    const eyeY = -4;

    // Subtle nose
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-1, -1);
    ctx.lineTo(-4, 11);
    ctx.lineTo(2, 12);
    ctx.stroke();

    switch (npc.expression) {
      case 'polite': {
        // Calm friendly oval eyes
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(leftEyeX, eyeY, 3.2, 4.2, 0, 0, Math.PI * 2);
        ctx.ellipse(rightEyeX, eyeY, 3.2, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Relaxed eyebrows
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 7, eyeY - 11);
        ctx.quadraticCurveTo(leftEyeX, eyeY - 14, leftEyeX + 7, eyeY - 11);
        ctx.moveTo(rightEyeX - 7, eyeY - 11);
        ctx.quadraticCurveTo(rightEyeX, eyeY - 14, rightEyeX + 7, eyeY - 11);
        ctx.stroke();
        // Soft polite smile
        ctx.beginPath();
        ctx.moveTo(-10, 21);
        ctx.quadraticCurveTo(0, 29, 10, 20);
        ctx.stroke();
        break;
      }
      case 'squint': {
        // Narrowed skeptical eyes
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 7, eyeY);
        ctx.lineTo(leftEyeX + 6, eyeY + 1);
        ctx.moveTo(rightEyeX - 6, eyeY + 1);
        ctx.lineTo(rightEyeX + 7, eyeY - 1);
        ctx.stroke();
        // One raised eyebrow, one lowered
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 8, eyeY - 12);
        ctx.lineTo(leftEyeX + 6, eyeY - 7);
        ctx.moveTo(rightEyeX - 6, eyeY - 13);
        ctx.quadraticCurveTo(rightEyeX, eyeY - 19, rightEyeX + 8, eyeY - 11);
        ctx.stroke();
        // Flat skewed mouth
        ctx.beginPath();
        ctx.moveTo(-9, 23);
        ctx.lineTo(10, 20);
        ctx.stroke();
        break;
      }
      case 'concerned': {
        // Slightly wide eyes
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(leftEyeX, eyeY, 6, 0, Math.PI * 2);
        ctx.arc(rightEyeX, eyeY, 6, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(leftEyeX - 1, eyeY, 2.5, 0, Math.PI * 2);
        ctx.arc(rightEyeX - 1, eyeY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        // Furrowed brows
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 8, eyeY - 9);
        ctx.lineTo(leftEyeX + 7, eyeY - 14);
        ctx.moveTo(rightEyeX + 8, eyeY - 9);
        ctx.lineTo(rightEyeX - 7, eyeY - 14);
        ctx.stroke();
        // Tight wavy mouth
        ctx.beginPath();
        ctx.moveTo(-10, 24);
        ctx.quadraticCurveTo(-4, 19, 1, 24);
        ctx.quadraticCurveTo(6, 28, 11, 22);
        ctx.stroke();
        break;
      }
      case 'dread': {
        // Huge existential dread eyes + tiny pupils
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(leftEyeX, eyeY - 1, 7.5, 8.5, 0, 0, Math.PI * 2);
        ctx.ellipse(rightEyeX, eyeY - 1, 7.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        ctx.fillStyle = INK;
        const jit = Math.sin(elapsedSec * 22) * 0.9;
        ctx.beginPath();
        ctx.arc(leftEyeX - 1 + jit, eyeY, 2.2, 0, Math.PI * 2);
        ctx.arc(rightEyeX - 1 + jit, eyeY, 2.2, 0, Math.PI * 2);
        ctx.fill();
        // High arched trembling brows
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 8, eyeY - 13);
        ctx.quadraticCurveTo(leftEyeX, eyeY - 22, leftEyeX + 7, eyeY - 14);
        ctx.moveTo(rightEyeX - 7, eyeY - 14);
        ctx.quadraticCurveTo(rightEyeX, eyeY - 22, rightEyeX + 8, eyeY - 13);
        ctx.stroke();
        // Tiny O-mouth
        ctx.fillStyle = '#4A2825';
        ctx.beginPath();
        ctx.ellipse(0, 24, 6.5, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Animated sweat drop
        const sy = -18 + ((elapsedSec * 18) % 24);
        ctx.fillStyle = '#7FB7C8';
        ctx.beginPath();
        ctx.moveTo(27, sy - 7);
        ctx.quadraticCurveTo(34, sy + 2, 27, sy + 6);
        ctx.quadraticCurveTo(20, sy + 2, 27, sy - 7);
        ctx.fill();
        setInk(ctx, 1.5);
        ctx.stroke();
        break;
      }
      case 'security': {
        // Panicked wide eyes + shouting mouth
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(leftEyeX, eyeY, 8, 0, Math.PI * 2);
        ctx.arc(rightEyeX, eyeY, 8, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(leftEyeX - 2, eyeY, 2.5, 0, Math.PI * 2);
        ctx.arc(rightEyeX - 2, eyeY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        // Sharp panic brows
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 9, eyeY - 12);
        ctx.lineTo(leftEyeX + 7, eyeY - 19);
        ctx.moveTo(rightEyeX + 9, eyeY - 12);
        ctx.lineTo(rightEyeX - 7, eyeY - 19);
        ctx.stroke();
        // Shouting open mouth
        ctx.fillStyle = CRIMSON;
        roundedRectPath(ctx, -10, 17, 20, 15, 6);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-7, 18, 14, 4);
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // The 3-Raccoon Trench Coat ("Hugh Mann")
  // ---------------------------------------------------------------------------

  private drawTrenchCoat(
    ctx: CanvasRenderingContext2D,
    coat: TrenchCoatState,
    state: GameState,
  ): void {
    const t = state.elapsedSec;
    const isBickering = state.feralEvent?.type === 'bickering';
    const shushShake = coat.shushTimer > 0 ? Math.sin(t * 72) * 5 * Math.min(1, coat.shushTimer * 5) : 0;
    const feralJitter = isBickering ? Math.sin(t * 58) * 6 : 0;

    // 1. Tail poking out when 0 buttons remain!
    if (coat.tailOut) {
      this.drawWaggingTail(ctx, coat.bottom.x - 36, coat.bottom.y + 8, t);
    }

    // 2. Waddling raccoon ankles & dress shoes at bottom
    this.drawCoatFeet(ctx, coat);

    // 3. Back arm (left arm behind coat/torso)
    this.drawArm(ctx, coat.leftShoulder, coat.leftElbow, coat.leftHand, true);

    // 4. Procedural dynamic trench coat cloth polygon wrapping bottom, middle, top
    ctx.save();
    const bx = coat.bottom.x + shushShake * 0.4;
    const by = coat.bottom.y + (coat.isSeated ? 14 : 0);
    const mx = coat.middle.x + coat.bulgeOffset.x * 0.35 + shushShake + feralJitter;
    const my = coat.middle.y + coat.bulgeOffset.y * 0.25;
    const tx = coat.top.x + shushShake * 0.5;
    const ty = coat.top.y + 26; // collar height below head center

    const hemY = coat.isSeated ? by + 34 : Math.min(FLOOR_Y - 14, by + 56);
    const bulgeL = Math.min(0, coat.bulgeOffset.x * 1.15);
    const bulgeR = Math.max(0, coat.bulgeOffset.x * 1.15);

    const hemHalfW = coat.isSeated ? 54 : 46;
    const waistHalfW = 42;
    const shoulderHalfW = 48;

    // Build smooth dynamic coat silhouette path
    const traceCoatPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(tx - shoulderHalfW, ty);
      // Right-to-left collar top
      ctx.quadraticCurveTo(tx, ty - 10, tx + shoulderHalfW, ty);
      // Right side curving through middle (with dynamic bulge!) down to hem
      ctx.bezierCurveTo(
        mx + shoulderHalfW + 8 + bulgeR,
        my - 28,
        mx + waistHalfW + 14 + bulgeR * 1.25,
        my + 36,
        bx + hemHalfW + Math.sin(coat.waddlePhase) * 4,
        hemY,
      );
      // Bottom hem flutter
      ctx.quadraticCurveTo(bx, hemY + 8, bx - hemHalfW - Math.sin(coat.waddlePhase) * 4, hemY);
      // Left side curving back up through middle bulge
      ctx.bezierCurveTo(
        mx - waistHalfW - 14 + bulgeL * 1.25,
        my + 36,
        mx - shoulderHalfW - 8 + bulgeL,
        my - 28,
        tx - shoulderHalfW,
        ty,
      );
      ctx.closePath();
    };

    traceCoatPath();
    ctx.fillStyle = COAT_BEIGE;
    ctx.fill();

    // Soft lapel/side shadow clipped inside coat polygon
    ctx.save();
    ctx.clip();
    ctx.fillStyle = COAT_SHADOW;
    ctx.beginPath();
    ctx.moveTo(tx - shoulderHalfW - 10, ty - 10);
    ctx.lineTo(tx - 16, ty - 10);
    ctx.quadraticCurveTo(mx - 12 + bulgeL * 0.4, my, bx - 18, hemY + 12);
    ctx.lineTo(bx - hemHalfW - 30, hemY + 12);
    ctx.closePath();
    ctx.fill();

    // Highlight edge on right side
    ctx.fillStyle = COAT_LIGHT;
    ctx.beginPath();
    ctx.ellipse(mx + 26 + bulgeR * 0.5, my - 10, 16, 70, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Feral bulge stretch wrinkles
    if (Math.hypot(coat.bulgeOffset.x, coat.bulgeOffset.y) > 8) {
      ctx.strokeStyle = 'rgba(74, 55, 40, 0.45)';
      ctx.lineWidth = 2;
      const side = coat.bulgeOffset.x >= 0 ? 1 : -1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(mx + side * 20, my + i * 16);
        ctx.quadraticCurveTo(
          mx + side * (42 + Math.abs(coat.bulgeOffset.x) * 0.6),
          my + i * 20,
          mx + side * 24,
          my + i * 26 + 10,
        );
        ctx.stroke();
      }
    }
    ctx.restore();

    // Outer coat ink stroke (rebuild path after inner shadow/wrinkle subpaths)
    traceCoatPath();
    setInk(ctx, 3.2);
    ctx.stroke();

    // Center placket seam line
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tx + 2, ty + 28);
    ctx.quadraticCurveTo(mx + 3, my + 8, bx + 2, hemY);
    ctx.stroke();

    // Double-breasted flap / storm cape shoulder detail
    ctx.fillStyle = COAT_LIGHT;
    ctx.beginPath();
    ctx.moveTo(tx - shoulderHalfW + 2, ty + 2);
    ctx.quadraticCurveTo(tx - 10, ty + 32, tx + 2, ty + 26);
    ctx.lineTo(tx + shoulderHalfW - 2, ty + 2);
    ctx.quadraticCurveTo(tx, ty - 8, tx - shoulderHalfW + 2, ty + 2);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 2.2);
    ctx.stroke();

    // Coat belt & dangling sash tie
    const beltY = my + 32;
    ctx.fillStyle = COAT_SHADOW;
    roundedRectPath(ctx, mx - waistHalfW - 3 + bulgeL * 0.4, beltY - 7, waistHalfW * 2 + 6 + (bulgeR - bulgeL) * 0.4, 15, 4);
    ctx.fill();
    setInk(ctx, 2.4);
    ctx.stroke();
    // Buckle
    ctx.fillStyle = COAT_BUTTON;
    roundedRectPath(ctx, mx - 10, beltY - 9, 20, 19, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COAT_BEIGE;
    ctx.fillRect(mx - 4, beltY - 4, 8, 9);
    // Dangling belt tail
    const sashSwing = Math.sin(coat.waddlePhase) * 8;
    ctx.fillStyle = COAT_SHADOW;
    ctx.beginPath();
    ctx.moveTo(mx + 14, beltY + 8);
    ctx.lineTo(mx + 26, beltY + 8);
    ctx.lineTo(mx + 32 + sashSwing, beltY + 52);
    ctx.lineTo(mx + 18 + sashSwing, beltY + 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Collar lapels
    ctx.fillStyle = COAT_LIGHT;
    // Left lapel
    ctx.beginPath();
    ctx.moveTo(tx - 24, ty - 8);
    ctx.lineTo(tx - 2, ty + 30);
    ctx.lineTo(tx - 32, ty + 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right lapel
    ctx.beginPath();
    ctx.moveTo(tx + 24, ty - 8);
    ctx.lineTo(tx + 2, ty + 30);
    ctx.lineTo(tx + 32, ty + 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Intact Buttons (up to 3 down the front!)
    const buttonYs = [ty + 46, my - 4, my + 24];
    const buttonXs = [tx + 8, mx + 8, mx + 8];
    for (let i = 0; i < 3; i++) {
      const bpx = buttonXs[i];
      const bpy = buttonYs[i];
      if (i < coat.buttonsIntact) {
        ctx.fillStyle = COAT_BUTTON;
        ctx.beginPath();
        ctx.arc(bpx, bpy, 6.2, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 1.8);
        ctx.stroke();
        // Tiny cross stitch holes
        ctx.fillStyle = COAT_BEIGE;
        ctx.fillRect(bpx - 2.2, bpy - 1, 1.8, 1.8);
        ctx.fillRect(bpx + 0.8, bpy - 1, 1.8, 1.8);
      } else {
        // Missing button: tiny loose thread X
        ctx.strokeStyle = CRIMSON;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bpx - 4, bpy - 4);
        ctx.lineTo(bpx + 4, bpy + 4);
        ctx.moveTo(bpx + 4, bpy - 4);
        ctx.lineTo(bpx - 4, bpy + 4);
        ctx.stroke();
      }
    }

    // Hilarious angry glowing raccoon eyes peeking between lapels on SPACE shush!
    if (coat.eyesPeekTimer > 0) {
      const open = clamp(coat.eyesPeekTimer * 4, 0, 1);
      ctx.save();
      ctx.translate(mx + 2, my - 22);
      // Dark interior gap opening inside the coat
      ctx.fillStyle = '#181617';
      ctx.beginPath();
      ctx.ellipse(0, 0, 20 * open + 2, 11 * open + 2, 0, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 2.2);
      ctx.stroke();
      if (open > 0.25) {
        // Angry glowing amber/cream raccoon eyes peering out!
        ctx.fillStyle = '#FFF5D2';
        ctx.beginPath();
        ctx.ellipse(-7, 0, 4.8, 3.8 * open, 0.2, 0, Math.PI * 2);
        ctx.ellipse(7, 0, 4.8, 3.8 * open, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-6.5, 0, 2, 0, Math.PI * 2);
        ctx.arc(6.5, 0, 2, 0, Math.PI * 2);
        ctx.fill();
        // Furrow angry lid slant
        ctx.strokeStyle = '#181617';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-12, -4);
        ctx.lineTo(-2, -1);
        ctx.moveTo(12, -4);
        ctx.lineTo(2, -1);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 5. Top Raccoon Head (pretending very hard to be Hugh Mann)
    this.drawTopRaccoonHead(ctx, coat, state);

    // 6. Front arm (right arm over coat/torso)
    this.drawArm(ctx, coat.rightShoulder, coat.rightElbow, coat.rightHand, false);
  }

  private drawCoatFeet(ctx: CanvasRenderingContext2D, coat: TrenchCoatState): void {
    const stride = coat.isSeated ? 0 : Math.sin(coat.waddlePhase) * 14;
    const liftL = coat.isSeated ? 0 : Math.max(0, Math.cos(coat.waddlePhase)) * 7;
    const liftR = coat.isSeated ? 0 : Math.max(0, -Math.cos(coat.waddlePhase)) * 7;
    const footBaseY = coat.isSeated ? coat.bottom.y + 42 : FLOOR_Y - 2;

    const feet = [
      { x: coat.bottom.x - 20 - stride, y: footBaseY - liftL },
      { x: coat.bottom.x + 20 + stride, y: footBaseY - liftR },
    ];
    for (const f of feet) {
      // Suspiciously furry slate-grey ankle peeking beneath trench hem
      ctx.fillStyle = FUR_DARK;
      ctx.fillRect(f.x - 7, f.y - 26, 14, 20);
      setInk(ctx, 2.2);
      ctx.strokeRect(f.x - 7, f.y - 26, 14, 20);

      // Oversized clunky "normal adult" dress shoe
      ctx.fillStyle = '#33271F';
      ctx.beginPath();
      ctx.moveTo(f.x - 10, f.y - 10);
      ctx.lineTo(f.x + 12, f.y - 10);
      ctx.quadraticCurveTo(f.x + 24, f.y - 8, f.x + 22, f.y);
      ctx.lineTo(f.x - 12, f.y);
      ctx.closePath();
      ctx.fill();
      setInk(ctx, 2.4);
      ctx.stroke();
    }
  }

  private drawWaggingTail(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    elapsedSec: number,
  ): void {
    const wag = Math.sin(elapsedSec * 9.5) * 0.28;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.45 + wag);

    // Base bushy tail
    ctx.fillStyle = FUR_SLATE;
    ctx.beginPath();
    ctx.moveTo(6, -6);
    ctx.quadraticCurveTo(-34, -20, -68, -4);
    ctx.quadraticCurveTo(-80, 6, -68, 18);
    ctx.quadraticCurveTo(-34, 28, 6, 8);
    ctx.closePath();
    ctx.fill();

    // Dark raccoon stripes clipped inside tail
    ctx.save();
    ctx.clip();
    ctx.fillStyle = FUR_DARK;
    ctx.fillRect(-20, -30, 12, 60);
    ctx.fillRect(-44, -30, 12, 60);
    ctx.fillRect(-76, -30, 18, 60);
    ctx.restore();

    setInk(ctx, 2.8);
    ctx.stroke();
    ctx.restore();
  }

  private drawTopRaccoonHead(
    ctx: CanvasRenderingContext2D,
    coat: TrenchCoatState,
    state: GameState,
  ): void {
    const t = state.elapsedSec;
    const isSneezing = state.feralEvent?.type === 'sneeze';
    const isShiny = state.feralEvent?.type === 'shiny';
    const earsVisible = coat.fedora.detached || !coat.fedora.worn;
    const blink = Math.sin(t * 1.45) > 0.96 && !isShiny && !isSneezing;

    ctx.save();
    ctx.translate(coat.top.x, coat.top.y - 2);
    ctx.rotate(coat.top.angle * 0.85);

    // Pointed fluffy raccoon ears pop out when fedora flies off!
    if (earsVisible) {
      const earDefs = [
        { x: -24, y: -22, rot: -0.35 },
        { x: 24, y: -22, rot: 0.35 },
      ];
      for (const e of earDefs) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.rot);
        ctx.fillStyle = FUR_SLATE;
        ctx.beginPath();
        ctx.moveTo(-12, 8);
        ctx.quadraticCurveTo(-8, -22, 0, -24);
        ctx.quadraticCurveTo(8, -22, 12, 8);
        ctx.closePath();
        ctx.fill();
        setInk(ctx, 2.6);
        ctx.stroke();
        // Cream inner ear tuft
        ctx.fillStyle = FUR_LIGHT;
        ctx.beginPath();
        ctx.moveTo(-6, 4);
        ctx.lineTo(0, -14);
        ctx.lineTo(6, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Main round fluffy head
    const cheekPuff = isSneezing ? 1.15 + Math.sin(t * 28) * 0.05 : 1;
    ctx.fillStyle = FUR_SLATE;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36 * cheekPuff, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 3);
    ctx.stroke();

    // Cream cheek tufts
    ctx.fillStyle = FUR_LIGHT;
    ctx.beginPath();
    ctx.ellipse(-26 * cheekPuff, 10, 12, 10, -0.2, 0, Math.PI * 2);
    ctx.ellipse(26 * cheekPuff, 10, 12, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Iconic dark bandit mask
    ctx.fillStyle = FUR_DARK;
    ctx.beginPath();
    ctx.ellipse(-13, -3, 14, 10, -0.14, 0, Math.PI * 2);
    ctx.ellipse(13, -3, 14, 10, 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Cream muzzle oval
    ctx.fillStyle = FUR_LIGHT;
    ctx.beginPath();
    ctx.ellipse(2, 12, 17 * cheekPuff, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 1.8);
    ctx.stroke();

    // Googly blinking eyes
    const lookX = isShiny && state.feralEvent?.targetPos
      ? clamp((state.feralEvent.targetPos.x - coat.top.x) / 140, -3.5, 3.5)
      : Math.cos(t * 0.9) * 1.4;
    const lookY = isShiny && state.feralEvent?.targetPos
      ? clamp((state.feralEvent.targetPos.y - coat.top.y) / 140, -2.5, 2.5)
      : 0;

    if (blink || isSneezing) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-19, -3);
      ctx.quadraticCurveTo(-13, 1, -7, -3);
      ctx.moveTo(7, -3);
      ctx.quadraticCurveTo(13, 1, 19, -3);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-13, -3, 7.6, 0, Math.PI * 2);
      ctx.arc(13, -3, 6.8, 0, Math.PI * 2); // intentionally slightly asymmetric googly charm!
      ctx.fill();
      setInk(ctx, 1.8);
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-13 + lookX, -3 + lookY, isShiny ? 3.8 : 3, 0, Math.PI * 2);
      ctx.arc(13 + lookX, -3 + lookY, isShiny ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      // Tiny eye glint
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-14 + lookX, -5 + lookY, 1.4, 0, Math.PI * 2);
      ctx.arc(12 + lookX, -5 + lookY, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Button raccoon nose
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(4, 7, 6.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(2.5, 5.8, 2, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fake Stick-On Adult Mustache (slightly peeling if tilt is high!)
    const peel = clamp((Math.abs(coat.tiltDeg) - 10) * 0.015, 0, 0.35);
    ctx.save();
    ctx.translate(4, 14);
    ctx.rotate(peel);
    ctx.fillStyle = COAT_BUTTON;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.quadraticCurveTo(-12, -8, -19, 2);
    ctx.quadraticCurveTo(-10, 6, 0, 2);
    ctx.quadraticCurveTo(10, 6, 20, 2);
    ctx.quadraticCurveTo(12, -8, 0, -2);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 1.6);
    ctx.stroke();
    ctx.restore();

    // Crooked Fedora perched on top (when worn)
    if (coat.fedora.worn && !coat.fedora.detached) {
      this.drawFedora(ctx, 2, -26, 0.08 + Math.sin(t * 2.1) * 0.015, 1.0);
    }

    // Sneeze puff clouds near face during feral sneeze
    if (isSneezing) {
      const pulse = 1 + Math.sin(t * 24) * 0.16;
      ctx.fillStyle = 'rgba(247, 243, 232, 0.85)';
      ctx.beginPath();
      ctx.arc(38, -2, 8 * pulse, 0, Math.PI * 2);
      ctx.arc(52, 8, 6 * pulse, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 1.6);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFedora(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    scale: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    // Brim
    ctx.fillStyle = '#6B5038';
    ctx.beginPath();
    ctx.ellipse(0, 6, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2.8);
    ctx.stroke();

    // Crown
    ctx.fillStyle = '#7D5F43';
    ctx.beginPath();
    ctx.moveTo(-27, 4);
    ctx.quadraticCurveTo(-24, -26, -12, -30);
    ctx.quadraticCurveTo(0, -24, 12, -30);
    ctx.quadraticCurveTo(24, -26, 27, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark hat band
    ctx.fillStyle = INK;
    roundedRectPath(ctx, -26, -4, 52, 9, 2);
    ctx.fill();
    // Little crimson feather/accent ticket tucked in band
    ctx.fillStyle = CRIMSON;
    ctx.beginPath();
    ctx.moveTo(18, -3);
    ctx.lineTo(28, -14);
    ctx.lineTo(24, -1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawArm(
    ctx: CanvasRenderingContext2D,
    shoulder: Vec2,
    elbow: Vec2,
    hand: { x: number; y: number; angle: number },
    isBack: boolean,
  ): void {
    ctx.save();
    // Outer ink outline pass
    ctx.strokeStyle = INK;
    ctx.lineWidth = 27;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();

    // Inner beige sleeve fill pass
    ctx.strokeStyle = isBack ? COAT_SHADOW : COAT_BEIGE;
    ctx.lineWidth = 21;
    ctx.stroke();

    // Sleeve cuff ring near wrist
    const cuffAngle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    ctx.save();
    ctx.translate(hand.x - Math.cos(cuffAngle) * 10, hand.y - Math.sin(cuffAngle) * 10);
    ctx.rotate(cuffAngle);
    ctx.fillStyle = COAT_LIGHT;
    roundedRectPath(ctx, -5, -13, 10, 26, 3);
    ctx.fill();
    setInk(ctx, 2.2);
    ctx.stroke();
    ctx.restore();

    // Suspiciously tiny white-gloved cartoon hand
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(hand.angle);
    ctx.fillStyle = '#FBF8F1';
    ctx.beginPath();
    ctx.ellipse(3, 0, 12, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2.4);
    ctx.stroke();
    // Cute thumb
    ctx.beginPath();
    ctx.ellipse(0, -10, 5.5, 4.5, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glove dorsal stitch lines
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -3);
    ctx.lineTo(6, -3);
    ctx.moveTo(-2, 1);
    ctx.lineTo(7, 1);
    ctx.moveTo(-2, 5);
    ctx.lineTo(5, 5);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawHandIndicators(
    ctx: CanvasRenderingContext2D,
    coat: TrenchCoatState,
    state: GameState,
  ): void {
    const sides: Array<{ pos: Vec2; grabId: string | null; color: string }> = [
      { pos: coat.leftHand, grabId: coat.leftGrabId, color: SAGE },
      { pos: coat.rightHand, grabId: coat.rightGrabId, color: CRIMSON },
    ];

    for (const s of sides) {
      if (s.grabId) {
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(s.pos.x, s.pos.y, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Highlight nearest grabbable prop when hovering close
      let near = false;
      for (const p of state.props) {
        if (!p.grabbable || p.broken || p.grabbedBy) continue;
        const reach = Math.max(p.width, p.height) * 0.6 + 24;
        if (dist(s.pos, p) < reach) {
          near = true;
          ctx.save();
          ctx.strokeStyle = BRASS;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(p.width, p.height) * 0.62 + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          break;
        }
      }

      if (near) {
        ctx.save();
        ctx.strokeStyle = BRASS;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.pos.x, s.pos.y, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawFeralTelegraph(
    ctx: CanvasRenderingContext2D,
    feral: FeralEvent,
    state: GameState,
  ): void {
    const t = state.elapsedSec;
    if (feral.type === 'bickering') {
      // Comic vibration lines around Hugh's middle torso
      ctx.save();
      ctx.translate(state.coat.middle.x, state.coat.middle.y);
      ctx.strokeStyle = CRIMSON;
      ctx.lineWidth = 2.8;
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const ox = dir * (58 + i * 10 + Math.sin(t * 36) * 4);
          ctx.beginPath();
          ctx.moveTo(ox, -28);
          ctx.lineTo(ox + dir * 7, -10);
          ctx.lineTo(ox, 8);
          ctx.lineTo(ox + dir * 7, 26);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }

    let target: Vec2 | undefined = feral.targetPos;
    if (!target && feral.targetPropId) {
      const prop = state.props.find((p) => p.id === feral.targetPropId);
      if (prop) target = { x: prop.x, y: prop.y };
    }
    if (!target) return;

    const origin =
      feral.targetRaccoon === 'bottom'
        ? { x: state.coat.bottom.x, y: state.coat.bottom.y }
        : feral.targetRaccoon === 'top'
          ? { x: state.coat.top.x, y: state.coat.top.y }
          : { x: state.coat.rightHand.x, y: state.coat.rightHand.y };

    ctx.save();
    ctx.strokeStyle = feral.type === 'shiny' ? BRASS : CRIMSON;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 58;
    const midX = (origin.x + target.x) * 0.5;
    const midY = Math.min(origin.y, target.y) - 44;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.quadraticCurveTo(midX, midY, target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pulsing target ring
    const pr = 26 + Math.sin(t * 10) * 6;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(target.x, target.y, pr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawExplodedScene(
    ctx: CanvasRenderingContext2D,
    coat: TrenchCoatState,
    state: GameState,
  ): void {
    // Crumpled empty trench coat collapsed on the floor
    ctx.save();
    ctx.translate(coat.bottom.x, FLOOR_Y - 12);
    ctx.fillStyle = COAT_BEIGE;
    ctx.beginPath();
    ctx.moveTo(-76, 12);
    ctx.quadraticCurveTo(-56, -24, -18, -16);
    ctx.quadraticCurveTo(10, -34, 34, -12);
    ctx.quadraticCurveTo(64, -22, 84, 12);
    ctx.closePath();
    ctx.fill();
    setInk(ctx, 3);
    ctx.stroke();
    // Folds
    ctx.strokeStyle = COAT_SHADOW;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.quadraticCurveTo(-12, 6, 16, -8);
    ctx.moveTo(22, -4);
    ctx.quadraticCurveTo(44, 6, 62, 0);
    ctx.stroke();
    // Little dark collar opening
    ctx.fillStyle = '#2A2522';
    ctx.beginPath();
    ctx.ellipse(-4, -10, 14, 7, -0.1, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2);
    ctx.stroke();
    ctx.restore();

    // Draw all 3 scattered fleeing raccoons!
    for (const r of coat.scatteredRaccoons) {
      this.drawScatteredRaccoon(ctx, r, state.elapsedSec);
    }
  }

  private drawScatteredRaccoon(
    ctx: CanvasRenderingContext2D,
    r: ScatteredRaccoon,
    elapsedSec: number,
  ): void {
    const faceDir = r.vx >= 0 ? 1 : -1;
    const scramble = Math.sin(elapsedSec * 24 + r.x * 0.1);

    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.scale(faceDir, 1);

    // Banded tail streaming behind
    ctx.fillStyle = r.color || FUR_SLATE;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-44, -12 + scramble * 6, -58, 4 + scramble * 8);
    ctx.quadraticCurveTo(-46, 16 + scramble * 5, -18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = FUR_DARK;
    ctx.fillRect(-34, -20, 9, 50);
    ctx.fillRect(-52, -20, 10, 50);
    ctx.restore();
    setInk(ctx, 2.4);
    ctx.stroke();

    // Frantic tiny paws
    ctx.strokeStyle = FUR_DARK;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 12);
    ctx.lineTo(-14 - scramble * 9, 24);
    ctx.moveTo(10, 12);
    ctx.lineTo(14 + scramble * 9, 24);
    ctx.stroke();

    // Plump oval furry body
    ctx.fillStyle = r.color || FUR_SLATE;
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    setInk(ctx, 2.6);
    ctx.stroke();

    // Head
    ctx.save();
    ctx.translate(18, -8);
    // Pointed ears
    ctx.fillStyle = r.color || FUR_SLATE;
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(-4, -22);
    ctx.lineTo(2, -10);
    ctx.moveTo(2, -10);
    ctx.lineTo(10, -22);
    ctx.lineTo(13, -6);
    ctx.fill();
    ctx.stroke();
    // Face oval
    ctx.beginPath();
    ctx.ellipse(2, 0, 16, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bandit mask
    ctx.fillStyle = FUR_DARK;
    ctx.beginPath();
    ctx.ellipse(4, -1, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wide panicked cartoon eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -2, 4.4, 0, Math.PI * 2);
    ctx.arc(9, -2, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(1, -2, 1.8, 0, Math.PI * 2);
    ctx.arc(10, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Snout & nose
    ctx.fillStyle = FUR_LIGHT;
    ctx.beginPath();
    ctx.ellipse(15, 3, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(19, 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Props & Interactive Zones (All 26 PropKinds)
  // ---------------------------------------------------------------------------

  private drawProp(ctx: CanvasRenderingContext2D, p: PropState, state: GameState): void {
    const t = state.elapsedSec;

    // Special case: contract draws world-space signature strokes accurately after its local draw
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.broken) {
      this.drawBrokenProp(ctx, p);
      ctx.restore();
      return;
    }

    switch (p.kind) {
      case 'mug': {
        const w = p.width;
        const h = p.height;
        // Handle
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(w * 0.48, 0, h * 0.28, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        setInk(ctx, 2.4);
        ctx.beginPath();
        ctx.arc(w * 0.48, 0, h * 0.28 + 2.5, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
        // Mug body
        ctx.fillStyle = p.color;
        roundedRectPath(ctx, -w * 0.46, -h * 0.5, w * 0.92, h, 4);
        ctx.fill();
        setInk(ctx, 2.4);
        ctx.stroke();
        // Rim & coffee inside
        ctx.fillStyle = p.accentColor || '#4B3022';
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.48, w * 0.44, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Little slogan stripe
        ctx.fillStyle = p.accentColor || CRIMSON;
        ctx.fillRect(-w * 0.3, -4, w * 0.6, 5);
        // Subtle steam
        this.drawAromaLines(ctx, 0, -h * 0.6, t, '#9A8C7B', 2, 12);
        break;
      }

      case 'pitcher': {
        const w = p.width;
        const h = p.height;
        const fill = clamp(p.fillLevel ?? 0.8, 0, 1);
        // Glass body silhouette with spout on left
        ctx.beginPath();
        ctx.moveTo(-w * 0.48, -h * 0.48);
        ctx.lineTo(-w * 0.34, -h * 0.3);
        ctx.lineTo(-w * 0.4, h * 0.5);
        ctx.lineTo(w * 0.38, h * 0.5);
        ctx.lineTo(w * 0.36, -h * 0.46);
        ctx.closePath();
        ctx.fillStyle = 'rgba(220, 238, 245, 0.72)';
        ctx.fill();
        // Liquid level clipped inside
        ctx.save();
        ctx.clip();
        ctx.fillStyle = p.liquidColor || 'rgba(98, 174, 206, 0.78)';
        const ly = h * 0.5 - h * 0.85 * fill;
        ctx.fillRect(-w, ly, w * 2, h);
        ctx.restore();
        setInk(ctx, 2.5);
        ctx.stroke();
        // Handle
        ctx.beginPath();
        ctx.arc(w * 0.44, 0, h * 0.28, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        break;
      }

      case 'water_cup': {
        const w = p.width;
        const h = p.height;
        const fill = clamp(p.fillLevel ?? 0, 0, 1);
        ctx.beginPath();
        ctx.moveTo(-w * 0.48, -h * 0.5);
        ctx.lineTo(w * 0.48, -h * 0.5);
        ctx.lineTo(w * 0.34, h * 0.5);
        ctx.lineTo(-w * 0.34, h * 0.5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(232, 244, 248, 0.76)';
        ctx.fill();
        if (fill > 0.02) {
          ctx.save();
          ctx.clip();
          ctx.fillStyle = p.liquidColor || 'rgba(90, 176, 212, 0.82)';
          const ly = h * 0.5 - h * 0.9 * fill;
          ctx.fillRect(-w, ly, w * 2, h);
          ctx.restore();
        }
        setInk(ctx, 2.4);
        ctx.stroke();
        break;
      }

      case 'pen': {
        const len = Math.max(p.width, p.height, 44);
        ctx.fillStyle = p.color || BRASS;
        roundedRectPath(ctx, -len * 0.42, -5, len * 0.76, 10, 4);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();
        // Pen tip cone
        ctx.fillStyle = FUR_LIGHT;
        ctx.beginPath();
        ctx.moveTo(len * 0.34, -5);
        ctx.lineTo(len * 0.52, 0);
        ctx.lineTo(len * 0.34, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Ink clip
        ctx.fillStyle = p.accentColor || INK;
        ctx.fillRect(-len * 0.36, -7, len * 0.3, 4);
        break;
      }

      case 'stapler': {
        const w = p.width;
        const h = p.height;
        // Base
        ctx.fillStyle = '#33363B';
        roundedRectPath(ctx, -w * 0.5, 2, w, h * 0.38, 3);
        ctx.fill();
        setInk(ctx, 2.4);
        ctx.stroke();
        // Angled top arm
        ctx.fillStyle = p.color || CRIMSON;
        ctx.beginPath();
        ctx.moveTo(-w * 0.48, 2);
        ctx.lineTo(-w * 0.36, -h * 0.48);
        ctx.lineTo(w * 0.46, -h * 0.32);
        ctx.lineTo(w * 0.48, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'lamp': {
        const w = p.width;
        const h = p.height;
        // Warm glow cone
        const cone = ctx.createLinearGradient(0, -h * 0.3, 0, h * 0.6);
        cone.addColorStop(0, 'rgba(255, 232, 160, 0.36)');
        cone.addColorStop(1, 'rgba(255, 232, 160, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(-w * 0.36, -h * 0.25);
        ctx.lineTo(w * 0.36, -h * 0.25);
        ctx.lineTo(w * 0.72, h * 0.52);
        ctx.lineTo(-w * 0.72, h * 0.52);
        ctx.closePath();
        ctx.fill();
        // Brass base
        ctx.fillStyle = BRASS;
        roundedRectPath(ctx, -w * 0.34, h * 0.32, w * 0.68, h * 0.18, 4);
        ctx.fill();
        setInk(ctx, 2.4);
        ctx.stroke();
        // Stem
        ctx.fillStyle = '#B88D38';
        ctx.fillRect(-4, -h * 0.22, 8, h * 0.55);
        ctx.strokeRect(-4, -h * 0.22, 8, h * 0.55);
        // Shade
        ctx.fillStyle = p.color || SAGE;
        ctx.beginPath();
        ctx.moveTo(-w * 0.32, -h * 0.52);
        ctx.lineTo(w * 0.32, -h * 0.52);
        ctx.lineTo(w * 0.48, -h * 0.18);
        ctx.lineTo(-w * 0.48, -h * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'chair': {
        const w = p.width;
        const h = p.height;
        // Swivel casters & pedestal
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.18);
        ctx.lineTo(0, h * 0.44);
        ctx.moveTo(-w * 0.38, h * 0.46);
        ctx.lineTo(w * 0.38, h * 0.46);
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-w * 0.38, h * 0.48, 5, 0, Math.PI * 2);
        ctx.arc(w * 0.38, h * 0.48, 5, 0, Math.PI * 2);
        ctx.fill();
        // Backrest
        ctx.fillStyle = p.color || '#3E464D';
        roundedRectPath(ctx, -w * 0.44, -h * 0.5, 18, h * 0.64, 6);
        ctx.fill();
        setInk(ctx, 2.6);
        ctx.stroke();
        // Seat cushion
        roundedRectPath(ctx, -w * 0.44, h * 0.08, w * 0.88, 18, 6);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'contract': {
        const w = p.width;
        const h = p.height;
        // Cream paper sheet
        ctx.fillStyle = '#FCF8EE';
        roundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 2);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        // Fine print text lines
        ctx.strokeStyle = '#9D9383';
        ctx.lineWidth = 1.6;
        for (let i = -3; i <= 0; i++) {
          ctx.beginPath();
          ctx.moveTo(-w * 0.38, i * 12 + 4);
          ctx.lineTo(w * (i === 0 ? 0.1 : 0.36), i * 12 + 4);
          ctx.stroke();
        }
        // Dashed Signature box!
        ctx.strokeStyle = CRIMSON;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-w * 0.4, h * 0.12, w * 0.8, h * 0.28);
        ctx.setLineDash([]);
        ctx.fillStyle = CRIMSON;
        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('SIGN X', -w * 0.36, h * 0.32);

        // Contract-local strokes if stored relative to contract center
        this.drawSignatureStrokes(ctx, state, p, true);
        break;
      }

      case 'hand_npc': {
        const activeTask = state.tasks[state.activeTaskIndex];
        const showRing =
          !activeTask ||
          activeTask.id.toLowerCase().includes('hand') ||
          activeTask.title.toLowerCase().includes('hand');
        if (showRing) {
          const rad = (p.radius || 28) + Math.sin(t * 5) * 4;
          ctx.strokeStyle = SAGE;
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(47, 93, 80, 0.14)';
          ctx.beginPath();
          ctx.arc(0, 0, rad - 4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'milk': {
        const w = p.width;
        const h = p.height;
        // Classic gable-top milk carton
        ctx.fillStyle = '#F7F5EF';
        roundedRectPath(ctx, -w * 0.46, -h * 0.28, w * 0.92, h * 0.78, 3);
        ctx.fill();
        setInk(ctx, 2.4);
        ctx.stroke();
        // Gable roof
        ctx.fillStyle = '#4B82A8';
        ctx.beginPath();
        ctx.moveTo(-w * 0.46, -h * 0.28);
        ctx.lineTo(-w * 0.24, -h * 0.52);
        ctx.lineTo(w * 0.24, -h * 0.52);
        ctx.lineTo(w * 0.46, -h * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Label stripe
        ctx.fillStyle = '#4B82A8';
        ctx.fillRect(-w * 0.44, -2, w * 0.88, 16);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MILK', 0, 9);
        break;
      }

      case 'bread': {
        const w = p.width;
        const h = p.height;
        ctx.fillStyle = '#C98E4B';
        roundedRectPath(ctx, -w * 0.5, -h * 0.42, w, h * 0.84, 16);
        ctx.fill();
        setInk(ctx, 2.5);
        ctx.stroke();
        // Crust slash marks
        ctx.strokeStyle = '#855320';
        ctx.lineWidth = 2.6;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 14 - 5, -h * 0.24);
          ctx.lineTo(i * 14 + 6, h * 0.08);
          ctx.stroke();
        }
        break;
      }

      case 'tax_forms': {
        const w = p.width;
        const h = p.height;
        // Back stacked page
        ctx.fillStyle = '#E8E0CC';
        ctx.fillRect(-w * 0.46 + 4, -h * 0.46 - 4, w * 0.92, h * 0.92);
        setInk(ctx, 2);
        ctx.strokeRect(-w * 0.46 + 4, -h * 0.46 - 4, w * 0.92, h * 0.92);
        // Front 1040 sheaf
        ctx.fillStyle = '#FCF9F0';
        ctx.fillRect(-w * 0.46, -h * 0.46, w * 0.92, h * 0.92);
        ctx.strokeRect(-w * 0.46, -h * 0.46, w * 0.92, h * 0.92);
        ctx.fillStyle = SAGE;
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('1040', 0, -4);
        ctx.fillStyle = INK;
        ctx.font = 'bold 7px "Courier New", monospace';
        ctx.fillText('NORMAL TAXES', 0, 9);
        break;
      }

      case 'chicken': {
        const w = p.width;
        const h = p.height;
        // Serving tray
        ctx.fillStyle = '#D5D2CA';
        ctx.beginPath();
        ctx.ellipse(0, h * 0.34, w * 0.56, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        // Golden roast body
        ctx.fillStyle = '#C97B2E';
        ctx.beginPath();
        ctx.ellipse(-2, 4, w * 0.42, h * 0.36, -0.06, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.6);
        ctx.stroke();
        // Cartoon drumstick poking up
        ctx.fillStyle = '#F7F1E3';
        ctx.fillRect(w * 0.24, -h * 0.24, 16, 7);
        ctx.strokeRect(w * 0.24, -h * 0.24, 16, 7);
        ctx.beginPath();
        ctx.arc(w * 0.42, -h * 0.24, 5, 0, Math.PI * 2);
        ctx.arc(w * 0.42, -h * 0.14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#B86920';
        ctx.beginPath();
        ctx.ellipse(w * 0.16, -h * 0.14, 14, 9, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Delicious aroma steam lines!
        this.drawAromaLines(ctx, 0, -h * 0.48, t, '#E9B44C', 3, 18);
        break;
      }

      case 'credit_card': {
        const w = Math.max(p.width, 46);
        const h = Math.max(p.height, 28);
        ctx.fillStyle = p.color || SAGE;
        roundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 4);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        // Gold EMV chip
        ctx.fillStyle = BRASS;
        roundedRectPath(ctx, -w * 0.34, -h * 0.18, 10, 9, 2);
        ctx.fill();
        setInk(ctx, 1.3);
        ctx.stroke();
        // Card text lines
        ctx.fillStyle = '#EFE9DB';
        ctx.fillRect(-w * 0.04, h * 0.16, w * 0.4, 3);
        ctx.fillRect(-w * 0.34, -h * 0.38, w * 0.68, 3);
        break;
      }

      case 'card_reader': {
        const w = p.width;
        const h = p.height;
        ctx.fillStyle = '#3B4046';
        roundedRectPath(ctx, -w * 0.46, -h * 0.5, w * 0.92, h, 6);
        ctx.fill();
        setInk(ctx, 2.5);
        ctx.stroke();
        // Screen
        ctx.fillStyle = '#244A3D';
        ctx.fillRect(-w * 0.34, -h * 0.38, w * 0.68, h * 0.38);
        ctx.strokeRect(-w * 0.34, -h * 0.38, w * 0.68, h * 0.38);
        // Blinking tap icon
        const blinkOn = Math.sin(t * 5) > 0;
        ctx.strokeStyle = blinkOn ? '#A6F2C4' : '#4C7A68';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(-4, -h * 0.19, 4 + i * 4, -Math.PI * 0.35, Math.PI * 0.35);
          ctx.stroke();
        }
        // Tiny keypad dots
        ctx.fillStyle = '#C9CFD4';
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            ctx.fillRect(-12 + col * 10, 4 + row * 9, 6, 5);
          }
        }
        break;
      }

      case 'eggs': {
        const w = p.width;
        const h = p.height;
        ctx.fillStyle = '#DDD3BE';
        roundedRectPath(ctx, -w * 0.5, -h * 0.2, w, h * 0.65, 6);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        // 3 egg tops poking gently
        ctx.fillStyle = '#FBF8F1';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.ellipse(i * (w * 0.26), -h * 0.18, 9, 11, 0, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case 'paper_bag': {
        const w = p.width;
        const h = p.height;
        ctx.fillStyle = '#C49A6C';
        ctx.beginPath();
        ctx.moveTo(-w * 0.44, -h * 0.5);
        ctx.lineTo(w * 0.44, -h * 0.5);
        ctx.lineTo(w * 0.48, h * 0.5);
        ctx.lineTo(-w * 0.48, h * 0.5);
        ctx.closePath();
        ctx.fill();
        setInk(ctx, 2.6);
        ctx.stroke();
        // Serrated top lip
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.44, -h * 0.5);
        for (let i = 1; i <= 6; i++) {
          const sx = -w * 0.44 + (w * 0.88 * i) / 6;
          ctx.lineTo(sx, -h * 0.5 + (i % 2 === 0 ? 0 : -5));
        }
        ctx.stroke();
        // Tiny grocery label
        ctx.fillStyle = '#735334';
        ctx.font = 'bold 8px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BIPED', 0, 4);
        break;
      }

      case 'coin': {
        const rad = p.radius || Math.max(p.width, p.height) * 0.45 || 13;
        const spin = Math.abs(Math.cos(t * 4.5));
        ctx.fillStyle = BRASS;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(4, rad * (0.4 + 0.6 * spin)), rad, 0, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        ctx.fillStyle = BRASS_LIGHT;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2, rad * 0.55 * spin), rad * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'conveyor_zone': {
        const w = p.width;
        const h = p.height;
        ctx.fillStyle = 'rgba(47, 93, 80, 0.16)';
        roundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = SAGE;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = SAGE;
        ctx.font = 'bold 10px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SCAN ZONE', 0, 4);
        break;
      }

      case 'date_chair': {
        const w = p.width;
        const h = p.height;
        // Classic Parisian bistro wooden chair
        ctx.fillStyle = p.color || '#6B3E2E';
        // Legs
        ctx.fillRect(-w * 0.36, h * 0.1, 8, h * 0.4);
        ctx.fillRect(w * 0.28, h * 0.1, 8, h * 0.4);
        setInk(ctx, 2.4);
        ctx.strokeRect(-w * 0.36, h * 0.1, 8, h * 0.4);
        ctx.strokeRect(w * 0.28, h * 0.1, 8, h * 0.4);
        // Backrest arch
        roundedRectPath(ctx, w * 0.22, -h * 0.5, 12, h * 0.64, 5);
        ctx.fill();
        ctx.stroke();
        // Velvet cushion seat
        ctx.fillStyle = CRIMSON;
        roundedRectPath(ctx, -w * 0.44, h * 0.04, w * 0.88, 16, 5);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'champagne_player':
      case 'champagne_date': {
        const w = p.width;
        const h = p.height;
        const fill = clamp(p.fillLevel ?? 0.72, 0, 1);
        // Stem & foot
        setInk(ctx, 2.6);
        ctx.beginPath();
        ctx.moveTo(0, h * 0.08);
        ctx.lineTo(0, h * 0.48);
        ctx.moveTo(-w * 0.4, h * 0.48);
        ctx.lineTo(w * 0.4, h * 0.48);
        ctx.stroke();
        // Tall flute bowl
        const traceFluteBowl = (): void => {
          ctx.beginPath();
          ctx.moveTo(-w * 0.34, -h * 0.5);
          ctx.lineTo(w * 0.34, -h * 0.5);
          ctx.quadraticCurveTo(w * 0.26, h * 0.08, 0, h * 0.1);
          ctx.quadraticCurveTo(-w * 0.26, h * 0.08, -w * 0.34, -h * 0.5);
          ctx.closePath();
        };
        traceFluteBowl();
        ctx.fillStyle = 'rgba(246, 248, 250, 0.72)';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = p.liquidColor || 'rgba(238, 206, 120, 0.86)';
        const ly = h * 0.1 - h * 0.55 * fill;
        ctx.fillRect(-w, ly, w * 2, h);
        // Rising fizz bubbles
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 4; i++) {
          const by = h * 0.06 - ((t * 28 + i * 11) % (h * 0.45));
          ctx.beginPath();
          ctx.arc((i % 2 === 0 ? -3 : 3), by, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        traceFluteBowl();
        setInk(ctx, 2.2);
        ctx.stroke();
        break;
      }

      case 'fork': {
        const len = Math.max(p.width, p.height, 44);
        ctx.fillStyle = '#CFD4D8';
        roundedRectPath(ctx, -len * 0.48, -3.5, len * 0.7, 7, 3);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();
        // 3 fork tines
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(len * 0.22, i * 4);
          ctx.lineTo(len * 0.5, i * 4);
          ctx.stroke();
        }
        break;
      }

      case 'spaghetti': {
        const w = p.width;
        const h = p.height;
        // White ceramic plate
        ctx.fillStyle = '#FAF6EE';
        ctx.beginPath();
        ctx.ellipse(0, h * 0.24, w * 0.54, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2.4);
        ctx.stroke();
        // Golden pasta mound
        ctx.fillStyle = '#E8BE62';
        ctx.beginPath();
        ctx.ellipse(0, 2, w * 0.36, h * 0.32, 0, Math.PI, 0);
        ctx.ellipse(0, 4, w * 0.36, 9, 0, 0, Math.PI);
        ctx.fill();
        setInk(ctx, 2.2);
        ctx.stroke();
        // Marinara sauce splash
        ctx.fillStyle = CRIMSON;
        ctx.beginPath();
        ctx.ellipse(0, -3, w * 0.24, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        // Meatballs
        ctx.fillStyle = '#6E3724';
        const balls = [
          [-10, -6],
          [8, -8],
          [0, -1],
        ];
        for (const [bx, by] of balls) {
          ctx.beginPath();
          ctx.arc(bx, by, 7, 0, Math.PI * 2);
          ctx.fill();
          setInk(ctx, 1.8);
          ctx.stroke();
        }
        this.drawAromaLines(ctx, 0, -h * 0.44, t, '#E9B44C', 2, 14);
        break;
      }

      case 'cheese_wheel': {
        const r = p.radius || Math.max(p.width, p.height) * 0.46 || 34;
        // Round golden wheel with missing triangular wedge!
        ctx.fillStyle = '#EAB844';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, 0.22, Math.PI * 2 - 0.32);
        ctx.closePath();
        ctx.fill();
        setInk(ctx, 2.8);
        ctx.stroke();
        // Inner cheese holes
        ctx.fillStyle = '#C99024';
        const holes = [
          [-r * 0.36, -r * 0.24, r * 0.14],
          [-r * 0.2, r * 0.34, r * 0.12],
          [r * 0.24, -r * 0.36, r * 0.1],
        ];
        for (const [hx, hy, hr] of holes) {
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fill();
          setInk(ctx, 1.4);
          ctx.stroke();
        }
        break;
      }

      case 'candle': {
        const h = p.height;
        // Brass saucer holder
        ctx.fillStyle = BRASS;
        ctx.beginPath();
        ctx.ellipse(0, h * 0.44, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        setInk(ctx, 2);
        ctx.stroke();
        // Cream wax pillar
        ctx.fillStyle = '#F7F1E1';
        roundedRectPath(ctx, -7, -h * 0.16, 14, h * 0.6, 3);
        ctx.fill();
        ctx.stroke();
        // Flickering flame
        const flick = Math.sin(t * 14 + p.x) * 2;
        ctx.fillStyle = 'rgba(255, 224, 128, 0.36)';
        ctx.beginPath();
        ctx.arc(flick * 0.4, -h * 0.32, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF9C38';
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.18);
        ctx.quadraticCurveTo(9, -h * 0.3, flick, -h * 0.56);
        ctx.quadraticCurveTo(-9, -h * 0.3, 0, -h * 0.18);
        ctx.fill();
        ctx.fillStyle = '#FFF5C2';
        ctx.beginPath();
        ctx.ellipse(flick * 0.25, -h * 0.32, 3.2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    // Shiny prop sparkle glint pulse!
    if (p.shiny) {
      const pulse = 0.65 + 0.45 * Math.sin(t * 6.5 + p.x * 0.05);
      drawSparkle(ctx, p.width * 0.4, -p.height * 0.45, 9 * pulse);
      if (Math.sin(t * 5.2 + p.y) > 0.2) {
        drawSparkle(ctx, -p.width * 0.38, p.height * 0.18, 6 * pulse);
      }
    }

    // Snack prop wavy aroma lines (if not already drawn prominently)
    if (p.snack && p.kind !== 'chicken' && p.kind !== 'spaghetti') {
      this.drawAromaLines(ctx, 0, -p.height * 0.62, t, BRASS, 2, 14);
    }

    ctx.restore();

    // If contract has world-space signature strokes, render them on top cleanly!
    if (p.kind === 'contract') {
      this.drawSignatureStrokes(ctx, state, p, false);
    }
  }

  private drawSignatureStrokes(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    contract: PropState,
    localMode: boolean,
  ): void {
    if (!state.signatureStrokes.length) return;
    ctx.save();
    ctx.strokeStyle = '#1E2D45';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of state.signatureStrokes) {
      if (stroke.points.length < 2) continue;
      const first = stroke.points[0];
      const looksLocal =
        Math.abs(first.x) <= contract.width * 0.85 &&
        Math.abs(first.y) <= contract.height * 0.85;
      if (looksLocal !== localMode) continue;

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBrokenProp(ctx: CanvasRenderingContext2D, p: PropState): void {
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = p.color || '#D8D2C5';
    const shards = [
      [-12, 8, -0.35],
      [2, 11, 0.2],
      [14, 7, 0.6],
    ];
    for (const [sx, sy, rot] of shards) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-7, 4);
      ctx.lineTo(0, -6);
      ctx.lineTo(8, 3);
      ctx.closePath();
      ctx.fill();
      setInk(ctx, 1.8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawAromaLines(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    t: number,
    color: string,
    count: number,
    height: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const ox = cx + (i - (count - 1) * 0.5) * 11;
      const drift = (t * 16 + i * 8) % 10;
      ctx.globalAlpha = clamp(1 - drift / 10, 0.2, 0.85);
      ctx.beginPath();
      ctx.moveTo(ox, cy - drift * 0.4);
      ctx.quadraticCurveTo(ox - 4, cy - height * 0.5 - drift * 0.4, ox, cy - height - drift * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Droplets, Particles, Speech Bubbles & Toasts
  // ---------------------------------------------------------------------------

  private drawDroplets(ctx: CanvasRenderingContext2D, droplets: LiquidDroplet[]): void {
    for (const d of droplets) {
      const alpha = clamp(1 - d.age / Math.max(0.01, d.maxAge), 0.15, 0.92);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      const ang = Math.atan2(d.vy, d.vx);
      ctx.translate(d.x, d.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius * 1.4, d.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      setInk(ctx, 1.2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const p of particles) {
      const lifeAlpha = clamp(1 - p.age / Math.max(0.01, p.maxAge), 0, 1) * p.alpha;
      if (lifeAlpha <= 0.02) continue;

      ctx.save();
      ctx.globalAlpha = lifeAlpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      switch (p.shape) {
        case 'sparkle':
          drawSparkle(ctx, 0, 0, p.size, p.color);
          break;
        case 'shard':
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(-p.size, p.size * 0.6);
          ctx.lineTo(0, -p.size);
          ctx.lineTo(p.size, p.size * 0.4);
          ctx.closePath();
          ctx.fill();
          setInk(ctx, 1.5);
          ctx.stroke();
          break;
        case 'paper':
          ctx.fillStyle = p.color || '#FCF8EE';
          ctx.fillRect(-p.size * 0.9, -p.size * 0.6, p.size * 1.8, p.size * 1.2);
          setInk(ctx, 1.3);
          ctx.strokeRect(-p.size * 0.9, -p.size * 0.6, p.size * 1.8, p.size * 1.2);
          break;
        case 'button':
          ctx.fillStyle = p.color || COAT_BUTTON;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          setInk(ctx, 1.8);
          ctx.stroke();
          break;
        case 'sweat':
          ctx.fillStyle = p.color || '#7FB7C8';
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.quadraticCurveTo(p.size * 0.9, p.size * 0.4, 0, p.size);
          ctx.quadraticCurveTo(-p.size * 0.9, p.size * 0.4, 0, -p.size);
          ctx.fill();
          setInk(ctx, 1.2);
          ctx.stroke();
          break;
        case 'confetti':
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.8, -p.size * 0.35, p.size * 1.6, p.size * 0.7);
          break;
        case 'crumb':
        case 'dust':
        default:
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
      }
      ctx.restore();
    }
  }

  private drawSpeechBubble(
    ctx: CanvasRenderingContext2D,
    npc: NpcState,
    state: GameState,
  ): void {
    const t = state.elapsedSec;
    const isAlarmed = npc.speechTone === 'alarmed';
    const isWobbly = isAlarmed || Math.abs(state.coat.tiltDeg) > 20;
    const shakeX = isWobbly ? Math.sin(t * (isAlarmed ? 46 : 26)) * (isAlarmed ? 4 : 2.2) : 0;
    const shakeY = isWobbly ? Math.cos(t * (isAlarmed ? 53 : 31)) * (isAlarmed ? 3 : 1.6) : 0;

    ctx.save();
    ctx.font = 'bold 16px Georgia, "Times New Roman", serif';
    const maxTextW = 280;
    const lines = wrapTextLines(ctx, npc.speechText, maxTextW, 4);
    const lineH = 21;
    let widest = 120;
    for (const line of lines) {
      widest = Math.max(widest, ctx.measureText(line).width);
    }

    const bw = Math.min(320, widest + 34);
    const bh = Math.max(48, lines.length * lineH + 22);
    const bx = clamp(npc.x - bw * 0.55, 24, WORLD_WIDTH - bw - 24) + shakeX;
    const by = clamp(npc.y - 118 - bh, 18, WORLD_HEIGHT - bh - 40) + shakeY;

    const borderColor =
      npc.speechTone === 'alarmed'
        ? CRIMSON
        : npc.speechTone === 'impressed'
          ? SAGE
          : INK;

    drawShadow(ctx, bx + bw * 0.5 + 3, by + bh + 4, bw * 0.45, 6, 0.14);
    ctx.fillStyle = npc.speechTone === 'alarmed' ? '#FCEBE6' : '#FDF9F0';
    roundedRectPath(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pointer tail toward NPC head
    const tailX = clamp(npc.x - 6, bx + 24, bx + bw - 24);
    ctx.beginPath();
    ctx.moveTo(tailX - 10, by + bh - 1);
    ctx.lineTo(tailX + 2, by + bh + 18);
    ctx.lineTo(tailX + 12, by + bh - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cover inner seam of tail
    ctx.fillStyle = npc.speechTone === 'alarmed' ? '#FCEBE6' : '#FDF9F0';
    ctx.fillRect(tailX - 8, by + bh - 4, 18, 5);

    // Bubble text
    ctx.fillStyle = npc.speechTone === 'alarmed' ? '#8E2814' : INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startY = by + bh * 0.5 - ((lines.length - 1) * lineH) * 0.5;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + bw * 0.5, startY + i * lineH);
    }

    ctx.restore();
  }

  private drawToasts(ctx: CanvasRenderingContext2D, toasts: FloatingToast[]): void {
    for (const toast of toasts) {
      const progress = clamp(toast.age / Math.max(0.01, toast.maxAge), 0, 1);
      const alpha = progress < 0.72 ? 1 : clamp(1 - (progress - 0.72) / 0.28, 0, 1);
      const lift = progress * 48;
      const pop = progress < 0.14 ? 0.7 + (progress / 0.14) * 0.42 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(toast.x, toast.y - lift);
      ctx.scale(pop, pop);
      ctx.font = 'bold 21px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.strokeText(toast.text, 0, 0);
      ctx.fillStyle = toast.color;
      ctx.fillText(toast.text, 0, 0);
      ctx.restore();
    }
  }

  private drawSuspicionVignette(ctx: CanvasRenderingContext2D, state: GameState): void {
    const intensity = clamp((state.suspicion - 60) / 40, 0, 1);
    const pulse = 0.8 + 0.2 * Math.sin(state.elapsedSec * (5 + intensity * 6));
    const grad = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.26,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.62,
    );
    grad.addColorStop(0, 'rgba(196, 80, 52, 0)');
    grad.addColorStop(1, `rgba(196, 80, 52, ${intensity * 0.34 * pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
}
