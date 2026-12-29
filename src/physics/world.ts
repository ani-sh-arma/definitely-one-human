import RAPIER from '@dimforge/rapier2d-compat';
import {
  clamp,
  type InputState,
  type LiquidDroplet,
  type Particle,
  type ParticleShape,
  type PhysicsImpactEvent,
  type PropState,
  type RaccoonId,
  type ScenarioId,
  type TrenchCoatState,
  type Vec2,
  type WorldBounds,
} from '../types.ts';
import {
  createScenarioPropBlueprints,
  GRAVITY_Y,
  GROUPS_PROP,
  GROUPS_STATIC,
  mToPx,
  normalizeAngle,
  PPM,
  pxToM,
  type PropBlueprint,
} from './props.ts';
import { TrenchCoatRig, type RigidPropHandle } from './trenchCoat.ts';

let rapierInitPromise: Promise<void> | null = null;

/**
 * Initializes the Rapier2D WASM module exactly once.
 */
export function initRapier(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

export interface FeralPhysicsForce {
  type?: 'shiny' | 'snack' | 'sneeze' | 'bickering';
  targetRaccoon?: RaccoonId;
  targetPos?: Vec2;
  targetPropId?: string;
  intensity: number; // 0..1
  handPull?: Vec2;
  bodyJitter?: number;
}

export interface PhysicsStepResult {
  coat: TrenchCoatState;
  props: PropState[];
  droplets: LiquidDroplet[];
  particles: Particle[];
  impacts: PhysicsImpactEvent[];
  buttonsPoppedDelta: number;
  fedoraDropped: boolean;
  fedoraCaught: boolean;
  spilledOnNpcCount: number;
  waterInCupDelta: number;
}

const MAX_PARTICLES = 180;
const MAX_DROPLETS = 110;
const POUR_TILT_RAD = (40 * Math.PI) / 180;
const SETTLE_GRACE_SEC = 0.25;

interface TrackedProp extends RigidPropHandle {
  prevVx: number;
  prevVy: number;
  pourAccum: number;
  impactCooldown: number;
}

export class PhysicsWorld {
  private readonly world: RAPIER.World;
  private readonly bounds: WorldBounds;
  private readonly coatRig: TrenchCoatRig;
  private readonly props = new Map<string, TrackedProp>();
  private droplets: LiquidDroplet[] = [];
  private particles: Particle[] = [];
  private elapsedSec = 0;
  private destroyed = false;

  constructor(scenarioId: ScenarioId, bounds: WorldBounds) {
    this.bounds = { ...bounds };
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y });
    this.world.numSolverIterations = 6;
    this.world.numInternalPgsIterations = 2;

    this.buildStaticEnvironment(scenarioId);

    const startX = scenarioId === 'grocery' ? 350 : 355;
    this.coatRig = new TrenchCoatRig(this.world, this.bounds, startX);

    const blueprints = createScenarioPropBlueprints(scenarioId, this.bounds);
    for (const bp of blueprints) {
      this.spawnPropInternal(bp);
    }
  }

  private createStaticBox(x: number, y: number, w: number, h: number, friction = 0.65): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(pxToM(x), pxToM(y)),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(pxToM(w * 0.5), pxToM(h * 0.5))
        .setFriction(friction)
        .setRestitution(0.08)
        .setCollisionGroups(GROUPS_STATIC),
      body,
    );
  }

  private buildStaticEnvironment(scenarioId: ScenarioId): void {
    const { width, floorY, deskX, deskY, deskWidth } = this.bounds;

    // Floor slab (top surface flush at floorY)
    this.createStaticBox(width * 0.5, floorY + 40, width + 160, 80, 0.72);
    // Left wall, right wall, ceiling
    this.createStaticBox(-30, floorY * 0.5, 60, floorY + 240, 0.35);
    this.createStaticBox(width + 30, floorY * 0.5, 60, floorY + 240, 0.35);
    this.createStaticBox(width * 0.5, -30, width + 160, 60, 0.25);

    // Desk/table top collider (thin slab so hands can reach around and props sit cleanly on deskY)
    const deskThickness = 18;
    const minDeskLeft = scenarioId === 'grocery' ? Math.min(deskX, 405) : deskX;
    const minDeskRight =
      scenarioId === 'grocery'
        ? Math.max(deskX + deskWidth, 900)
        : scenarioId === 'endless'
          ? Math.max(deskX + deskWidth, 960)
          : deskX + deskWidth;
    const totalW = minDeskRight - minDeskLeft;
    this.createStaticBox(
      minDeskLeft + totalW * 0.5,
      deskY + deskThickness * 0.5,
      totalW,
      deskThickness,
      0.66,
    );

    // Grocery upper warmer shelf for tax forms, fragile eggs, and forbidden rotisserie chicken
    if (scenarioId === 'grocery') {
      const shelfTopY = deskY - 74;
      this.createStaticBox(495, shelfTopY + 5, 180, 10, 0.7);
    }
  }

  private spawnPropInternal(bp: PropBlueprint): TrackedProp {
    const bodyDesc = bp.isStatic
      ? RAPIER.RigidBodyDesc.fixed()
      : RAPIER.RigidBodyDesc.dynamic()
          .setLinearDamping(bp.kind === 'coin' ? 0.35 : 0.75)
          .setAngularDamping(bp.kind === 'chair' || bp.kind === 'date_chair' ? 1.8 : 0.9);
    bodyDesc.setTranslation(pxToM(bp.x), pxToM(bp.y));

    const body = this.world.createRigidBody(bodyDesc);
    const colliders: RAPIER.Collider[] = [];
    const density = bp.density ?? 0.8;
    const friction = bp.friction ?? 0.55;
    const restitution = bp.restitution ?? 0.12;

    if (bp.isSensor) {
      const desc = RAPIER.ColliderDesc.cuboid(pxToM(bp.width * 0.5), pxToM(bp.height * 0.5))
        .setSensor(true)
        .setDensity(0);
      colliders.push(this.world.createCollider(desc, body));
    } else if (bp.kind === 'chair' || bp.kind === 'date_chair') {
      // Wide low base makes chairs naturally stable yet hilariously tippable when shoved hard
      const baseDesc = RAPIER.ColliderDesc.cuboid(pxToM(bp.width * 0.56), pxToM(14))
        .setTranslation(0, pxToM(bp.height * 0.5 - 14))
        .setDensity(density * 1.45)
        .setFriction(friction)
        .setRestitution(restitution)
        .setCollisionGroups(GROUPS_PROP);
      const seatDesc = RAPIER.ColliderDesc.cuboid(pxToM(bp.width * 0.44), pxToM(bp.height * 0.36))
        .setTranslation(0, -pxToM(bp.height * 0.08))
        .setDensity(density * 0.55)
        .setFriction(friction)
        .setRestitution(restitution)
        .setCollisionGroups(GROUPS_PROP);
      colliders.push(
        this.world.createCollider(baseDesc, body),
        this.world.createCollider(seatDesc, body),
      );
    } else if (bp.radius && bp.radius > 0) {
      const desc = RAPIER.ColliderDesc.ball(pxToM(bp.radius))
        .setDensity(density)
        .setFriction(friction)
        .setRestitution(restitution)
        .setCollisionGroups(GROUPS_PROP);
      colliders.push(this.world.createCollider(desc, body));
    } else {
      const desc = RAPIER.ColliderDesc.cuboid(pxToM(bp.width * 0.5), pxToM(bp.height * 0.5))
        .setDensity(density)
        .setFriction(friction)
        .setRestitution(restitution)
        .setCollisionGroups(GROUPS_PROP);
      colliders.push(this.world.createCollider(desc, body));
    }

    const state: PropState = {
      id: bp.id,
      kind: bp.kind,
      label: bp.label,
      x: bp.x,
      y: bp.y,
      angle: 0,
      vx: 0,
      vy: 0,
      width: bp.width,
      height: bp.height,
      radius: bp.radius,
      grabbable: bp.grabbable,
      breakable: bp.breakable,
      broken: false,
      breakThreshold: bp.breakThreshold,
      shiny: bp.shiny,
      snack: bp.snack,
      isStatic: bp.isStatic,
      isSensor: bp.isSensor,
      grabbedBy: null,
      color: bp.color,
      accentColor: bp.accentColor,
      fillLevel: bp.fillLevel,
      liquidColor: bp.liquidColor,
      health: 1,
      meta: bp.meta ? { ...bp.meta } : undefined,
    };

    const tracked: TrackedProp = {
      state,
      body,
      colliders,
      prevVx: 0,
      prevVy: 0,
      pourAccum: 0,
      impactCooldown: 0,
    };

    this.props.set(bp.id, tracked);
    return tracked;
  }

  public spawnProp(blueprint: PropBlueprint): PropState {
    if (this.destroyed) {
      throw new Error('Cannot spawn prop on destroyed PhysicsWorld');
    }
    const existing = this.props.get(blueprint.id);
    if (existing && existing.body.isValid()) {
      this.world.removeRigidBody(existing.body);
      this.props.delete(blueprint.id);
    }
    return { ...this.spawnPropInternal(blueprint).state };
  }

  public nudgeProp(propId: string, vxPx: number, vyPx: number): void {
    if (this.destroyed) return;
    const tracked = this.props.get(propId);
    if (!tracked || tracked.state.broken || !tracked.body.isValid()) return;
    tracked.body.setLinvel({ x: pxToM(vxPx), y: pxToM(vyPx) }, true);
  }

  public setSeated(seated: boolean): void {
    if (this.destroyed) return;
    this.coatRig.setSeated(seated);
  }

  public peekEyes(duration = 0.65): void {
    if (this.destroyed) return;
    this.coatRig.peekEyes(duration);
  }

  public triggerShush(): void {
    if (this.destroyed) return;
    this.coatRig.triggerShush();
    const coat = this.coatRig.getState();
    this.emitParticles(
      coat.middle.x,
      coat.middle.y,
      5,
      '#DFC89D',
      'dust',
      95,
    );
  }

  public triggerExplosion(): void {
    if (this.destroyed) return;
    const coat = this.coatRig.getState();
    this.coatRig.triggerExplosion();
    this.emitParticles(coat.middle.x, coat.middle.y, 18, '#EFE6D5', 'paper', 320);
    this.emitParticles(coat.middle.x, coat.middle.y, 8, '#3B2F2F', 'button', 260);
    this.emitParticles(coat.middle.x, coat.middle.y, 14, '#D9C096', 'dust', 220);
  }

  public step(
    dt: number,
    input: InputState,
    feralForce?: FeralPhysicsForce | null,
    npcPos?: Vec2,
  ): PhysicsStepResult {
    if (this.destroyed) {
      return {
        coat: this.coatRig.getState(),
        props: this.getPropsState(),
        droplets: this.getDroplets(),
        particles: this.getParticles(),
        impacts: [],
        buttonsPoppedDelta: 0,
        fedoraDropped: false,
        fedoraCaught: false,
        spilledOnNpcCount: 0,
        waterInCupDelta: 0,
      };
    }

    const fixedDt = clamp(dt, 1 / 240, 1 / 30);
    this.elapsedSec += fixedDt;

    this.coatRig.applyPreStepForces(fixedDt, input, this.props, feralForce ?? null);

    this.world.timestep = fixedDt;
    this.world.step();

    const coatEvents = this.coatRig.evaluatePostStep(input);
    if (coatEvents.poppedButtonPos) {
      this.emitParticles(
        coatEvents.poppedButtonPos.x,
        coatEvents.poppedButtonPos.y,
        1,
        '#3E3228',
        'button',
        210,
      );
    }

    const impacts: PhysicsImpactEvent[] = [];
    const npcBox = npcPos ?? { x: 890, y: this.bounds.deskY - 62 };

    // Sync props from Rapier bodies & detect impact impulses / shatter / pouring
    for (const tracked of this.props.values()) {
      const { state, body } = tracked;
      tracked.impactCooldown = Math.max(0, tracked.impactCooldown - fixedDt);

      if (state.broken || !body.isValid()) {
        continue;
      }

      const t = body.translation();
      const v = body.linvel();
      state.x = mToPx(t.x);
      state.y = mToPx(t.y);
      state.angle = normalizeAngle(body.rotation());
      state.vx = mToPx(v.x);
      state.vy = mToPx(v.y);

      if (!state.isStatic && !state.isSensor) {
        const dvx = v.x - tracked.prevVx;
        const dvy = v.y - tracked.prevVy;
        const deltaV = Math.hypot(dvx, dvy);
        const mass = Math.max(0.2, body.mass());
        const impulse = deltaV * mass;

        // Ignore frame-1 settling contacts
        if (
          this.elapsedSec > SETTLE_GRACE_SEC &&
          tracked.impactCooldown <= 0 &&
          impulse > 2.2
        ) {
          const hitNpc =
            Math.abs(state.x - npcBox.x) < 62 &&
            Math.abs(state.y - npcBox.y) < 115;

          const shouldShatter =
            state.breakable && deltaV >= state.breakThreshold * 0.85;

          if (shouldShatter) {
            state.broken = true;
            state.grabbedBy = null;
            state.health = 0;
            body.setEnabled(false);

            this.emitParticles(
              state.x,
              state.y,
              14,
              state.accentColor || state.color,
              state.kind === 'eggs' ? 'crumb' : 'shard',
              260,
            );
            if (state.fillLevel && state.fillLevel > 0.05 && state.liquidColor) {
              this.spawnSplashDroplets(state.x, state.y, state.liquidColor, 8);
              state.fillLevel = 0;
            }
          }

          impacts.push({
            propId: state.id,
            propKind: state.kind,
            propLabel: state.label,
            impulse: Number((impulse * (PPM / 60)).toFixed(2)),
            x: state.x,
            y: state.y,
            shattered: shouldShatter,
            hitNpc,
          });
          tracked.impactCooldown = 0.14;
        }

        // Pour liquid droplets when tilted past ~40 degrees
        if (
          state.fillLevel !== undefined &&
          state.fillLevel > 0 &&
          state.liquidColor &&
          Math.abs(state.angle) > POUR_TILT_RAD
        ) {
          const tiltFactor = clamp(
            (Math.abs(state.angle) - POUR_TILT_RAD) / 0.85,
            0.25,
            1.4,
          );
          tracked.pourAccum += fixedDt * (10 + 18 * tiltFactor);
          while (tracked.pourAccum >= 1 && state.fillLevel > 0 && this.droplets.length < MAX_DROPLETS) {
            tracked.pourAccum -= 1;
            state.fillLevel = Math.max(0, state.fillLevel - 0.018);

            // Compute rim / spout world position
            const rimY = -state.height * 0.45;
            const rimX = Math.sin(state.angle) * (state.width * 0.3);
            const cos = Math.cos(state.angle);
            const sin = Math.sin(state.angle);
            const spoutX = state.x + rimX * cos - rimY * sin;
            const spoutY = state.y + rimX * sin + rimY * cos;

            const dirX = Math.sin(state.angle) >= 0 ? 1 : -1;
            this.droplets.push({
              x: spoutX,
              y: spoutY,
              vx: state.vx * 0.35 + dirX * (65 + Math.random() * 55),
              vy: state.vy * 0.35 - 15 + Math.random() * 25,
              radius: 4 + Math.random() * 2.5,
              color: state.liquidColor,
              age: 0,
              maxAge: 2.1,
            });
          }
        }
      }

      tracked.prevVx = v.x;
      tracked.prevVy = v.y;
    }

    const { spilledOnNpcCount, waterInCupDelta } = this.stepDroplets(fixedDt, npcBox);
    this.stepParticles(fixedDt);

    return {
      coat: this.coatRig.getState(),
      props: this.getPropsState(),
      droplets: this.getDroplets(),
      particles: this.getParticles(),
      impacts,
      buttonsPoppedDelta: coatEvents.buttonsPopped,
      fedoraDropped: coatEvents.fedoraDropped,
      fedoraCaught: coatEvents.fedoraCaught,
      spilledOnNpcCount,
      waterInCupDelta,
    };
  }

  private spawnSplashDroplets(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count && this.droplets.length < MAX_DROPLETS; i++) {
      const angle = -Math.PI + Math.random() * Math.PI;
      const speed = 75 + Math.random() * 145;
      this.droplets.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        radius: 3.5 + Math.random() * 2.5,
        color,
        age: 0,
        maxAge: 1.5,
      });
    }
  }

  private stepDroplets(
    dt: number,
    npcBox: Vec2,
  ): { spilledOnNpcCount: number; waterInCupDelta: number } {
    const gravityPx = GRAVITY_Y * PPM;
    const cup = this.props.get('water_cup');
    let spilledOnNpcCount = 0;
    let waterInCupDelta = 0;

    const alive: LiquidDroplet[] = [];
    for (const d of this.droplets) {
      d.age += dt;
      if (d.age >= d.maxAge) continue;

      d.vy += gravityPx * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;

      // Water landing inside upright water cup
      if (
        cup &&
        !cup.state.broken &&
        Math.abs(cup.state.angle) < 0.7 &&
        Math.abs(d.x - cup.state.x) < cup.state.width * 0.6 &&
        d.y >= cup.state.y - cup.state.height * 0.58 &&
        d.y <= cup.state.y + cup.state.height * 0.15
      ) {
        cup.state.fillLevel = clamp((cup.state.fillLevel ?? 0) + 0.045, 0, 1);
        waterInCupDelta += 1;
        this.emitParticles(d.x, d.y, 1, d.color, 'sparkle', 45);
        continue;
      }

      // Splash on NPC body
      if (
        Math.abs(d.x - npcBox.x) < 58 &&
        Math.abs(d.y - npcBox.y) < 105
      ) {
        spilledOnNpcCount += 1;
        this.emitParticles(d.x, d.y, 2, d.color, 'sweat', 95);
        continue;
      }

      // Splash on desk surface
      const onDeskSpan =
        d.x >= this.bounds.deskX - 10 &&
        d.x <= this.bounds.deskX + this.bounds.deskWidth + 10;
      if (onDeskSpan && d.y >= this.bounds.deskY && d.vy > 0 && d.y <= this.bounds.deskY + 26) {
        this.emitParticles(d.x, this.bounds.deskY - 2, 2, d.color, 'sweat', 80);
        continue;
      }

      // Splash on floor
      if (d.y >= this.bounds.floorY) {
        this.emitParticles(d.x, this.bounds.floorY - 2, 2, d.color, 'sweat', 85);
        continue;
      }

      if (d.x < 0 || d.x > this.bounds.width) continue;
      alive.push(d);
    }

    this.droplets = alive;
    return { spilledOnNpcCount, waterInCupDelta };
  }

  private emitParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    shape: ParticleShape,
    speed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - (shape === 'button' ? 140 : 65),
        size:
          shape === 'button'
            ? 6
            : shape === 'paper'
              ? 10 + Math.random() * 6
              : shape === 'shard'
                ? 5 + Math.random() * 6
                : 3 + Math.random() * 3.5,
        color,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        alpha: 1,
        age: 0,
        maxAge: shape === 'paper' ? 2.2 : shape === 'button' ? 1.8 : 0.75 + Math.random() * 0.4,
        shape,
      });
    }
  }

  private stepParticles(dt: number): void {
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.maxAge) continue;

      const gravScale = p.shape === 'paper' ? 0.25 : p.shape === 'dust' ? 0.05 : 0.82;
      p.vy += GRAVITY_Y * PPM * gravScale * dt;
      if (p.shape === 'paper') {
        p.vx += Math.sin(this.elapsedSec * 7 + p.rotation) * 28 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;

      if (p.y > this.bounds.floorY - p.size * 0.5) {
        p.y = this.bounds.floorY - p.size * 0.5;
        p.vy = -Math.abs(p.vy) * (p.shape === 'button' ? 0.45 : 0.28);
        p.vx *= 0.82;
      }

      p.alpha = clamp(1 - p.age / p.maxAge, 0, 1);
      alive.push(p);
    }
    this.particles = alive;
  }

  public getCoatState(): TrenchCoatState {
    return this.coatRig.getState();
  }

  public getPropsState(): PropState[] {
    const out: PropState[] = [];
    for (const tracked of this.props.values()) {
      out.push({
        ...tracked.state,
        meta: tracked.state.meta ? { ...tracked.state.meta } : undefined,
      });
    }
    return out;
  }

  public getDroplets(): LiquidDroplet[] {
    return this.droplets.map((d) => ({ ...d }));
  }

  public getParticles(): Particle[] {
    return this.particles.map((p) => ({ ...p }));
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.props.clear();
    this.droplets = [];
    this.particles = [];
    this.world.free();
  }
}
