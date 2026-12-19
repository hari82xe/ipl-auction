// Layered Web Audio SFX & subtle auction-room ambience engine for IPL ARENA.
// Requires zero external audio assets; respects master mute & volume slider.
// Browser audio is unlocked strictly after a user gesture.

let audioCtx: AudioContext | null = null;
let ambienceGain: GainNode | null = null;
let ambienceSource: AudioBufferSourceNode | null = null;
let ambienceLfo: OscillatorNode | null = null;
let ambienceRunning = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function clampVol(volume: number): number {
  if (!Number.isFinite(volume)) return 0.75;
  return Math.max(0, Math.min(1, volume));
}

function playTone(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  startOffset = 0,
  endFreq?: number,
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playNoiseBurst(
  ctx: AudioContext,
  duration: number,
  filterFreq: number,
  q: number,
  gainPeak: number,
  startOffset = 0,
  filterType: BiquadFilterType = 'bandpass',
): void {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + startOffset);
  filter.Q.setValueAtTime(q, ctx.currentTime + startOffset);

  const gain = ctx.createGain();
  const now = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

/** Soft low-frequency broadcast auditorium room ambience loop. */
export function setAmbienceActive(active: boolean, muted: boolean, volume: number): void {
  const shouldPlay = active && !muted && clampVol(volume) > 0.01;
  if (!shouldPlay) {
    if (ambienceGain && audioCtx && ambienceRunning) {
      try {
        const now = audioCtx.currentTime;
        ambienceGain.gain.cancelScheduledValues(now);
        ambienceGain.gain.setTargetAtTime(0.0001, now, 0.18);
      } catch {
        // Ignore fade errors
      }
    }
    return;
  }

  const ctx = getCtx();
  if (!ctx) return;

  const targetGain = 0.032 * clampVol(volume);

  if (!ambienceRunning) {
    try {
      const dur = 4;
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const out = buf.getChannelData(0);
      // Warm brown-ish noise for distant hall murmur
      let last = 0;
      for (let i = 0; i < out.length; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (last + 0.025 * white) / 1.025;
        last = out[i];
        out[i] *= 2.8;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(420, ctx.currentTime);

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(95, ctx.currentTime);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(1, ctx.currentTime);

      // Gentle crowd-murmur breathing modulation
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.18, ctx.currentTime);
      lfoDepth.gain.setValueAtTime(0.28, ctx.currentTime);
      lfo.connect(lfoDepth);
      lfoDepth.connect(modGain.gain);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.45);

      src.connect(lowpass);
      lowpass.connect(highpass);
      highpass.connect(modGain);
      modGain.connect(master);
      master.connect(ctx.destination);

      src.start();
      lfo.start();

      ambienceSource = src;
      ambienceLfo = lfo;
      ambienceGain = master;
      ambienceRunning = true;
    } catch {
      ambienceRunning = false;
    }
  } else if (ambienceGain) {
    try {
      const now = ctx.currentTime;
      ambienceGain.gain.cancelScheduledValues(now);
      ambienceGain.gain.setTargetAtTime(targetGain, now, 0.2);
    } catch {
      // Ignore update errors
    }
  }
}

export function stopAmbience(): void {
  if (!ambienceRunning) return;
  try {
    ambienceSource?.stop();
    ambienceLfo?.stop();
    ambienceSource?.disconnect();
    ambienceLfo?.disconnect();
    ambienceGain?.disconnect();
  } catch {
    // Ignore teardown errors
  }
  ambienceSource = null;
  ambienceLfo = null;
  ambienceGain = null;
  ambienceRunning = false;
}

/** Crisp televised transition sweep when a new player enters the stage. */
export function playTransitionSound(muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  playNoiseBurst(ctx, 0.24, 650, 1.2, 0.045 * v, 0, 'bandpass');
  playTone(ctx, 392, 0.16, 'sine', 0.075 * v, 0.04);
  playTone(ctx, 523.25, 0.22, 'sine', 0.075 * v, 0.11);
  playTone(ctx, 659.25, 0.32, 'triangle', 0.065 * v, 0.18);
}

/** Short studio chime signalling open bidding countdown has started. */
export function playCountdownStart(muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 740, 0.12, 'triangle', 0.08 * v, 0);
  playTone(ctx, 987.77, 0.2, 'sine', 0.07 * v, 0.07);
}

/** Distinct paddle-raise sound when a new bid lands. */
export function playBidSound(isUser: boolean, muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  if (isUser) {
    playTone(ctx, 587.33, 0.13, 'triangle', 0.15 * v, 0);
    playTone(ctx, 880, 0.22, 'triangle', 0.13 * v, 0.055);
  } else {
    playTone(ctx, 440, 0.11, 'sine', 0.095 * v, 0, 520);
    playNoiseBurst(ctx, 0.035, 1900, 3, 0.025 * v, 0);
  }
}

/** Subtle countdown tick during going-once / going-twice window. */
export function playCountdownTick(urgent: boolean, muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(
    ctx,
    urgent ? 1046.5 : 659.25,
    urgent ? 0.065 : 0.045,
    urgent ? 'triangle' : 'sine',
    (urgent ? 0.075 : 0.04) * v,
  );
}

/** Realistic wooden auction gavel double-knock with filtered wood crack. */
export function playSoldHammer(muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Strike 1
  playTone(ctx, 195, 0.11, 'triangle', 0.28 * v, 0, 58);
  playNoiseBurst(ctx, 0.045, 920, 2.2, 0.19 * v, 0);
  // Strike 2 (firm final slam)
  playTone(ctx, 165, 0.16, 'triangle', 0.34 * v, 0.16, 48);
  playNoiseBurst(ctx, 0.06, 780, 2.0, 0.24 * v, 0.16);
}

/** Warm celebratory broadcast triad chime following hammer drop. */
export function playSoldFanfare(muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 523.25, 0.48, 'sine', 0.11 * v, 0.04);
  playTone(ctx, 659.25, 0.5, 'sine', 0.1 * v, 0.11);
  playTone(ctx, 783.99, 0.62, 'triangle', 0.11 * v, 0.18);
  playTone(ctx, 1046.5, 0.65, 'sine', 0.075 * v, 0.26);
}

/** Subdued descending tone when a player goes unsold. */
export function playUnsoldTone(muted: boolean, volume = 0.75): void {
  if (muted) return;
  const v = clampVol(volume);
  if (v <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  playTone(ctx, 329.63, 0.22, 'triangle', 0.13 * v, 0, 260);
  playTone(ctx, 220, 0.42, 'sine', 0.12 * v, 0.18, 168);
}

/** Backwards-compatible alias for starting a lot. */
export function playLotStart(muted: boolean, volume = 0.75): void {
  playTransitionSound(muted, volume);
}
