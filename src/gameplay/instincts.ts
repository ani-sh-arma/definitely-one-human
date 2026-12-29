import {
  clamp,
  type FeralEvent,
  type FeralType,
  type HandSide,
  type PropKind,
  type PropState,
  type RaccoonId,
  type RaccoonMood,
  type ScenarioId,
  type SpeechTone,
  type TrenchCoatState,
  type Vec2,
  type WorldBounds,
} from '../types.ts';

export interface InstinctUpdateResult {
  activeEvent: FeralEvent | null;
  startedEvent: FeralEvent | null;
  expiredEvent: FeralEvent | null;
  armPull: Vec2 | null;
  armSide: HandSide | null;
  bottomPullX: number;
  shakeIntensity: number;
  suspicionDelta: number;
  npcRemark?: string;
  tone?: SpeechTone;
  toastText?: string;
  telemetryNote?: string;
  eyesPeek: boolean;
}

export interface ShushResult {
  clearedEvent: FeralEvent | null;
  isSpam: boolean;
  suspicionDelta: number;
  toastText: string;
  telemetryNote?: string;
  eyesPeek: boolean;
  buttonStress: number;
}

const SHINY_PRIORITY: PropKind[] = [
  'pen',
  'stapler',
  'coin',
  'fork',
  'credit_card',
  'champagne_player',
  'lamp',
];

const SNACK_PRIORITY: PropKind[] = ['chicken', 'spaghetti', 'cheese_wheel', 'bread'];

const ALL_FERAL_TYPES: FeralType[] = ['shiny', 'snack', 'sneeze', 'bickering'];

export class FeralInstinctController {
  private scenarioId: ScenarioId;
  private activeEvent: FeralEvent | null = null;
  private cooldownSec = 5.2;
  private nextEventId = 1;
  private lastType: FeralType | null = null;
  private pulseClock = 0;

  constructor(scenarioId: ScenarioId = 'interview') {
    this.scenarioId = scenarioId;
    this.reset(scenarioId);
  }

  reset(scenarioId: ScenarioId = this.scenarioId): void {
    this.scenarioId = scenarioId;
    this.activeEvent = null;
    this.cooldownSec = scenarioId === 'endless' ? 4.8 : 5.5;
    this.lastType = null;
    this.pulseClock = 0;
  }

  getActiveEvent(): FeralEvent | null {
    return this.activeEvent;
  }

  private computeNextCooldown(suspicion: number): number {
    const baseMin =
      this.scenarioId === 'endless'
        ? 8.5
        : this.scenarioId === 'date'
          ? 9.5
          : this.scenarioId === 'grocery'
            ? 10
            : 10.5;
    const baseMax =
      this.scenarioId === 'endless'
        ? 12.5
        : this.scenarioId === 'date'
          ? 14
          : 15;
    const pressure = clamp(suspicion / 100, 0, 1) * 2.2;
    const picked = baseMin + Math.random() * (baseMax - baseMin) - pressure;
    return clamp(picked, 7.2, 15);
  }

  private pickFeralType(props: PropState[]): FeralType {
    const hasShiny = this.findShinyProp(props) !== null;
    const pool = ALL_FERAL_TYPES.filter((t) => {
      if (t === this.lastType) return false;
      if (t === 'shiny' && !hasShiny) return false;
      return true;
    });
    const fallback = pool.length > 0 ? pool : ALL_FERAL_TYPES;
    const chosen = fallback[Math.floor(Math.random() * fallback.length)];
    this.lastType = chosen;
    return chosen;
  }

  private findShinyProp(props: PropState[]): PropState | null {
    for (const kind of SHINY_PRIORITY) {
      const match = props.find(
        (p) => p.kind === kind && !p.broken && !p.isSensor && p.grabbable,
      );
      if (match) return match;
    }
    return (
      props.find((p) => p.shiny && !p.broken && !p.isSensor) ?? null
    );
  }

  private findSnackTarget(
    props: PropState[],
    worldBounds: WorldBounds,
  ): { prop: PropState | null; pos: Vec2; label: string } {
    for (const kind of SNACK_PRIORITY) {
      const match = props.find((p) => p.kind === kind && !p.broken && !p.isSensor);
      if (match) {
        return {
          prop: match,
          pos: { x: match.x, y: match.y },
          label: match.label.toUpperCase(),
        };
      }
    }
    const tagged = props.find((p) => p.snack && !p.broken && !p.isSensor);
    if (tagged) {
      return {
        prop: tagged,
        pos: { x: tagged.x, y: tagged.y },
        label: tagged.label.toUpperCase(),
      };
    }
    return {
      prop: null,
      pos: { x: worldBounds.width - 96, y: worldBounds.floorY - 40 },
      label: 'TRASH CAN',
    };
  }

  forceTrigger(
    type: FeralType,
    props: PropState[],
    coat: TrenchCoatState,
    worldBounds: WorldBounds,
  ): FeralEvent {
    const id = this.nextEventId++;
    this.lastType = type;

    if (type === 'shiny') {
      const prop = this.findShinyProp(props);
      const targetPos: Vec2 = prop
        ? { x: prop.x, y: prop.y }
        : { x: worldBounds.deskX + worldBounds.deskWidth * 0.65, y: worldBounds.deskY - 14 };
      this.activeEvent = {
        id,
        type: 'shiny',
        targetRaccoon: 'middle',
        intensity: 1,
        timeLeft: 6.5,
        maxTime: 6.5,
        targetPropId: prop?.id,
        targetPos,
        shushesNeeded: 2,
        shushesDone: 0,
        label: prop ? `SHINY ${prop.label.toUpperCase()}!` : 'SHINY OBJECT!',
      };
    } else if (type === 'snack') {
      const target = this.findSnackTarget(props, worldBounds);
      this.activeEvent = {
        id,
        type: 'snack',
        targetRaccoon: 'bottom',
        intensity: 1,
        timeLeft: 6.5,
        maxTime: 6.5,
        targetPropId: target.prop?.id,
        targetPos: target.pos,
        shushesNeeded: 2,
        shushesDone: 0,
        label: `FORBIDDEN ${target.label}!`,
      };
    } else if (type === 'sneeze') {
      this.activeEvent = {
        id,
        type: 'sneeze',
        targetRaccoon: 'top',
        intensity: 1,
        timeLeft: 4.0,
        maxTime: 4.0,
        targetPos: { x: coat.top.x, y: coat.top.y - 16 },
        shushesNeeded: 1,
        shushesDone: 0,
        rhythmWindowStart: 0.45,
        rhythmWindowEnd: 0.82,
        label: 'SNEEZE-CHITTER INCOMING!',
      };
    } else {
      this.activeEvent = {
        id,
        type: 'bickering',
        targetRaccoon: 'middle',
        intensity: 1,
        timeLeft: 7.0,
        maxTime: 7.0,
        targetPos: { x: coat.middle.x, y: coat.middle.y },
        shushesNeeded: 3,
        shushesDone: 0,
        label: 'INTERNAL COAT BRAWL!',
      };
    }

    return this.activeEvent;
  }

  update(
    dt: number,
    elapsedSec: number,
    suspicion: number,
    props: PropState[],
    coat: TrenchCoatState,
    worldBounds: WorldBounds,
    dialogueActive = false,
  ): InstinctUpdateResult {
    this.pulseClock += dt;

    let startedEvent: FeralEvent | null = null;
    let expiredEvent: FeralEvent | null = null;
    let armPull: Vec2 | null = null;
    let armSide: HandSide | null = null;
    let bottomPullX = 0;
    let shakeIntensity = 0;
    let suspicionDelta = 0;
    let npcRemark: string | undefined;
    let tone: SpeechTone | undefined;
    let toastText: string | undefined;
    let telemetryNote: string | undefined;
    let eyesPeek = false;

    if (coat.coatExploded) {
      this.activeEvent = null;
      return {
        activeEvent: null,
        startedEvent: null,
        expiredEvent: null,
        armPull: null,
        armSide: null,
        bottomPullX: 0,
        shakeIntensity: 0,
        suspicionDelta: 0,
        eyesPeek: false,
      };
    }

    if (!this.activeEvent) {
      // Wait for grace period (~5s) before starting interrupts
      if (elapsedSec >= 5.0) {
        const rate = dialogueActive ? 0.6 : 1.0;
        this.cooldownSec -= dt * rate;
        if (this.cooldownSec <= 0) {
          const type = this.pickFeralType(props);
          startedEvent = this.forceTrigger(type, props, coat, worldBounds);
          toastText = `${startedEvent.label} [SPACE]`;
          eyesPeek = true;
          this.cooldownSec = this.computeNextCooldown(suspicion);
        }
      }
    }

    if (this.activeEvent) {
      const ev = this.activeEvent;
      ev.timeLeft -= dt;

      // Refresh target position if prop moved
      if (ev.targetPropId) {
        const prop = props.find((p) => p.id === ev.targetPropId);
        if (prop && !prop.broken) {
          ev.targetPos = { x: prop.x, y: prop.y };
        }
      }

      const progress = clamp(1 - ev.timeLeft / ev.maxTime, 0, 1);
      const remainingRatio = clamp(
        (ev.shushesNeeded - ev.shushesDone) / Math.max(1, ev.shushesNeeded),
        0.25,
        1,
      );
      ev.intensity = remainingRatio;

      if (ev.type === 'shiny' && ev.targetPos) {
        const dx = ev.targetPos.x - coat.rightHand.x;
        const dy = ev.targetPos.y - coat.rightHand.y;
        const length = Math.hypot(dx, dy) || 1;
        const strength = (180 + progress * 140) * ev.intensity;
        armPull = { x: (dx / length) * strength, y: (dy / length) * strength };
        armSide = 'right';
        eyesPeek = true;
      } else if (ev.type === 'snack' && ev.targetPos) {
        const dx = ev.targetPos.x - coat.bottom.x;
        const dir = dx === 0 ? 1 : Math.sign(dx);
        const closeness = clamp(Math.abs(dx) / 90, 0.35, 1);
        bottomPullX = dir * (115 + progress * 75) * ev.intensity * closeness;
        eyesPeek = true;
      } else if (ev.type === 'sneeze') {
        // Gentle building shake as nose inflates
        shakeIntensity = (0.18 + progress * 0.32) * ev.intensity;
      } else if (ev.type === 'bickering') {
        // Washing-machine coat vibration
        shakeIntensity = (0.68 + 0.32 * Math.abs(Math.sin(this.pulseClock * 26))) * ev.intensity;
        eyesPeek = true;
      }

      if (ev.timeLeft <= 0) {
        expiredEvent = { ...ev };
        this.activeEvent = null;
        this.cooldownSec = this.computeNextCooldown(suspicion);

        if (expiredEvent.type === 'sneeze') {
          suspicionDelta = 18;
          npcRemark = 'Bless you...? That sounded alarmingly like a raccoon chitter.';
          tone = 'alarmed';
          toastText = 'FERAL CHITTER! +18%';
          telemetryNote = 'Failed to suppress sneeze; emitted unmistakable raccoon chitter.';
        } else if (expiredEvent.type === 'shiny') {
          suspicionDelta = 12;
          npcRemark = 'Please stop magnetizing your sleeve toward my desk supplies.';
          tone = 'suspicious';
          toastText = 'LUNGED AT SHINY OBJECT! +12%';
          telemetryNote = `Attempted to hoard ${expiredEvent.label.toLowerCase()}.`;
        } else if (expiredEvent.type === 'snack') {
          suspicionDelta = 14;
          npcRemark = 'Why are you drifting toward the snacks like a Roomba?';
          tone = 'suspicious';
          toastText = 'SNACK COMPULSION! +14%';
          telemetryNote = `Drifted uncontrollably toward ${expiredEvent.label.toLowerCase()}.`;
        } else {
          suspicionDelta = 14;
          npcRemark = 'Are you running a spin cycle under that trench coat?';
          tone = 'alarmed';
          toastText = 'COAT BRAWL ESCALATED! +14%';
          telemetryNote = 'Internal raccoon brawl shook coat like a washing machine.';
        }
      }
    }

    return {
      activeEvent: this.activeEvent,
      startedEvent,
      expiredEvent,
      armPull,
      armSide,
      bottomPullX,
      shakeIntensity,
      suspicionDelta,
      npcRemark,
      tone,
      toastText,
      telemetryNote,
      eyesPeek,
    };
  }

  handleShush(_coat: TrenchCoatState): ShushResult {
    if (!this.activeEvent) {
      return {
        clearedEvent: null,
        isSpam: true,
        suspicionDelta: 5,
        toastText: 'Suspicious coat slap! +5%',
        telemetryNote: 'Repeatedly slapped own stomach for no discernible reason.',
        eyesPeek: true,
        buttonStress: 0.35,
      };
    }

    const ev = this.activeEvent;

    if (ev.type === 'sneeze') {
      const progress = clamp(1 - ev.timeLeft / ev.maxTime, 0, 1);
      const start = ev.rhythmWindowStart ?? 0.45;
      const end = ev.rhythmWindowEnd ?? 0.82;
      const cleared = { ...ev };
      this.activeEvent = null;
      this.cooldownSec = Math.max(this.cooldownSec, 6.5);

      if (progress >= start && progress <= end) {
        return {
          clearedEvent: cleared,
          isSpam: false,
          suspicionDelta: -4,
          toastText: 'Clean sneeze suppress! -4%',
          eyesPeek: false,
          buttonStress: 0,
        };
      }

      if (progress < start) {
        return {
          clearedEvent: cleared,
          isSpam: false,
          suspicionDelta: 10,
          toastText: 'Too early! Sneeze-hiss leaked! +10%',
          telemetryNote: 'Slapped own face prematurely and leaked a sneeze-hiss.',
          eyesPeek: true,
          buttonStress: 0.25,
        };
      }

      return {
        clearedEvent: cleared,
        isSpam: false,
        suspicionDelta: 12,
        toastText: 'Too late! Feral chitter! +12%',
        telemetryNote: 'Missed sneeze rhythm window; chittered audibly.',
        eyesPeek: true,
        buttonStress: 0.25,
      };
    }

    ev.shushesDone += 1;
    if (ev.shushesDone >= ev.shushesNeeded) {
      const cleared = { ...ev };
      this.activeEvent = null;
      this.cooldownSec = Math.max(this.cooldownSec, 7.0);
      return {
        clearedEvent: cleared,
        isSpam: false,
        suspicionDelta: -3,
        toastText:
          cleared.type === 'bickering'
            ? 'Coat truce restored! -3%'
            : cleared.type === 'shiny'
              ? 'Hands off the shiny! -3%'
              : 'Snack urge contained! -3%',
        eyesPeek: true,
        buttonStress: 0.15,
      };
    }

    return {
      clearedEvent: null,
      isSpam: false,
      suspicionDelta: 1,
      toastText: `SHUSH! (${ev.shushesDone}/${ev.shushesNeeded})`,
      eyesPeek: true,
      buttonStress: 0.2,
    };
  }

  getRaccoonMoods(
    suspicion: number,
    tiltDeg: number,
    coat: TrenchCoatState,
  ): Record<RaccoonId, RaccoonMood> {
    if (coat.coatExploded || suspicion >= 86 || Math.abs(tiltDeg) >= 34) {
      return {
        bottom: 'panicking',
        middle: 'panicking',
        top: 'panicking',
      };
    }

    const baseMood: RaccoonMood =
      suspicion >= 45 ||
      Math.abs(tiltDeg) >= 18 ||
      coat.buttonsIntact <= 1 ||
      coat.fedora.detached
        ? 'sweating'
        : 'calm';

    const moods: Record<RaccoonId, RaccoonMood> = {
      bottom: baseMood,
      middle: baseMood,
      top: baseMood,
    };

    if (this.activeEvent) {
      switch (this.activeEvent.type) {
        case 'shiny':
          moods.middle = 'feral_shiny';
          break;
        case 'snack':
          moods.bottom = 'feral_snack';
          break;
        case 'sneeze':
          moods.top = 'feral_sneeze';
          break;
        case 'bickering':
          moods.middle = 'feral_bickering';
          moods.bottom = 'feral_bickering';
          break;
      }
    }

    return moods;
  }
}
