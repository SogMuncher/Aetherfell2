// A thing on the road that slides between two ends: dragged, wheeled or moved by the arrow keys, heard at every notch it passes
import { el } from '../pieces';

export interface Slider {
  el: HTMLElement;
  /** In a hand now. */
  held: boolean;
}

/** Page pixels moved do nothing to it: only where the pointer is between its ends. A notch is heard every `NOTCH` of the way. */
const NOTCH = 1 / 16;
const STEP = 0.01;

/** `up`: its low end is at the foot, else at the left. `ends`: the values at either end. */
export function slider(layer: HTMLElement, label: string, up: boolean, ends: readonly [number, number], get: () => number, set: (v: number) => void, heard: (what: 'take' | 'notch' | 'let') => void): Slider {
  const [a, b] = ends;
  const s: Slider = { el: el('div', `slide ${up ? 'up' : 'along'}`, layer), held: false };
  const e = s.el;
  e.tabIndex = 0;
  e.setAttribute('role', 'slider');
  e.setAttribute('aria-label', label);
  e.setAttribute('aria-valuemin', String(a));
  e.setAttribute('aria-valuemax', String(b));
  const to = (v: number): void => {
    v = Math.round(Math.max(a, Math.min(b, v)) * 100) / 100;
    const was = get();
    if (v === was) return;
    set(v);
    e.setAttribute('aria-valuenow', String(v));
    const notch = (x: number): number => Math.floor((x - a) / (b - a) / NOTCH + 1e-6);
    if (notch(v) !== notch(was)) heard('notch');
  };
  const follow = (ev: PointerEvent): void => {
    const r = e.getBoundingClientRect();
    to(a + (b - a) * (up ? (r.bottom - ev.clientY) / r.height : (ev.clientX - r.left) / r.width));
  };
  e.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    e.setPointerCapture(ev.pointerId);
    e.focus({ preventScroll: true });
    s.held = true;
    e.classList.add('held');
    heard('take');
    follow(ev);
  });
  e.addEventListener('pointermove', (ev) => s.held && follow(ev));
  const letGo = (): void => {
    if (!s.held) return;
    s.held = false;
    e.classList.remove('held');
    heard('let');
  };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(k, letGo);
  e.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    to(get() - Math.sign(ev.deltaY) * STEP * 2);
  }, { passive: false });
  e.addEventListener('keydown', (ev) => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key];
    if (!d) return;
    ev.preventDefault();
    ev.stopPropagation();
    to(get() + d * STEP);
  });
  return s;
}
