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

function tone(freq: number, startAt: number, duration: number) {
  if (!ctx) return;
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
}

function vibrate(pattern: number | number[]) {
  navigator.vibrate?.(pattern);
}

/** Short tick for countdown seconds (3, 2, 1). */
export function tick(): void {
  tone(660, 0, 0.08);
  vibrate(30);
}

/** One long beep: the hold starts now. */
export function go(): void {
  tone(880, 0, 0.35);
  vibrate(250);
}

/** Two short beeps: 10 seconds left. */
export function warning(): void {
  tone(740, 0, 0.1);
  tone(740, 0.16, 0.1);
  vibrate([80, 60, 80]);
}

/** Two rising beeps: target reached / timer finished. */
export function alarm(): void {
  tone(880, 0, 0.15);
  tone(1175, 0.18, 0.22);
  vibrate([180, 80, 180]);
}

/** Light haptic for confirming a set. */
export function tap(): void {
  vibrate(12);
}
