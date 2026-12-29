export interface Vec2 {
  x: number;
  y: number;
}

export type ScenarioId = 'interview' | 'grocery' | 'date' | 'endless';

export type RaccoonId = 'bottom' | 'middle' | 'top';

export type RaccoonMood =
  | 'calm'
  | 'sweating'
  | 'feral_shiny'
  | 'feral_snack'
  | 'feral_sneeze'
  | 'feral_bickering'
  | 'panicking';

export type FeralType = 'shiny' | 'snack' | 'sneeze' | 'bickering';

export type GamePhase = 'title' | 'playing' | 'exploding' | 'scorecard';

export type NpcExpression = 'polite' | 'squint' | 'concerned' | 'dread' | 'security';

export type SpeechTone = 'neutral' | 'suspicious' | 'impressed' | 'alarmed';

export type HandSide = 'left' | 'right';

export interface BodyPose {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  angvel: number;
}

export interface ScatteredRaccoon {
  id: RaccoonId;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  color: string;
}

export interface TrenchCoatState {
  bottom: BodyPose;
  middle: BodyPose;
  top: BodyPose;
  leftShoulder: Vec2;
  leftElbow: Vec2;
  leftHand: BodyPose;
  rightShoulder: Vec2;
  rightElbow: Vec2;
  rightHand: BodyPose;
  fedora: BodyPose & { detached: boolean; worn: boolean };
  buttonsIntact: number; // 0..3
  tailOut: boolean;
  tiltDeg: number;
  shushTimer: number;
  eyesPeekTimer: number;
  bulgeOffset: Vec2;
  coatExploded: boolean;
  scatteredRaccoons: ScatteredRaccoon[];
  isSeated: boolean;
  waddlePhase: number;
  leftGrabId: string | null;
  rightGrabId: string | null;
}

export type PropKind =
  | 'mug'
  | 'pitcher'
  | 'water_cup'
  | 'pen'
  | 'stapler'
  | 'lamp'
  | 'chair'
  | 'contract'
  | 'hand_npc'
  | 'milk'
  | 'bread'
  | 'tax_forms'
  | 'chicken'
  | 'credit_card'
  | 'card_reader'
  | 'eggs'
  | 'paper_bag'
  | 'coin'
  | 'conveyor_zone'
  | 'date_chair'
  | 'champagne_player'
  | 'champagne_date'
  | 'fork'
  | 'spaghetti'
  | 'cheese_wheel'
  | 'candle';

export interface PropState {
  id: string;
  kind: PropKind;
  label: string;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  radius?: number;
  grabbable: boolean;
  breakable: boolean;
  broken: boolean;
  breakThreshold: number;
  shiny?: boolean;
  snack?: boolean;
  isStatic?: boolean;
  isSensor?: boolean;
  grabbedBy: HandSide | null;
  color: string;
  accentColor: string;
  fillLevel?: number; // 0..1 for pitcher/cup/flute
  liquidColor?: string;
  health?: number;
  meta?: Record<string, number | boolean | string>;
}

export interface LiquidDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  age: number;
  maxAge: number;
}

export type ParticleShape =
  | 'shard'
  | 'paper'
  | 'sparkle'
  | 'sweat'
  | 'confetti'
  | 'crumb'
  | 'button'
  | 'dust';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
  age: number;
  maxAge: number;
  shape: ParticleShape;
}

export interface FloatingToast {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface FeralEvent {
  id: number;
  type: FeralType;
  targetRaccoon: RaccoonId;
  intensity: number; // 0..1
  timeLeft: number;
  maxTime: number;
  targetPropId?: string;
  targetPos?: Vec2;
  shushesNeeded: number;
  shushesDone: number;
  /** For sneeze: sweet spot window normalized 0..1 */
  rhythmWindowStart?: number;
  rhythmWindowEnd?: number;
  label: string;
}

export interface DialogueChoice {
  id: string;
  text: string;
  kind: 'normal' | 'awkward' | 'feral';
  suspicionDelta: number;
  npcReply: string;
  telemetryNote?: string;
}

export interface DialoguePrompt {
  id: string;
  question: string;
  timeLeft: number;
  maxTime: number;
  choices: [DialogueChoice, DialogueChoice, DialogueChoice];
  scenarioId: ScenarioId;
}

export interface NpcState {
  name: string;
  role: string;
  x: number;
  y: number;
  expression: NpcExpression;
  speechText: string;
  speechTimer: number;
  speechTone: SpeechTone;
  wetness: number; // 0..1
  jacketColor: string;
  hairColor: string;
  skinTone: string;
  handTarget?: Vec2;
}

export interface TaskItem {
  id: string;
  title: string;
  hint: string;
  completed: boolean;
  failed?: boolean;
  progress: number; // 0..1
}

export interface PhysicsImpactEvent {
  propId: string;
  propKind: PropKind;
  propLabel: string;
  impulse: number;
  x: number;
  y: number;
  shattered: boolean;
  hitNpc?: boolean;
}

export interface TelemetryLog {
  scenarioId: ScenarioId;
  scenarioTitle: string;
  won: boolean;
  finalSuspicion: number;
  humanityScore: number; // 0..100
  durationSec: number;
  tasksCompleted: number;
  totalTasks: number;
  incidents: string[];
  mugsShattered: number;
  chairsTipped: number;
  buttonsPopped: number;
  fedoraDrops: number;
  feralShushes: number;
  feralFails: number;
  spillsOnNpc: number;
  awkwardAnswers: number;
  feralAnswers: number;
  catches: number;
  peakAngularVelocity: number;
  peakChaosReason: string;
}

export interface ChaosSnapshot {
  dataUrl: string | null;
  score: number;
  timestamp: number;
  caption: string;
}

export interface InputState {
  moveLeft: boolean;
  moveRight: boolean;
  mouseWorld: Vec2;
  grabRight: boolean;
  grabLeft: boolean;
  shushJustPressed: boolean;
  dialoguePick: 0 | 1 | 2 | null;
}

export interface SignatureStroke {
  points: Vec2[];
}

export interface WorldBounds {
  width: number;  // Logical world width (1280)
  height: number; // Logical world height (720)
  floorY: number; // Floor Y coordinate (640)
  deskX: number;
  deskY: number;
  deskWidth: number;
  deskHeight: number;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  subtitle: string;
  venue: string;
  npcName: string;
  npcRole: string;
  npcColors: { jacket: string; hair: string; skin: string };
  brief: string;
  difficultyLabel: string;
  tasks: Omit<TaskItem, 'completed' | 'progress'>[];
}

export interface GameState {
  phase: GamePhase;
  scenarioId: ScenarioId;
  scenarioTitle: string;
  venue: string;
  elapsedSec: number;
  suspicion: number; // 0..100
  suspicionDeltaFlash: number;
  worldBounds: WorldBounds;
  coat: TrenchCoatState;
  props: PropState[];
  droplets: LiquidDroplet[];
  particles: Particle[];
  toasts: FloatingToast[];
  npc: NpcState;
  tasks: TaskItem[];
  activeTaskIndex: number;
  feralEvent: FeralEvent | null;
  raccoonMoods: Record<RaccoonId, RaccoonMood>;
  dialogue: DialoguePrompt | null;
  signatureStrokes: SignatureStroke[];
  telemetry: TelemetryLog;
  chaosSnapshot: ChaosSnapshot;
  explosionTimer: number;
  cameraShake: number;
  muted: boolean;
  endlessWave: number;
}

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const FLOOR_Y = 636;
export const DESK_Y = 472;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
