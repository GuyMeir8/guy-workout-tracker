/**
 * A small floating timer window that stays on top of other apps, using the
 * browser's picture-in-picture: the countdown is drawn on a canvas, streamed
 * into a muted video, and that video is popped out. Opening it needs a tap
 * (browsers don't allow it otherwise). It closes by itself when you come
 * back to the app, unless keep-open is on (Superset training).
 */

export interface PipFrame {
  label: string;
  /** Big text, e.g. "1:23" or "Go!". */
  text: string;
  /** 0..1, how much of the time has passed. */
  progress: number;
  done: boolean;
}

const W = 360;
const H = 200;

let canvas: HTMLCanvasElement | null = null;
let video: HTMLVideoElement | null = null;
let timer = 0;
let getFrame: (() => PipFrame) | null = null;
let wentAway = false;
/** Superset training: stay open when you come back to the app. */
let keepOpen = false;
/** Set while the app closes the window itself, or the page is going away (refresh). */
let closingByApp = false;
let unloading = false;
let onUserClose: (() => void) | null = null;

export function setPipKeepOpen(on: boolean): void {
  keepOpen = on;
}

/** Called when you close the floating window yourself (not when the app or a refresh does). */
export function setPipUserCloseHandler(fn: (() => void) | null): void {
  onUserClose = fn;
}

export const pipSupported = () =>
  typeof document !== 'undefined' &&
  'pictureInPictureEnabled' in document &&
  document.pictureInPictureEnabled &&
  typeof HTMLCanvasElement !== 'undefined' &&
  'captureStream' in HTMLCanvasElement.prototype;

function cssVar(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function draw() {
  if (!canvas || !getFrame) return;
  const f = getFrame();
  const c = canvas.getContext('2d');
  if (!c) return;
  const accent = cssVar('--accent', '#34d399');
  c.fillStyle = f.done ? accent : '#0b0b0f';
  c.fillRect(0, 0, W, H);
  const fg = f.done ? '#04221a' : '#f4f4f5';

  c.textAlign = 'center';
  c.fillStyle = f.done ? fg : '#8b8b97';
  c.font = '600 22px system-ui, sans-serif';
  c.fillText(f.label.toUpperCase(), W / 2, 44);

  c.fillStyle = fg;
  c.font = '700 96px system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.fillText(f.text, W / 2, 118);
  c.textBaseline = 'alphabetic';

  if (!f.done) {
    c.fillStyle = '#2c2c37';
    c.fillRect(24, H - 22, W - 48, 8);
    c.fillStyle = accent;
    c.fillRect(24, H - 22, (W - 48) * Math.min(1, Math.max(0, f.progress)), 8);
  }
}

function ensureVideo(): HTMLVideoElement {
  if (video && canvas) return video;
  canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  draw();
  video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = canvas.captureStream();
  // Kept in the page but invisible.
  Object.assign(video.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none', bottom: '0', left: '0' });
  document.body.appendChild(video);
  video.addEventListener('leavepictureinpicture', () => {
    stop();
    if (!closingByApp && !unloading) onUserClose?.();
  });
  return video;
}

function stop() {
  window.clearInterval(timer);
  timer = 0;
  video?.pause();
}

/** Shows `frame()` in a floating window. Call from a tap. */
export async function openTimerPip(frame: () => PipFrame): Promise<boolean> {
  if (!pipSupported()) return false;
  getFrame = frame;
  const v = ensureVideo();
  draw();
  try {
    await v.play();
    window.clearInterval(timer);
    timer = window.setInterval(draw, 250);
    if (document.pictureInPictureElement !== v) await v.requestPictureInPicture();
    wentAway = false;
    return true;
  } catch {
    stop();
    return false;
  }
}

/** Updates what the floating window draws (e.g. new end time). */
export function setPipFrame(frame: () => PipFrame): void {
  getFrame = frame;
  draw();
}

export const pipOpen = () => !!video && document.pictureInPictureElement === video;

export async function closeTimerPip(): Promise<void> {
  if (pipOpen()) {
    closingByApp = true;
    try {
      await document.exitPictureInPicture();
    } catch {
      // already closed
    } finally {
      // The leave event can arrive just after the promise settles.
      window.setTimeout(() => (closingByApp = false), 500);
    }
  }
  stop();
}

// Coming back to the app closes the floating window (the in-app timer is right there).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) wentAway = true;
    else if (wentAway && pipOpen() && !keepOpen) void closeTimerPip();
  });
  window.addEventListener('pagehide', () => {
    unloading = true;
  });
  window.addEventListener('pageshow', () => {
    unloading = false;
  });
}
