import './styles.css';
import { ComedyAudio } from './audio/comedyAudio.ts';
import {
  buildShareText,
  ChaosCaptureManager,
  clampSuspicion,
  computeHumanityScore,
} from './gameplay/chaosCapture.ts';
import {
  createDialoguePrompt,
  evaluateDialogueChoice,
  evaluateDialogueTimeout,
} from './gameplay/dialogue.ts';
import { FeralInstinctController } from './gameplay/instincts.ts';
import {
  getWorldBounds,
  SCENARIO_ORDER,
  SCENARIOS,
  ScenarioManager,
} from './gameplay/scenarios.ts';
import {
  initRapier,
  PhysicsWorld,
  type FeralPhysicsForce,
} from './physics/world.ts';
import { GameRenderer } from './render/renderer.ts';
import {
  downloadScorecardPng,
  renderScorecardDataUrl,
} from './render/scorecard.ts';
import { GameHud } from './ui/hud.ts';
import {
  clamp,
  dist,
  type GameState,
  type InputState,
  type NpcExpression,
  type NpcState,
  type ScenarioId,
  type SignatureStroke,
  type SpeechTone,
  type TelemetryLog,
  type Vec2,
} from './types.ts';

const FIXED_DT = 1 / 60;
const EXPLOSION_DURATION_SEC = 2.6;

function createEmptyTelemetry(scenarioId: ScenarioId): TelemetryLog {
  const def = SCENARIOS[scenarioId];
  return {
    scenarioId,
    scenarioTitle: `${def.title} (${def.venue})`,
    won: false,
    finalSuspicion: 0,
    humanityScore: 100,
    durationSec: 0,
    tasksCompleted: 0,
    totalTasks: def.tasks.length,
    incidents: [],
    mugsShattered: 0,
    chairsTipped: 0,
    buttonsPopped: 0,
    fedoraDrops: 0,
    feralShushes: 0,
    feralFails: 0,
    spillsOnNpc: 0,
    awkwardAnswers: 0,
    feralAnswers: 0,
    catches: 0,
    peakAngularVelocity: 0,
    peakChaosReason: 'Maintained suspiciously adequate posture.',
  };
}

function createInitialNpc(scenarioId: ScenarioId): NpcState {
  const def = SCENARIOS[scenarioId];
  const bounds = getWorldBounds(scenarioId);
  return {
    name: def.npcName,
    role: def.npcRole,
    x: scenarioId === 'grocery' ? 920 : 885,
    y: bounds.deskY - 58,
    expression: 'polite',
    speechText: '',
    speechTimer: 0,
    speechTone: 'neutral',
    wetness: 0,
    jacketColor: def.npcColors.jacket,
    hairColor: def.npcColors.hair,
    skinTone: def.npcColors.skin,
  };
}

function expressionForSuspicion(suspicion: number, exploded: boolean): NpcExpression {
  if (exploded || suspicion >= 92) return 'security';
  if (suspicion >= 72) return 'dread';
  if (suspicion >= 48) return 'concerned';
  if (suspicion >= 22) return 'squint';
  return 'polite';
}

class DefinitelyOneHumanApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: GameRenderer;
  private readonly audio: ComedyAudio;
  private readonly hud: GameHud;

  private physics: PhysicsWorld | null = null;
  private scenarioManager = new ScenarioManager('interview');
  private instinctController = new FeralInstinctController('interview');
  private chaosCapture = new ChaosCaptureManager();
  private usedDialogueIds = new Set<string>();

  private state: GameState;
  private input: InputState = {
    moveLeft: false,
    moveRight: false,
    mouseWorld: { x: 600, y: 400 },
    grabRight: false,
    grabLeft: false,
    shushJustPressed: false,
    dialoguePick: null,
  };

  private keyLeft = false;
  private keyRight = false;
  private touchDir: 'left' | 'right' | 'none' = 'none';

  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private nextToastId = 1;
  private lastScorecardDataUrl = '';
  private lastShareText = '';
  private rapierReady = false;
  private pendingStartScenario: ScenarioId | null = null;

  // Cooldowns to prevent spam remarks/audio on continuous physics
  private spillRemarkCooldown = 0;
  private spillCountBuffer = 0;
  private pourSfxCooldown = 0;
  private chairSqueakCooldown = 0;
  private chairTippedLogged = false;
  private pawsSfxCooldown = 0;
  private activeStroke: SignatureStroke | null = null;
  private lastPenPos: Vec2 | null = null;
  private prevGrabbedRight: string | null = null;
  private prevGrabbedLeft: string | null = null;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;
    this.renderer = new GameRenderer(canvas);
    this.audio = new ComedyAudio();

    this.state = this.createPlaceholderState('interview', 'title');

    this.hud = new GameHud(hudRoot, {
      onStartScenario: (id) => {
        this.audio.unlock();
        void this.startScenario(id);
      },
      onReturnTitle: () => {
        this.returnToTitle();
      },
      onRestart: () => {
        this.audio.unlock();
        void this.startScenario(this.state.scenarioId);
      },
      onNextScenario: () => {
        this.audio.unlock();
        const idx = SCENARIO_ORDER.indexOf(this.state.scenarioId);
        const nextId = SCENARIO_ORDER[(idx + 1) % SCENARIO_ORDER.length];
        void this.startScenario(nextId);
      },
      onToggleMute: () => {
        this.audio.unlock();
        const nextMuted = !this.audio.isMuted();
        this.audio.setMuted(nextMuted);
        this.state.muted = nextMuted;
        this.hud.sync(this.state);
      },
      onPickDialogue: (index) => {
        this.audio.unlock();
        this.handleDialoguePick(index);
      },
      onDownloadScorecard: () => {
        if (this.lastScorecardDataUrl) {
          downloadScorecardPng(this.lastScorecardDataUrl, this.state.scenarioId);
        }
      },
      onCopyShareText: async () => {
        if (!this.lastShareText) return false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(this.lastShareText);
            return true;
          }
        } catch {
          // Fallback below
        }
        try {
          const area = document.createElement('textarea');
          area.value = this.lastShareText;
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          const ok = document.execCommand('copy');
          document.body.removeChild(area);
          return ok;
        } catch {
          return false;
        }
      },
      onTouchMove: (dir) => {
        this.audio.unlock();
        this.touchDir = dir;
      },
      onTouchShush: () => {
        this.audio.unlock();
        this.input.shushJustPressed = true;
      },
    });

    this.bindEvents();
    this.renderer.resize();
    this.hud.sync(this.state);

    // Initialize Rapier2D WASM immediately on load and spin up an animated title backdrop
    void this.bootPhysics();

    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private async bootPhysics(): Promise<void> {
    await initRapier();
    this.rapierReady = true;

    if (this.pendingStartScenario) {
      const target = this.pendingStartScenario;
      this.pendingStartScenario = null;
      await this.startScenario(target);
    } else {
      // Spawn live background physics scene for the title screen
      this.rebuildPhysics('interview');
    }
  }

  private createPlaceholderState(
    scenarioId: ScenarioId,
    phase: GameState['phase'],
  ): GameState {
    const def = SCENARIOS[scenarioId];
    const bounds = getWorldBounds(scenarioId);
    const basePose = { x: 355, y: bounds.floorY - 60, angle: 0, vx: 0, vy: 0, angvel: 0 };
    return {
      phase,
      scenarioId,
      scenarioTitle: def.title,
      venue: def.venue,
      elapsedSec: 0,
      suspicion: 0,
      suspicionDeltaFlash: 0,
      worldBounds: bounds,
      coat: {
        bottom: { ...basePose, y: bounds.floorY - 46 },
        middle: { ...basePose, y: bounds.floorY - 122 },
        top: { ...basePose, y: bounds.floorY - 188 },
        leftShoulder: { x: 327, y: bounds.floorY - 144 },
        leftElbow: { x: 310, y: bounds.floorY - 102 },
        leftHand: { ...basePose, x: 315, y: bounds.floorY - 62 },
        rightShoulder: { x: 383, y: bounds.floorY - 144 },
        rightElbow: { x: 425, y: bounds.floorY - 110 },
        rightHand: { ...basePose, x: 455, y: bounds.floorY - 80 },
        fedora: { ...basePose, y: bounds.floorY - 222, detached: false, worn: true },
        buttonsIntact: 3,
        tailOut: false,
        tiltDeg: 0,
        shushTimer: 0,
        eyesPeekTimer: 0,
        bulgeOffset: { x: 0, y: 0 },
        coatExploded: false,
        scatteredRaccoons: [],
        isSeated: false,
        waddlePhase: 0,
        leftGrabId: null,
        rightGrabId: null,
      },
      props: [],
      droplets: [],
      particles: [],
      toasts: [],
      npc: createInitialNpc(scenarioId),
      tasks: def.tasks.map((t) => ({ ...t, completed: false, progress: 0 })),
      activeTaskIndex: 0,
      feralEvent: null,
      raccoonMoods: { bottom: 'calm', middle: 'calm', top: 'calm' },
      dialogue: null,
      signatureStrokes: [],
      telemetry: createEmptyTelemetry(scenarioId),
      chaosSnapshot: {
        dataUrl: null,
        score: 0,
        timestamp: 0,
        caption: 'Awaiting peak chaos...',
      },
      explosionTimer: 0,
      cameraShake: 0,
      muted: this.audio.isMuted(),
      endlessWave: 1,
    };
  }

  private rebuildPhysics(scenarioId: ScenarioId): void {
    if (this.physics) {
      this.physics.destroy();
      this.physics = null;
    }
    const bounds = getWorldBounds(scenarioId);
    this.physics = new PhysicsWorld(scenarioId, bounds);
    this.state.worldBounds = bounds;
    this.state.coat = this.physics.getCoatState();
    this.state.props = this.physics.getPropsState();
    this.state.droplets = [];
    this.state.particles = [];
  }

  private async startScenario(scenarioId: ScenarioId): Promise<void> {
    if (!this.rapierReady) {
      this.pendingStartScenario = scenarioId;
      return;
    }

    this.scenarioManager = new ScenarioManager(scenarioId);
    this.instinctController = new FeralInstinctController(scenarioId);
    this.chaosCapture.reset();
    this.usedDialogueIds.clear();

    this.spillRemarkCooldown = 0;
    this.spillCountBuffer = 0;
    this.pourSfxCooldown = 0;
    this.chairSqueakCooldown = 0;
    this.chairTippedLogged = false;
    this.pawsSfxCooldown = 0;
    this.activeStroke = null;
    this.lastPenPos = null;
    this.prevGrabbedRight = null;
    this.prevGrabbedLeft = null;
    this.lastScorecardDataUrl = '';
    this.lastShareText = '';

    this.state = this.createPlaceholderState(scenarioId, 'playing');
    this.rebuildPhysics(scenarioId);
    this.state.tasks = this.scenarioManager.getTasks();
    this.state.activeTaskIndex = this.scenarioManager.getActiveTaskIndex();

    const greeting =
      scenarioId === 'interview'
        ? 'Welcome, Hugh. Care to start with a firm human handshake?'
        : scenarioId === 'grocery'
          ? 'Afternoon. Just normal groceries on the belt, please.'
          : scenarioId === 'date'
            ? 'Lovely evening, Hugh! Would you pull out my chair?'
            : 'Humanity Audit initiated. Perform normal adult behaviors.';

    this.setNpcSpeech(greeting, 'neutral', 4.6);
    this.audio.startMusic();
    this.audio.updateMusicState(0, true);
    this.audio.playNpcGibberish('neutral');
    this.hud.sync(this.state);
  }

  private returnToTitle(): void {
    this.audio.stopMusic();
    this.audio.updateMusicState(0, false);
    this.state.phase = 'title';
    this.state.dialogue = null;
    this.state.feralEvent = null;
    this.hud.sync(this.state);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.renderer.resize());

    window.addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
        return;
      }

      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.keyLeft = true;
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.keyRight = true;
      } else if (e.code === 'Space') {
        if (this.state.phase === 'playing') {
          e.preventDefault();
          this.audio.unlock();
          this.input.shushJustPressed = true;
        }
      } else if (e.code === 'Digit1' && this.state.phase === 'playing' && this.state.dialogue) {
        this.audio.unlock();
        this.handleDialoguePick(0);
      } else if (e.code === 'Digit2' && this.state.phase === 'playing' && this.state.dialogue) {
        this.audio.unlock();
        this.handleDialoguePick(1);
      } else if (e.code === 'Digit3' && this.state.phase === 'playing' && this.state.dialogue) {
        this.audio.unlock();
        this.handleDialoguePick(2);
      } else if (e.code === 'KeyM') {
        this.audio.unlock();
        const nextMuted = !this.audio.isMuted();
        this.audio.setMuted(nextMuted);
        this.state.muted = nextMuted;
      } else if (e.code === 'KeyR' && this.state.phase === 'playing') {
        this.audio.unlock();
        void this.startScenario(this.state.scenarioId);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.keyLeft = false;
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.keyRight = false;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointermove', (e) => {
      this.input.mouseWorld = this.renderer.screenToWorld(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      this.input.mouseWorld = this.renderer.screenToWorld(e.clientX, e.clientY);
      if (e.button === 2) {
        this.input.grabLeft = true;
      } else {
        this.input.grabRight = true;
      }
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
    });

    const releasePointer = (e: PointerEvent) => {
      if (e.button === 2) {
        this.input.grabLeft = false;
      } else {
        this.input.grabRight = false;
      }
      this.activeStroke = null;
      this.lastPenPos = null;
    };

    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', () => {
      this.input.grabLeft = false;
      this.input.grabRight = false;
      this.activeStroke = null;
      this.lastPenPos = null;
    });
  }

  private addToast(text: string, x: number, y: number, color: string): void {
    this.state.toasts.push({
      id: this.nextToastId++,
      text,
      x: clamp(x, 120, this.state.worldBounds.width - 120),
      y: clamp(y, 110, this.state.worldBounds.floorY - 40),
      color,
      age: 0,
      maxAge: 1.45,
    });
    if (this.state.toasts.length > 8) {
      this.state.toasts.shift();
    }
  }

  private addSuspicion(delta: number, reason?: string): void {
    if (delta === 0) return;
    const prev = this.state.suspicion;
    this.state.suspicion = clampSuspicion(prev + delta);
    if (delta > 0) {
      this.state.suspicionDeltaFlash = Math.min(1, this.state.suspicionDeltaFlash + 0.75);
      if (delta >= 12) {
        this.state.cameraShake = Math.max(this.state.cameraShake, Math.min(14, delta * 0.45));
      }
    }
    if (reason && delta >= 10) {
      this.recordIncident(reason);
    }
  }

  private recordIncident(note: string): void {
    const trimmed = note.trim();
    if (!trimmed) return;
    if (!this.state.telemetry.incidents.includes(trimmed)) {
      this.state.telemetry.incidents.push(trimmed);
    }
  }

  private setNpcSpeech(text: string, tone: SpeechTone, duration = 3.6): void {
    this.state.npc.speechText = text;
    this.state.npc.speechTone = tone;
    this.state.npc.speechTimer = duration;
  }

  private handleDialoguePick(index: 0 | 1 | 2): void {
    const prompt = this.state.dialogue;
    if (!prompt || this.state.phase !== 'playing') return;

    const result = evaluateDialogueChoice(prompt, index);
    this.state.dialogue = null;

    this.addSuspicion(result.suspicionDelta, result.telemetryNote);
    this.setNpcSpeech(result.npcReply, result.tone, 4.0);
    this.audio.playHughSpeech(result.isFeral);
    setTimeout(() => {
      if (this.state.phase === 'playing') {
        this.audio.playNpcGibberish(result.tone);
      }
    }, 240);

    if (result.isFeral) {
      this.state.telemetry.feralAnswers += 1;
      this.addToast(`FERAL SLIP! +${result.suspicionDelta}%`, this.state.coat.top.x, this.state.coat.top.y - 60, '#C45034');
    } else if (result.isAwkward) {
      this.state.telemetry.awkwardAnswers += 1;
      this.addToast(`AWKWARD! +${result.suspicionDelta}%`, this.state.coat.top.x, this.state.coat.top.y - 60, '#B86F00');
    } else {
      const sign = result.suspicionDelta < 0 ? `${result.suspicionDelta}%` : 'SMOOTH!';
      this.addToast(`NORMAL HUMAN! ${sign}`, this.state.coat.top.x, this.state.coat.top.y - 60, '#2F5D50');
    }

    const prog = this.scenarioManager.notifyDialogueAnswered(prompt.id);
    if (prog.taskCompleted) {
      this.audio.playSfx('task_done');
      this.addToast(`✓ ${prog.taskCompleted.title}`, this.state.coat.top.x + 20, this.state.coat.top.y - 95, '#2F5D50');
    }

    if (prog.allCompleted && this.state.suspicion < 100) {
      this.finishRun(true);
    }
  }

  private triggerCoatExplosionFinale(): void {
    if (this.state.phase !== 'playing') return;
    this.state.phase = 'exploding';
    this.state.dialogue = null;
    this.state.feralEvent = null;
    this.state.explosionTimer = EXPLOSION_DURATION_SEC;
    this.state.cameraShake = 18;
    this.state.npc.expression = 'security';
    this.setNpcSpeech('SECURITY!! THAT MAN IS THREE RACCOONS!!', 'alarmed', 4.0);

    if (this.physics) {
      this.physics.triggerExplosion();
      this.state.coat = this.physics.getCoatState();
      this.state.particles = this.physics.getParticles();
    }

    this.audio.playSfx('explosion');
    this.audio.playSfx('chitter');
    this.audio.updateMusicState(100, false);
    this.recordIncident('Trench coat burst open at 100% suspicion; three raccoons fled.');
    this.state.telemetry.peakChaosReason = 'Trench coat exploded; three raccoons scattered across the room.';

    // Render frame once and capture the glorious coat explosion!
    this.renderer.render(this.state);
    this.state.chaosSnapshot = this.chaosCapture.forceCapture(this.canvas, {
      angularVelocity: 12,
      tiltDeg: 75,
      brokenCount: this.state.telemetry.mugsShattered,
      fedoraDropped: true,
      coatExploded: true,
      caption: 'Exhibit A: Trench coat structural failure at 100% suspicion',
    });
  }

  private finishRun(won: boolean): void {
    if (this.state.phase === 'scorecard') return;

    this.state.phase = 'scorecard';
    this.state.dialogue = null;
    this.state.feralEvent = null;
    this.audio.stopMusic();
    this.audio.updateMusicState(this.state.suspicion, false);

    if (won) {
      this.audio.playSfx('task_done');
    }

    // Ensure we always have a snapshot even on a spotless run
    if (!this.state.chaosSnapshot.dataUrl) {
      this.renderer.render(this.state);
      this.state.chaosSnapshot = this.chaosCapture.forceCapture(this.canvas, {
        angularVelocity: this.state.telemetry.peakAngularVelocity,
        tiltDeg: this.state.coat.tiltDeg,
        brokenCount: this.state.telemetry.mugsShattered,
        fedoraDropped: this.state.coat.fedora.detached,
        coatExploded: this.state.coat.coatExploded,
        caption: won
          ? `Exhibit A: Hugh Mann passing ${this.state.scenarioTitle} with suspicious poise`
          : 'Exhibit A: Final surveillance frame before raccoon evacuation',
      });
    }

    const tasks = this.scenarioManager.getTasks();
    const completedCount = tasks.filter((t) => t.completed).length;

    this.state.telemetry.won = won;
    this.state.telemetry.finalSuspicion = Math.round(this.state.suspicion);
    this.state.telemetry.durationSec = this.state.elapsedSec;
    this.state.telemetry.tasksCompleted =
      this.state.scenarioId === 'endless'
        ? (this.state.endlessWave - 1) * 3 + completedCount
        : completedCount;
    this.state.telemetry.totalTasks =
      this.state.scenarioId === 'endless'
        ? Math.max(3, this.state.telemetry.tasksCompleted + (won ? 0 : 1))
        : tasks.length;
    this.state.telemetry.humanityScore = computeHumanityScore(this.state.telemetry);

    this.lastShareText = buildShareText(this.state.telemetry);
    this.hud.sync(this.state);

    void renderScorecardDataUrl(this.state.telemetry, this.state.chaosSnapshot).then(
      (dataUrl) => {
        this.lastScorecardDataUrl = dataUrl;
        this.hud.setScorecardImage(dataUrl, this.lastShareText);
      },
    );
  }

  private stepSimulation(dt: number): void {
    this.state.cameraShake = Math.max(0, this.state.cameraShake - dt * 28);
    this.state.suspicionDeltaFlash = Math.max(0, this.state.suspicionDeltaFlash - dt * 2.4);

    // Update floating toasts
    for (const toast of this.state.toasts) {
      toast.age += dt;
      toast.y -= 26 * dt;
    }
    this.state.toasts = this.state.toasts.filter((t) => t.age < t.maxAge);

    if (this.state.npc.speechTimer > 0) {
      this.state.npc.speechTimer = Math.max(0, this.state.npc.speechTimer - dt);
    }

    // Idle title backdrop physics
    if (this.state.phase === 'title') {
      if (this.physics) {
        const idleInput: InputState = {
          moveLeft: false,
          moveRight: false,
          mouseWorld: {
            x: 520 + Math.sin(performance.now() * 0.0014) * 55,
            y: 390 + Math.cos(performance.now() * 0.0019) * 28,
          },
          grabRight: false,
          grabLeft: false,
          shushJustPressed: false,
          dialoguePick: null,
        };
        const res = this.physics.step(dt, idleInput, null, { x: this.state.npc.x, y: this.state.npc.y });
        this.state.coat = res.coat;
        this.state.props = res.props;
        this.state.droplets = res.droplets;
        this.state.particles = res.particles;
      }
      return;
    }

    // Explosion finale countdown
    if (this.state.phase === 'exploding') {
      if (this.physics) {
        const inertInput: InputState = {
          moveLeft: false,
          moveRight: false,
          mouseWorld: this.input.mouseWorld,
          grabRight: false,
          grabLeft: false,
          shushJustPressed: false,
          dialoguePick: null,
        };
        const res = this.physics.step(dt, inertInput, null, { x: this.state.npc.x, y: this.state.npc.y });
        this.state.coat = res.coat;
        this.state.props = res.props;
        this.state.droplets = res.droplets;
        this.state.particles = res.particles;
      }

      this.state.explosionTimer -= dt;
      if (this.state.explosionTimer <= 0) {
        this.finishRun(false);
      }
      return;
    }

    if (this.state.phase !== 'playing' || !this.physics) {
      return;
    }

    this.state.elapsedSec += dt;
    this.spillRemarkCooldown = Math.max(0, this.spillRemarkCooldown - dt);
    this.pourSfxCooldown = Math.max(0, this.pourSfxCooldown - dt);
    this.chairSqueakCooldown = Math.max(0, this.chairSqueakCooldown - dt);
    this.pawsSfxCooldown = Math.max(0, this.pawsSfxCooldown - dt);

    // Combine keyboard + touch movement
    this.input.moveLeft = this.keyLeft || this.touchDir === 'left';
    this.input.moveRight = this.keyRight || this.touchDir === 'right';

    // Handle SPACE shush press
    if (this.input.shushJustPressed) {
      this.input.shushJustPressed = false;
      this.physics.triggerShush();
      this.audio.playSfx('shush');

      const shushRes = this.instinctController.handleShush(this.state.coat);
      if (shushRes.eyesPeek) {
        this.physics.peekEyes(0.7);
      }
      this.addSuspicion(shushRes.suspicionDelta, shushRes.telemetryNote);
      this.addToast(
        shushRes.toastText,
        this.state.coat.middle.x,
        this.state.coat.middle.y - 45,
        shushRes.suspicionDelta > 0 ? '#C45034' : '#2F5D50',
      );

      if (shushRes.clearedEvent) {
        if (shushRes.suspicionDelta > 0) {
          this.state.telemetry.feralFails += 1;
          this.audio.playSfx('chitter');
        } else {
          this.state.telemetry.feralShushes += 1;
        }
      }
    }

    // Step Feral Instinct Controller
    const instinctRes = this.instinctController.update(
      dt,
      this.state.elapsedSec,
      this.state.suspicion,
      this.state.props,
      this.state.coat,
      this.state.worldBounds,
      this.state.dialogue !== null,
    );
    this.state.feralEvent = instinctRes.activeEvent;

    if (instinctRes.startedEvent) {
      this.physics.peekEyes(0.8);
      if (instinctRes.toastText) {
        this.addToast(
          instinctRes.toastText,
          this.state.coat.top.x,
          this.state.coat.top.y - 52,
          '#C45034',
        );
      }
      if (instinctRes.startedEvent.type === 'bickering') {
        this.audio.playSfx('paws');
      }
    }

    if (instinctRes.expiredEvent) {
      this.state.telemetry.feralFails += 1;
      if (instinctRes.expiredEvent.type === 'sneeze') {
        this.audio.playSfx('chitter');
      }
      this.addSuspicion(instinctRes.suspicionDelta, instinctRes.telemetryNote);
      if (instinctRes.npcRemark) {
        this.setNpcSpeech(instinctRes.npcRemark, instinctRes.tone ?? 'suspicious', 3.6);
        this.audio.playNpcGibberish(instinctRes.tone ?? 'suspicious');
      }
      if (instinctRes.toastText) {
        this.addToast(instinctRes.toastText, this.state.coat.top.x, this.state.coat.top.y - 60, '#C45034');
      }
    }

    if (instinctRes.eyesPeek) {
      this.physics.peekEyes(0.25);
    }

    // Translate instinct output to Rapier physics force
    let feralForce: FeralPhysicsForce | null = null;
    if (instinctRes.activeEvent) {
      const ev = instinctRes.activeEvent;
      feralForce = {
        type: ev.type,
        targetRaccoon: ev.targetRaccoon,
        targetPos: ev.targetPos,
        targetPropId: ev.targetPropId,
        intensity: ev.intensity,
        handPull: instinctRes.armPull ?? undefined,
        bodyJitter: instinctRes.shakeIntensity,
      };
    }

    // Step Rapier2D physics world
    const phys = this.physics.step(
      dt,
      this.input,
      feralForce,
      { x: this.state.npc.x, y: this.state.npc.y },
    );

    this.state.coat = phys.coat;
    this.state.props = phys.props;
    this.state.droplets = phys.droplets;
    this.state.particles = phys.particles;

    // Grab sound feedback
    if (phys.coat.rightGrabId && phys.coat.rightGrabId !== this.prevGrabbedRight) {
      this.audio.playSfx('grab');
    }
    if (phys.coat.leftGrabId && phys.coat.leftGrabId !== this.prevGrabbedLeft) {
      this.audio.playSfx('grab');
    }
    this.prevGrabbedRight = phys.coat.rightGrabId;
    this.prevGrabbedLeft = phys.coat.leftGrabId;

    // Waddle paw patter sound
    if ((this.input.moveLeft || this.input.moveRight) && this.pawsSfxCooldown <= 0) {
      this.audio.playSfx('paws');
      this.pawsSfxCooldown = 0.42;
    }

    // Button pop events
    if (phys.buttonsPoppedDelta > 0) {
      this.state.telemetry.buttonsPopped += phys.buttonsPoppedDelta;
      this.audio.playSfx('button_pop');
      this.addSuspicion(
        8 * phys.buttonsPoppedDelta,
        `Popped coat button #${3 - phys.coat.buttonsIntact} from violent torso wobbling.`,
      );
      this.addToast('BUTTON POPPED! +8%', phys.coat.middle.x, phys.coat.middle.y - 24, '#C45034');
      if (phys.coat.tailOut) {
        this.setNpcSpeech('Is that a... striped tail sticking out of your belt?', 'alarmed', 4.0);
        this.audio.playNpcGibberish('alarmed');
        this.recordIncident('Lost all 3 trench coat buttons, exposing a furry striped tail.');
      }
    }

    // Continuous suspicion trickle when tail is poking out
    if (phys.coat.tailOut) {
      this.addSuspicion(2.6 * dt);
    }

    // Fedora drop & catch events
    if (phys.fedoraDropped) {
      this.state.telemetry.fedoraDrops += 1;
      this.audio.playSfx('fedora_pop');
      this.addSuspicion(22, 'Fedora flew off, briefly revealing unmistakable raccoon ears.');
      this.setNpcSpeech('Hmm. Very interesting hairline.', 'alarmed', 3.8);
      this.audio.playNpcGibberish('alarmed');
      this.addToast('FEDORA LOST! +22%', phys.coat.top.x, phys.coat.top.y - 58, '#C45034');
    }

    if (phys.fedoraCaught) {
      this.state.telemetry.catches += 1;
      this.audio.playSfx('task_done');
      this.addSuspicion(-10);
      this.setNpcSpeech('Impressive reflexes! Very smooth.', 'impressed', 3.2);
      this.audio.playNpcGibberish('impressed');
      this.addToast('FEDORA CAUGHT! -10%', phys.coat.top.x, phys.coat.top.y - 58, '#2F5D50');
    }

    // Handle prop impacts & shatters
    for (const impact of phys.impacts) {
      if (impact.shattered) {
        this.state.telemetry.mugsShattered += 1;
        this.audio.playSfx('shatter');
        const delta = impact.propKind === 'lamp' ? 16 : impact.propKind === 'eggs' ? 18 : 15;
        this.addSuspicion(delta, `Shattered ${impact.propLabel.toLowerCase()} in full view of witnesses.`);
        const remark =
          impact.propKind === 'lamp'
            ? 'Are you... vibrating? You just demolished my lamp.'
            : impact.propKind === 'champagne_player' || impact.propKind === 'champagne_date'
              ? 'Perhaps a slightly gentler toast next time.'
              : impact.propKind === 'eggs'
                ? 'Well, those eggs are an omelette now.'
                : 'Bold power move. Very assertive glassware destruction.';
        this.setNpcSpeech(remark, 'alarmed', 3.6);
        this.audio.playNpcGibberish('alarmed');
        this.addToast(`${impact.propLabel.toUpperCase()} SMASHED! +${delta}%`, impact.x, impact.y - 28, '#C45034');
      } else if (impact.hitNpc) {
        this.addSuspicion(10, `Struck ${this.state.npc.name} with ${impact.propLabel.toLowerCase()}.`);
        this.setNpcSpeech('Did you just throw office equipment at me?', 'alarmed', 3.4);
        this.audio.playNpcGibberish('alarmed');
        this.addToast(`HIT ${this.state.npc.name.toUpperCase()}! +10%`, impact.x, impact.y - 24, '#C45034');
      } else if (
        (impact.propKind === 'chair' || impact.propKind === 'date_chair') &&
        this.chairSqueakCooldown <= 0
      ) {
        this.audio.playSfx('chair_squeak');
        this.chairSqueakCooldown = 0.7;
      }
    }

    // Track tipped swivel/date chair
    const chairProp = phys.props.find((p) => p.kind === 'chair' || p.kind === 'date_chair');
    if (chairProp && Math.abs(chairProp.angle) > 0.95 && !this.chairTippedLogged) {
      this.chairTippedLogged = true;
      this.state.telemetry.chairsTipped += 1;
      this.audio.playSfx('chair_squeak');
      this.addSuspicion(12, 'Tipped chair cleanly onto its side while attempting basic sitting.');
      this.setNpcSpeech('Gravity giving you trouble today?', 'suspicious', 3.4);
      this.audio.playNpcGibberish('suspicious');
      this.addToast('CHAIR TIPPED! +12%', chairProp.x, chairProp.y - 35, '#C45034');
    } else if (chairProp && Math.abs(chairProp.angle) < 0.4) {
      this.chairTippedLogged = false;
    }

    // Liquid pouring sound & NPC spills
    if (phys.waterInCupDelta > 0 && this.pourSfxCooldown <= 0) {
      this.audio.playSfx('pour');
      this.pourSfxCooldown = 0.28;
    }

    if (phys.spilledOnNpcCount > 0) {
      this.spillCountBuffer += phys.spilledOnNpcCount;
      this.state.npc.wetness = clamp(this.state.npc.wetness + phys.spilledOnNpcCount * 0.09, 0, 1);
      if (this.spillRemarkCooldown <= 0 && this.spillCountBuffer >= 2) {
        this.spillCountBuffer = 0;
        this.spillRemarkCooldown = 2.6;
        this.state.telemetry.spillsOnNpc += 1;
        this.audio.playSfx('splash');
        this.addSuspicion(16, `Spilled beverage directly onto ${this.state.npc.name}.`);
        this.setNpcSpeech('Bold power move. Very assertive hydration.', 'alarmed', 3.8);
        this.audio.playNpcGibberish('alarmed');
        this.addToast('SPILLED ON NPC! +16%', this.state.npc.x - 30, this.state.npc.y - 60, '#C45034');
      }
    }

    // Record pen signature ink strokes when pen hovers over contract
    this.updateSignatureInk();

    // Update Scenario Manager
    const scenRes = this.scenarioManager.update(dt, {
      coat: this.state.coat,
      props: this.state.props,
      signatureStrokes: this.state.signatureStrokes,
      dialogueActive: this.state.dialogue !== null,
      suspicion: this.state.suspicion,
      elapsedSec: this.state.elapsedSec,
      waterInCupDelta: phys.waterInCupDelta * 0.045,
    });

    this.state.tasks = scenRes.tasks;
    this.state.activeTaskIndex = scenRes.activeTaskIndex;
    this.state.endlessWave = scenRes.endlessWave;
    this.physics.setSeated(scenRes.shouldSeatCoat);

    if (scenRes.suspicionDelta !== 0) {
      this.addSuspicion(scenRes.suspicionDelta, scenRes.telemetryNote);
    }
    if (scenRes.npcRemark) {
      this.setNpcSpeech(scenRes.npcRemark, scenRes.tone ?? 'neutral', 3.6);
      this.audio.playNpcGibberish(scenRes.tone ?? 'neutral');
    }
    if (scenRes.toastText) {
      this.addToast(
        scenRes.toastText,
        this.state.coat.top.x + 24,
        this.state.coat.top.y - 64,
        scenRes.suspicionDelta > 0 ? '#C45034' : '#2F5D50',
      );
    }
    if (scenRes.completedTask) {
      if (scenRes.completedTask.id === 'tap_card') {
        this.audio.playSfx('beep');
      } else if (scenRes.completedTask.id === 'toast_champagne') {
        this.audio.playSfx('clink');
      }
      this.audio.playSfx('task_done');
    }
    if (scenRes.waveAdvanced) {
      this.state.signatureStrokes = [];
      this.addToast(`EXAM WAVE ${scenRes.endlessWave}!`, 640, 220, '#2F5D50');
    }

    // Scenario-triggered props (rolling shiny coin & dropped cheese wheel)
    if (scenRes.shouldRollCoin) {
      this.physics.nudgeProp('coin', -240, -70);
      this.addToast('SHINY COIN ROLLING!', 640, 360, '#B86F00');
    }
    if (scenRes.shouldSpawnCheeseWheel) {
      this.physics.spawnProp({
        id: 'cheese_wheel',
        kind: 'cheese_wheel',
        label: 'Giant Cheese Wheel',
        x: 960,
        y: this.state.worldBounds.floorY - 46,
        width: 72,
        height: 72,
        radius: 36,
        grabbable: true,
        breakable: false,
        breakThreshold: 999,
        snack: true,
        density: 1.1,
        restitution: 0.45,
        friction: 0.25,
        color: '#F2C14E',
        accentColor: '#C48B28',
      });
      this.physics.nudgeProp('cheese_wheel', -320, -60);
      this.setNpcSpeech('Oh dear, the waiter dropped a whole wheel of Gruyère!', 'neutral', 4.0);
      this.audio.playNpcGibberish('neutral');
      this.addToast('CHEESE WHEEL DROPPED!', 780, 460, '#B86F00');
    }

    // Trigger Dialogue Prompt if scenario requests one
    if (scenRes.shouldSpawnDialogue && !this.state.dialogue) {
      const prompt = createDialoguePrompt(
        this.state.scenarioId,
        this.usedDialogueIds,
        scenRes.dialogueSpecificId,
      );
      this.state.dialogue = prompt;
      this.setNpcSpeech(prompt.question, 'neutral', 4.2);
      this.audio.playNpcGibberish('neutral');
    }

    // Step active Dialogue awkward-silence timer
    if (this.state.dialogue) {
      this.state.dialogue.timeLeft -= dt;
      if (this.state.dialogue.timeLeft <= 0) {
        const expired = this.state.dialogue;
        this.state.dialogue = null;
        const timeoutRes = evaluateDialogueTimeout(expired);
        this.state.telemetry.awkwardAnswers += 1;
        this.addSuspicion(timeoutRes.suspicionDelta, timeoutRes.telemetryNote);
        this.setNpcSpeech(timeoutRes.npcReply, timeoutRes.tone, 3.8);
        this.audio.playNpcGibberish(timeoutRes.tone);
        this.addToast(`AWKWARD SILENCE! +${timeoutRes.suspicionDelta}%`, this.state.coat.top.x, this.state.coat.top.y - 60, '#C45034');
      }
    }

    // Update NPC expression, Raccoon Moods, and Audio tempo
    this.state.npc.expression = expressionForSuspicion(
      this.state.suspicion,
      this.state.coat.coatExploded,
    );
    this.state.raccoonMoods = this.instinctController.getRaccoonMoods(
      this.state.suspicion,
      this.state.coat.tiltDeg,
      this.state.coat,
    );
    this.audio.updateMusicState(this.state.suspicion, true);

    // Track peak angular velocity & capture Peak Chaos photo
    const maxAngVel = Math.max(
      Math.abs(this.state.coat.bottom.angvel),
      Math.abs(this.state.coat.middle.angvel),
      Math.abs(this.state.coat.top.angvel),
    );
    if (maxAngVel > this.state.telemetry.peakAngularVelocity) {
      this.state.telemetry.peakAngularVelocity = maxAngVel;
    }

    const chaosCaption = this.state.coat.fedora.detached
      ? 'Exhibit A: Mid-interview fedora ejection & ear exposure'
      : this.state.telemetry.mugsShattered > 0
        ? 'Exhibit A: Porcelain casualties during routine motor tasks'
        : this.state.feralEvent
          ? `Exhibit A: Visible coat distortion (${this.state.feralEvent.label})`
          : Math.abs(this.state.coat.tiltDeg) > 25
            ? 'Exhibit A: Severe bipedal posture anomaly'
            : 'Exhibit A: Candidate demonstrating questionable human posture';

    const prevBestScore = this.chaosCapture.getSnapshot().score;
    this.state.chaosSnapshot = this.chaosCapture.maybeCapture(this.canvas, {
      angularVelocity: maxAngVel,
      tiltDeg: this.state.coat.tiltDeg,
      brokenCount: this.state.telemetry.mugsShattered,
      fedoraDropped: this.state.coat.fedora.detached,
      coatExploded: false,
      caption: chaosCaption,
    });
    if (this.state.chaosSnapshot.score > prevBestScore) {
      this.state.telemetry.peakChaosReason = chaosCaption;
    }

    // Check Lose (100% Suspicion) or Win (All tasks completed)
    if (this.state.suspicion >= 100) {
      this.triggerCoatExplosionFinale();
    } else if (scenRes.allTasksCompleted) {
      this.finishRun(true);
    }
  }

  private updateSignatureInk(): void {
    const pen = this.state.props.find((p) => p.kind === 'pen' && !p.broken);
    const contract = this.state.props.find((p) => p.kind === 'contract');
    if (!pen || !contract) return;

    const penTip: Vec2 = {
      x: pen.x + Math.cos(pen.angle) * (pen.width * 0.45),
      y: pen.y + Math.sin(pen.angle) * (pen.width * 0.45) + 4,
    };
    const overContract =
      pen.grabbedBy !== null &&
      Math.abs(penTip.x - contract.x) <= contract.width * 0.52 + 12 &&
      Math.abs(penTip.y - contract.y) <= contract.height * 0.5 + 32;

    if (overContract) {
      if (!this.activeStroke) {
        this.activeStroke = { points: [{ ...penTip }] };
        this.state.signatureStrokes.push(this.activeStroke);
        this.lastPenPos = { ...penTip };
      } else if (!this.lastPenPos || dist(this.lastPenPos, penTip) >= 4) {
        this.activeStroke.points.push({ ...penTip });
        this.lastPenPos = { ...penTip };
        if (this.activeStroke.points.length > 180) {
          this.activeStroke = { points: [{ ...penTip }] };
          this.state.signatureStrokes.push(this.activeStroke);
        }
      }
    } else {
      this.activeStroke = null;
      this.lastPenPos = null;
    }
  }

  private readonly loop = (nowMs: number): void => {
    const rawDt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.accumulator += rawDt;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }

    this.renderer.render(this.state);
    this.hud.sync(this.state);

    this.rafId = requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.audio.stopMusic();
    this.physics?.destroy();
    this.hud.destroy();
  }
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root');

if (canvas && hudRoot) {
  new DefinitelyOneHumanApp(canvas, hudRoot);
}
