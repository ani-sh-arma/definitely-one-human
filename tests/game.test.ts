import { describe, expect, it } from 'vitest';
import {
  buildIncidentBullets,
  buildShareText,
  ChaosCaptureManager,
  clampSuspicion,
  computeHumanityScore,
  computeVerdictStamp,
} from '../src/gameplay/chaosCapture.ts';
import {
  createDialoguePrompt,
  DIALOGUE_BANK,
  evaluateDialogueChoice,
  evaluateDialogueTimeout,
} from '../src/gameplay/dialogue.ts';
import { FeralInstinctController } from '../src/gameplay/instincts.ts';
import {
  getWorldBounds,
  SCENARIO_ORDER,
  SCENARIOS,
  ScenarioManager,
} from '../src/gameplay/scenarios.ts';
import { createScenarioPropBlueprints } from '../src/physics/props.ts';
import { initRapier, PhysicsWorld } from '../src/physics/world.ts';
import type {
  InputState,
  PropState,
  TelemetryLog,
  TrenchCoatState,
} from '../src/types.ts';

function makeCoat(overrides: Partial<TrenchCoatState> = {}): TrenchCoatState {
  const basePose = { x: 360, y: 580, angle: 0, vx: 0, vy: 0, angvel: 0 };
  return {
    bottom: { ...basePose, y: 585 },
    middle: { ...basePose, y: 510 },
    top: { ...basePose, y: 445 },
    leftShoulder: { x: 332, y: 490 },
    leftElbow: { x: 318, y: 525 },
    leftHand: { ...basePose, x: 325, y: 555 },
    rightShoulder: { x: 388, y: 490 },
    rightElbow: { x: 425, y: 485 },
    rightHand: { ...basePose, x: 465, y: 480 },
    fedora: { ...basePose, y: 410, detached: false, worn: true },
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
    ...overrides,
  };
}

function makeProp(overrides: Partial<PropState> & Pick<PropState, 'id' | 'kind'>): PropState {
  return {
    label: overrides.kind,
    x: 600,
    y: 450,
    angle: 0,
    vx: 0,
    vy: 0,
    width: 40,
    height: 40,
    grabbable: true,
    breakable: false,
    broken: false,
    breakThreshold: 5,
    grabbedBy: null,
    color: '#D4B98C',
    accentColor: '#1B1A17',
    ...overrides,
  };
}

function makeTelemetry(overrides: Partial<TelemetryLog> = {}): TelemetryLog {
  return {
    scenarioId: 'interview',
    scenarioTitle: 'The Job Interview (Synergy Corp · Floor 14)',
    won: true,
    finalSuspicion: 18,
    humanityScore: 86,
    durationSec: 72,
    tasksCompleted: 5,
    totalTasks: 5,
    incidents: [],
    mugsShattered: 0,
    chairsTipped: 0,
    buttonsPopped: 0,
    fedoraDrops: 0,
    feralShushes: 2,
    feralFails: 0,
    spillsOnNpc: 0,
    awkwardAnswers: 0,
    feralAnswers: 0,
    catches: 0,
    peakAngularVelocity: 1.2,
    peakChaosReason: 'Adequate human conduct.',
    ...overrides,
  };
}

describe('Suspicion Clamping & Scorecard Telemetry', () => {
  it('clamps suspicion cleanly within 0..100 and handles non-finite inputs', () => {
    expect(clampSuspicion(-25)).toBe(0);
    expect(clampSuspicion(0)).toBe(0);
    expect(clampSuspicion(42.5)).toBe(42.5);
    expect(clampSuspicion(137)).toBe(100);
    expect(clampSuspicion(Number.NaN)).toBe(0);
    expect(clampSuspicion(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('computes high humanity scores for clean wins and low scores for chaotic losses', () => {
    const cleanWin = makeTelemetry({ won: true, finalSuspicion: 10, tasksCompleted: 5, totalTasks: 5, catches: 1 });
    const chaoticLoss = makeTelemetry({
      won: false,
      finalSuspicion: 100,
      tasksCompleted: 1,
      totalTasks: 5,
      mugsShattered: 3,
      buttonsPopped: 3,
      fedoraDrops: 2,
      spillsOnNpc: 2,
      feralAnswers: 2,
    });

    const cleanScore = computeHumanityScore(cleanWin);
    const lossScore = computeHumanityScore(chaoticLoss);

    expect(cleanScore).toBeGreaterThanOrEqual(82);
    expect(cleanScore).toBeLessThanOrEqual(100);
    expect(lossScore).toBeGreaterThanOrEqual(0);
    expect(lossScore).toBeLessThan(30);

    expect(computeVerdictStamp({ ...cleanWin, humanityScore: cleanScore }).verdict).toBe(
      'CERTIFIED PROBABLY HUMAN',
    );
    expect(computeVerdictStamp({ ...chaoticLoss, humanityScore: lossScore }).verdict).toBe(
      'DEFINITELY THREE RACCOONS',
    );
  });

  it('always produces 4–6 incident bullets and a shareable social summary', () => {
    const cleanBullets = buildIncidentBullets(makeTelemetry());
    expect(cleanBullets.length).toBeGreaterThanOrEqual(4);
    expect(cleanBullets.length).toBeLessThanOrEqual(6);

    const messy = makeTelemetry({
      won: false,
      finalSuspicion: 100,
      mugsShattered: 2,
      fedoraDrops: 1,
      spillsOnNpc: 1,
      feralAnswers: 1,
      incidents: ['Attempted to eat the office stapler.'],
    });
    const messyBullets = buildIncidentBullets(messy);
    expect(messyBullets.some((b) => b.includes('stapler'))).toBe(true);
    expect(messyBullets.length).toBeGreaterThanOrEqual(4);

    const shareText = buildShareText(messy);
    expect(shareText).toContain('Definitely One Human');
    expect(shareText).toContain('Humanity Score:');
    expect(shareText).toContain('•');
  });

  it('tracks peak chaos score and throttles snapshots cleanly in ChaosCaptureManager', () => {
    const mgr = new ChaosCaptureManager();
    const first = mgr.maybeCapture(
      null,
      { angularVelocity: 2, tiltDeg: 10, brokenCount: 0, fedoraDropped: false, coatExploded: false, caption: 'Mild wobble' },
      1000,
    );
    expect(first.score).toBeGreaterThan(0);
    expect(first.caption).toBe('Mild wobble');

    // Too soon (<400ms) -> ignored
    const throttled = mgr.maybeCapture(
      null,
      { angularVelocity: 8, tiltDeg: 40, brokenCount: 2, fedoraDropped: true, coatExploded: false, caption: 'Huge crash' },
      1200,
    );
    expect(throttled.caption).toBe('Mild wobble');

    // After throttle window -> replaces peak
    const peak = mgr.maybeCapture(
      null,
      { angularVelocity: 8, tiltDeg: 40, brokenCount: 2, fedoraDropped: true, coatExploded: false, caption: 'Huge crash' },
      1600,
    );
    expect(peak.caption).toBe('Huge crash');
    expect(peak.score).toBeGreaterThan(first.score);
  });
});

describe('Dialogue Scoring & Prompts', () => {
  it('provides rich dialogue pools for every scenario and scores normal/awkward/feral choices', () => {
    for (const id of SCENARIO_ORDER) {
      expect(DIALOGUE_BANK[id].length).toBeGreaterThanOrEqual(4);
      const used = new Set<string>();
      const prompt = createDialoguePrompt(id, used);
      expect(prompt.choices).toHaveLength(3);
      expect(prompt.timeLeft).toBe(prompt.maxTime);
      expect(used.has(prompt.id)).toBe(true);

      const normalIdx = prompt.choices.findIndex((c) => c.kind === 'normal') as 0 | 1 | 2;
      const awkwardIdx = prompt.choices.findIndex((c) => c.kind === 'awkward') as 0 | 1 | 2;
      const feralIdx = prompt.choices.findIndex((c) => c.kind === 'feral') as 0 | 1 | 2;

      const normalEval = evaluateDialogueChoice(prompt, normalIdx);
      const awkwardEval = evaluateDialogueChoice(prompt, awkwardIdx);
      const feralEval = evaluateDialogueChoice(prompt, feralIdx);

      expect(normalEval.suspicionDelta).toBeLessThanOrEqual(0);
      expect(normalEval.isFeral).toBe(false);
      expect(awkwardEval.isAwkward).toBe(true);
      expect(awkwardEval.suspicionDelta).toBeGreaterThanOrEqual(10);
      expect(feralEval.isFeral).toBe(true);
      expect(feralEval.suspicionDelta).toBeGreaterThanOrEqual(22);

      const timeoutEval = evaluateDialogueTimeout(prompt);
      expect(timeoutEval.suspicionDelta).toBe(16);
      expect(timeoutEval.telemetryNote.length).toBeGreaterThan(0);
    }
  });
});

describe('Feral Instinct Interruptions & Shush Counterplay', () => {
  it('triggers shiny pull, clears via SPACE shushes, and penalizes spam shushes', () => {
    const ctrl = new FeralInstinctController('interview');
    const bounds = getWorldBounds('interview');
    const coat = makeCoat();
    const pen = makeProp({ id: 'pen', kind: 'pen', x: 715, y: 460, shiny: true });

    // Spamming shush with no active event raises suspicion
    const spam = ctrl.handleShush(coat);
    expect(spam.isSpam).toBe(true);
    expect(spam.suspicionDelta).toBe(5);

    // Force shiny distraction and verify magnetic pull vector toward pen
    const ev = ctrl.forceTrigger('shiny', [pen], coat, bounds);
    expect(ev.type).toBe('shiny');
    const upd = ctrl.update(0.1, 10, 20, [pen], coat, bounds, false);
    expect(upd.armPull).not.toBeNull();
    expect(upd.armPull!.x).toBeGreaterThan(0);

    const moods = ctrl.getRaccoonMoods(20, 0, coat);
    expect(moods.middle).toBe('feral_shiny');

    // Clear with required shushes
    const firstShush = ctrl.handleShush(coat);
    expect(firstShush.clearedEvent).toBeNull();
    const secondShush = ctrl.handleShush(coat);
    expect(secondShush.clearedEvent?.type).toBe('shiny');
    expect(secondShush.suspicionDelta).toBeLessThanOrEqual(0);
  });

  it('rewards hitting the sneeze rhythm window and penalizes letting it expire', () => {
    const ctrl = new FeralInstinctController('date');
    const bounds = getWorldBounds('date');
    const coat = makeCoat();

    ctrl.forceTrigger('sneeze', [], coat, bounds);
    // Advance into sweet spot (0.45..0.82 of 4.0s => 2.2s elapsed)
    ctrl.update(2.2, 12, 15, [], coat, bounds, false);
    const hit = ctrl.handleShush(coat);
    expect(hit.clearedEvent?.type).toBe('sneeze');
    expect(hit.suspicionDelta).toBe(-4);

    // Now let another sneeze expire completely
    ctrl.forceTrigger('sneeze', [], coat, bounds);
    const expired = ctrl.update(4.5, 20, 15, [], coat, bounds, false);
    expect(expired.expiredEvent?.type).toBe('sneeze');
    expect(expired.suspicionDelta).toBe(18);
  });
});

describe('Scenario Task State Machines', () => {
  it('completes all 5 Job Interview tasks cleanly', () => {
    const mgr = new ScenarioManager('interview');
    expect(mgr.getTasks()).toHaveLength(5);

    const handNpc = makeProp({ id: 'hand_npc', kind: 'hand_npc', x: 780, y: 402, isStatic: true, isSensor: true });
    const chair = makeProp({ id: 'chair', kind: 'chair', x: 395, y: 580 });
    const waterCup = makeProp({ id: 'water_cup', kind: 'water_cup', x: 665, y: 446, fillLevel: 0 });
    const props = [handNpc, chair, waterCup];

    // 1. Handshake pump
    for (let i = 0; i < 12; i++) {
      const yOffset = i % 2 === 0 ? -18 : 18;
      const coat = makeCoat({
        rightHand: { x: 775, y: 402 + yOffset, angle: 0, vx: 0, vy: yOffset * 4, angvel: 0 },
      });
      mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 1 + i * 0.1 });
    }
    expect(mgr.getTasks().find((t) => t.id === 'handshake')?.completed).toBe(true);

    // 2. Sit upright over chair
    for (let i = 0; i < 18; i++) {
      const coat = makeCoat({
        bottom: { x: 395, y: 575, angle: 0, vx: 0, vy: 0, angvel: 0 },
        tiltDeg: 4,
      });
      const res = mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 3 + i * 0.1 });
      expect(res.shouldSeatCoat).toBe(true);
    }
    expect(mgr.getTasks().find((t) => t.id === 'sit')?.completed).toBe(true);

    // 3. Pour water
    waterCup.fillLevel = 0.52;
    mgr.update(0.1, { coat: makeCoat(), props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 6 });
    expect(mgr.getTasks().find((t) => t.id === 'pour_water')?.completed).toBe(true);

    // 4. Sign contract
    mgr.update(0.1, {
      coat: makeCoat(),
      props,
      signatureStrokes: [{ points: [{ x: 600, y: 468 }, { x: 660, y: 468 }, { x: 710, y: 468 }] }],
      dialogueActive: false,
      suspicion: 0,
      elapsedSec: 7,
    });
    expect(mgr.getTasks().find((t) => t.id === 'sign_contract')?.completed).toBe(true);

    // 5. Answer 3 HR questions
    mgr.notifyDialogueAnswered('int_weakness');
    mgr.notifyDialogueAnswered('int_5year');
    const last = mgr.notifyDialogueAnswered('int_401k');
    expect(last.taskCompleted?.id).toBe('hr_questions');
    expect(last.allCompleted).toBe(true);
  });

  it('handles Grocery Checkout belt, card tap, egg packing, and weather talk', () => {
    const mgr = new ScenarioManager('grocery');
    const belt = makeProp({ id: 'conveyor_zone', kind: 'conveyor_zone', x: 700, y: 450, width: 260, height: 44, isStatic: true, isSensor: true });
    const milk = makeProp({ id: 'milk', kind: 'milk', x: 660, y: 445 });
    const bread = makeProp({ id: 'bread', kind: 'bread', x: 700, y: 445 });
    const tax = makeProp({ id: 'tax_forms', kind: 'tax_forms', x: 740, y: 445 });
    const card = makeProp({ id: 'credit_card', kind: 'credit_card', x: 775, y: 442 });
    const reader = makeProp({ id: 'card_reader', kind: 'card_reader', x: 775, y: 440, isStatic: true, isSensor: true });
    const eggs = makeProp({ id: 'eggs', kind: 'eggs', x: 840, y: 435 });
    const bag = makeProp({ id: 'paper_bag', kind: 'paper_bag', x: 840, y: 434, width: 72, height: 76 });
    const props = [belt, milk, bread, tax, card, reader, eggs, bag];

    // Update enough to satisfy belt + card tap
    for (let i = 0; i < 8; i++) {
      mgr.update(0.1, { coat: makeCoat(), props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 1 + i * 0.1 });
    }
    expect(mgr.getTasks().find((t) => t.id === 'belt_groceries')?.completed).toBe(true);
    expect(mgr.getTasks().find((t) => t.id === 'tap_card')?.completed).toBe(true);

    // Move milk near paper bag with intact eggs
    milk.x = 835;
    milk.y = 435;
    mgr.update(0.1, { coat: makeCoat(), props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 3 });
    expect(mgr.getTasks().find((t) => t.id === 'pack_bag')?.completed).toBe(true);

    // Answer 2 weather questions
    mgr.notifyDialogueAnswered('groc_weather');
    const finalRes = mgr.notifyDialogueAnswered('groc_bag');
    expect(finalRes.allCompleted).toBe(true);
  });

  it('completes Fancy First Date tasks including champagne toast, spaghetti, cheese survival, and goodbye', () => {
    const mgr = new ScenarioManager('date');
    const chair = makeProp({ id: 'date_chair', kind: 'date_chair', x: 825, y: 580 });
    const flute1 = makeProp({ id: 'champagne_player', kind: 'champagne_player', x: 640, y: 430 });
    const flute2 = makeProp({ id: 'champagne_date', kind: 'champagne_date', x: 675, y: 430 });
    const fork = makeProp({ id: 'fork', kind: 'fork', x: 640, y: 454 });
    const spaghetti = makeProp({ id: 'spaghetti', kind: 'spaghetti', x: 640, y: 454 });
    const props = [chair, flute1, flute2, fork, spaghetti];

    // Establish initial chair X then move gently >= 45px
    mgr.update(0.1, { coat: makeCoat(), props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 0.2 });
    chair.x = 880;
    chair.vx = 100;
    mgr.update(0.1, { coat: makeCoat(), props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 0.4 });
    expect(mgr.getTasks().find((t) => t.id === 'pull_chair')?.completed).toBe(true);
    expect(mgr.getTasks().find((t) => t.id === 'toast_champagne')?.completed).toBe(true);

    // Eat 2 spaghetti bites (dip -> mouth twice)
    const coat = makeCoat();
    for (let bite = 0; bite < 2; bite++) {
      fork.x = spaghetti.x;
      fork.y = spaghetti.y;
      mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 2 + bite });
      fork.x = coat.top.x;
      fork.y = coat.top.y;
      mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 2.5 + bite });
    }
    expect(mgr.getTasks().find((t) => t.id === 'eat_spaghetti')?.completed).toBe(true);

    // Cheese wheel spawn + 7s survival -> immediately triggers goodbye compliment
    const cheeseStart = mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: false, suspicion: 0, elapsedSec: 5 });
    expect(cheeseStart.shouldSpawnCheeseWheel).toBe(true);
    let sawGoodbyePrompt = false;
    for (let i = 0; i < 72; i++) {
      const stepRes = mgr.update(0.1, { coat, props, signatureStrokes: [], dialogueActive: sawGoodbyePrompt, suspicion: 0, elapsedSec: 6 + i * 0.1 });
      if (stepRes.shouldSpawnDialogue && stepRes.dialogueSpecificId === 'date_goodbye') {
        sawGoodbyePrompt = true;
      }
    }
    expect(mgr.getTasks().find((t) => t.id === 'cheese_wheel')?.completed).toBe(true);
    expect(sawGoodbyePrompt).toBe(true);

    const done = mgr.notifyDialogueAnswered('date_goodbye');
    expect(done.allCompleted).toBe(true);
  });
});

describe('Rapier2D PhysicsWorld Integration', () => {
  it('initializes Rapier2D, steps the 3-raccoon trench coat, and explodes into 3 scattered raccoons', async () => {
    await initRapier();
    for (const id of SCENARIO_ORDER) {
      const bounds = getWorldBounds(id);
      expect(createScenarioPropBlueprints(id, bounds).length).toBeGreaterThan(4);
      expect(SCENARIOS[id].title.length).toBeGreaterThan(0);
    }

    const bounds = getWorldBounds('interview');
    const world = new PhysicsWorld('interview', bounds);

    const input: InputState = {
      moveLeft: false,
      moveRight: true,
      mouseWorld: { x: 640, y: 420 },
      grabRight: false,
      grabLeft: false,
      shushJustPressed: false,
      dialoguePick: null,
    };

    let lastStep = world.step(1 / 60, input, null, { x: 885, y: 414 });
    for (let i = 0; i < 20; i++) {
      lastStep = world.step(1 / 60, input, null, { x: 885, y: 414 });
    }
    expect(lastStep.coat.coatExploded).toBe(false);
    expect(lastStep.coat.buttonsIntact).toBeGreaterThanOrEqual(0);
    expect(lastStep.props.length).toBeGreaterThan(5);

    world.triggerShush();
    const afterShush = world.step(1 / 60, input, null, { x: 885, y: 414 });
    expect(afterShush.coat.eyesPeekTimer).toBeGreaterThan(0);

    world.triggerExplosion();
    const afterBoom = world.step(1 / 60, input, null, { x: 885, y: 414 });
    expect(afterBoom.coat.coatExploded).toBe(true);
    expect(afterBoom.coat.scatteredRaccoons).toHaveLength(3);

    world.destroy();
  });
});
