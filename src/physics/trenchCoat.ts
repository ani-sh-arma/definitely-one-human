import RAPIER from '@dimforge/rapier2d-compat';
import {
  clamp,
  dist,
  lerp,
  type BodyPose,
  type HandSide,
  type InputState,
  type PropState,
  type RaccoonId,
  type ScatteredRaccoon,
  type TrenchCoatState,
  type Vec2,
  type WorldBounds,
} from '../types.ts';
import {
  GROUPS_COAT,
  GROUPS_FEDORA,
  GROUPS_HAND,
  GROUPS_HELD,
  GROUPS_PROP,
  mToPx,
  normalizeAngle,
  pxToM,
} from './props.ts';

export interface RigidPropHandle {
  state: PropState;
  body: RAPIER.RigidBody;
  colliders: RAPIER.Collider[];
}

export interface CoatFeralInput {
  type?: 'shiny' | 'snack' | 'sneeze' | 'bickering';
  targetRaccoon?: RaccoonId;
  targetPos?: Vec2;
  intensity: number;
  handPull?: Vec2;
  bodyJitter?: number;
}

export interface CoatStepEvents {
  buttonsPopped: number;
  fedoraDropped: boolean;
  fedoraCaught: boolean;
  poppedButtonPos: Vec2 | null;
}

const MIN_X = 120;
const MAX_X = 1160;
const MAX_ARM_REACH_PX = 305;
const GRAB_RADIUS_PX = 72;
const BUTTON_POP_COOLDOWN = 0.85;
const FEDORA_TILT_DROP_DEG = 42;
const FEDORA_ANGVEL_DROP = 5.5;
const FEDORA_CATCH_RADIUS_PX = 54;

const RACCOON_COLORS: Record<RaccoonId, string> = {
  bottom: '#6E6B66',
  middle: '#7D7A74',
  top: '#8A867F',
};

function bodyToPose(body: RAPIER.RigidBody): BodyPose {
  const t = body.translation();
  const v = body.linvel();
  return {
    x: mToPx(t.x),
    y: mToPx(t.y),
    angle: normalizeAngle(body.rotation()),
    vx: mToPx(v.x),
    vy: mToPx(v.y),
    angvel: body.angvel(),
  };
}

function localToWorldPx(body: RAPIER.RigidBody, lxPx: number, lyPx: number): Vec2 {
  const t = body.translation();
  const a = body.rotation();
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return {
    x: mToPx(t.x) + lxPx * cos - lyPx * sin,
    y: mToPx(t.y) + lxPx * sin + lyPx * cos,
  };
}

/**
 * Analytical 2-bone inverse kinematics for expressive cartoon trench coat arms.
 */
function solveTwoBoneIK(
  shoulder: Vec2,
  hand: Vec2,
  side: HandSide,
): Vec2 {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) {
    return { x: shoulder.x + (side === 'left' ? -24 : 24), y: shoulder.y + 42 };
  }

  // Cartoon sleeves stretch gently when reaching far across the desk.
  const baseL = 88;
  const L1 = d > baseL * 1.9 ? d * 0.52 : baseL;
  const L2 = L1;
  const clampedD = clamp(d, 4, L1 + L2 - 1);

  const cosAlpha = clamp(
    (L1 * L1 + clampedD * clampedD - L2 * L2) / (2 * L1 * clampedD),
    -1,
    1,
  );
  const alpha = Math.acos(cosAlpha);
  const baseAngle = Math.atan2(dy, dx);
  // Bend elbows naturally outward / downward like a nervous adult.
  const bendDir = side === 'right' ? 1 : -1;
  const elbowAngle = baseAngle + alpha * bendDir * 0.72;

  return {
    x: shoulder.x + Math.cos(elbowAngle) * L1,
    y: shoulder.y + Math.sin(elbowAngle) * L1,
  };
}

export class TrenchCoatRig {
  private readonly world: RAPIER.World;
  private readonly bounds: WorldBounds;

  public readonly bottomBody: RAPIER.RigidBody;
  public readonly middleBody: RAPIER.RigidBody;
  public readonly topBody: RAPIER.RigidBody;
  public readonly leftHandBody: RAPIER.RigidBody;
  public readonly rightHandBody: RAPIER.RigidBody;
  public readonly fedoraBody: RAPIER.RigidBody;

  private readonly spineJoints: RAPIER.ImpulseJoint[] = [];
  private readonly coatBodies: RAPIER.RigidBody[] = [];

  private buttonsIntact = 3;
  private buttonPopCooldown = 0;
  private tailOut = false;
  private shushTimer = 0;
  private eyesPeekTimer = 0;
  private bulgeOffset: Vec2 = { x: 0, y: 0 };
  private waddlePhase = 0;
  private elapsedTime = 0;
  private prevSpineAngvels = [0, 0, 0];
  private prevSpineSpeeds = [0, 0, 0];

  private fedoraDetached = false;
  private fedoraWorn = true;
  private fedoraDropCooldown = 0;

  private leftGrabId: string | null = null;
  private rightGrabId: string | null = null;

  private coatExploded = false;
  private scatteredRaccoons: ScatteredRaccoon[] = [];
  private isSeated = false;

  constructor(world: RAPIER.World, bounds: WorldBounds, startX = 360) {
    this.world = world;
    this.bounds = bounds;

    const floorY = bounds.floorY;

    // 1. Bottom raccoon (legs & hips, stands cleanly on floorY)
    const bottomHalfH = 54;
    const bottomCenterY = floorY - bottomHalfH;
    this.bottomBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX), pxToM(bottomCenterY))
        .setLinearDamping(2.3)
        .setAngularDamping(3.0)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(pxToM(32), pxToM(bottomHalfH))
        .setDensity(2.2)
        .setFriction(0.62)
        .setRestitution(0.05)
        .setCollisionGroups(GROUPS_COAT),
      this.bottomBody,
    );

    // 2. Middle raccoon (torso)
    const midHalfH = 38;
    const midCenterY = bottomCenterY - bottomHalfH - midHalfH + 10;
    this.middleBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX), pxToM(midCenterY))
        .setLinearDamping(1.8)
        .setAngularDamping(2.4)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(pxToM(28), pxToM(midHalfH))
        .setDensity(1.5)
        .setFriction(0.4)
        .setRestitution(0.05)
        .setCollisionGroups(GROUPS_COAT),
      this.middleBody,
    );

    // 3. Top raccoon (shoulders & head)
    const topHalfH = 30;
    const topCenterY = midCenterY - midHalfH - topHalfH + 8;
    this.topBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX), pxToM(topCenterY))
        .setLinearDamping(1.6)
        .setAngularDamping(2.0)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(pxToM(23), pxToM(topHalfH))
        .setDensity(1.25)
        .setFriction(0.35)
        .setRestitution(0.05)
        .setCollisionGroups(GROUPS_COAT),
      this.topBody,
    );

    // Revolute joints connecting the 3-raccoon spine
    const bottomToMid = world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x: 0, y: -pxToM(bottomHalfH - 5) },
        { x: 0, y: pxToM(midHalfH - 5) },
      ),
      this.bottomBody,
      this.middleBody,
      true,
    ) as RAPIER.RevoluteImpulseJoint;
    bottomToMid.setContactsEnabled(false);
    bottomToMid.setLimits(-0.56, 0.56);

    const midToTop = world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x: 0, y: -pxToM(midHalfH - 4) },
        { x: 0, y: pxToM(topHalfH - 4) },
      ),
      this.middleBody,
      this.topBody,
      true,
    ) as RAPIER.RevoluteImpulseJoint;
    midToTop.setContactsEnabled(false);
    midToTop.setLimits(-0.62, 0.62);

    this.spineJoints.push(bottomToMid, midToTop);

    // 4. Gloved hands (gravity-free spring-driven manipulators colliding with props)
    this.leftHandBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX - 42), pxToM(midCenterY + 26))
        .setGravityScale(0)
        .setLinearDamping(7.8)
        .setAngularDamping(6.0)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.ball(pxToM(13))
        .setDensity(0.85)
        .setFriction(0.6)
        .setRestitution(0.18)
        .setCollisionGroups(GROUPS_HAND),
      this.leftHandBody,
    );

    this.rightHandBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX + 46), pxToM(midCenterY + 20))
        .setGravityScale(0)
        .setLinearDamping(7.8)
        .setAngularDamping(6.0)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.ball(pxToM(13))
        .setDensity(0.85)
        .setFriction(0.6)
        .setRestitution(0.18)
        .setCollisionGroups(GROUPS_HAND),
      this.rightHandBody,
    );

    // 5. Fedora hat (rides on top of head until knocked loose)
    this.fedoraBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pxToM(startX), pxToM(topCenterY - 36))
        .setGravityScale(0)
        .setLinearDamping(1.2)
        .setAngularDamping(1.0)
        .setCanSleep(false),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(pxToM(26), pxToM(9))
        .setDensity(0.45)
        .setFriction(0.55)
        .setRestitution(0.28)
        .setCollisionGroups(GROUPS_FEDORA),
      this.fedoraBody,
    );

    this.coatBodies.push(
      this.bottomBody,
      this.middleBody,
      this.topBody,
      this.leftHandBody,
      this.rightHandBody,
      this.fedoraBody,
    );
  }

  public triggerShush(): void {
    if (this.coatExploded) return;
    this.shushTimer = 0.35;
    this.eyesPeekTimer = 0.65;

    // Stabilize angular velocities slightly and add a comedic hop.
    for (const b of [this.bottomBody, this.middleBody, this.topBody]) {
      b.setAngvel(b.angvel() * 0.32, true);
    }
    this.bottomBody.applyImpulse({ x: 0, y: -1.85 }, true);
    this.middleBody.applyTorqueImpulse(
      (Math.sin(this.elapsedTime * 31) >= 0 ? 1 : -1) * 0.08,
      true,
    );
    this.bulgeOffset = {
      x: (Math.sin(this.elapsedTime * 19) >= 0 ? 1 : -1) * 14,
      y: -4,
    };
  }

  public triggerExplosion(): void {
    if (this.coatExploded) return;
    this.coatExploded = true;
    this.buttonsIntact = 0;
    this.tailOut = true;
    this.leftGrabId = null;
    this.rightGrabId = null;

    const bPose = bodyToPose(this.bottomBody);
    const mPose = bodyToPose(this.middleBody);
    const tPose = bodyToPose(this.topBody);

    this.scatteredRaccoons = [
      {
        id: 'bottom',
        x: bPose.x,
        y: bPose.y,
        angle: bPose.angle,
        vx: -340,
        vy: -420,
        color: RACCOON_COLORS.bottom,
      },
      {
        id: 'middle',
        x: mPose.x,
        y: mPose.y,
        angle: mPose.angle,
        vx: 380,
        vy: -510,
        color: RACCOON_COLORS.middle,
      },
      {
        id: 'top',
        x: tPose.x,
        y: tPose.y,
        angle: tPose.angle,
        vx: 90,
        vy: -610,
        color: RACCOON_COLORS.top,
      },
    ];

    for (const joint of this.spineJoints) {
      if (joint.isValid()) {
        this.world.removeImpulseJoint(joint, true);
      }
    }
    this.spineJoints.length = 0;

    for (const b of this.coatBodies) {
      if (b.isValid()) {
        b.setEnabled(false);
      }
    }
  }

  /**
   * Apply balance motors, waddling, arm spring tracking, prop grabbing,
   * feral disruptions, and fedora attachment BEFORE `world.step()`.
   */
  public applyPreStepForces(
    dt: number,
    input: InputState,
    props: Map<string, RigidPropHandle>,
    feral: CoatFeralInput | null,
  ): void {
    this.elapsedTime += dt;
    this.shushTimer = Math.max(0, this.shushTimer - dt);
    this.eyesPeekTimer = Math.max(0, this.eyesPeekTimer - dt);
    this.buttonPopCooldown = Math.max(0, this.buttonPopCooldown - dt);
    this.fedoraDropCooldown = Math.max(0, this.fedoraDropCooldown - dt);

    if (this.coatExploded) {
      this.stepScatteredRaccoons(dt);
      return;
    }

    // Smoothly relax coat bulge offset back to zero
    this.bulgeOffset.x = lerp(this.bulgeOffset.x, 0, Math.min(1, dt * 8));
    this.bulgeOffset.y = lerp(this.bulgeOffset.y, 0, Math.min(1, dt * 8));

    const moveDir = (input.moveRight ? 1 : 0) - (input.moveLeft ? 1 : 0);

    // Clear accumulated user forces/torques on dynamic coat parts
    for (const b of [
      this.bottomBody,
      this.middleBody,
      this.topBody,
      this.leftHandBody,
      this.rightHandBody,
      this.fedoraBody,
    ]) {
      b.resetForces(true);
      b.resetTorques(true);
    }

    // 1. Waddling locomotion & floor bounds clamp
    const bPos = this.bottomBody.translation();
    const bVel = this.bottomBody.linvel();
    const bX = mToPx(bPos.x);

    const waddleDrive = 28.0;
    if (moveDir !== 0) {
      this.waddlePhase += dt * 11.5;
      this.bottomBody.addForce({ x: moveDir * waddleDrive, y: 0 }, true);
      // Slight rhythmic vertical bounce for slapstick walk cycle
      const hopForce = Math.max(0, Math.sin(this.waddlePhase)) * 12;
      if (mToPx(bPos.y) >= this.bounds.floorY - 62) {
        this.bottomBody.addForce({ x: 0, y: -hopForce }, true);
      }
      // Gentle lean impulse toward direction of travel
      this.bottomBody.addTorque(moveDir * 0.9, true);
    } else {
      // Gentle braking so Hugh Mann doesn't skate forever
      this.bottomBody.addForce({ x: -bVel.x * 16.0, y: 0 }, true);
      this.waddlePhase *= Math.max(0, 1 - dt * 5);
    }

    // Keep stack inside soft playable arena bounds [120, 1160]
    if (bX < MIN_X) {
      this.bottomBody.addForce({ x: (MIN_X - bX) * 1.4 - bVel.x * 10, y: 0 }, true);
    } else if (bX > MAX_X) {
      this.bottomBody.addForce({ x: (MAX_X - bX) * 1.4 - bVel.x * 10, y: 0 }, true);
    }

    // Check if seated near a chair (cosmetic hint for UI/tasks)
    const chair = props.get('chair') ?? props.get('date_chair');
    if (chair) {
      const dx = Math.abs(bX - chair.state.x);
      this.isSeated = dx < 54 && Math.abs(chair.state.angle) < 0.35;
    } else {
      this.isSeated = false;
    }

    // 2. Upright PD balance torques (delightfully top-heavy & recoverable!)
    const leanTarget = moveDir * 0.14;
    const feralIntensity = feral ? clamp(feral.intensity, 0, 1) : 0;

    const applyUprightMotor = (
      body: RAPIER.RigidBody,
      targetAngle: number,
      kp: number,
      kd: number,
    ) => {
      const err = normalizeAngle(body.rotation() - targetAngle);
      const torque = -kp * err - kd * body.angvel();
      body.addTorque(clamp(torque, -28, 28), true);
    };

    applyUprightMotor(this.bottomBody, leanTarget * 0.75, 22.0, 4.8);
    applyUprightMotor(this.middleBody, leanTarget * 1.15, 13.5, 2.9);
    applyUprightMotor(this.topBody, leanTarget * 1.55, 8.8, 1.85);

    // Subtle idle life sway so the coat breathes nervously
    const sway = Math.sin(this.elapsedTime * 2.7) * 0.32;
    this.middleBody.addTorque(sway, true);
    this.topBody.addTorque(-sway * 0.75 + Math.sin(this.elapsedTime * 4.3) * 0.25, true);

    // 3. Apply Feral Instinct disruptions
    if (feral && feralIntensity > 0) {
      if (feral.type === 'bickering') {
        const shake = Math.sin(this.elapsedTime * 38) * (7.5 + 8 * feralIntensity);
        this.middleBody.addTorque(shake, true);
        this.bottomBody.addTorque(-shake * 0.65, true);
        this.bulgeOffset.x = Math.sin(this.elapsedTime * 32) * 18 * feralIntensity;
        this.bulgeOffset.y = Math.cos(this.elapsedTime * 27) * 6 * feralIntensity;
      } else if (feral.type === 'sneeze') {
        const shiver = Math.sin(this.elapsedTime * 46) * 3.8 * feralIntensity;
        this.topBody.addTorque(shiver, true);
        this.bulgeOffset.y = -6 * feralIntensity;
      } else if (feral.type === 'snack' && feral.targetPos) {
        const pullDir = Math.sign(feral.targetPos.x - bX) || 1;
        this.bottomBody.addForce({ x: pullDir * 24 * feralIntensity, y: 0 }, true);
        this.bulgeOffset.x = pullDir * 14 * feralIntensity;
      } else if (feral.type === 'shiny') {
        this.bulgeOffset.x = 12 * feralIntensity;
      }

      if (feral.bodyJitter) {
        this.middleBody.addTorque(
          Math.sin(this.elapsedTime * 41) * feral.bodyJitter,
          true,
        );
      }
    }

    // 4. Drive gloved hands with spring-damper forces
    const rightShoulder = localToWorldPx(this.middleBody, 28, -22);
    const leftShoulder = localToWorldPx(this.middleBody, -28, -22);

    const clampReach = (shoulder: Vec2, target: Vec2): Vec2 => {
      const d = dist(shoulder, target);
      if (d <= MAX_ARM_REACH_PX) return target;
      const s = MAX_ARM_REACH_PX / d;
      return {
        x: shoulder.x + (target.x - shoulder.x) * s,
        y: shoulder.y + (target.y - shoulder.y) * s,
      };
    };

    // Right arm follows mouseWorld (plus feral shiny tug if active!)
    let rightTarget: Vec2 = { x: input.mouseWorld.x, y: input.mouseWorld.y };
    if (feral && feralIntensity > 0) {
      if (feral.type === 'shiny' && feral.targetPos) {
        rightTarget = {
          x: lerp(rightTarget.x, feral.targetPos.x, 0.55 * feralIntensity),
          y: lerp(rightTarget.y, feral.targetPos.y, 0.55 * feralIntensity),
        };
      }
      if (feral.handPull) {
        rightTarget = {
          x: rightTarget.x + feral.handPull.x * feralIntensity,
          y: rightTarget.y + feral.handPull.y * feralIntensity,
        };
      }
    }
    rightTarget = clampReach(rightShoulder, rightTarget);

    // Left arm tracks mouseWorld when grabLeft is held; otherwise dangles comically
    let leftTarget: Vec2;
    if (input.grabLeft || this.leftGrabId !== null) {
      leftTarget = clampReach(leftShoulder, {
        x: input.mouseWorld.x - 16,
        y: input.mouseWorld.y + 8,
      });
    } else {
      leftTarget = {
        x: leftShoulder.x - 22 + Math.sin(this.elapsedTime * 2.4 + 0.8) * 14,
        y: leftShoulder.y + 88 + Math.cos(this.elapsedTime * 3.1) * 10,
      };
    }

    const driveHand = (
      handBody: RAPIER.RigidBody,
      targetPx: Vec2,
      stiffness: number,
      damping: number,
    ) => {
      const pos = handBody.translation();
      const vel = handBody.linvel();
      const tx = pxToM(targetPx.x);
      const ty = pxToM(targetPx.y);
      const fx = (tx - pos.x) * stiffness - vel.x * damping;
      const fy = (ty - pos.y) * stiffness - vel.y * damping;
      handBody.addForce({ x: clamp(fx, -95, 95), y: clamp(fy, -95, 95) }, true);
    };

    driveHand(this.rightHandBody, rightTarget, 34.0, 2.2);
    driveHand(
      this.leftHandBody,
      leftTarget,
      input.grabLeft || this.leftGrabId !== null ? 30.0 : 12.0,
      input.grabLeft || this.leftGrabId !== null ? 2.2 : 1.5,
    );

    // 5. Handle grabbing with soft spring constraints
    this.updateGrab('right', input.grabRight, this.rightHandBody, rightShoulder, props);
    this.updateGrab('left', input.grabLeft, this.leftHandBody, leftShoulder, props);

    // 6. Keep fedora riding atop the head while worn
    if (this.fedoraWorn && !this.fedoraDetached) {
      const headAnchor = localToWorldPx(this.topBody, 0, -34);
      const fPos = this.fedoraBody.translation();
      const fVel = this.fedoraBody.linvel();
      const fx = (pxToM(headAnchor.x) - fPos.x) * 48 - fVel.x * 3.8;
      const fy = (pxToM(headAnchor.y) - fPos.y) * 48 - fVel.y * 3.8;
      this.fedoraBody.addForce({ x: clamp(fx, -70, 70), y: clamp(fy, -70, 70) }, true);

      const angleErr = normalizeAngle(this.fedoraBody.rotation() - this.topBody.rotation());
      this.fedoraBody.addTorque(
        clamp(-12 * angleErr - 1.6 * this.fedoraBody.angvel(), -10, 10),
        true,
      );
    }
  }

  private setPropCollisionGroup(handle: RigidPropHandle, group: number): void {
    for (const c of handle.colliders) {
      if (c.isValid() && !handle.state.isSensor) {
        c.setCollisionGroups(group);
      }
    }
  }

  private updateGrab(
    side: HandSide,
    grabbing: boolean,
    handBody: RAPIER.RigidBody,
    shoulder: Vec2,
    props: Map<string, RigidPropHandle>,
  ): void {
    const currentId = side === 'right' ? this.rightGrabId : this.leftGrabId;
    const setGrabId = (id: string | null) => {
      if (side === 'right') this.rightGrabId = id;
      else this.leftGrabId = id;
    };

    if (!grabbing) {
      if (currentId !== null) {
        const prev = props.get(currentId);
        if (prev) {
          prev.state.grabbedBy = null;
          this.setPropCollisionGroup(prev, GROUPS_PROP);
        }
        setGrabId(null);
      }
      return;
    }

    const hPos = handBody.translation();
    const hPx = { x: mToPx(hPos.x), y: mToPx(hPos.y) };

    let held: RigidPropHandle | undefined;
    if (currentId !== null) {
      held = props.get(currentId);
      if (!held || held.state.broken || !held.state.grabbable || !held.body.isValid()) {
        if (held) {
          held.state.grabbedBy = null;
          this.setPropCollisionGroup(held, GROUPS_PROP);
        }
        setGrabId(null);
        held = undefined;
      }
    }

    if (!held) {
      let best: RigidPropHandle | null = null;
      let bestDist = GRAB_RADIUS_PX;
      const otherId = side === 'right' ? this.leftGrabId : this.rightGrabId;

      for (const p of props.values()) {
        if (
          !p.state.grabbable ||
          p.state.broken ||
          p.state.isStatic ||
          p.state.id === otherId ||
          !p.body.isValid()
        ) {
          continue;
        }
        const d = dist(hPx, { x: p.state.x, y: p.state.y });
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }

      if (best) {
        held = best;
        setGrabId(best.state.id);
        best.state.grabbedBy = side;
        this.setPropCollisionGroup(best, GROUPS_HELD);
      }
    }

    if (!held) return;

    // Soft spring coupling so grabbed props swing with real inertia and momentum
    const pPos = held.body.translation();
    const pVel = held.body.linvel();
    const hVel = handBody.linvel();
    const mass = Math.max(0.25, held.body.mass());

    const dx = hPos.x - pPos.x;
    const dy = hPos.y - pPos.y;
    const dvx = hVel.x - pVel.x;
    const dvy = hVel.y - pVel.y;

    const k = Math.min(82, 34 * mass + 12);
    const d = Math.min(12, 4.2 * mass + 1.8);
    const fx = clamp(dx * k + dvx * d, -120, 120);
    const fy = clamp(dy * k + dvy * d - mass * 15.5, -140, 120);

    // Apply slightly off-center vertically so swinging tilts bottles/pitchers naturally
    const grabOffsetY = -pxToM(Math.min(16, held.state.height * 0.25));
    held.body.addForceAtPoint(
      { x: fx, y: fy },
      { x: pPos.x, y: pPos.y + grabOffsetY },
      true,
    );

    // Subtle counter-reaction on the hand & middle torso so heavy props add wobble
    handBody.addForce({ x: -fx * 0.16, y: -fy * 0.16 }, true);
    this.middleBody.addTorque(clamp((hPx.x - shoulder.x) * 0.0022 * mass, -2.5, 2.5), true);

    // Natural gentle pouring assist when holding a liquid container high & extended
    if (
      held.state.fillLevel !== undefined &&
      held.state.fillLevel > 0 &&
      hPx.x > shoulder.x + 115 &&
      hPx.y < this.bounds.deskY - 58 &&
      (held.state.kind === 'pitcher' ||
        held.state.kind === 'mug' ||
        held.state.kind === 'champagne_player')
    ) {
      const targetTilt = hVel.x * 0.28 + 0.85;
      const err = normalizeAngle(held.body.rotation() - targetTilt);
      held.body.addTorque(clamp(-5.2 * err - 1.1 * held.body.angvel(), -6, 6), true);
    } else {
      // Soft upright damping so upright mugs/flutes don't instantly spin wild
      const err = normalizeAngle(held.body.rotation());
      held.body.addTorque(clamp(-1.8 * err - 0.85 * held.body.angvel(), -3.5, 3.5), true);
    }
  }

  /**
   * Inspect jolts, button integrity, and fedora detach/catch AFTER `world.step()`.
   */
  public evaluatePostStep(input: InputState): CoatStepEvents {
    const events: CoatStepEvents = {
      buttonsPopped: 0,
      fedoraDropped: false,
      fedoraCaught: false,
      poppedButtonPos: null,
    };

    if (this.coatExploded) {
      return events;
    }

    // Clamp bottom x hard safety boundary so physics can never tunnel past walls
    const bPos = this.bottomBody.translation();
    const bPxX = mToPx(bPos.x);
    if (bPxX < 64 || bPxX > this.bounds.width - 64) {
      this.bottomBody.setTranslation(
        { x: pxToM(clamp(bPxX, 64, this.bounds.width - 64)), y: bPos.y },
        true,
      );
      this.bottomBody.setLinvel({ x: 0, y: this.bottomBody.linvel().y }, true);
    }

    // Button integrity checks (3 -> 0) with cooldown
    const spineBodies = [this.bottomBody, this.middleBody, this.topBody];
    let maxJolt = 0;
    let maxSpeedDelta = 0;

    for (let i = 0; i < 3; i++) {
      const b = spineBodies[i];
      const angvel = b.angvel();
      const v = b.linvel();
      const speed = Math.hypot(v.x, v.y);
      const jolt = Math.abs(angvel - this.prevSpineAngvels[i]);
      const speedDelta = Math.abs(speed - this.prevSpineSpeeds[i]);

      if (Math.abs(angvel) > 5.2 || jolt > 3.6) {
        maxJolt = Math.max(maxJolt, Math.max(Math.abs(angvel), jolt));
      }
      if (speedDelta > 6.5) {
        maxSpeedDelta = Math.max(maxSpeedDelta, speedDelta);
      }

      this.prevSpineAngvels[i] = angvel;
      this.prevSpineSpeeds[i] = speed;
    }

    if (
      this.buttonsIntact > 0 &&
      this.buttonPopCooldown <= 0 &&
      (maxJolt > 0 || maxSpeedDelta > 0)
    ) {
      this.buttonsIntact -= 1;
      this.buttonPopCooldown = BUTTON_POP_COOLDOWN;
      events.buttonsPopped = 1;
      const mPos = bodyToPose(this.middleBody);
      events.poppedButtonPos = { x: mPos.x + 10, y: mPos.y - 6 + (2 - this.buttonsIntact) * 14 };
      if (this.buttonsIntact === 0) {
        this.tailOut = true;
      }
    }

    // Fedora detach & mid-air catch checks
    const topPose = bodyToPose(this.topBody);
    const tiltDeg = Math.abs((topPose.angle * 180) / Math.PI);

    if (!this.fedoraDetached && this.fedoraWorn && this.fedoraDropCooldown <= 0) {
      if (Math.abs(topPose.angvel) > FEDORA_ANGVEL_DROP || tiltDeg > FEDORA_TILT_DROP_DEG) {
        this.fedoraDetached = true;
        this.fedoraWorn = false;
        this.fedoraBody.setGravityScale(1, true);
        const dir = topPose.angle >= 0 ? 1 : -1;
        this.fedoraBody.setLinvel(
          {
            x: this.topBody.linvel().x + dir * 2.8,
            y: -4.2,
          },
          true,
        );
        this.fedoraBody.setAngvel(dir * 6.5, true);
        events.fedoraDropped = true;
      }
    } else if (this.fedoraDetached) {
      const fPose = bodyToPose(this.fedoraBody);
      const rHand = bodyToPose(this.rightHandBody);
      const lHand = bodyToPose(this.leftHandBody);
      const dRight = dist(rHand, fPose);
      const dLeft = dist(lHand, fPose);
      const touchingAirborne =
        fPose.y < this.bounds.floorY - 34 &&
        (dRight < FEDORA_CATCH_RADIUS_PX || dLeft < FEDORA_CATCH_RADIUS_PX);
      const nearGrab =
        (input.grabRight && dRight < FEDORA_CATCH_RADIUS_PX + 18) ||
        (input.grabLeft && dLeft < FEDORA_CATCH_RADIUS_PX + 18);

      if (touchingAirborne || nearGrab) {
        this.fedoraDetached = false;
        this.fedoraWorn = true;
        this.fedoraDropCooldown = 1.0;
        const headAnchor = localToWorldPx(this.topBody, 0, -34);
        this.fedoraBody.setGravityScale(0, true);
        this.fedoraBody.setTranslation(
          { x: pxToM(headAnchor.x), y: pxToM(headAnchor.y) },
          true,
        );
        this.fedoraBody.setLinvel({ x: 0, y: 0 }, true);
        this.fedoraBody.setAngvel(0, true);
        this.fedoraBody.setRotation(this.topBody.rotation(), true);
        events.fedoraCaught = true;
      }
    }

    return events;
  }

  private stepScatteredRaccoons(dt: number): void {
    const gravityPx = 930;
    for (const r of this.scatteredRaccoons) {
      r.vy += gravityPx * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.angle += (r.vx * 0.014) * dt;

      if (r.y > this.bounds.floorY - 26) {
        r.y = this.bounds.floorY - 26;
        r.vy = -Math.abs(r.vy) * 0.62;
        r.vx *= 0.94;
      }
      if (r.x < 36) {
        r.x = 36;
        r.vx = Math.abs(r.vx) * 0.72;
      } else if (r.x > this.bounds.width - 36) {
        r.x = this.bounds.width - 36;
        r.vx = -Math.abs(r.vx) * 0.72;
      }
    }
  }

  public setSeated(seated: boolean): void {
    this.isSeated = seated;
  }

  public peekEyes(duration = 0.65): void {
    this.eyesPeekTimer = Math.max(this.eyesPeekTimer, duration);
  }

  public getState(): TrenchCoatState {
    const bottom = bodyToPose(this.bottomBody);
    const middle = bodyToPose(this.middleBody);
    const top = bodyToPose(this.topBody);
    const leftShoulder = localToWorldPx(this.middleBody, -28, -22);
    const rightShoulder = localToWorldPx(this.middleBody, 28, -22);
    const leftHand = bodyToPose(this.leftHandBody);
    const rightHand = bodyToPose(this.rightHandBody);
    const fedora = bodyToPose(this.fedoraBody);

    return {
      bottom,
      middle,
      top,
      leftShoulder,
      leftElbow: solveTwoBoneIK(leftShoulder, leftHand, 'left'),
      leftHand,
      rightShoulder,
      rightElbow: solveTwoBoneIK(rightShoulder, rightHand, 'right'),
      rightHand,
      fedora: {
        ...fedora,
        detached: this.fedoraDetached,
        worn: this.fedoraWorn,
      },
      buttonsIntact: this.buttonsIntact,
      tailOut: this.tailOut,
      tiltDeg: (top.angle * 180) / Math.PI,
      shushTimer: this.shushTimer,
      eyesPeekTimer: this.eyesPeekTimer,
      bulgeOffset: { ...this.bulgeOffset },
      coatExploded: this.coatExploded,
      scatteredRaccoons: this.scatteredRaccoons.map((r) => ({ ...r })),
      isSeated: this.isSeated,
      waddlePhase: this.waddlePhase,
      leftGrabId: this.leftGrabId,
      rightGrabId: this.rightGrabId,
    };
  }
}
