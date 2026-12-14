// One drag behaviour for every window and HUD part: grab its frame or title, drop it anywhere; remembered per screen.
import type { Spot } from './bagParts';
import { toUi, UI_SCALE_EVENT, uiView } from './uiScale';

const STORE = 'aetherfell2.layout';
/** What starts a drag: the frame itself, a heading or a `.grip` (title bar). `data-drag="all"` makes the whole piece a grip. */
const GRIP = 'h1, h2, h3, .grip';
/** Never starts a drag, so clicks and other drags inside still work. */
const OWN = 'button, input, select, textarea, a, [data-tip-own]';

function readLayout(): Record<string, Spot> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? (raw as Record<string, Spot>) : {};
  } catch {
    return {};
  }
}

function writeLayout(all: Record<string, Spot>): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* storage may be blocked */
  }
}

const RESET = 'aetherfell2-layout-reset';

/** Forgets every moved piece and puts each back where its style puts it, now. */
export function resetLayout(): void {
  writeLayout({});
  window.dispatchEvent(new Event(RESET));
}

/**
 * Lets `el` be dragged around the screen and remembers where, under `name`. It stays fully on screen.
 * Double-click a grip to put it back where it started.
 */
export function makeMovable(el: HTMLElement, name: string): void {
  let win: Spot | null = readLayout()[name] ?? null;
  const home = { left: el.style.left, top: el.style.top, right: el.style.right, bottom: el.style.bottom, transform: el.style.transform };
  const place = (): void => {
    if (!win) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!w || !h) return;
    const view = uiView();
    el.style.left = `${Math.max(0, Math.min(view.w - w, win.x))}px`;
    el.style.top = `${Math.max(0, Math.min(view.h - h, win.y))}px`;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.transform = 'none';
  };
  const save = (): void => {
    const all = readLayout();
    if (win) all[name] = { x: Math.round(win.x), y: Math.round(win.y) };
    else delete all[name];
    writeLayout(all);
  };
  const isGrip = (t: EventTarget | null): boolean => {
    if (!(t instanceof Element) || t.closest(OWN)) return false;
    return t === el || el.dataset.drag === 'all' || !!t.closest(GRIP);
  };
  let grab: { id: number; ox: number; oy: number } | null = null;
  el.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || !isGrip(ev.target)) return;
    const r = el.getBoundingClientRect();
    grab = { id: ev.pointerId, ox: toUi(ev.clientX - r.left), oy: toUi(ev.clientY - r.top) };
    el.setPointerCapture(ev.pointerId);
    el.classList.add('dragging');
    ev.preventDefault();
  });
  el.addEventListener('pointermove', (ev) => {
    if (!grab || grab.id !== ev.pointerId) return;
    win = { x: toUi(ev.clientX) - grab.ox, y: toUi(ev.clientY) - grab.oy };
    place();
  });
  const end = (ev: PointerEvent): void => {
    if (!grab || grab.id !== ev.pointerId) return;
    grab = null;
    el.classList.remove('dragging');
    save();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  const goHome = (): void => {
    win = null;
    Object.assign(el.style, home);
  };
  el.addEventListener('dblclick', (ev) => {
    if (!isGrip(ev.target)) return;
    goHome();
    save();
  });
  window.addEventListener(RESET, goHome);
  window.addEventListener('resize', place);
  window.addEventListener(UI_SCALE_EVENT, place);
  // Hidden windows have no size yet: place them again once they show.
  new ResizeObserver(place).observe(el);
  place();
}
