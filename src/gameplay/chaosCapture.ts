import {
  clamp,
  type ChaosSnapshot,
  type TelemetryLog,
} from '../types.ts';

export interface VerdictStamp {
  verdict: string;
  subtitle: string;
  stampColor: string;
}

export interface ChaosSample {
  angularVelocity: number;
  tiltDeg: number;
  brokenCount: number;
  fedoraDropped: boolean;
  coatExploded: boolean;
  caption: string;
}

export function clampSuspicion(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return clamp(value, 0, 100);
}

export function computeHumanityScore(telemetry: TelemetryLog): number {
  const ratio =
    telemetry.totalTasks > 0
      ? clamp(telemetry.tasksCompleted / telemetry.totalTasks, 0, 1)
      : 0;

  let score = telemetry.won ? 58 : 22;
  score += ratio * 28;
  score += (100 - clampSuspicion(telemetry.finalSuspicion)) * 0.28;
  score += Math.min(telemetry.catches, 5) * 4;

  score -= telemetry.mugsShattered * 9;
  score -= telemetry.buttonsPopped * 6;
  score -= telemetry.fedoraDrops * 10;
  score -= telemetry.spillsOnNpc * 11;
  score -= telemetry.feralAnswers * 12;
  score -= telemetry.awkwardAnswers * 5;
  score -= telemetry.chairsTipped * 6;
  score -= telemetry.feralFails * 8;

  return Math.round(clamp(score, 0, 100));
}

export function computeVerdictStamp(telemetry: TelemetryLog): VerdictStamp {
  const score =
    Number.isFinite(telemetry.humanityScore) && telemetry.humanityScore > 0
      ? telemetry.humanityScore
      : computeHumanityScore(telemetry);

  if (score >= 82) {
    return {
      verdict: 'CERTIFIED PROBABLY HUMAN',
      subtitle: 'Margin of error: 1–2 suspicious elbows',
      stampColor: '#1f7a4c',
    };
  }
  if (score >= 55) {
    return {
      verdict: 'QUESTIONABLE BIPED',
      subtitle: 'Passed posture check; failed snack audit',
      stampColor: '#b86f00',
    };
  }
  if (score >= 30) {
    return {
      verdict: 'SUSPECTED MARSUPIAL CLUSTER',
      subtitle: 'Recommend background check & sealed trash lids',
      stampColor: '#b33b24',
    };
  }
  return {
    verdict: 'DEFINITELY THREE RACCOONS',
    subtitle: 'Escorted politely toward nearest Wendy\'s dumpster',
    stampColor: '#8f1d1d',
  };
}

export function buildIncidentBullets(telemetry: TelemetryLog): string[] {
  const bullets: string[] = [];

  for (const incident of telemetry.incidents) {
    const trimmed = incident.trim();
    if (trimmed.length > 0 && !bullets.includes(trimmed)) {
      bullets.push(trimmed);
    }
    if (bullets.length >= 3) break;
  }

  if (telemetry.mugsShattered > 0) {
    bullets.push(
      `Shattered ${telemetry.mugsShattered} fragile ${telemetry.mugsShattered === 1 ? 'vessel' : 'vessels'} during routine small-talk.`,
    );
  }
  if (telemetry.spillsOnNpc > 0) {
    bullets.push(
      `Splashed beverages onto ${telemetry.spillsOnNpc === 1 ? 'the host once' : `the host ${telemetry.spillsOnNpc} times`} with confident eye contact.`,
    );
  }
  if (telemetry.fedoraDrops > 0) {
    bullets.push(
      `Lost fedora ${telemetry.fedoraDrops} ${telemetry.fedoraDrops === 1 ? 'time' : 'times'}, briefly revealing unexplainable ears.`,
    );
  }
  if (telemetry.buttonsPopped > 0) {
    bullets.push(
      `Popped ${telemetry.buttonsPopped} trench coat ${telemetry.buttonsPopped === 1 ? 'button' : 'buttons'} under extreme internal tension.`,
    );
  }
  if (telemetry.feralAnswers > 0) {
    bullets.push(
      `Delivered ${telemetry.feralAnswers} wildly feral dialogue ${telemetry.feralAnswers === 1 ? 'response' : 'responses'} without blinking.`,
    );
  }
  if (telemetry.chairsTipped > 0) {
    bullets.push(
      `Destabilized ${telemetry.chairsTipped} piece${telemetry.chairsTipped === 1 ? '' : 's'} of innocent furniture.`,
    );
  }
  if (telemetry.catches > 0) {
    bullets.push(
      `Showed freakish reflexes by catching ${telemetry.catches} falling ${telemetry.catches === 1 ? 'item' : 'items'} mid-air.`,
    );
  }

  // Guarantee 4–6 punchy deadpan bullets even on a clean run
  const fallbacks = [
    `Completed ${telemetry.tasksCompleted}/${telemetry.totalTasks} standard adult tasks in ${Math.max(1, Math.round(telemetry.durationSec))}s.`,
    `Maintained suspiciously upright balance at peak tilt velocity (${telemetry.peakAngularVelocity.toFixed(1)} rad/s).`,
    telemetry.won
      ? 'Successfully passed basic eye-contact scrutiny with zero exposed tails.'
      : 'Coat integrity failed catastrophically before quarterly benefits could be explained.',
    'Candidate insisted name was "Hugh Mann" despite trembling sleeve activity.',
    'HR recommends storing all aluminum foil and breadbaskets above elbow height.',
  ];

  for (const line of fallbacks) {
    if (bullets.length >= 4) break;
    if (!bullets.includes(line)) {
      bullets.push(line);
    }
  }

  return bullets.slice(0, 6);
}

export function buildShareText(telemetry: TelemetryLog): string {
  const score = computeHumanityScore({ ...telemetry });
  const stamp = computeVerdictStamp({ ...telemetry, humanityScore: score });
  const bullets = buildIncidentBullets(telemetry);
  const topTwo = bullets.slice(0, 2).map((b) => `• ${b}`).join('\n');

  return [
    `Definitely One Human — ${telemetry.scenarioTitle}`,
    `Humanity Score: ${score}% (${stamp.verdict})`,
    topTwo,
    'Can you pretend to be one normal adult?',
  ].join('\n');
}

export class ChaosCaptureManager {
  private snapshot: ChaosSnapshot = {
    dataUrl: null,
    score: 0,
    timestamp: 0,
    caption: 'Awaiting peak chaos...',
  };
  private lastCaptureMs = -Infinity;

  reset(): void {
    this.snapshot = {
      dataUrl: null,
      score: 0,
      timestamp: 0,
      caption: 'Awaiting peak chaos...',
    };
    this.lastCaptureMs = -Infinity;
  }

  getSnapshot(): ChaosSnapshot {
    return this.snapshot;
  }

  computeChaosScore(sample: ChaosSample): number {
    const score =
      Math.abs(sample.angularVelocity) * 12 +
      Math.abs(sample.tiltDeg) * 0.6 +
      sample.brokenCount * 35 +
      (sample.fedoraDropped ? 40 : 0) +
      (sample.coatExploded ? 120 : 0);
    return Number.isFinite(score) ? score : 0;
  }

  private captureCanvas(canvas: HTMLCanvasElement | null): string | null {
    if (!canvas || typeof canvas.toDataURL !== 'function') {
      return null;
    }
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  maybeCapture(
    canvas: HTMLCanvasElement | null,
    sample: ChaosSample,
    nowMs = Date.now(),
  ): ChaosSnapshot {
    const score = this.computeChaosScore(sample);
    const beatsBest = score >= this.snapshot.score + 8;
    const throttleReady = nowMs - this.lastCaptureMs >= 400;

    if (beatsBest && throttleReady) {
      const dataUrl = this.captureCanvas(canvas);
      this.snapshot = {
        dataUrl: dataUrl ?? this.snapshot.dataUrl,
        score,
        timestamp: nowMs,
        caption: sample.caption,
      };
      this.lastCaptureMs = nowMs;
    }

    return this.snapshot;
  }

  forceCapture(
    canvas: HTMLCanvasElement | null,
    sample: ChaosSample,
    nowMs = Date.now(),
  ): ChaosSnapshot {
    const score = Math.max(this.snapshot.score, this.computeChaosScore(sample));
    const dataUrl = this.captureCanvas(canvas);
    this.snapshot = {
      dataUrl: dataUrl ?? this.snapshot.dataUrl,
      score,
      timestamp: nowMs,
      caption: sample.caption || this.snapshot.caption,
    };
    this.lastCaptureMs = nowMs;
    return this.snapshot;
  }
}
