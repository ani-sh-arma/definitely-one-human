import type { SpeechTone } from '../types.ts';

export type ComedySfx =
  | 'shush'
  | 'button_pop'
  | 'shatter'
  | 'pour'
  | 'splash'
  | 'chair_squeak'
  | 'paws'
  | 'chitter'
  | 'beep'
  | 'clink'
  | 'task_done'
  | 'grab'
  | 'explosion'
  | 'fedora_pop';

interface ChordSpec {
  bass: [number, number];
  voicing: number[];
}

const BOSSA_CHORDS: readonly ChordSpec[] = [
  // Cmaj7
  { bass: [65.41, 98.0], voicing: [246.94, 293.66, 329.63, 392.0] },
  // A7
  { bass: [55.0, 82.41], voicing: [220.0, 277.18, 329.63, 392.0] },
  // Dm7
  { bass: [73.42, 110.0], voicing: [261.63, 293.66, 349.23, 440.0] },
  // G7
  { bass: [98.0, 73.42], voicing: [246.94, 293.66, 349.23, 392.0] },
];

// Classic 8-eighth-note bossa comping feel per bar (1 = hit, 0 = rest)
const BOSSA_COMP_STEPS = new Set([0, 3, 6]);
// Subtle extra syncopation on alternating bars
const BOSSA_COMP_STEPS_ALT = new Set([0, 3, 5, 7]);

function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  try {
    if (typeof window === 'undefined') return null;
    const win = window as Window & {
      webkitAudioContext?: new () => AudioContext;
    };
    return window.AudioContext ?? win.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

export class ComedyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTremoloGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private tremoloOsc: OscillatorNode | null = null;

  private muted = false;
  private suspicion = 0;
  private isPlaying = false;
  private musicRunning = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private wobblePhase = 0;

  unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtor = getAudioContextConstructor();
        if (!AudioCtor) return;
        this.ctx = new AudioCtor();
        this.buildAudioGraph(this.ctx);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay resume rejections until the next user gesture.
        });
      }

      if (this.musicRunning && this.musicTimer === null) {
        this.beginSchedulerLoop();
      }
    } catch {
      // Gracefully operate silently when WebAudio is unavailable.
    }
  }

  private buildAudioGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0 : 0.85, ctx.currentTime);

    const music = ctx.createGain();
    music.gain.setValueAtTime(this.isPlaying ? 0.28 : 0.14, ctx.currentTime);

    const tremoloGain = ctx.createGain();
    tremoloGain.gain.setValueAtTime(0.92, ctx.currentTime);

    const tremoloLfo = ctx.createOscillator();
    const tremoloDepth = ctx.createGain();
    tremoloLfo.type = 'sine';
    tremoloLfo.frequency.setValueAtTime(4.4, ctx.currentTime);
    tremoloDepth.gain.setValueAtTime(0.08, ctx.currentTime);
    tremoloLfo.connect(tremoloDepth);
    tremoloDepth.connect(tremoloGain.gain);
    tremoloLfo.start();

    const sfx = ctx.createGain();
    sfx.gain.setValueAtTime(0.88, ctx.currentTime);

    tremoloGain.connect(music);
    music.connect(compressor);
    sfx.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.musicGain = music;
    this.musicTremoloGain = tremoloGain;
    this.sfxGain = sfx;
    this.tremoloOsc = tremoloLfo;
    this.noiseBuffer = this.createNoiseBuffer(ctx, 1.5);
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
      }
    } catch {
      // Ignore audio errors when muting.
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  startMusic(): void {
    this.musicRunning = true;
    try {
      if (!this.ctx) {
        this.unlock();
      }
      if (!this.ctx) return;
      if (this.musicTimer !== null) return;
      this.beginSchedulerLoop();
    } catch {
      // Ignore WebAudio scheduling errors.
    }
  }

  stopMusic(): void {
    this.musicRunning = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  updateMusicState(suspicion: number, isPlaying: boolean): void {
    this.suspicion = clampNum(suspicion, 0, 100);
    this.isPlaying = isPlaying;

    try {
      if (!this.ctx || !this.musicGain) return;
      const tension = this.getTension();
      const targetGain = isPlaying ? 0.24 + tension * 0.08 : 0.13;
      this.musicGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);
      if (this.tremoloOsc) {
        this.tremoloOsc.frequency.setTargetAtTime(4.4 + tension * 3.1, this.ctx.currentTime, 0.2);
      }
    } catch {
      // Ignore parameter update issues.
    }
  }

  private getTension(): number {
    return clampNum((this.suspicion - 70) / 30, 0, 1);
  }

  private getCurrentBpm(): number {
    return 108 + this.getTension() * 28; // 108 BPM → 136 BPM past 70% suspicion
  }

  private beginSchedulerLoop(): void {
    if (!this.ctx) return;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
    }
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicTimer = setInterval(() => {
      this.scheduleMusicAhead();
    }, 35);
  }

  private scheduleMusicAhead(): void {
    try {
      if (!this.musicRunning || !this.ctx || this.ctx.state !== 'running') return;
      const lookaheadSec = 0.16;
      if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
        this.nextNoteTime = this.ctx.currentTime + 0.03;
      }

      while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
        this.scheduleBossaStep(this.stepIndex, this.nextNoteTime);
        const eighthDur = 60 / this.getCurrentBpm() / 2;
        this.nextNoteTime += eighthDur;
        this.stepIndex = (this.stepIndex + 1) % 32; // 4 bars × 8 eighth notes
      }
    } catch {
      // Keep scheduler safe.
    }
  }

  private scheduleBossaStep(step: number, time: number): void {
    if (!this.ctx || !this.musicTremoloGain || !this.musicGain) return;
    const bar = Math.floor(step / 8) % BOSSA_CHORDS.length;
    const beatEighth = step % 8;
    const chord = BOSSA_CHORDS[bar];
    const eighthDur = 60 / this.getCurrentBpm() / 2;
    const tension = this.getTension();

    // Subtle comedic detune wobble climbs past 70% suspicion
    this.wobblePhase += 0.68;
    const detuneCents = tension * (Math.sin(this.wobblePhase) * 20 + (Math.random() - 0.5) * 14);

    // 1. Upright plucked bassline on beats 1 and 3 (eighth 0 and 4)
    if (beatEighth === 0 || beatEighth === 4) {
      const bassFreq = beatEighth === 0 ? chord.bass[0] : chord.bass[1];
      this.playBossaBass(bassFreq, time, eighthDur * 2.4, detuneCents * 0.6);
    }

    // 2. Polite corporate Rhodes chord comping
    const pattern = bar % 2 === 1 ? BOSSA_COMP_STEPS_ALT : BOSSA_COMP_STEPS;
    if (pattern.has(beatEighth)) {
      const duration = beatEighth === 6 ? eighthDur * 2.1 : eighthDur * 2.35;
      const velocity = beatEighth === 0 ? 0.14 : 0.105;
      this.playRhodesChord(chord.voicing, time, duration, velocity, detuneCents);
    }

    // 3. Light brush shaker / cross-stick rhythm
    const isAccent = beatEighth === 2 || beatEighth === 5 || beatEighth === 7;
    this.playBrushShaker(time, isAccent ? 0.05 + tension * 0.025 : 0.025 + tension * 0.015, isAccent);

    if (beatEighth === 3 || beatEighth === 6) {
      this.playSoftRimTick(time, 0.032 + tension * 0.014);
    }
  }

  private playRhodesChord(
    freqs: number[],
    time: number,
    duration: number,
    gainLevel: number,
    detuneCents: number,
  ): void {
    if (!this.ctx || !this.musicTremoloGain) return;
    const perNote = gainLevel / freqs.length;

    for (let i = 0; i < freqs.length; i += 1) {
      const freq = freqs[i];
      const stagger = i * 0.006;
      const t0 = time + stagger;

      const osc = this.ctx.createOscillator();
      const tine = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const tineEnv = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(detuneCents + (i - 1.5) * 2.2, t0);

      // Gentle Rhodes bell-tine attack partial
      tine.type = 'triangle';
      tine.frequency.setValueAtTime(freq * 2, t0);
      tine.detune.setValueAtTime(detuneCents * 1.15, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(perNote, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0001, perNote * 0.45), t0 + duration * 0.48);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      tineEnv.gain.setValueAtTime(0.0001, t0);
      tineEnv.gain.linearRampToValueAtTime(perNote * 0.28, t0 + 0.005);
      tineEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(0.16, duration * 0.5));

      osc.connect(env);
      tine.connect(tineEnv);
      tineEnv.connect(env);
      env.connect(this.musicTremoloGain);

      osc.start(t0);
      tine.start(t0);
      osc.stop(t0 + duration + 0.03);
      tine.stop(t0 + duration + 0.03);
    }
  }

  private playBossaBass(freq: number, time: number, duration: number, detuneCents: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.03, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.04);
    osc.detune.setValueAtTime(detuneCents, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + duration * 0.6);
    filter.Q.setValueAtTime(1.1, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  private playBrushShaker(time: number, gainLevel: number, accented: boolean): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accented ? 5600 : 4400, time);
    filter.Q.setValueAtTime(accented ? 1.8 : 2.6, time);

    const env = this.ctx.createGain();
    const dur = accented ? 0.075 : 0.048;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.musicGain);

    const offset = Math.random() * 0.7;
    src.start(time, offset, dur + 0.02);
  }

  private playSoftRimTick(time: number, gainLevel: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, time);
    osc.frequency.exponentialRampToValueAtTime(410, time + 0.022);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);

    osc.connect(env);
    env.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + 0.04);
  }

  playNpcGibberish(tone: SpeechTone): void {
    try {
      if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const count = tone === 'alarmed' ? 6 : 4 + Math.floor(Math.random() * 3);
      const baseHz =
        tone === 'suspicious'
          ? 118
          : tone === 'impressed'
            ? 162
            : tone === 'alarmed'
              ? 176
              : 136;
      const stepDur = tone === 'alarmed' ? 0.068 : 0.088;

      for (let i = 0; i < count; i += 1) {
        const t0 = now + i * (stepDur + Math.random() * 0.015);
        const dur = stepDur * (0.72 + Math.random() * 0.25);

        let contour = 1 + (Math.random() - 0.5) * 0.18;
        if (tone === 'suspicious' && i >= count - 2) {
          contour = i === count - 1 ? 1.24 : 0.94;
        } else if (tone === 'impressed') {
          contour = 0.98 + (i / Math.max(1, count - 1)) * 0.22;
        } else if (tone === 'alarmed') {
          contour = 1.05 + (i % 2 === 0 ? 0.18 : -0.05);
        } else {
          contour = 1.04 - (i / Math.max(1, count - 1)) * 0.12 + (Math.random() - 0.5) * 0.08;
        }

        const startHz = baseHz * contour;
        const osc = this.ctx.createOscillator();
        const formant = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(
          startHz * (tone === 'suspicious' && i === count - 1 ? 1.18 : 0.88),
          t0 + dur,
        );

        const vowelHz = [420, 560, 740, 340, 620][(i + Math.floor(Math.random() * 3)) % 5];
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(vowelHz, t0);
        formant.frequency.exponentialRampToValueAtTime(vowelHz * (0.85 + Math.random() * 0.35), t0 + dur);
        formant.Q.setValueAtTime(4.2, t0);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.16, t0 + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(formant);
        formant.connect(env);
        env.connect(this.sfxGain);

        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    } catch {
      // Safe no-op on audio error.
    }
  }

  playHughSpeech(feralSlip = false): void {
    try {
      if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const count = feralSlip ? 5 : 4 + Math.floor(Math.random() * 2);

      for (let i = 0; i < count; i += 1) {
        const isSlipSyllable = feralSlip && i >= count - 2;
        const t0 = now + i * 0.072;
        const dur = isSlipSyllable ? 0.056 : 0.068;

        if (isSlipSyllable) {
          this.playChitterBurst(t0, 0.065, 1380 + (i - (count - 2)) * 340, 0.14);
          continue;
        }

        const osc = this.ctx.createOscillator();
        const vib = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        const formant = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        const baseHz = 245 + Math.random() * 55;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseHz, t0);
        osc.frequency.exponentialRampToValueAtTime(baseHz * (0.94 + Math.random() * 0.24), t0 + dur);

        // Nervous little voice wobble
        vib.type = 'sine';
        vib.frequency.setValueAtTime(17, t0);
        vibGain.gain.setValueAtTime(11, t0);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(720 + Math.random() * 480, t0);
        formant.Q.setValueAtTime(3.2, t0);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.18, t0 + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(formant);
        formant.connect(env);
        env.connect(this.sfxGain);

        osc.start(t0);
        vib.start(t0);
        osc.stop(t0 + dur + 0.02);
        vib.stop(t0 + dur + 0.02);
      }
    } catch {
      // Safe no-op on audio error.
    }
  }

  playSfx(sfx: ComedySfx): void {
    try {
      if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      switch (sfx) {
        case 'shush':
          this.sfxShush(now);
          break;
        case 'button_pop':
          this.sfxButtonPop(now);
          break;
        case 'shatter':
          this.sfxShatter(now);
          break;
        case 'pour':
          this.sfxPour(now);
          break;
        case 'splash':
          this.sfxSplash(now);
          break;
        case 'chair_squeak':
          this.sfxChairSqueak(now);
          break;
        case 'paws':
          this.sfxPaws(now);
          break;
        case 'chitter':
          this.sfxChitter(now);
          break;
        case 'beep':
          this.sfxBeep(now);
          break;
        case 'clink':
          this.sfxClink(now);
          break;
        case 'task_done':
          this.sfxTaskDone(now);
          break;
        case 'grab':
          this.sfxGrab(now);
          break;
        case 'fedora_pop':
          this.sfxFedoraPop(now);
          break;
        case 'explosion':
          this.sfxExplosion(now);
          break;
      }
    } catch {
      // Safe no-op when audio context fails.
    }
  }

  private playFilteredNoise(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    gainLevel: number,
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    filter.Q.setValueAtTime(q, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainLevel, startTime + Math.min(0.015, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    src.start(startTime, Math.random() * 0.5, duration + 0.02);
  }

  private playChitterBurst(
    startTime: number,
    duration: number,
    carrierHz: number,
    gainLevel: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(carrierHz, startTime);
    carrier.frequency.exponentialRampToValueAtTime(carrierHz * 1.24, startTime + duration * 0.45);
    carrier.frequency.exponentialRampToValueAtTime(carrierHz * 0.88, startTime + duration);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(38 + Math.random() * 14, startTime);
    modGain.gain.setValueAtTime(240, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainLevel, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this.sfxGain);

    carrier.start(startTime);
    mod.start(startTime);
    carrier.stop(startTime + duration + 0.02);
    mod.stop(startTime + duration + 0.02);
  }

  private sfxShush(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    // Muffled fabric slap thump
    const thump = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(175, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.09);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    thump.connect(env);
    env.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.12);

    // Quick "shhh" whisper burst
    this.playFilteredNoise(now + 0.012, 0.18, 'bandpass', 3600, 2200, 1.7, 0.22);
  }

  private sfxButtonPop(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const pop = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(240, now);
    pop.frequency.exponentialRampToValueAtTime(790, now + 0.055);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    pop.connect(env);
    env.connect(this.sfxGain);
    pop.start(now);
    pop.stop(now + 0.085);

    // Tiny plastic bounce tick
    const bounce = this.ctx.createOscillator();
    const bEnv = this.ctx.createGain();
    bounce.type = 'triangle';
    bounce.frequency.setValueAtTime(980, now + 0.085);
    bounce.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    bEnv.gain.setValueAtTime(0.0001, now + 0.085);
    bEnv.gain.linearRampToValueAtTime(0.11, now + 0.089);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    bounce.connect(bEnv);
    bEnv.connect(this.sfxGain);
    bounce.start(now + 0.085);
    bounce.stop(now + 0.13);
  }

  private sfxShatter(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    // Ceramic/glass noise crunch
    this.playFilteredNoise(now, 0.22, 'highpass', 2400, 1400, 0.8, 0.28);

    // Multi-band tinkle shards
    const freqs = [2280, 3140, 3920, 4860, 5620, 2790];
    for (let i = 0; i < freqs.length; i += 1) {
      const t0 = now + i * 0.022 + Math.random() * 0.015;
      const dur = 0.14 + Math.random() * 0.14;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i] * (0.94 + Math.random() * 0.12), t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.14, t0 + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
  }

  private sfxPour(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    // Bubbly glug-glug pitch-swept sine pops
    for (let i = 0; i < 4; i += 1) {
      const t0 = now + i * 0.052;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const base = 310 + i * 48 + Math.random() * 40;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.9, t0 + 0.042);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.12, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.055);
    }
    this.playFilteredNoise(now, 0.18, 'bandpass', 1400, 950, 2.2, 0.06);
  }

  private sfxSplash(now: number): void {
    this.playFilteredNoise(now, 0.28, 'bandpass', 1900, 520, 1.3, 0.26);
    this.playFilteredNoise(now + 0.03, 0.16, 'highpass', 2600, 1600, 1.1, 0.11);
  }

  private sfxChairSqueak(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.24);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(7.5, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.28);
  }

  private sfxPaws(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    for (let i = 0; i < 8; i += 1) {
      const t0 = now + i * 0.036 + Math.random() * 0.008;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290 + Math.random() * 140, t0);
      osc.frequency.exponentialRampToValueAtTime(120, t0 + 0.022);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.11, t0 + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.034);
    }
  }

  private sfxChitter(now: number): void {
    const startFreqs = [1320, 1580, 1420, 1760];
    for (let i = 0; i < startFreqs.length; i += 1) {
      this.playChitterBurst(now + i * 0.068, 0.058, startFreqs[i], 0.16);
    }
  }

  private sfxBeep(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const notes = [1760, 2349.32];
    for (let i = 0; i < notes.length; i += 1) {
      const t0 = now + i * 0.075;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.18, t0 + 0.004);
      env.gain.setValueAtTime(0.18, t0 + 0.048);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.075);
    }
  }

  private sfxClink(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const partials: Array<[number, number, number]> = [
      [2680, 0.18, 0.58],
      [2692, 0.14, 0.52],
      [4120, 0.08, 0.34],
      [5480, 0.04, 0.18],
    ];
    for (const [freq, level, dur] of partials) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(level, now + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  private sfxTaskDone(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    // Polite bureaucratic 2-note chime: E5 -> B5
    const notes: Array<[number, number, number]> = [
      [659.25, 0, 0.24],
      [987.77, 0.105, 0.36],
    ];
    for (const [freq, offset, dur] of notes) {
      const t0 = now + offset;
      const osc = this.ctx.createOscillator();
      const over = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      over.type = 'triangle';
      over.frequency.setValueAtTime(freq * 2, t0);

      const overGain = this.ctx.createGain();
      overGain.gain.setValueAtTime(0.18, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.2, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(env);
      over.connect(overGain);
      overGain.connect(env);
      env.connect(this.sfxGain);
      osc.start(t0);
      over.start(t0);
      osc.stop(t0 + dur + 0.03);
      over.stop(t0 + dur + 0.03);
    }
  }

  private sfxGrab(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    this.playFilteredNoise(now, 0.065, 'bandpass', 950, 520, 1.5, 0.14);
    const thump = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(160, now);
    thump.frequency.exponentialRampToValueAtTime(92, now + 0.045);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    thump.connect(env);
    env.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.058);
  }

  private sfxFedoraPop(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    // Comical upward slide-whistle whoop
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1580, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.29);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.34);

    // Light airy whoosh underneath
    this.playFilteredNoise(now, 0.2, 'bandpass', 1200, 3200, 2.5, 0.09);
  }

  private sfxExplosion(now: number): void {
    if (!this.ctx || !this.sfxGain) return;

    // 1. Dramatic brassy comedy stab (Cdim7 panic chord)
    const brassNotes = [130.81, 155.56, 185.0, 220.0, 311.13];
    const brassFilter = this.ctx.createBiquadFilter();
    brassFilter.type = 'lowpass';
    brassFilter.frequency.setValueAtTime(2100, now);
    brassFilter.frequency.exponentialRampToValueAtTime(480, now + 0.65);

    const brassBus = this.ctx.createGain();
    brassBus.gain.setValueAtTime(0.0001, now);
    brassBus.gain.linearRampToValueAtTime(0.28, now + 0.02);
    brassBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    brassFilter.connect(brassBus);
    brassBus.connect(this.sfxGain);

    for (let i = 0; i < brassNotes.length; i += 1) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(brassNotes[i], now);
      osc.detune.setValueAtTime((i - 2) * 8, now);
      osc.connect(brassFilter);
      osc.start(now);
      osc.stop(now + 0.75);
    }

    // 2. Fabric rip tear + coat burst puff
    this.playFilteredNoise(now, 0.34, 'bandpass', 900, 3400, 1.4, 0.32);
    this.playFilteredNoise(now + 0.05, 0.28, 'lowpass', 420, 110, 0.9, 0.28);

    // 3. Three panicked scattering raccoon chitters
    this.playChitterBurst(now + 0.14, 0.09, 1340, 0.18);
    this.playChitterBurst(now + 0.24, 0.08, 1690, 0.17);
    this.playChitterBurst(now + 0.34, 0.1, 1980, 0.16);
    this.playChitterBurst(now + 0.45, 0.09, 1510, 0.14);
  }
}
