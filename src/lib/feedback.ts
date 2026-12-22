/**
 * Sound and vibration for timers.
 *
 * Browsers only allow audio after the user has tapped something, so
 * `unlockAudio()` is called from the first tap of a workout.
 */

let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null; // no audio support; vibration still works
  }
}

type Tone = [freq: number, offset: number, duration: number];
export type Cue = 'tick' | 'go' | 'warning' | 'alarm';

const TONES: Record<Cue, Tone[]> = {
  tick: [[660, 0, 0.08]],
  go: [[880, 0, 0.35]],
  warning: [
    [740, 0, 0.1],
    [740, 0.16, 0.1],
  ],
  alarm: [
    [880, 0, 0.15],
    [1175, 0.18, 0.22],
  ],
};

const VIBRATION: Record<Cue, number | number[]> = {
  tick: 30,
  go: 250,
  warning: [80, 60, 80],
  alarm: [180, 80, 180],
};

function tone(freq: number, startAt: number, duration: number): OscillatorNode | null {
  if (!ctx) return null;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  osc.type = 'sine';
  const t = ctx.currentTime + startAt;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
  return osc;
}

/*
 * Keep-awake sound. Phones put a web app to sleep soon after you switch away,
 * which freezes the countdown in the notification. Apps that are playing sound
 * are left running, so while a timer runs in the background we play a very low,
 * very quiet hum (25 Hz, about -63 dB): too low and quiet to hear, but enough
 * for the phone to count it as sound.
 */
let keepAwakeOsc: OscillatorNode | null = null;

export function startKeepAwake(): void {
  if (!ctx || keepAwakeOsc) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 25;
    gain.gain.value = 0.001;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    keepAwakeOsc = osc;
  } catch {
    keepAwakeOsc = null;
  }
}

export function stopKeepAwake(): void {
  try {
    keepAwakeOsc?.stop();
    keepAwakeOsc?.disconnect();
  } catch {
    // already stopped
  }
  keepAwakeOsc = null;
}

function vibrate(pattern: number | number[]) {
  navigator.vibrate?.(pattern);
}

/** Vibration for a cue, without its sound (the sound was scheduled ahead). */
export function vibrateCue(cue: Cue): void {
  vibrate(VIBRATION[cue]);
}

/**
 * Plays a cue's sound at a set time (ms since epoch). It is queued in the
 * audio system ahead of time, so it still sounds on time while you are in
 * another app. Returns a function that cancels it.
 */
export function scheduleCue(cue: Cue, atMs: number): () => void {
  if (ctx?.state === 'suspended') void ctx.resume();
  const delay = Math.max(0, (atMs - Date.now()) / 1000);
  const oscs = TONES[cue].map(([f, offset, d]) => tone(f, delay + offset, d));
  return () =>
    oscs.forEach((o) => {
      try {
        o?.stop();
        o?.disconnect();
      } catch {
        // already finished
      }
    });
}

/** Short tick for countdown seconds (3, 2, 1). */
export function tick(): void {
  scheduleCue('tick', 0);
  vibrateCue('tick');
}

/** One long beep: the hold starts now. */
export function go(): void {
  scheduleCue('go', 0);
  vibrateCue('go');
}

/** Two short beeps: 10 seconds left. */
export function warning(): void {
  scheduleCue('warning', 0);
  vibrateCue('warning');
}

/** Two rising beeps: target reached / timer finished. */
export function alarm(): void {
  scheduleCue('alarm', 0);
  vibrateCue('alarm');
}

/** Light haptic for confirming a set. */
export function tap(): void {
  vibrate(12);
}
