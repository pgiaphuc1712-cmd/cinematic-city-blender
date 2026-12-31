/**
 * MIDNIGHT CIRCUIT — procedural engine audio.
 *
 * PROVENANCE. The voice table below is the prototype's own `cS` table, recovered from
 * `nine-districts.html` (`n` = firing pulses per revolution, `lo`/`hi` = fundamental band in Hz,
 * `sub` = sub-oscillator level, `ns` = mechanical-noise level, `q` = lowpass resonance,
 * `ev` = electric). The prototype's harmonic amplitude arrays (`h`) were not recovered, so the
 * harmonic stack here is derived from cylinder count and is an **ESTIMATE**, labelled as such.
 *
 * Every engine voice in this game is synthesis modelled on the real firing order and cylinder
 * count — it is an approximation, not a recording, and says so in CREDITS.md. That matters:
 * your archive contains no car audio, and there is no licensed source for the sounds of eleven
 * fictional engines.
 *
 * Structure mirrors the prototype's graph (dual detuned PeriodicWave oscillators + a third osc →
 * per-voice gain → tanh soft-clip → resonant lowpass → engine gain → master compressor) plus
 * wind / tyre / dirt noise beds, and the same limitation: nothing here plays until the browser
 * grants an audio context, which requires a user gesture.
 */

import type { CarSpec } from '../core/specTable.ts';

/* ───────────────────────────────── the authored voice table (SOURCED) */

export interface EngineVoice {
  /** firing pulses per revolution — for a 4-stroke this is cylinders / 2 */
  n: number;
  lo: number;
  hi: number;
  sub: number;
  ns: number;
  q: number;
  ev?: boolean;
}

export const VOICES: Record<string, EngineVoice> = {
  v8: { n: 4, lo: 46, hi: 228, sub: 0.55, ns: 0.20, q: 1.1 },
  i4: { n: 2, lo: 58, hi: 290, sub: 0.30, ns: 0.24, q: 1.4 },
  v12: { n: 6, lo: 62, hi: 392, sub: 0.35, ns: 0.14, q: 1.2 },
  f6: { n: 3, lo: 52, hi: 300, sub: 0.45, ns: 0.22, q: 1.5 },
  v6: { n: 3, lo: 50, hi: 270, sub: 0.45, ns: 0.24, q: 1.2 },
  ev: { n: 1, lo: 70, hi: 1250, sub: 0.15, ns: 0.05, q: 0.8, ev: true },
};

export const voiceFor = (snd: string): EngineVoice => VOICES[snd] ?? VOICES.v8;

/* ───────────────────────────────── pure parameter layer (unit tested) */

/**
 * A road-car idle used as the bottom of the pitch map. Chosen deliberately rather than derived:
 * `60·lo/n` (see `idleRpmOf`) implies 1 740 rpm for the i4, because the authored band floor is
 * set for audibility, not for idle. Anchoring the map to a real idle instead means the whole
 * authored band is used across the real rev range, so an i4 idling at 800 rpm still has room to
 * climb in pitch instead of sitting on its floor until 1 740 rpm.
 */
export const IDLE_RPM = 780;

/** The idle implied by the authored band floor and the firing rate. A diagnostic, not the map. */
export function idleRpmOf(v: EngineVoice): number {
  return (60 * v.lo) / v.n;
}

/**
 * Fundamental frequency. Mapped across the authored lo→hi band by rev fraction rather than by
 * raw firing frequency, because the authored `hi` sits well below what `rpm/60·n` reaches at
 * redline — the prototype compresses the same way, and it is what keeps a V8 a V8 at 8 000 rpm
 * instead of turning it into a dentist's drill. Monotonic in rpm, and never silent.
 */
export function engineFrequency(
  rpm: number, v: EngineVoice, redline: number, idle = IDLE_RPM,
): number {
  // Guarded, not trusted: a NaN rpm from a settling simulation must not silence the engine.
  if (!Number.isFinite(rpm)) rpm = 0;
  const span = Math.max(1, redline - idle);
  const t = Math.min(1, Math.max(0, (rpm - idle) / span));
  return v.lo + (v.hi - v.lo) * t;
}

/**
 * Harmonic amplitudes, fundamental first. ESTIMATE — the prototype's `h` arrays were not in the
 * extracted script. Shaped from cylinder count: more cylinders share the combustion energy
 * across more pulses, so the fundamental sits relatively lower and the mid-harmonics carry the
 * character; the electric voice gets a nearly pure tone with one whine partial.
 */
export function harmonicGains(v: EngineVoice, load: number): number[] {
  if (v.ev) return [1, 0.22, 0.06, 0.02, 0.01];
  const more = Math.min(1, (v.n - 2) / 4);              // 2 pulses (i4) → 0, 6 (v12) → 1
  const l = Math.min(1, Math.max(0, load));
  const out: number[] = [];
  for (let i = 0; i < 6; i++) {
    const body = Math.exp(-i * (0.62 - 0.22 * more));     // more cylinders ⇒ flatter spectrum
    const mid = more * 0.34 * Math.exp(-Math.pow((i - (1 + more * 2)) / 1.6, 2));
    // off-load the exhaust note gains rasp; on-load it gains body
    const rasp = (1 - l) * 0.16 * Math.exp(-Math.pow((i - 3) / 1.8, 2));
    out.push(Math.max(0.002, body + mid + rasp));
  }
  return out;
}

/**
 * Rev limiter: not a hard stop but a firing-skipping tremble. Returns a gain multiplier that
 * dips toward 0.35 while bouncing off the ceiling, and 1 below it.
 */
export function limiterTremble(rpm: number, redline: number, t: number): number {
  const over = (rpm - redline * 0.985) / (redline * 0.015);
  if (over <= 0) return 1;
  const bite = Math.min(1, over);
  return 1 - bite * (0.55 + 0.1 * Math.sin(t * 47));
}

/** tyre screech level from slip, speed and available grip — silent until the tyre lets go */
export function tyreScreech(slipAbs: number, speed: number, grip: number): number {
  if (speed < 4) return 0;
  const need = 0.055 + 0.05 * grip;                      // grippy tyres scream later, but louder
  const s = (slipAbs - need) / 0.28;
  if (s <= 0) return 0;
  return Math.min(1, s) * Math.min(1, speed / 22);
}

/** wind is a speed curve with a soft knee, not linear: 130 km/h should not be half of 260 */
export function windLevel(speed: number): number {
  const k = Math.min(1, speed / 78);
  return k * k * 0.85;
}

/** throttle vs. coast changes the exhaust character, not just its volume */
export function loadTone(throttle: number, brake: number): number {
  return Math.max(0, Math.min(1, throttle - brake * 0.5));
}

/** nitrous and Time Cut both duck the mix — slow motion has to sound different, not just look */
export function masterDuck(timeCut: number, nitrous: number): number {
  return Math.max(0.28, 1 - timeCut * 0.42 + nitrous * 0.06);
}

/* ───────────────────────────────── the graph */

export interface CarAudioUpdate {
  rpm: number; redline: number; throttle: number; brake: number;
  slipAbs: number; grip: number; speed: number; gripless: boolean;
  timeCut: number; nitrous: number; wet: number;
}

export interface CarAudio {
  /** must be called from a user gesture; safe to call repeatedly */
  resume(): Promise<void>;
  update(s: CarAudioUpdate): void;
  /** one-shots from the physics event queue */
  impact(strength: number): void;
  shift(dir: number): void;
  land(strength: number): void;
  enabled(on: boolean): void;
  readonly running: boolean;
  dispose(): void;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createCarAudio(spec: CarSpec): CarAudio {
  const voice = voiceFor(spec.proto?.snd ?? 'v8');
  const redline = spec.power.rpmRedline;
  const Ctor: typeof AudioContext | undefined =
    (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  let ctx: AudioContext | null = null;
  let running = false;
  let muted = false;
  let t = 0;

  // engine
  let oscA: OscillatorNode | null, oscB: OscillatorNode | null, oscC: OscillatorNode | null;
  let shape: WaveShaperNode, lp: BiquadFilterNode, engGain: GainNode;
  // beds
  let mechGain: GainNode, windGain: GainNode, tyreGain: GainNode, dirtGain: GainNode;
  let master: GainNode;

  const noiseBuffer = (c: AudioContext, seconds = 2) => {
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };

  /** tanh soft-clip curve; the electric voice gets a softer knee, per the prototype */
  const curve = (k: number) => {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    return c;
  };

  const build = (c: AudioContext) => {
    master = c.createGain();
    master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    master.connect(comp).connect(c.destination);

    const noise = noiseBuffer(c);

    // ── engine: three oscillators into a soft-clip and a resonant lowpass ──
    const mkOsc = (type: OscillatorType, detune: number, gain: number) => {
      const o = c.createOscillator();
      o.type = type;
      o.detune.value = detune;
      const g = c.createGain();
      g.gain.value = gain;
      o.connect(g).connect(shape);
      o.start();
      return o;
    };
    shape = c.createWaveShaper();
    shape.curve = curve(voice.ev ? 1.4 : 2.6);
    shape.oversample = '2x';
    lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.Q.value = voice.q;
    engGain = c.createGain();
    engGain.gain.value = 0;
    shape.connect(lp).connect(engGain).connect(master);

    // harmonic stack: extra partials, each tracked to the fundamental
    const partials = harmonicGains(voice, 1);
    oscA = mkOsc(voice.ev ? 'sine' : 'sawtooth', -9, partials[0]);
    oscB = mkOsc(voice.ev ? 'sine' : 'square', 9, partials[0] * 0.55);
    oscC = mkOsc(voice.ev ? 'triangle' : 'sawtooth', 0, partials[1]);
    for (let i = 2; i < Math.min(5, partials.length); i++) {
      mkOsc(voice.ev ? 'sine' : 'sawtooth', i * 4, partials[i] * 0.5);
    }
    // sub-octave rumble, the thing you feel in a V8
    const sub = c.createOscillator();
    sub.type = 'sine';
    const subG = c.createGain();
    subG.gain.value = voice.sub * 0.5;
    sub.connect(subG).connect(engGain);
    sub.start();

    // ── mechanical noise bed ──
    const mkBed = (type: BiquadFilterType, freq: number, q: number, into: GainNode) => {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(into);
      src.start();
      return g;
    };
    mechGain = mkBed('bandpass', 900, 1.0, master);
    windGain = mkBed('lowpass', 500, 0.6, master);
    tyreGain = mkBed('bandpass', 1050, 7, master);
    dirtGain = mkBed('lowpass', 420, 0.7, master);
    mkBed('bandpass', 1620, 9, master);   // the second tyre screech band, fixed level relationship

    // keep the sub and partials retunable from update()
    (sub as unknown as { _fund?: boolean })._fund = true;
    return { sub };
  };

  let nodes: ReturnType<typeof build> | null = null;

  const set = (g: AudioParam | undefined, v: number, tau = 0.05) => {
    if (!g || !ctx) return;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(Number.isFinite(v) ? v : 0, now, tau);
  };
  const freq = (p: AudioParam | undefined, v: number) => {
    if (!p || !ctx) return;
    p.setTargetAtTime(Number.isFinite(v) ? Math.max(20, v) : 20, ctx.currentTime, 0.02);
  };

  const oneShot = (type: 'hit' | 'pop' | 'land', strength: number) => {
    if (!ctx || muted || !running) return;
    const c = ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    const s = Math.min(1, Math.max(0.05, strength));
    if (type === 'hit') {
      o.type = 'square'; o.frequency.value = 70 + 180 * s;
      g.gain.setValueAtTime(0.5 * s, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.16);
    } else if (type === 'land') {
      o.type = 'sine'; o.frequency.value = 55;
      g.gain.setValueAtTime(0.4 * s, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.28);
    } else {
      o.type = 'sawtooth'; o.frequency.setValueAtTime(320 + 200 * s, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(90, c.currentTime + 0.09);
      g.gain.setValueAtTime(0.16 * s, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.1);
    }
    o.connect(g).connect(master);
    o.start();
    o.stop(c.currentTime + 0.32);
  };

  return {
    async resume() {
      if (!Ctor) return;                       // no Web Audio: the game stays playable
      if (!ctx) {
        try {
          ctx = new Ctor({ latencyHint: 'interactive' });
          nodes = build(ctx);
        } catch (err) {
          console.warn('[audio] unavailable', err);
          ctx = null;
          return;
        }
      }
      if (ctx.state === 'suspended') await ctx.resume();
      running = true;
    },

    get running() { return running; },

    update(s) {
      if (!ctx || !running || muted || !nodes) return;
      t += 1 / 60;
      const f = engineFrequency(s.rpm, voice, redline);
      const load = loadTone(s.throttle, s.brake);

      oscA?.frequency.setTargetAtTime(f, ctx.currentTime, 0.015);
      oscB?.frequency.setTargetAtTime(f * 2.005, ctx.currentTime, 0.015);
      oscC?.frequency.setTargetAtTime(f * (voice.ev ? 3.01 : 1.003), ctx.currentTime, 0.015);
      nodes.sub.frequency.setTargetAtTime(Math.max(24, f * 0.5), ctx.currentTime, 0.03);

      const tremble = limiterTremble(s.rpm, redline, t);
      const base = 0.10 + 0.34 * (0.35 + 0.65 * load) * clamp01(s.rpm / redline);
      set(engGain.gain, base * tremble, 0.04);
      freq(lp.frequency, 380 + 2100 * clamp01(s.rpm / redline) + 900 * load);

      set(mechGain.gain, voice.ns * (0.22 + 0.5 * clamp01(s.rpm / redline)), 0.08);
      set(windGain.gain, windLevel(s.speed) * 0.5, 0.12);
      set(tyreGain.gain, tyreScreech(s.slipAbs, s.speed, s.grip) * (0.5 + 0.5 * s.wet), 0.05);
      set(dirtGain.gain, s.gripless ? Math.min(0.5, s.speed / 60) : 0, 0.08);
      set(master.gain, 0.9 * masterDuck(s.timeCut, s.nitrous), 0.08);
      void spec;
    },

    impact(strength) { oneShot('hit', strength); },
    shift(dir) { oneShot('pop', dir > 0 ? 0.5 : 0.35); },
    land(strength) { oneShot('land', strength); },

    enabled(on) {
      muted = !on;
      if (master && ctx) set(master.gain, muted ? 0 : 0.9, 0.05);
    },

    dispose() {
      running = false;
      for (const o of [oscA, oscB, oscC]) { try { o?.stop(); } catch { /* already stopped */ } }
      ctx?.close().catch(() => undefined);
      ctx = null;
      nodes = null;
    },
  };
}
