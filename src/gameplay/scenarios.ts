import {
  clamp,
  DESK_Y,
  dist,
  FLOOR_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type PropState,
  type ScenarioDefinition,
  type ScenarioId,
  type SignatureStroke,
  type SpeechTone,
  type TaskItem,
  type TrenchCoatState,
  type WorldBounds,
} from '../types.ts';

export const SCENARIO_ORDER: ScenarioId[] = ['interview', 'grocery', 'date', 'endless'];

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  interview: {
    id: 'interview',
    title: 'The Job Interview',
    subtitle: 'Senior Synergy Manager',
    venue: 'Synergy Corp · Floor 14',
    npcName: 'Brad Sterling',
    npcRole: 'VP of Synergies',
    npcColors: {
      jacket: '#2f3f52',
      hair: '#3b2b22',
      skin: '#f0c4a0',
    },
    brief: 'Shake Brad\'s hand, sit nicely, pour water, sign the NDA, and survive 3 HR questions.',
    difficultyLabel: 'Warm-Up Chaos',
    tasks: [
      {
        id: 'handshake',
        title: 'Firm Handshake',
        hint: 'Reach near Brad\'s hand & pump up/down',
      },
      {
        id: 'sit',
        title: 'Sit Normally',
        hint: 'Center bottom raccoon on the swivel chair',
      },
      {
        id: 'pour_water',
        title: 'Pour Water',
        hint: 'Tilt pitcher over your cup until filled',
      },
      {
        id: 'sign_contract',
        title: 'Sign Contract',
        hint: 'Drag the pen across the contract box',
      },
      {
        id: 'hr_questions',
        title: '3 HR Questions',
        hint: 'Answer with 1 / 2 / 3 (avoid hissing)',
      },
    ],
  },
  grocery: {
    id: 'grocery',
    title: 'Grocery Checkout',
    subtitle: 'Normal Human Errands',
    venue: 'NormalMart · Lane 4',
    npcName: 'Tyler',
    npcRole: 'Exhausted Cashier',
    npcColors: {
      jacket: '#2d6b4f',
      hair: '#69472f',
      skin: '#e7be9a',
    },
    brief: 'Put normal groceries on the belt (NOT the chicken!), tap your card, bag eggs intact, and chat.',
    difficultyLabel: 'Escalating Absurdity',
    tasks: [
      {
        id: 'belt_groceries',
        title: '3 Normal Groceries',
        hint: 'Put milk, bread & tax forms on belt (skip chicken!)',
      },
      {
        id: 'tap_card',
        title: 'Tap Credit Card',
        hint: 'Hold credit card against the tiny reader',
      },
      {
        id: 'pack_bag',
        title: 'Bag Without Crushing',
        hint: 'Place eggs + 1 item gently in the paper bag',
      },
      {
        id: 'weather_talk',
        title: 'Weather Small-Talk',
        hint: 'Answer 2 checkout questions (ignore shiny coin!)',
      },
    ],
  },
  date: {
    id: 'date',
    title: 'Fancy First Date',
    subtitle: 'Romance at High Altitude',
    venue: 'Chez Bistro',
    npcName: 'Camille',
    npcRole: 'Suspiciously Observant Date',
    npcColors: {
      jacket: '#7c2f3f',
      hair: '#221a1d',
      skin: '#f2cbb0',
    },
    brief: 'Pull the chair gently, toast flutes without shattering, eat spaghetti with a fork, survive cheese, and charm her.',
    difficultyLabel: 'Peak Slapstick',
    tasks: [
      {
        id: 'pull_chair',
        title: 'Pull Out Chair',
        hint: 'Move the date chair gently (don\'t fling it)',
      },
      {
        id: 'toast_champagne',
        title: 'Gentle Champagne Toast',
        hint: 'Touch champagne flutes softly to clink',
      },
      {
        id: 'eat_spaghetti',
        title: 'Eat Spaghetti (2 Bites)',
        hint: 'Dip fork in spaghetti, then bring to mouth',
      },
      {
        id: 'cheese_wheel',
        title: 'Survive Cheese Wheel',
        hint: 'Resist the giant cheese for 7 seconds',
      },
      {
        id: 'goodbye_compliment',
        title: 'Goodbye Compliment',
        hint: 'Deliver a normal romantic closing line',
      },
    ],
  },
  endless: {
    id: 'endless',
    title: 'Humanity Exam',
    subtitle: 'Endless Escalating Audit',
    venue: 'Department of Definitely People',
    npcName: 'Auditor Vance',
    npcRole: 'Senior Bipedal Inspector',
    npcColors: {
      jacket: '#3d3448',
      hair: '#5a5a66',
      skin: '#e5bc96',
    },
    brief: 'Survive rotating waves of mundane tasks and rapid-fire Humanity Exam questions until your coat explodes.',
    difficultyLabel: 'Endless Gauntlet',
    tasks: [
      {
        id: 'handshake',
        title: 'Firm Handshake',
        hint: 'Pump hand gently near the Auditor',
      },
      {
        id: 'pour_water',
        title: 'Pour Water',
        hint: 'Fill the glass without splashing Vance',
      },
      {
        id: 'hr_questions',
        title: 'Humanity Exam Qs',
        hint: 'Answer 2 rapid-fire audit questions',
      },
    ],
  },
};

export function getWorldBounds(scenarioId: ScenarioId): WorldBounds {
  switch (scenarioId) {
    case 'grocery':
      return {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        floorY: FLOOR_Y,
        deskX: 520,
        deskY: DESK_Y,
        deskWidth: 500,
        deskHeight: 22,
      };
    case 'date':
      return {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        floorY: FLOOR_Y,
        deskX: 470,
        deskY: DESK_Y,
        deskWidth: 420,
        deskHeight: 22,
      };
    case 'endless':
      return {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        floorY: FLOOR_Y,
        deskX: 490,
        deskY: DESK_Y,
        deskWidth: 470,
        deskHeight: 22,
      };
    case 'interview':
    default:
      return {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        floorY: FLOOR_Y,
        deskX: 470,
        deskY: DESK_Y,
        deskWidth: 470,
        deskHeight: 22,
      };
  }
}

export interface ScenarioUpdateContext {
  coat: TrenchCoatState;
  props: PropState[];
  signatureStrokes: SignatureStroke[];
  dialogueActive: boolean;
  suspicion: number;
  elapsedSec: number;
  waterInCupDelta?: number;
}

export interface ScenarioUpdateResult {
  tasks: TaskItem[];
  activeTaskIndex: number;
  allTasksCompleted: boolean;
  completedTask: TaskItem | null;
  failedTask: TaskItem | null;
  suspicionDelta: number;
  npcRemark?: string;
  tone?: SpeechTone;
  toastText?: string;
  telemetryNote?: string;
  shouldSeatCoat: boolean;
  shouldSpawnDialogue: boolean;
  dialogueSpecificId?: string;
  shouldRollCoin: boolean;
  shouldSpawnCheeseWheel: boolean;
  endlessWave: number;
  waveAdvanced: boolean;
}

const ENDLESS_WAVE_POOL: Array<Omit<TaskItem, 'completed' | 'progress'>> = [
  { id: 'handshake', title: 'Firm Handshake', hint: 'Pump hand near Auditor Vance' },
  { id: 'pour_water', title: 'Pour Water', hint: 'Fill the water cup cleanly' },
  { id: 'sign_contract', title: 'Sign Audit Form', hint: 'Draw signature on the form' },
  { id: 'toast_champagne', title: 'Polite Toast', hint: 'Clink flutes softly' },
  { id: 'hr_questions', title: 'Humanity Exam Qs', hint: 'Answer 2 rapid-fire questions' },
];

const NORMAL_GROCERY_KINDS = new Set(['milk', 'bread', 'tax_forms']);

function cloneInitialTasks(scenarioId: ScenarioId): TaskItem[] {
  return SCENARIOS[scenarioId].tasks.map((t) => ({
    ...t,
    completed: false,
    progress: 0,
  }));
}

function measureStrokeLength(strokes: SignatureStroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.points.length; i += 1) {
      total += dist(stroke.points[i - 1], stroke.points[i]);
    }
  }
  return total;
}

function isInsideZone(prop: PropState, zone: PropState, padX = 28, padY = 48): boolean {
  const halfW = zone.width * 0.5 + padX;
  const halfH = zone.height * 0.5 + padY;
  return Math.abs(prop.x - zone.x) <= halfW && Math.abs(prop.y - zone.y) <= halfH;
}

export class ScenarioManager {
  private scenarioId: ScenarioId;
  private tasks: TaskItem[] = [];
  private activeTaskIndex = 0;
  private endlessWave = 1;

  // Shared task tracking
  private handshakePump = 0;
  private lastHandY: number | null = null;
  private handshakeWarnCooldown = 0;
  private sitTimer = 0;
  private cumulativeWater = 0;
  private signatureLengthOverride = 0;
  private dialogueAnsweredCount = 0;
  private dialogueTargetCount = 3;
  private dialogueCooldown = 4.5;
  private goodbyeTriggered = false;
  private goodbyeAnswered = false;

  // Grocery tracking
  private chickenPenaltyCooldown = 0;
  private cardTapTimer = 0;
  private eggsBrokenHandled = false;
  private eggsRecoveryTimer = 0;
  private coinRolled = false;

  // Date tracking
  private dateChairStartX: number | null = null;
  private dateChairWarnCooldown = 0;
  private toastBrokenHandled = false;
  private toastRecoveryTimer = 0;
  private hasSpaghettiOnFork = false;
  private spaghettiBites = 0;
  private cheeseWheelSpawned = false;
  private cheeseSurvivalTimer = 0;
  private cheeseWarnCooldown = 0;

  constructor(scenarioId: ScenarioId = 'interview') {
    this.scenarioId = scenarioId;
    this.reset(scenarioId);
  }

  reset(scenarioId: ScenarioId = this.scenarioId): void {
    this.scenarioId = scenarioId;
    this.tasks = cloneInitialTasks(scenarioId);
    this.activeTaskIndex = 0;
    this.endlessWave = 1;

    this.handshakePump = 0;
    this.lastHandY = null;
    this.handshakeWarnCooldown = 0;
    this.sitTimer = 0;
    this.cumulativeWater = 0;
    this.signatureLengthOverride = 0;
    this.dialogueAnsweredCount = 0;
    this.dialogueTargetCount = scenarioId === 'interview' ? 3 : 2;
    this.dialogueCooldown = scenarioId === 'endless' ? 3.5 : 4.5;
    this.goodbyeTriggered = false;
    this.goodbyeAnswered = false;

    this.chickenPenaltyCooldown = 0;
    this.cardTapTimer = 0;
    this.eggsBrokenHandled = false;
    this.eggsRecoveryTimer = 0;
    this.coinRolled = false;

    this.dateChairStartX = null;
    this.dateChairWarnCooldown = 0;
    this.toastBrokenHandled = false;
    this.toastRecoveryTimer = 0;
    this.hasSpaghettiOnFork = false;
    this.spaghettiBites = 0;
    this.cheeseWheelSpawned = false;
    this.cheeseSurvivalTimer = 0;
    this.cheeseWarnCooldown = 0;
  }

  getTasks(): TaskItem[] {
    return this.tasks;
  }

  getActiveTaskIndex(): number {
    return this.activeTaskIndex;
  }

  getEndlessWave(): number {
    return this.endlessWave;
  }

  notifyWaterPoured(amount: number): void {
    if (amount > 0) {
      this.cumulativeWater += amount;
    }
  }

  recordSignatureLength(length: number, isAbsolute = false): void {
    if (isAbsolute) {
      this.signatureLengthOverride = Math.max(this.signatureLengthOverride, length);
    } else if (length > 0) {
      this.signatureLengthOverride += length;
    }
  }

  notifyDialogueAnswered(promptId?: string): {
    taskCompleted: TaskItem | null;
    allCompleted: boolean;
  } {
    this.dialogueAnsweredCount += 1;
    this.dialogueCooldown =
      this.scenarioId === 'endless'
        ? Math.max(2.6, 5.5 - this.endlessWave * 0.45)
        : 6.5;

    let completed: TaskItem | null = null;

    if (this.scenarioId === 'date') {
      if (promptId === 'date_goodbye' || this.goodbyeTriggered) {
        this.goodbyeAnswered = true;
        const task = this.findTask('goodbye_compliment');
        if (task && !task.completed) {
          task.progress = 1;
          task.completed = true;
          completed = task;
        }
      }
    } else if (this.scenarioId === 'grocery') {
      const task = this.findTask('weather_talk');
      if (task && !task.completed) {
        task.progress = clamp(this.dialogueAnsweredCount / 2, 0, 1);
        if (this.dialogueAnsweredCount >= 2) {
          task.completed = true;
          completed = task;
        }
      }
    } else {
      const task = this.findTask('hr_questions');
      if (task && !task.completed) {
        const target = this.dialogueTargetCount;
        task.progress = clamp(this.dialogueAnsweredCount / target, 0, 1);
        if (this.dialogueAnsweredCount >= target) {
          task.completed = true;
          completed = task;
        }
      }
    }

    this.recomputeActiveIndex();
    const allCompleted =
      this.scenarioId !== 'endless' && this.tasks.every((t) => t.completed);

    return { taskCompleted: completed, allCompleted };
  }

  private findTask(id: string): TaskItem | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  private recomputeActiveIndex(): void {
    const idx = this.tasks.findIndex((t) => !t.completed);
    this.activeTaskIndex = idx === -1 ? Math.max(0, this.tasks.length - 1) : idx;
  }

  private markComplete(task: TaskItem | undefined): TaskItem | null {
    if (!task || task.completed) return null;
    task.progress = 1;
    task.completed = true;
    return task;
  }

  private advanceEndlessWave(): void {
    this.endlessWave += 1;
    this.handshakePump = 0;
    this.lastHandY = null;
    this.cumulativeWater = 0;
    this.signatureLengthOverride = 0;
    this.dialogueAnsweredCount = 0;
    this.dialogueTargetCount = 2;
    this.dialogueCooldown = Math.max(2.4, 4.5 - this.endlessWave * 0.3);

    const startIdx = (this.endlessWave - 1) % ENDLESS_WAVE_POOL.length;
    const nextDefs = [
      ENDLESS_WAVE_POOL[startIdx],
      ENDLESS_WAVE_POOL[(startIdx + 1) % ENDLESS_WAVE_POOL.length],
      ENDLESS_WAVE_POOL[(startIdx + 2) % ENDLESS_WAVE_POOL.length],
    ];
    if (!nextDefs.some((d) => d.id === 'hr_questions')) {
      nextDefs[2] = ENDLESS_WAVE_POOL[4];
    }
    this.tasks = nextDefs.map((def) => ({
      ...def,
      completed: false,
      progress: 0,
    }));
    this.activeTaskIndex = 0;
  }

  update(dt: number, ctx: ScenarioUpdateContext): ScenarioUpdateResult {
    if (ctx.waterInCupDelta && ctx.waterInCupDelta > 0) {
      this.cumulativeWater += ctx.waterInCupDelta;
    }

    let completedTask: TaskItem | null = null;
    let failedTask: TaskItem | null = null;
    let suspicionDelta = 0;
    let npcRemark: string | undefined;
    let tone: SpeechTone | undefined;
    let toastText: string | undefined;
    let telemetryNote: string | undefined;
    let shouldSeatCoat = false;
    let shouldSpawnDialogue = false;
    let dialogueSpecificId: string | undefined;
    let shouldRollCoin = false;
    let shouldSpawnCheeseWheel = false;
    let waveAdvanced = false;

    this.handshakeWarnCooldown = Math.max(0, this.handshakeWarnCooldown - dt);
    this.chickenPenaltyCooldown = Math.max(0, this.chickenPenaltyCooldown - dt);
    this.dateChairWarnCooldown = Math.max(0, this.dateChairWarnCooldown - dt);
    this.cheeseWarnCooldown = Math.max(0, this.cheeseWarnCooldown - dt);

    const { coat, props, signatureStrokes, dialogueActive } = ctx;

    // Helper checks reused by interview & endless
    const checkHandshake = (task: TaskItem | undefined): void => {
      if (!task || task.completed) return;
      const npcHand = props.find((p) => p.kind === 'hand_npc');
      if (!npcHand) return;

      const dRight = dist(coat.rightHand, npcHand);
      const dLeft = dist(coat.leftHand, npcHand);
      const activeHand = dRight <= dLeft ? coat.rightHand : coat.leftHand;
      const bestDist = Math.min(dRight, dLeft);

      if (bestDist < 88) {
        if (Math.abs(activeHand.vy) > 560 && this.handshakeWarnCooldown <= 0) {
          suspicionDelta += 6;
          npcRemark = 'Ow! Easy on the rotator cuff, tiger.';
          tone = 'suspicious';
          toastText = 'Too aggressive! +6%';
          telemetryNote = 'Attempted to detach hiring manager\'s arm during handshake.';
          this.handshakeWarnCooldown = 2.0;
        }
        const dy = this.lastHandY !== null ? Math.abs(activeHand.y - this.lastHandY) : 0;
        this.lastHandY = activeHand.y;
        // Blend vertical pump motion with gentle contact time so shaking feels responsive (~1.2s)
        this.handshakePump += dt * 0.55 + Math.min(dy, 18) * 0.015;
        task.progress = clamp(this.handshakePump / 1.2, 0, 1);
        if (this.handshakePump >= 1.2) {
          completedTask = this.markComplete(task) ?? completedTask;
          npcRemark = 'Firm grip. Slightly clammy, very executive.';
          tone = 'impressed';
          toastText = 'Handshake Complete!';
        }
      } else {
        this.lastHandY = null;
      }
    };

    const checkPourWater = (task: TaskItem | undefined): void => {
      if (!task || task.completed) return;
      const cup = props.find((p) => p.kind === 'water_cup');
      const fill = Math.max(cup?.fillLevel ?? 0, this.cumulativeWater);
      task.progress = clamp(fill / 0.45, 0, 1);
      if (fill >= 0.45) {
        completedTask = this.markComplete(task) ?? completedTask;
        npcRemark = 'Hydration acquired. Smooth pour.';
        tone = 'impressed';
        toastText = 'Water Poured!';
      }
    };

    const checkSignContract = (task: TaskItem | undefined): void => {
      if (!task || task.completed) return;
      const strokeLen = Math.max(measureStrokeLength(signatureStrokes), this.signatureLengthOverride);
      task.progress = clamp(strokeLen / 90, 0, 1);
      if (strokeLen >= 90) {
        completedTask = this.markComplete(task) ?? completedTask;
        npcRemark = 'Legible enough for Legal. Welcome to Synergy.';
        tone = 'impressed';
        toastText = 'Contract Signed!';
      }
    };

    const checkToast = (task: TaskItem | undefined): void => {
      if (!task || task.completed) return;
      const playerFlute = props.find((p) => p.kind === 'champagne_player');
      const dateFlute = props.find((p) => p.kind === 'champagne_date');
      if (!playerFlute || !dateFlute) return;

      if (playerFlute.broken || dateFlute.broken) {
        if (!this.toastBrokenHandled) {
          this.toastBrokenHandled = true;
          task.failed = true;
          suspicionDelta += 18;
          npcRemark = 'Oh! That was vintage crystal... did your wrist just spasm?';
          tone = 'alarmed';
          toastText = 'Champagne Shattered! +18%';
          telemetryNote = 'Shattered champagne flute during romantic toast attempt.';
          failedTask = task;
        }
        this.toastRecoveryTimer += dt;
        if (this.toastRecoveryTimer >= 1.5) {
          completedTask = this.markComplete(task) ?? completedTask;
        }
        return;
      }

      const d = dist(playerFlute, dateFlute);
      if (d < 62) {
        const relSpeed = Math.hypot(
          playerFlute.vx - dateFlute.vx,
          playerFlute.vy - dateFlute.vy,
        );
        if (relSpeed < 240) {
          completedTask = this.markComplete(task) ?? completedTask;
          npcRemark = 'Clink! What a delicate, entirely human wrist.';
          tone = 'impressed';
          toastText = 'Cheers! Gentle Toast!';
        } else {
          suspicionDelta += 10;
          npcRemark = 'Whoa! That was a very aggressive toast!';
          tone = 'suspicious';
          toastText = 'Careful! Too fast! +10%';
        }
      }
    };

    if (this.scenarioId === 'interview') {
      checkHandshake(this.findTask('handshake'));

      const sitTask = this.findTask('sit');
      const chair = props.find((p) => p.kind === 'chair');
      if (chair) {
        const overChair =
          Math.abs(coat.bottom.x - chair.x) < 75 && Math.abs(coat.tiltDeg) < 25;
        if (overChair) {
          shouldSeatCoat = true;
          if (sitTask && !sitTask.completed) {
            this.sitTimer += dt;
            sitTask.progress = clamp(this.sitTimer / 1.5, 0, 1);
            if (this.sitTimer >= 1.5) {
              completedTask = this.markComplete(sitTask) ?? completedTask;
              npcRemark = 'Textbook posture. Barely any rustling.';
              tone = 'impressed';
              toastText = 'Seated Normally!';
            }
          }
        } else if (sitTask && !sitTask.completed) {
          this.sitTimer = Math.max(0, this.sitTimer - dt * 0.4);
          sitTask.progress = clamp(this.sitTimer / 1.5, 0, 1);
        }
      }

      checkPourWater(this.findTask('pour_water'));
      checkSignContract(this.findTask('sign_contract'));

      const qTask = this.findTask('hr_questions');
      if (qTask && !qTask.completed && !dialogueActive) {
        this.dialogueCooldown -= dt;
        if (this.dialogueCooldown <= 0 && ctx.elapsedSec >= 3.5) {
          shouldSpawnDialogue = true;
          this.dialogueCooldown = 7.0;
        }
      }
    } else if (this.scenarioId === 'grocery') {
      const beltZone = props.find((p) => p.kind === 'conveyor_zone');
      const beltTask = this.findTask('belt_groceries');

      if (beltZone) {
        const normalOnBelt = props.filter(
          (p) => NORMAL_GROCERY_KINDS.has(p.kind) && isInsideZone(p, beltZone, 32, 65),
        );
        if (beltTask && !beltTask.completed) {
          beltTask.progress = clamp(normalOnBelt.length / 3, 0, 1);
          if (normalOnBelt.length >= 3) {
            completedTask = this.markComplete(beltTask) ?? completedTask;
            npcRemark = 'Normal items. Nice. Thank you for not making it weird.';
            tone = 'impressed';
            toastText = 'Groceries Scanned!';
          }
        }

        const chicken = props.find((p) => p.kind === 'chicken');
        if (
          chicken &&
          isInsideZone(chicken, beltZone, 24, 60) &&
          this.chickenPenaltyCooldown <= 0
        ) {
          suspicionDelta += 12;
          npcRemark = 'Sir, that rotisserie chicken is already half-licked. Not on the belt.';
          tone = 'alarmed';
          toastText = 'FORBIDDEN CHICKEN! +12%';
          telemetryNote = 'Attempted to purchase an unauthorized open rotisserie chicken.';
          this.chickenPenaltyCooldown = 4.0;
        }
      }

      const cardTask = this.findTask('tap_card');
      const card = props.find((p) => p.kind === 'credit_card');
      const reader = props.find((p) => p.kind === 'card_reader');
      if (cardTask && !cardTask.completed && card && reader) {
        if (dist(card, reader) < 58) {
          this.cardTapTimer += dt;
          cardTask.progress = clamp(this.cardTapTimer / 0.5, 0, 1);
          if (this.cardTapTimer >= 0.5) {
            completedTask = this.markComplete(cardTask) ?? completedTask;
            npcRemark = 'Beep. Approved. Definitely a real bank account.';
            tone = 'impressed';
            toastText = 'Card Approved!';
          }
        } else {
          this.cardTapTimer = Math.max(0, this.cardTapTimer - dt * 0.5);
          cardTask.progress = clamp(this.cardTapTimer / 0.5, 0, 1);
        }
      }

      const bagTask = this.findTask('pack_bag');
      const bag = props.find((p) => p.kind === 'paper_bag');
      const eggs = props.find((p) => p.kind === 'eggs');
      if (bagTask && !bagTask.completed && bag && eggs) {
        if (eggs.broken) {
          if (!this.eggsBrokenHandled) {
            this.eggsBrokenHandled = true;
            bagTask.failed = true;
            suspicionDelta += 20;
            npcRemark = 'Oh. You pulverized the eggs. Clean-up on Lane 4.';
            tone = 'alarmed';
            toastText = 'EGGS CRUSHED! +20%';
            telemetryNote = 'Crushed an entire carton of eggs during routine bagging.';
            failedTask = bagTask;
          }
          this.eggsRecoveryTimer += dt;
          const othersInBag = props.filter(
            (p) => NORMAL_GROCERY_KINDS.has(p.kind) && dist(p, bag) < 75,
          ).length;
          if (this.eggsRecoveryTimer >= 1.8 || othersInBag >= 1) {
            completedTask = this.markComplete(bagTask) ?? completedTask;
          }
        } else {
          const eggsInBag = dist(eggs, bag) < 75;
          const otherInBag = props.some(
            (p) => NORMAL_GROCERY_KINDS.has(p.kind) && dist(p, bag) < 75,
          );
          const count = (eggsInBag ? 1 : 0) + (otherInBag ? 1 : 0);
          bagTask.progress = clamp(count / 2, 0, 1);
          if (eggsInBag && otherInBag) {
            completedTask = this.markComplete(bagTask) ?? completedTask;
            npcRemark = 'Zero cracked shells. You pack like a surgeon.';
            tone = 'impressed';
            toastText = 'Bag Packed Intact!';
          }
        }
      }

      const talkTask = this.findTask('weather_talk');
      if (talkTask && !talkTask.completed) {
        if (!this.coinRolled && (this.activeTaskIndex >= 3 || ctx.elapsedSec >= 10)) {
          this.coinRolled = true;
          shouldRollCoin = true;
        }
        if (!dialogueActive) {
          this.dialogueCooldown -= dt;
          if (this.dialogueCooldown <= 0 && ctx.elapsedSec >= 4.0) {
            shouldSpawnDialogue = true;
            this.dialogueCooldown = 7.0;
          }
        }
      }
    } else if (this.scenarioId === 'date') {
      const chairTask = this.findTask('pull_chair');
      const dateChair = props.find((p) => p.kind === 'date_chair');
      if (dateChair) {
        if (this.dateChairStartX === null) {
          this.dateChairStartX = dateChair.x;
        }
        if (chairTask && !chairTask.completed) {
          const moved = Math.abs(dateChair.x - this.dateChairStartX);
          if (Math.abs(dateChair.vx) >= 420 && this.dateChairWarnCooldown <= 0) {
            suspicionDelta += 8;
            npcRemark = 'Whoa! Did you just launch my chair toward the coat check?';
            tone = 'suspicious';
            toastText = 'Chair Flung! +8%';
            telemetryNote = 'Flung romantic date\'s chair at alarming horizontal speed.';
            this.dateChairWarnCooldown = 2.5;
          } else {
            chairTask.progress = clamp(moved / 45, 0, 1);
            if (moved >= 45 && Math.abs(dateChair.vx) < 420) {
              completedTask = this.markComplete(chairTask) ?? completedTask;
              npcRemark = 'Such a gentleman! Not even one chair thrown.';
              tone = 'impressed';
              toastText = 'Chair Pulled Gently!';
            }
          }
        }
      }

      checkToast(this.findTask('toast_champagne'));

      const pastaTask = this.findTask('eat_spaghetti');
      const fork = props.find((p) => p.kind === 'fork');
      const spaghetti = props.find((p) => p.kind === 'spaghetti');
      if (pastaTask && !pastaTask.completed && fork && spaghetti) {
        if (dist(fork, spaghetti) < 72) {
          this.hasSpaghettiOnFork = true;
        }
        const mouthPos = { x: coat.top.x, y: coat.top.y + 8 };
        if (this.hasSpaghettiOnFork && dist(fork, mouthPos) < 95) {
          this.hasSpaghettiOnFork = false;
          this.spaghettiBites += 1;
          pastaTask.progress = clamp(this.spaghettiBites / 2, 0, 1);
          if (this.spaghettiBites >= 2) {
            completedTask = this.markComplete(pastaTask) ?? completedTask;
            npcRemark = 'Look at you using cutlery like a real adult!';
            tone = 'impressed';
            toastText = 'Spaghetti Eaten!';
          } else {
            toastText = 'Nice bite! (1/2)';
          }
        }
      }

      const cheeseTask = this.findTask('cheese_wheel');
      const activeIsCheese = this.tasks[this.activeTaskIndex]?.id === 'cheese_wheel';
      if (cheeseTask && !cheeseTask.completed) {
        if (!this.cheeseWheelSpawned && activeIsCheese) {
          this.cheeseWheelSpawned = true;
          shouldSpawnCheeseWheel = true;
          npcRemark = 'Oops! The waiter just dropped a whole wheel of Gruyère!';
          tone = 'suspicious';
          toastText = 'RESIST THE CHEESE! (7s)';
        }
        if (this.cheeseWheelSpawned) {
          const cheese = props.find((p) => p.kind === 'cheese_wheel');
          if (cheese && dist(cheese, coat.top) < 88 && this.cheeseWarnCooldown <= 0) {
            suspicionDelta += 14;
            npcRemark = 'Hugh, please put the floor cheese down!';
            tone = 'alarmed';
            toastText = 'NO FLOOR CHEESE! +14%';
            telemetryNote = 'Attempted to consume a whole fallen wheel of Gruyère.';
            this.cheeseWarnCooldown = 2.0;
          }
          this.cheeseSurvivalTimer += dt;
          cheeseTask.progress = clamp(this.cheeseSurvivalTimer / 7, 0, 1);
          if (this.cheeseSurvivalTimer >= 7) {
            completedTask = this.markComplete(cheeseTask) ?? completedTask;
            npcRemark = 'Remarkable self-control around dairy.';
            tone = 'impressed';
            toastText = 'Survived Cheese Wheel!';
          }
        }
      }

      // Optional mid-date banter before goodbye
      const firstFourDone = this.tasks
        .slice(0, 4)
        .every((t) => t.completed);
      const goodbyeTask = this.findTask('goodbye_compliment');
      if (firstFourDone && goodbyeTask && !goodbyeTask.completed) {
        if (!this.goodbyeTriggered && !dialogueActive) {
          this.goodbyeTriggered = true;
          shouldSpawnDialogue = true;
          dialogueSpecificId = 'date_goodbye';
        } else if (this.goodbyeTriggered && !this.goodbyeAnswered && !dialogueActive) {
          this.dialogueCooldown -= dt;
          if (this.dialogueCooldown <= 0) {
            shouldSpawnDialogue = true;
            dialogueSpecificId = 'date_goodbye';
            this.dialogueCooldown = 4.0;
          }
        }
      } else if (!dialogueActive && !firstFourDone) {
        this.dialogueCooldown -= dt;
        if (this.dialogueCooldown <= 0 && ctx.elapsedSec >= 6.0) {
          shouldSpawnDialogue = true;
          this.dialogueCooldown = 11.0;
        }
      }
    } else {
      // Endless rotating exam waves
      checkHandshake(this.findTask('handshake'));
      checkPourWater(this.findTask('pour_water'));
      checkSignContract(this.findTask('sign_contract'));
      checkToast(this.findTask('toast_champagne'));

      const qTask = this.findTask('hr_questions');
      if (qTask && !qTask.completed && !dialogueActive) {
        this.dialogueCooldown -= dt;
        if (this.dialogueCooldown <= 0 && ctx.elapsedSec >= 2.5) {
          shouldSpawnDialogue = true;
          this.dialogueCooldown = Math.max(2.6, 5.2 - this.endlessWave * 0.4);
        }
      }

      if (this.tasks.every((t) => t.completed)) {
        this.advanceEndlessWave();
        waveAdvanced = true;
        toastText = `Wave ${this.endlessWave}! Faster!`;
        npcRemark = `Acceptable. Advancing to Humanity Audit Wave ${this.endlessWave}.`;
        tone = 'neutral';
      }
    }

    this.recomputeActiveIndex();

    const allTasksCompleted =
      this.scenarioId !== 'endless' && this.tasks.every((t) => t.completed);

    return {
      tasks: this.tasks,
      activeTaskIndex: this.activeTaskIndex,
      allTasksCompleted,
      completedTask,
      failedTask,
      suspicionDelta,
      npcRemark,
      tone,
      toastText,
      telemetryNote,
      shouldSeatCoat,
      shouldSpawnDialogue,
      dialogueSpecificId,
      shouldRollCoin,
      shouldSpawnCheeseWheel,
      endlessWave: this.endlessWave,
      waveAdvanced,
    };
  }
}
