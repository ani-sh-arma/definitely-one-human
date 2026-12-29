import { SCENARIOS, SCENARIO_ORDER } from '../gameplay/scenarios.ts';
import type {
  GamePhase,
  GameState,
  RaccoonId,
  RaccoonMood,
  ScenarioId,
} from '../types.ts';

export interface HudCallbacks {
  onStartScenario: (id: ScenarioId) => void;
  onReturnTitle: () => void;
  onRestart: () => void;
  onNextScenario: () => void;
  onToggleMute: () => void;
  onPickDialogue: (index: 0 | 1 | 2) => void;
  onDownloadScorecard: () => void;
  onCopyShareText: () => Promise<boolean>;
  onTouchMove: (dir: 'left' | 'right' | 'none') => void;
  onTouchShush: () => void;
}

const MOOD_LABEL: Record<RaccoonMood, string> = {
  calm: 'CALM',
  sweating: 'SWEATING',
  feral_shiny: 'SHINY!',
  feral_snack: 'SNACK!',
  feral_sneeze: 'SNEEZE!',
  feral_bickering: 'BICKERING!',
  panicking: 'PANIC!',
};

const RACCOON_META: ReadonlyArray<{ id: RaccoonId; role: string; tag: string }> = [
  { id: 'top', role: 'Head & Voice', tag: 'TOP' },
  { id: 'middle', role: 'Ragdoll Arms', tag: 'MID' },
  { id: 'bottom', role: 'Legs & Balance', tag: 'BOT' },
];

const SEGMENT_COUNT = 10;

function createRaccoonSvg(id: RaccoonId): string {
  const hat =
    id === 'top'
      ? `<path d="M12 13 L36 13 L34 10 L30 10 L28 4 L20 4 L18 10 L14 10 Z" fill="#2A2622" stroke="#1B1A17" stroke-width="1.6" stroke-linejoin="round"/>
         <line x1="16" y1="10.5" x2="32" y2="10.5" stroke="#C45034" stroke-width="2"/>`
      : '';
  const tie =
    id === 'middle'
      ? `<path d="M22 36 L26 36 L27 42 L24 44 L21 42 Z" fill="#C45034" stroke="#1B1A17" stroke-width="1.2"/>`
      : '';
  const shoe =
    id === 'bottom'
      ? `<ellipse cx="18" cy="40" rx="5" ry="2.6" fill="#2A2622" stroke="#1B1A17" stroke-width="1.2"/>
         <ellipse cx="30" cy="40" rx="5" ry="2.6" fill="#2A2622" stroke="#1B1A17" stroke-width="1.2"/>`
      : '';

  return `<svg class="doh-raccoon-svg" viewBox="0 0 48 44" aria-hidden="true">
    <path d="M11 16 L8 7 L18 12 Z" fill="#7D7870" stroke="#1B1A17" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M37 16 L40 7 L30 12 Z" fill="#7D7870" stroke="#1B1A17" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M12 15 L11 10 L16 13 Z" fill="#D9CFC1"/>
    <path d="M36 15 L37 10 L32 13 Z" fill="#D9CFC1"/>
    <ellipse cx="24" cy="24" rx="14.5" ry="12.5" fill="#9A948A" stroke="#1B1A17" stroke-width="1.9"/>
    <path d="M11 22 C13 18, 21 18, 23 23 C25 18, 35 18, 37 22 C37 27, 31 28, 27 25 C25 23.8, 23 23.8, 21 25 C17 28, 11 27, 11 22 Z" fill="#2C2824"/>
    <circle class="doh-rac-eye-l" cx="18.2" cy="22.8" r="2.7" fill="#F7F3E8"/>
    <circle class="doh-rac-eye-r" cx="29.8" cy="22.8" r="2.7" fill="#F7F3E8"/>
    <circle cx="18.5" cy="22.9" r="1.35" fill="#1B1A17"/>
    <circle cx="29.5" cy="22.9" r="1.35" fill="#1B1A17"/>
    <path d="M16 30 Q24 24 32 30 Q29 35 24 35 Q19 35 16 30 Z" fill="#EFE9DB" stroke="#1B1A17" stroke-width="1.2"/>
    <ellipse cx="24" cy="29.2" rx="2.6" ry="1.9" fill="#1B1A17"/>
    <path d="M21 32 Q24 33.8 27 32" fill="none" stroke="#1B1A17" stroke-width="1.4" stroke-linecap="round"/>
    ${hat}${tie}${shoe}
  </svg>`;
}

function createEyeMeterSvg(): string {
  return `<svg class="doh-eye-svg" viewBox="0 0 112 52" aria-hidden="true">
    <defs>
      <clipPath id="doh-eye-clip">
        <path d="M8 26 C22 5, 90 5, 104 26 C90 47, 22 47, 8 26 Z"/>
      </clipPath>
    </defs>
    <!-- Eyebrow -->
    <path class="doh-eye-brow" d="M20 8 Q56 1 92 8" fill="none" stroke="#1B1A17" stroke-width="3.2" stroke-linecap="round"/>
    <!-- Sclera -->
    <path d="M8 26 C22 5, 90 5, 104 26 C90 47, 22 47, 8 26 Z" fill="#F7F3E8" stroke="#1B1A17" stroke-width="2.6"/>
    <!-- Clipped interior -->
    <g clip-path="url(#doh-eye-clip)">
      <!-- Bloodshot veins past 80% -->
      <g class="doh-eye-veins" stroke="#C45034" stroke-width="1.3" fill="none" stroke-linecap="round">
        <path d="M10 25 L24 23 L31 20"/>
        <path d="M14 31 L27 29 L33 31"/>
        <path d="M102 25 L88 22 L80 20"/>
        <path d="M98 31 L85 28 L78 32"/>
        <path d="M24 23 L29 27"/>
        <path d="M88 22 L83 27"/>
      </g>
      <!-- Iris & Pupil -->
      <g class="doh-eye-pupil-group">
        <circle class="doh-eye-iris" cx="56" cy="26" r="12" fill="#2F5D50" stroke="#1B1A17" stroke-width="1.8"/>
        <circle class="doh-eye-pupil" cx="56" cy="26" r="5.5" fill="#1B1A17"/>
        <circle cx="60" cy="22" r="2.6" fill="#F7F3E8"/>
      </g>
      <!-- Top & bottom eyelids that open wider as suspicion climbs -->
      <rect class="doh-eyelid-top" x="4" y="0" width="104" height="27" fill="#E2D8C3" stroke="#1B1A17" stroke-width="2"/>
      <rect class="doh-eyelid-bottom" x="4" y="25" width="104" height="27" fill="#E2D8C3" stroke="#1B1A17" stroke-width="2"/>
    </g>
    <!-- Crisp outer eye rim -->
    <path d="M8 26 C22 5, 90 5, 104 26 C90 47, 22 47, 8 26 Z" fill="none" stroke="#1B1A17" stroke-width="2.6"/>
  </svg>`;
}

function getMuteSvg(muted: boolean): string {
  if (muted) {
    return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
      <line x1="22" y1="9" x2="16" y2="15"/>
      <line x1="16" y1="9" x2="22" y2="15"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
  </svg>`;
}

function getSuspicionStatusLabel(pct: number): string {
  if (pct >= 85) return 'CALLING SECURITY';
  if (pct >= 70) return 'EXISTENTIAL DREAD';
  if (pct >= 45) return 'HIGHLY SUSPICIOUS';
  if (pct >= 20) return 'MILD SQUINT';
  return 'NORMAL HUMAN';
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export class GameHud {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly titleScreen: HTMLElement;
  private readonly titleMuteBtn: HTMLButtonElement;
  private readonly hudLayer: HTMLElement;
  private readonly scorecardScreen: HTMLElement;

  // Task card refs
  private readonly taskScenarioTitle: HTMLElement;
  private readonly taskVenue: HTMLElement;
  private readonly taskCount: HTMLElement;
  private readonly taskList: HTMLUListElement;

  // Suspicion eye meter refs
  private readonly suspicionCard: HTMLElement;
  private readonly suspicionPct: HTMLElement;
  private readonly suspicionStatus: HTMLElement;
  private readonly suspicionSegments: HTMLElement[] = [];
  private readonly buttonDots: HTMLElement[] = [];
  private readonly eyelidTop: SVGRectElement;
  private readonly eyelidBottom: SVGRectElement;
  private readonly eyePupilGroup: SVGGElement;
  private readonly eyePupil: SVGCircleElement;
  private readonly eyeVeins: SVGGElement;
  private readonly eyeBrow: SVGPathElement;

  // Utility bar refs
  private readonly muteBtn: HTMLButtonElement;
  private readonly restartBtn: HTMLButtonElement;
  private readonly menuBtn: HTMLButtonElement;

  // Raccoon trio refs
  private readonly raccoonCards: Record<RaccoonId, HTMLElement>;
  private readonly raccoonBadges: Record<RaccoonId, HTMLElement>;

  // Feral alert refs
  private readonly feralAlert: HTMLElement;
  private readonly feralRaccoonTag: HTMLElement;
  private readonly feralTitle: HTMLElement;
  private readonly feralShushCount: HTMLElement;
  private readonly feralTimerFill: HTMLElement;
  private readonly feralRhythmWrap: HTMLElement;
  private readonly feralSweetSpot: HTMLElement;
  private readonly feralNeedle: HTMLElement;

  // Dialogue refs
  private readonly dialogueCard: HTMLElement;
  private readonly dialogueSpeaker: HTMLElement;
  private readonly dialogueQuestion: HTMLElement;
  private readonly dialogueTimerFill: HTMLElement;
  private readonly dialogueButtons: [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  private readonly dialogueBtnTexts: [HTMLElement, HTMLElement, HTMLElement];

  // Exploding banner
  private readonly explodingBanner: HTMLElement;

  // Touch controls
  private readonly touchLeftBtn: HTMLButtonElement;
  private readonly touchRightBtn: HTMLButtonElement;
  private readonly touchShushBtn: HTMLButtonElement;
  private activeTouchDir: 'left' | 'right' | 'none' = 'none';
  private activeMovePointerId: number | null = null;

  // Scorecard refs
  private readonly scorecardImg: HTMLImageElement;
  private readonly scorecardPlaceholder: HTMLElement;
  private readonly scorecardDownloadBtn: HTMLButtonElement;
  private readonly scorecardCopyBtn: HTMLButtonElement;
  private readonly scorecardRetryBtn: HTMLButtonElement;
  private readonly scorecardNextBtn: HTMLButtonElement;
  private readonly scorecardAllBtn: HTMLButtonElement;
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;
  private currentShareText = '';

  // Diff caches to prevent unnecessary DOM churn at 60 FPS
  private lastPhase: GamePhase | null = null;
  private lastMuted: boolean | null = null;
  private lastSuspicionInt = -1;
  private lastSuspicionFlash = false;
  private lastButtonsIntact = -1;
  private lastTaskKey = '';
  private lastTaskHeaderKey = '';
  private lastMoodKey = '';
  private lastFeralId: number | null = null;
  private lastFeralShushes = -1;
  private lastFeralProgressBucket = -1;
  private lastDialogueId: string | null = null;
  private lastDialogueTimerBucket = -1;
  private lastDialogueTiltBucket = 0;

  private readonly cleanupFns: Array<() => void> = [];

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.classList.add('doh-root');
    this.root.innerHTML = this.buildMarkup();

    this.titleScreen = this.mustQuery('.doh-title-screen');
    this.titleMuteBtn = this.mustQuery('.doh-title-mute-btn');
    this.hudLayer = this.mustQuery('.doh-hud-layer');
    this.scorecardScreen = this.mustQuery('.doh-scorecard-screen');

    this.taskScenarioTitle = this.mustQuery('.doh-tasks-title');
    this.taskVenue = this.mustQuery('.doh-tasks-venue');
    this.taskCount = this.mustQuery('.doh-tasks-count');
    this.taskList = this.mustQuery('.doh-tasks-list');

    this.suspicionCard = this.mustQuery('.doh-suspicion-card');
    this.suspicionPct = this.mustQuery('.doh-suspicion-pct');
    this.suspicionStatus = this.mustQuery('.doh-suspicion-status');
    this.eyelidTop = this.mustQuery('.doh-eyelid-top');
    this.eyelidBottom = this.mustQuery('.doh-eyelid-bottom');
    this.eyePupilGroup = this.mustQuery('.doh-eye-pupil-group');
    this.eyePupil = this.mustQuery('.doh-eye-pupil');
    this.eyeVeins = this.mustQuery('.doh-eye-veins');
    this.eyeBrow = this.mustQuery('.doh-eye-brow');

    this.suspicionCard.querySelectorAll<HTMLElement>('.doh-susp-seg').forEach((el) => {
      this.suspicionSegments.push(el);
    });
    this.suspicionCard.querySelectorAll<HTMLElement>('.doh-btn-dot').forEach((el) => {
      this.buttonDots.push(el);
    });

    this.muteBtn = this.mustQuery('.doh-btn-mute');
    this.restartBtn = this.mustQuery('.doh-btn-restart');
    this.menuBtn = this.mustQuery('.doh-btn-menu');

    this.raccoonCards = {
      top: this.mustQuery('[data-raccoon-card="top"]'),
      middle: this.mustQuery('[data-raccoon-card="middle"]'),
      bottom: this.mustQuery('[data-raccoon-card="bottom"]'),
    };
    this.raccoonBadges = {
      top: this.mustQuery('[data-raccoon-badge="top"]'),
      middle: this.mustQuery('[data-raccoon-badge="middle"]'),
      bottom: this.mustQuery('[data-raccoon-badge="bottom"]'),
    };

    this.feralAlert = this.mustQuery('.doh-feral-alert');
    this.feralRaccoonTag = this.mustQuery('.doh-feral-raccoon');
    this.feralTitle = this.mustQuery('.doh-feral-title');
    this.feralShushCount = this.mustQuery('.doh-feral-shush-count');
    this.feralTimerFill = this.mustQuery('.doh-feral-timer-fill');
    this.feralRhythmWrap = this.mustQuery('.doh-feral-rhythm');
    this.feralSweetSpot = this.mustQuery('.doh-feral-sweet-spot');
    this.feralNeedle = this.mustQuery('.doh-feral-needle');

    this.dialogueCard = this.mustQuery('.doh-dialogue-overlay');
    this.dialogueSpeaker = this.mustQuery('.doh-dialogue-speaker');
    this.dialogueQuestion = this.mustQuery('.doh-dialogue-question');
    this.dialogueTimerFill = this.mustQuery('.doh-dialogue-timer-fill');
    this.dialogueButtons = [
      this.mustQuery('[data-dialogue-btn="0"]'),
      this.mustQuery('[data-dialogue-btn="1"]'),
      this.mustQuery('[data-dialogue-btn="2"]'),
    ];
    this.dialogueBtnTexts = [
      this.mustQuery('[data-dialogue-text="0"]'),
      this.mustQuery('[data-dialogue-text="1"]'),
      this.mustQuery('[data-dialogue-text="2"]'),
    ];

    this.explodingBanner = this.mustQuery('.doh-exploding-banner');

    this.touchLeftBtn = this.mustQuery('.doh-touch-left');
    this.touchRightBtn = this.mustQuery('.doh-touch-right');
    this.touchShushBtn = this.mustQuery('.doh-touch-shush');

    this.scorecardImg = this.mustQuery('.doh-scorecard-img');
    this.scorecardPlaceholder = this.mustQuery('.doh-scorecard-placeholder');
    this.scorecardDownloadBtn = this.mustQuery('.doh-sc-download');
    this.scorecardCopyBtn = this.mustQuery('.doh-sc-copy');
    this.scorecardRetryBtn = this.mustQuery('.doh-sc-retry');
    this.scorecardNextBtn = this.mustQuery('.doh-sc-next');
    this.scorecardAllBtn = this.mustQuery('.doh-sc-all');

    this.bindEvents();
  }

  private mustQuery<T extends Element>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing HUD element: ${selector}`);
    }
    return el;
  }

  private buildMarkup(): string {
    const scenarioCards = SCENARIO_ORDER.map((id, idx) => {
      const def = SCENARIOS[id];
      const caseNum = `CASE 0${idx + 1}`;
      return `<article class="doh-dossier-card" data-scenario-card="${id}">
        <div class="doh-dossier-meta">
          <span class="doh-dossier-case">${caseNum}</span>
          <span class="doh-dossier-diff">${escapeHtml(def.difficultyLabel)}</span>
        </div>
        <h2 class="doh-dossier-title">${escapeHtml(def.title)}</h2>
        <p class="doh-dossier-venue">${escapeHtml(def.venue)}</p>
        <p class="doh-dossier-brief">${escapeHtml(def.brief)}</p>
        <button type="button" class="doh-btn doh-btn-primary doh-start-btn" data-start-scenario="${id}">
          Begin Assignment
          <span class="doh-btn-arrow" aria-hidden="true">→</span>
        </button>
      </article>`;
    }).join('');

    const segments = Array.from({ length: SEGMENT_COUNT }, () => `<span class="doh-susp-seg"></span>`).join('');

    const raccoonTrio = RACCOON_META.map(
      ({ id, role, tag }) => `<div class="doh-raccoon-card" data-raccoon-card="${id}" title="${role}">
        <div class="doh-raccoon-portrait">
          ${createRaccoonSvg(id)}
        </div>
        <div class="doh-raccoon-info">
          <span class="doh-raccoon-tag">${tag}</span>
          <span class="doh-raccoon-badge" data-raccoon-badge="${id}">CALM</span>
        </div>
      </div>`,
    ).join('');

    return `
      <!-- TITLE / DOSSIER SCREEN -->
      <section class="doh-title-screen" aria-label="Definitely One Human Scenario Selection">
        <button type="button" class="doh-icon-btn doh-title-mute-btn" aria-label="Toggle audio" title="Toggle audio">
          ${getMuteSvg(false)}
        </button>
        <div class="doh-title-shell">
          <header class="doh-title-header">
            <div class="doh-form-strip">
              <span>FORM H-104 // BUREAU OF NORMAL ADULTHOOD</span>
              <span class="doh-stamp-chip">CLASSIFIED</span>
            </div>
            <h1 class="doh-hero-title">DEFINITELY ONE HUMAN</h1>
            <p class="doh-hero-subtitle">Three Raccoons in a Trench Coat — Normal Adult Simulator</p>
          </header>

          <div class="doh-dossier-grid">
            ${scenarioCards}
          </div>

          <footer class="doh-controls-strip" aria-label="Controls">
            <span class="doh-control-item"><kbd>A</kbd><kbd>D</kbd> Balance &amp; Waddle</span>
            <span class="doh-control-sep" aria-hidden="true">·</span>
            <span class="doh-control-item"><kbd>Mouse + L/R Click</kbd> Ragdoll Arms</span>
            <span class="doh-control-sep" aria-hidden="true">·</span>
            <span class="doh-control-item"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> Small Talk</span>
            <span class="doh-control-sep" aria-hidden="true">·</span>
            <span class="doh-control-item"><kbd>SPACE</kbd> Shush Coat</span>
          </footer>
        </div>
      </section>

      <!-- LIVE IN-GAME HUD -->
      <div class="doh-hud-layer" hidden>
        <!-- Top-Left: Task Checklist Clipboard -->
        <aside class="doh-card doh-tasks-card" aria-label="Assignment checklist">
          <div class="doh-card-eyebrow">
            <span class="doh-tasks-venue"></span>
            <span class="doh-tasks-count">0/0</span>
          </div>
          <h2 class="doh-tasks-title"></h2>
          <ul class="doh-tasks-list"></ul>
        </aside>

        <!-- Top-Center: Suspicion Eye Meter -->
        <div class="doh-card doh-suspicion-card" role="status" aria-live="polite">
          <div class="doh-eye-row">
            ${createEyeMeterSvg()}
            <div class="doh-susp-readout">
              <div class="doh-susp-top-line">
                <span class="doh-susp-label">SUSPICION</span>
                <span class="doh-suspicion-pct">0%</span>
              </div>
              <div class="doh-susp-segments" aria-hidden="true">${segments}</div>
              <div class="doh-susp-bottom-line">
                <span class="doh-suspicion-status">NORMAL HUMAN</span>
                <span class="doh-buttons-meter" title="Coat buttons intact">
                  <span class="doh-buttons-label">BTN</span>
                  <span class="doh-btn-dot is-intact" aria-hidden="true"></span>
                  <span class="doh-btn-dot is-intact" aria-hidden="true"></span>
                  <span class="doh-btn-dot is-intact" aria-hidden="true"></span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Top-Right: Utility Bar -->
        <nav class="doh-utility-bar" aria-label="Game controls">
          <button type="button" class="doh-icon-btn doh-btn-mute" aria-label="Toggle audio" title="Mute / Unmute">
            ${getMuteSvg(false)}
          </button>
          <button type="button" class="doh-icon-btn doh-btn-restart" aria-label="Restart scenario" title="Restart">
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
              <path d="M3 3v5h5"/>
            </svg>
          </button>
          <button type="button" class="doh-util-btn doh-btn-menu" title="All Scenarios">
            Menu
          </button>
        </nav>

        <!-- Exploding Cover Blown Banner -->
        <div class="doh-exploding-banner" hidden>
          <span class="doh-exploding-stamp">COVER BLOWN</span>
          <span class="doh-exploding-sub">Deploying emergency raccoons</span>
        </div>

        <!-- Dialogue Overlay -->
        <section class="doh-card doh-dialogue-overlay" hidden aria-label="Conversation prompt">
          <div class="doh-dialogue-head">
            <span class="doh-dialogue-speaker"></span>
            <span class="doh-dialogue-tag">SMALL TALK</span>
          </div>
          <p class="doh-dialogue-question"></p>
          <div class="doh-timer-track" aria-hidden="true">
            <div class="doh-timer-fill doh-dialogue-timer-fill"></div>
          </div>
          <div class="doh-dialogue-choices">
            <button type="button" class="doh-dialogue-btn" data-dialogue-btn="0">
              <kbd class="doh-choice-key">1</kbd>
              <span class="doh-choice-text" data-dialogue-text="0"></span>
            </button>
            <button type="button" class="doh-dialogue-btn" data-dialogue-btn="1">
              <kbd class="doh-choice-key">2</kbd>
              <span class="doh-choice-text" data-dialogue-text="1"></span>
            </button>
            <button type="button" class="doh-dialogue-btn" data-dialogue-btn="2">
              <kbd class="doh-choice-key">3</kbd>
              <span class="doh-choice-text" data-dialogue-text="2"></span>
            </button>
          </div>
        </section>

        <!-- Bottom-Center: Active Feral Alert + Shush Prompt -->
        <div class="doh-card doh-feral-alert" hidden role="alert">
          <div class="doh-feral-head">
            <span class="doh-feral-raccoon">MID</span>
            <span class="doh-feral-title">FERAL INSTINCT!</span>
            <span class="doh-feral-shush-count">MASH <kbd>SPACE</kbd></span>
          </div>
          <div class="doh-timer-track doh-feral-timer-track" aria-hidden="true">
            <div class="doh-timer-fill doh-feral-timer-fill"></div>
          </div>
          <div class="doh-feral-rhythm" hidden>
            <span class="doh-feral-rhythm-label">HIT <kbd>SPACE</kbd> IN GREEN ZONE</span>
            <div class="doh-feral-rhythm-bar">
              <div class="doh-feral-sweet-spot"></div>
              <div class="doh-feral-needle-wrap">
                <div class="doh-feral-needle"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Bottom-Right: Raccoon Status Trio -->
        <aside class="doh-raccoon-trio" aria-label="Raccoon status">
          ${raccoonTrio}
        </aside>

        <!-- Mobile / Touch Controls -->
        <div class="doh-touch-controls" aria-label="Touch controls">
          <div class="doh-touch-move-group">
            <button type="button" class="doh-touch-btn doh-touch-left" aria-label="Lean left">← Lean</button>
            <button type="button" class="doh-touch-btn doh-touch-right" aria-label="Lean right">Lean →</button>
          </div>
          <button type="button" class="doh-touch-btn doh-touch-shush" aria-label="Shush trench coat">SHUSH!</button>
        </div>
      </div>

      <!-- SCORECARD MODAL -->
      <section class="doh-scorecard-screen" hidden aria-modal="true" role="dialog" aria-label="Official Human Audit Card">
        <div class="doh-scorecard-modal">
          <div class="doh-scorecard-header">
            <span class="doh-form-code">FORM H-999 // AUDIT COMPLETE</span>
            <span class="doh-stamp-chip">FINAL VERDICT</span>
          </div>

          <div class="doh-scorecard-frame">
            <div class="doh-scorecard-placeholder">Compiling incident dossier…</div>
            <img class="doh-scorecard-img" alt="Official Human Audit Card" hidden />
          </div>

          <div class="doh-scorecard-actions">
            <button type="button" class="doh-btn doh-btn-primary doh-sc-download">Download PNG</button>
            <button type="button" class="doh-btn doh-sc-copy">Copy Share Text</button>
            <button type="button" class="doh-btn doh-sc-retry">Try Again</button>
            <button type="button" class="doh-btn doh-btn-sage doh-sc-next">Next Scenario</button>
            <button type="button" class="doh-btn doh-btn-ghost doh-sc-all">All Scenarios</button>
          </div>
        </div>
      </section>
    `;
  }

  private on(
    target: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler, options);
    this.cleanupFns.push(() => target.removeEventListener(type, handler, options));
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-start-scenario]').forEach((btn) => {
      this.on(btn, 'click', () => {
        const id = btn.dataset.startScenario as ScenarioId | undefined;
        if (id) {
          this.callbacks.onStartScenario(id);
        }
      });
    });

    this.on(this.titleMuteBtn, 'click', () => this.callbacks.onToggleMute());
    this.on(this.muteBtn, 'click', () => this.callbacks.onToggleMute());
    this.on(this.restartBtn, 'click', () => this.callbacks.onRestart());
    this.on(this.menuBtn, 'click', () => this.callbacks.onReturnTitle());

    ([0, 1, 2] as const).forEach((idx) => {
      this.on(this.dialogueButtons[idx], 'click', () => {
        this.callbacks.onPickDialogue(idx);
      });
    });

    this.on(this.scorecardDownloadBtn, 'click', () => this.callbacks.onDownloadScorecard());
    this.on(this.scorecardCopyBtn, 'click', () => {
      void this.handleCopyShare();
    });
    this.on(this.scorecardRetryBtn, 'click', () => this.callbacks.onRestart());
    this.on(this.scorecardNextBtn, 'click', () => this.callbacks.onNextScenario());
    this.on(this.scorecardAllBtn, 'click', () => this.callbacks.onReturnTitle());

    // Mobile / Touch pointer controls (multi-touch protected)
    const bindMoveBtn = (btn: HTMLButtonElement, dir: 'left' | 'right'): void => {
      this.on(btn, 'pointerdown', (e) => {
        const pe = e as PointerEvent;
        pe.preventDefault();
        if (this.activeMovePointerId !== null && this.activeMovePointerId !== pe.pointerId) {
          return;
        }
        this.activeMovePointerId = pe.pointerId;
        this.activeTouchDir = dir;
        btn.classList.add('is-pressed');
        try {
          btn.setPointerCapture(pe.pointerId);
        } catch {
          // Ignore environments without pointer capture.
        }
        this.callbacks.onTouchMove(dir);
      });

      const release = (e: Event): void => {
        const pe = e as PointerEvent;
        if (this.activeMovePointerId !== null && pe.pointerId !== this.activeMovePointerId) {
          return;
        }
        btn.classList.remove('is-pressed');
        if (this.activeTouchDir === dir) {
          this.activeMovePointerId = null;
          this.activeTouchDir = 'none';
          this.callbacks.onTouchMove('none');
        }
      };

      this.on(btn, 'pointerup', release);
      this.on(btn, 'pointercancel', release);
      this.on(btn, 'pointerleave', release);
    };

    bindMoveBtn(this.touchLeftBtn, 'left');
    bindMoveBtn(this.touchRightBtn, 'right');

    this.on(this.touchShushBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.touchShushBtn.classList.add('is-pressed');
      this.callbacks.onTouchShush();
    });
    const releaseShush = (): void => {
      this.touchShushBtn.classList.remove('is-pressed');
    };
    this.on(this.touchShushBtn, 'pointerup', releaseShush);
    this.on(this.touchShushBtn, 'pointercancel', releaseShush);
    this.on(this.touchShushBtn, 'pointerleave', releaseShush);
  }

  private async handleCopyShare(): Promise<void> {
    if (this.currentShareText.length === 0 && this.scorecardCopyBtn.disabled) {
      return;
    }
    let ok = false;
    try {
      ok = await this.callbacks.onCopyShareText();
    } catch {
      ok = false;
    }

    if (ok) {
      this.scorecardCopyBtn.textContent = 'Copied!';
      this.scorecardCopyBtn.classList.add('is-copied');
      if (this.copyResetTimer !== null) {
        clearTimeout(this.copyResetTimer);
      }
      this.copyResetTimer = setTimeout(() => {
        this.scorecardCopyBtn.textContent = 'Copy Share Text';
        this.scorecardCopyBtn.classList.remove('is-copied');
        this.copyResetTimer = null;
      }, 1800);
    }
  }

  setScorecardImage(dataUrl: string, shareText: string): void {
    this.currentShareText = shareText;
    if (dataUrl) {
      this.scorecardImg.src = dataUrl;
      this.scorecardImg.hidden = false;
      this.scorecardPlaceholder.hidden = true;
      this.scorecardImg.classList.add('is-loaded');
    } else {
      this.scorecardImg.hidden = true;
      this.scorecardPlaceholder.hidden = false;
      this.scorecardImg.classList.remove('is-loaded');
    }
  }

  sync(state: GameState): void {
    // 1. Mute buttons
    if (this.lastMuted !== state.muted) {
      this.lastMuted = state.muted;
      const svg = getMuteSvg(state.muted);
      this.muteBtn.innerHTML = svg;
      this.titleMuteBtn.innerHTML = svg;
      const label = state.muted ? 'Unmute audio' : 'Mute audio';
      this.muteBtn.setAttribute('aria-label', label);
      this.titleMuteBtn.setAttribute('aria-label', label);
      this.muteBtn.classList.toggle('is-muted', state.muted);
      this.titleMuteBtn.classList.toggle('is-muted', state.muted);
    }

    // 2. Phase visibility
    if (this.lastPhase !== state.phase) {
      this.lastPhase = state.phase;
      const showTitle = state.phase === 'title';
      const showHud = state.phase === 'playing' || state.phase === 'exploding';
      const showScorecard = state.phase === 'scorecard';

      this.titleScreen.hidden = !showTitle;
      this.hudLayer.hidden = !showHud;
      this.scorecardScreen.hidden = !showScorecard;
      this.explodingBanner.hidden = state.phase !== 'exploding';

      if (showScorecard) {
        this.resetTouchMove();
        // Reset copy button label cleanly when a new scorecard opens
        this.scorecardCopyBtn.textContent = 'Copy Share Text';
        this.scorecardCopyBtn.classList.remove('is-copied');
      }
      if (showTitle) {
        this.resetTouchMove();
      }
      if (state.phase === 'playing') {
        this.lastSuspicionInt = -1;
        this.lastSuspicionFlash = false;
        this.lastButtonsIntact = -1;
        this.lastTaskKey = '';
        this.lastTaskHeaderKey = '';
        this.lastMoodKey = '';
        this.lastFeralId = null;
        this.lastFeralShushes = -1;
        this.lastFeralProgressBucket = -1;
        this.lastDialogueId = null;
        this.lastDialogueTimerBucket = -1;
        this.lastDialogueTiltBucket = 0;
        this.feralAlert.hidden = true;
        this.dialogueCard.hidden = true;
      }
    }

    if (state.phase !== 'playing' && state.phase !== 'exploding') {
      return;
    }

    // 3. Suspicion eye meter & coat button integrity
    this.syncSuspicion(state.suspicion, state.suspicionDeltaFlash, state.coat.buttonsIntact);

    // 4. Task checklist card
    this.syncTasks(state.scenarioTitle, state.venue, state.endlessWave, state.tasks, state.activeTaskIndex);

    // 5. Raccoon status trio
    this.syncRaccoons(state.raccoonMoods);

    // 6. Active feral event alert
    this.syncFeralEvent(state.feralEvent);

    // 7. Dialogue overlay
    this.syncDialogue(state);
  }

  private resetTouchMove(): void {
    if (this.activeTouchDir !== 'none') {
      this.activeTouchDir = 'none';
      this.activeMovePointerId = null;
      this.touchLeftBtn.classList.remove('is-pressed');
      this.touchRightBtn.classList.remove('is-pressed');
      this.callbacks.onTouchMove('none');
    }
  }

  private syncSuspicion(suspicion: number, deltaFlash: number, buttonsIntact: number): void {
    const clamped = Math.max(0, Math.min(100, suspicion));
    const pctInt = Math.round(clamped);
    const isFlashing = deltaFlash > 0.08;

    if (this.lastSuspicionFlash !== isFlashing) {
      this.lastSuspicionFlash = isFlashing;
      this.suspicionCard.classList.toggle('is-flashing', isFlashing);
    }

    if (this.lastSuspicionInt !== pctInt) {
      this.lastSuspicionInt = pctInt;
      const ratio = clamped / 100;

      this.suspicionPct.textContent = `${pctInt}%`;
      this.suspicionStatus.textContent = getSuspicionStatusLabel(pctInt);

      // Eyelids open wider from sleepy/squinting (0%) -> wide shock (100%)
      // At 0%: lids cover ~55% of eye; at 100%: lids retract fully out of the clipPath
      const lidOffset = Math.round(ratio * 22);
      this.eyelidTop.style.transform = `translateY(${-lidOffset - 2}px)`;
      this.eyelidBottom.style.transform = `translateY(${lidOffset + 2}px)`;

      // Pupil dilates subtly past 70%
      const pupilScale = pctInt >= 70 ? 1 + ((pctInt - 70) / 30) * 0.42 : 0.94 + ratio * 0.1;
      this.eyePupil.style.transform = `scale(${pupilScale.toFixed(2)})`;

      // Eyebrow moves from flat -> concerned -> shocked
      const browY = pctInt >= 70 ? -2.5 : pctInt >= 40 ? 2 : 0;
      const browCtrl = pctInt >= 70 ? -4 : pctInt >= 40 ? 5 : 2;
      this.eyeBrow.setAttribute('d', `M20 ${8 + browY} Q56 ${browCtrl} 92 ${8 + browY}`);

      // Bloodshot veins fade in past 80%
      const veinAlpha = pctInt >= 80 ? Math.min(1, (pctInt - 78) / 20) : 0;
      this.eyeVeins.style.opacity = veinAlpha.toFixed(2);

      // Severity classes (drives jitter animation past 70%)
      this.suspicionCard.classList.toggle('is-high', pctInt >= 70);
      this.suspicionCard.classList.toggle('is-critical', pctInt >= 85);

      const filled = Math.ceil((clamped / 100) * SEGMENT_COUNT);
      for (let i = 0; i < this.suspicionSegments.length; i += 1) {
        const seg = this.suspicionSegments[i];
        seg.classList.toggle('is-filled', i < filled);
        seg.classList.toggle('is-warn', i < filled && i >= 5 && i < 7);
        seg.classList.toggle('is-danger', i < filled && i >= 7);
      }

      if (pctInt < 70) {
        this.eyePupilGroup.style.transform = '';
      }
    }

    if (this.lastButtonsIntact !== buttonsIntact) {
      this.lastButtonsIntact = buttonsIntact;
      for (let i = 0; i < this.buttonDots.length; i += 1) {
        this.buttonDots[i].classList.toggle('is-intact', i < buttonsIntact);
      }
    }
  }

  private syncTasks(
    scenarioTitle: string,
    venue: string,
    endlessWave: number,
    tasks: GameState['tasks'],
    activeTaskIndex: number,
  ): void {
    const completedCount = tasks.reduce((sum, t) => sum + (t.completed ? 1 : 0), 0);
    const waveSuffix = endlessWave > 1 ? ` · W${endlessWave}` : '';
    const headerKey = `${scenarioTitle}|${venue}|${completedCount}/${tasks.length}|${waveSuffix}`;
    if (this.lastTaskHeaderKey !== headerKey) {
      this.lastTaskHeaderKey = headerKey;
      this.taskScenarioTitle.textContent = scenarioTitle;
      this.taskVenue.textContent = `${venue}${waveSuffix}`;
      this.taskCount.textContent = `${completedCount}/${tasks.length}`;
    }

    const taskKey = tasks
      .map(
        (t, idx) =>
          `${t.id}:${t.completed ? 1 : 0}:${t.failed ? 1 : 0}:${Math.round(t.progress * 20)}:${idx === activeTaskIndex ? 1 : 0}:${t.title}`,
      )
      .join('|');
    if (this.lastTaskKey === taskKey) return;
    this.lastTaskKey = taskKey;

    this.taskList.innerHTML = tasks
      .map((task, idx) => {
        const isActive = idx === activeTaskIndex && !task.completed;
        const pct = Math.max(0, Math.min(1, task.progress));
        const showProgress = !task.completed && pct > 0.01;
        const stateCls = task.completed ? 'is-done' : task.failed ? 'is-failed' : isActive ? 'is-active' : '';
        const box = task.completed ? '✓' : task.failed ? '!' : '';

        return `<li class="doh-task-item ${stateCls}">
          <span class="doh-task-check" aria-hidden="true">${box}</span>
          <div class="doh-task-body">
            <span class="doh-task-title">${escapeHtml(task.title)}</span>
            ${isActive && task.hint ? `<span class="doh-task-hint">${escapeHtml(task.hint)}</span>` : ''}
            ${
              showProgress
                ? `<div class="doh-task-progress-track" aria-hidden="true">
                    <div class="doh-task-progress-fill" style="transform: scaleX(${pct.toFixed(3)})"></div>
                  </div>`
                : ''
            }
          </div>
        </li>`;
      })
      .join('');
  }

  private syncRaccoons(moods: Record<RaccoonId, RaccoonMood>): void {
    const key = `${moods.top}|${moods.middle}|${moods.bottom}`;
    if (this.lastMoodKey === key) return;
    this.lastMoodKey = key;

    for (const { id } of RACCOON_META) {
      const mood = moods[id];
      const card = this.raccoonCards[id];
      const badge = this.raccoonBadges[id];

      badge.textContent = MOOD_LABEL[mood];
      card.dataset.mood = mood;
      card.classList.toggle('is-sweating', mood === 'sweating');
      card.classList.toggle('is-feral', mood.startsWith('feral_'));
      card.classList.toggle('is-panic', mood === 'panicking');
    }
  }

  private syncFeralEvent(event: GameState['feralEvent']): void {
    if (!event) {
      if (this.lastFeralId !== null) {
        this.lastFeralId = null;
        this.feralAlert.hidden = true;
      }
      return;
    }

    const ratio = event.maxTime > 0 ? Math.max(0, Math.min(1, event.timeLeft / event.maxTime)) : 0;
    const progress = 1 - ratio;
    const progressBucket = Math.round(progress * 200);

    if (this.lastFeralId !== event.id) {
      this.lastFeralId = event.id;
      this.feralAlert.hidden = false;
      this.feralAlert.dataset.feralType = event.type;
      this.feralRaccoonTag.textContent = event.targetRaccoon.toUpperCase();
      this.feralTitle.textContent = event.label;

      const isSneeze = event.type === 'sneeze';
      this.feralRhythmWrap.hidden = !isSneeze;
      if (isSneeze) {
        const start = Math.max(0, Math.min(1, event.rhythmWindowStart ?? 0.45));
        const end = Math.max(start + 0.08, Math.min(1, event.rhythmWindowEnd ?? 0.72));
        this.feralSweetSpot.style.left = `${(start * 100).toFixed(1)}%`;
        this.feralSweetSpot.style.width = `${((end - start) * 100).toFixed(1)}%`;
      }
      this.lastFeralShushes = -1;
      this.lastFeralProgressBucket = -1;
    }

    if (this.lastFeralShushes !== event.shushesDone) {
      this.lastFeralShushes = event.shushesDone;
      if (event.type === 'sneeze') {
        this.feralShushCount.innerHTML = `<kbd>SPACE</kbd> ${event.shushesDone}/${event.shushesNeeded}`;
      } else {
        this.feralShushCount.innerHTML = `MASH <kbd>SPACE</kbd> ${event.shushesDone}/${event.shushesNeeded}`;
      }
    }

    if (this.lastFeralProgressBucket !== progressBucket) {
      this.lastFeralProgressBucket = progressBucket;
      this.feralTimerFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      if (event.type === 'sneeze') {
        this.feralNeedle.style.transform = `translateX(${(progress * 100).toFixed(2)}%)`;
        const start = event.rhythmWindowStart ?? 0.45;
        const end = event.rhythmWindowEnd ?? 0.72;
        this.feralRhythmWrap.classList.toggle('in-sweet-spot', progress >= start && progress <= end);
      }
    }
  }

  private syncDialogue(state: GameState): void {
    const prompt = state.dialogue;
    if (!prompt) {
      if (this.lastDialogueId !== null) {
        this.lastDialogueId = null;
        this.dialogueCard.hidden = true;
        this.dialogueCard.classList.remove('is-shaking');
        this.dialogueCard.style.transform = '';
      }
      return;
    }

    if (this.lastDialogueId !== prompt.id) {
      this.lastDialogueId = prompt.id;
      this.dialogueCard.hidden = false;
      this.dialogueSpeaker.textContent = `${state.npc.name} · ${state.npc.role}`;
      this.dialogueQuestion.textContent = `“${prompt.question}”`;
      for (let i = 0; i < 3; i += 1) {
        this.dialogueBtnTexts[i].textContent = prompt.choices[i].text;
      }
      this.lastDialogueTimerBucket = -1;
    }

    const ratio = prompt.maxTime > 0 ? Math.max(0, Math.min(1, prompt.timeLeft / prompt.maxTime)) : 0;
    const bucket = Math.round(ratio * 150);
    if (this.lastDialogueTimerBucket !== bucket) {
      this.lastDialogueTimerBucket = bucket;
      this.dialogueTimerFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      this.dialogueTimerFill.classList.toggle('is-urgent', ratio < 0.3);
    }

    // Subtle comedic tilt/shake when balance tilt exceeds 20 degrees
    const tiltDeg = state.coat.tiltDeg;
    const isUnstable = Math.abs(tiltDeg) > 20;
    const tiltBucket = isUnstable ? Math.round(tiltDeg * 0.5) : 0;
    if (this.lastDialogueTiltBucket !== tiltBucket) {
      this.lastDialogueTiltBucket = tiltBucket;
      this.dialogueCard.classList.toggle('is-shaking', isUnstable);
      if (isUnstable) {
        const clampedTilt = Math.max(-9, Math.min(9, tiltDeg * 0.14));
        this.dialogueCard.style.transform = `rotate(${clampedTilt.toFixed(2)}deg)`;
      } else {
        this.dialogueCard.style.transform = '';
      }
    }
  }

  destroy(): void {
    if (this.copyResetTimer !== null) {
      clearTimeout(this.copyResetTimer);
      this.copyResetTimer = null;
    }
    this.resetTouchMove();
    for (const cleanup of this.cleanupFns) {
      cleanup();
    }
    this.cleanupFns.length = 0;
    this.root.innerHTML = '';
  }
}
