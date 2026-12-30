// The "you" window (C): a runic hologram out of your own chest, or a follower's, that builds itself in the top left half of the view: its frame, your figure in what you wear part by part, then the words; shut, it all goes home. Point at a part to see it, drag gear on or off it
import type { BodyRegionId, Entity, HoloBeat, HoloHeard, ItemId, SimState } from '../../types';
import { HAND_SLOT } from '../../types';
import { CONTENT, itemDef, thingDef } from '../../content';
import { HOLO as D } from '../../content/holoDoll';
import { toScreen, type Projection } from '../raycaster/camera';
import { beam, footing, frame, pane, paneOf, type P2, type Pane } from '../vfx/holoFrame';
import { RuneBrush } from '../vfx/runeBrush';
import { INK } from '../vfx/runeColour';
import { ViewSheet } from '../vfx/viewSheet';
import { describe, iconUrl, titleOf } from './bagParts';
import { flight, HoloClock } from './holoClock';
import { HoloFigure } from './holoFigure';
import { HoloText } from './holoText';
import { dollLines } from './paperdollStats';
import { screenRect, toUi } from './uiScale';

export interface PaperdollCallbacks {
  /** Take what is worn on this part of the body off (it goes into the bag). */
  remove(region: BodyRegionId): void;
}

interface Drag {
  /** The part grabbed, or null: dragging empty space turns the figure. */
  region: BodyRegionId | null;
  pointer: number;
  sx: number;
  sy: number;
  x: number;
  at: number;
  ghost: HTMLElement | null;
}

/** Where someone's chest is on the sheet, from its middle: your own under your eyes, another's where they stand. */
export function chestAt(e: Entity, own: boolean, p: Projection | null, W: number, H: number): P2 {
  const C = D.chest;
  const low = { x: 0, y: C.lowest * H };
  if (!p) return low;
  if (own) {
    const down = Math.atan2(C.down, C.ahead) + p.cam.pitch;
    return down > 1.2 ? low : { x: 0, y: Math.min(C.lowest, (Math.tan(down) * p.F) / p.H) * H };
  }
  const s = { sx: 0, sy: 0, depth: 0 };
  if (!toScreen(p, e.pos.x, e.pos.y, e.z + thingDef(CONTENT, e.def).body.height * C.share, s)) {
    // Behind you: from the side they are on.
    const side = Math.sign((e.pos.x - p.cam.x) * p.RX + (e.pos.y - p.cam.y) * p.RY) || 1;
    return { x: side * W * 0.55, y: H * 0.2 };
  }
  const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
  return { x: clamp((s.sx / p.W - 0.5) * W, W * 0.55), y: clamp((s.sy / p.H - 0.5) * H, H * 0.6) };
}

export class PaperdollWindow {
  /** The pane as the pointer feels it; all that is seen is painted on the sheet. */
  readonly el: HTMLElement;
  open = false;
  /** Whose body is shown: a party member's (entity id), or undefined for your own. */
  who: number | undefined;
  private shown: Entity | null = null;
  private readonly clock = new HoloClock(CONTENT.runeOrder.length);
  private readonly figure = new HoloFigure();
  private readonly text = new HoloText();
  private readonly brush = new RuneBrush();
  private sheet: ViewSheet | null = null;
  private time = 0;
  private was = 0;
  private busy = 0;
  private readonly knock = { x: 0, y: 0, vx: 0, vy: 0 };
  private from: P2 = { x: 0, y: 0 };
  private beats: HoloBeat[] = [];
  private placed = '';
  private pointer: { x: number; y: number } | null = null;
  private wornKey = '';
  private tipKey = '';
  private drag: Drag | null = null;
  private lastClick = { region: '', at: 0 };
  private lastWorn: Readonly<Record<BodyRegionId, ItemId>> = {};

  constructor(
    private readonly host: HTMLElement,
    private readonly cb: PaperdollCallbacks,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'doll hidden';
    this.el.innerHTML = '<div data-close></div>';
    host.appendChild(this.el);
    const el = this.el;
    el.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.overText(ev.clientX, ev.clientY)) this.text.wheel(ev.deltaY * 0.5);
      else this.figure.push(ev.deltaY > 0 ? D.turn.wheel : -D.turn.wheel);
    }, { passive: false });
    el.addEventListener('pointerdown', (ev) => this.down(ev));
    el.addEventListener('pointermove', (ev) => this.move(ev));
    el.addEventListener('pointerup', (ev) => this.up(ev));
    el.addEventListener('pointercancel', () => this.cancelDrag());
    el.addEventListener('pointerleave', () => {
      this.pointer = null;
      if (!this.drag) this.point(null);
    });
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    if (this.open) return;
    this.cancelDrag();
    this.pointer = null;
    this.point(null);
  }

  /** Is this screen point over the open window? (The bag asks, to know where things are being dropped.) */
  contains(x: number, y: number): boolean {
    if (!this.live) return false;
    const r = this.el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  /** Anything of it is still to be seen. */
  get seen(): boolean {
    return this.open || !!this.shown;
  }

  /** Up, or on its way up: what is going home can no longer be touched. */
  private get live(): boolean {
    return this.open && !!this.shown && !this.clock.back;
  }

  /** What there was to hear since the last time, or null while it is all home. */
  heard(): HoloHeard | null {
    const beats = this.beats;
    this.beats = [];
    if (!this.shown && !beats.length) return null;
    const e = this.shown;
    return { back: this.clock.back, at: e && this.who !== undefined && e.id === this.who ? { x: e.pos.x, y: e.pos.y, z: e.z + 1.2 } : null, beats };
  }

  /** Called every frame. */
  update(e: Entity, proj: Projection | null, state: SimState): void {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, Math.max(0, now - this.was));
    this.was = now;
    this.who = e.player ? undefined : e.id;
    if (!this.shown && !this.open) return this.rest(dt);
    if (!this.shown) {
      this.figure.reset();
      this.text.reset();
      this.clock.back = false;
      this.clock.t = 0;
      this.wornKey = '';
      this.shown = e;
    }
    const mine = this.shown.id === e.id;
    // Another's is asked for: this one goes home into its owner first.
    this.clock.turn(!this.open || !mine);
    this.shown = mine ? e : (state.entities.get(this.shown.id) ?? this.shown);
    this.step(this.shown, dt);
    this.paint(this.shown, proj, dt);
    if (this.clock.back && this.clock.home && this.text.home) this.shown = null;
    this.el.classList.toggle('hidden', !this.live);
  }

  /** Nothing up: only the last sparks are left to die. */
  private rest(dt: number): void {
    this.el.classList.add('hidden');
    this.busy = 0;
    if (!this.brush.sparks.length) return this.sheet?.hide();
    const g = this.sheet?.open();
    if (g) this.brush.fly(g, dt);
  }

  private step(e: Entity, dt: number): void {
    this.time += dt;
    // The hands are one more slot: whatever is held shows there.
    const worn: Record<BodyRegionId, ItemId> = { ...(e.worn ?? {}) };
    if (e.actor?.weapon) worn[HAND_SLOT] = e.actor.weapon;
    const key = Object.entries(worn).map(([r, id]) => `${r}=${id}`).join();
    if (key !== this.wornKey) {
      if (this.wornKey) for (const r of new Set([...Object.keys(worn), ...Object.keys(this.lastWorn)])) if (worn[r]?.split('@')[0] !== this.lastWorn[r]?.split('@')[0]) this.figure.flare(r);
      this.wornKey = key;
      this.lastWorn = worn;
      this.tipKey = '';
    }
    const whole = !this.clock.back && this.clock.pieces.some((p) => p.kind === 'part') && this.clock.pieces.every((p) => p.u >= 1);
    this.figure.turn(dt, whole && !this.drag && !(this.pointer && !this.overText(this.pointer.x, this.pointer.y)));
    this.figure.look(e, dt);
    if (this.figure.count) this.clock.body(this.figure.count);
    this.clock.step(dt);
    const said = this.text.step(this.clock.back, this.clock.t, dt);
    this.beats.push(...this.clock.beats);
    for (const [what, n] of [['leave', said.left], ['land', said.landed], ['home', said.home]] as const) if (n) this.beats.push({ kind: 'text', what, i: 0, n });
    if (this.beats.length > 200) this.beats.length = 0;
    const flying = this.clock.pieces.filter((p) => p.u > 0 && p.u < D.flight.arrive).length + (said.landed + said.home ? 3 : 0);
    // Light gathers in the chest before the first piece goes, and dies away after the last.
    const want = this.clock.t < 0.1 && !this.clock.back ? 0.9 : Math.min(1, flying / 5);
    this.busy += (want - this.busy) * (1 - Math.exp(-dt * (want > this.busy ? 26 : 7)));
  }

  private paint(e: Entity, proj: Projection | null, dt: number): void {
    if (!this.sheet) {
      const under = document.getElementById('screen');
      if (under instanceof HTMLCanvasElement) this.sheet = new ViewSheet(under, D.lines);
    }
    const g = this.sheet?.open();
    const c = this.sheet?.canvas;
    if (!g || !c) return;
    const [W, H] = [c.width, c.height];
    const p = paneOf(W, H);
    this.from = chestAt(e, !!e.player, proj, W, H);
    this.knocks(p, H, dt);
    const from = { x: this.from.x - this.knock.x * H, y: this.from.y - this.knock.y * H };
    beam(g, this.brush, p, this.from, this.clock.u('corner'), this.busy, H, this.time);
    g.save();
    g.translate(this.knock.x * H, this.knock.y * H);
    pane(g, p, this.clock.u('pane'), H);
    const pad = D.pane.pad * H;
    const mid = (p.x + p.split) / 2;
    const feet = p.y + p.h - pad * 1.3;
    footing(g, this.brush, this.clock.u('ring'), mid, feet, (p.split - p.x) * 0.3, (this.figure.side * Math.PI) / 4, H, this.time);
    frame(g, this.brush, p, this.clock, from, e.actor?.sheet?.runes ?? [], H, this.time);
    this.figure.draw(g, this.brush, this.clock, from, mid, feet, feet - p.y - pad * 0.5, H, dt);
    const box = { x: p.split + pad, y: p.y + pad, w: p.x + p.w - p.split - pad * 2, h: p.h - pad * 2 };
    this.text.lay(dollLines(e), box.w, box.h, H);
    this.text.draw(g, from, box.x, box.y, box.w, box.h, H);
    this.close(g, p, H);
    g.restore();
    this.brush.fly(g, dt);
    this.lay(p, W, H);
  }

  /** Each landing throws sparks and knocks the pane the way the piece was going. */
  private knocks(p: Pane, H: number, dt: number): void {
    const K = D.knock;
    const k = this.knock;
    const cs = [{ x: p.x + p.w, y: p.y + p.h }, { x: p.x, y: p.y + p.h }, { x: p.x, y: p.y }, { x: p.x + p.w, y: p.y }];
    for (const b of this.clock.beats) {
      if (b.what === 'home' && b.kind !== 'rune') this.brush.burst(this.from.x, this.from.y, INK, b.kind === 'corner' ? 5 : 3, H * 0.22);
      if (b.what !== (this.clock.back ? 'leave' : 'land') || b.kind === 'text') continue;
      const at = b.kind === 'corner' ? (cs[b.i] as P2) : b.kind === 'part' ? this.figure.place(b.i) : null;
      const by = b.kind in K ? K[b.kind as 'corner'] : 0;
      const to = at ?? { x: p.x + p.w / 2, y: p.y + p.h / 2 };
      const d = Math.hypot(to.x - this.from.x, to.y - this.from.y) || 1;
      k.vx += ((to.x - this.from.x) / d) * by * (this.clock.back ? -0.6 : 1);
      k.vy += ((to.y - this.from.y) / d) * by * (this.clock.back ? -0.6 : 1);
      if (at) this.brush.burst(at.x, at.y, INK, b.kind === 'corner' ? 9 : 7, H * (this.clock.back ? 0.12 : 0.24));
    }
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const s = Math.min(left, 1 / 120);
      for (const [q, v] of [['x', 'vx'], ['y', 'vy']] as const) {
        k[v] += (-K.stiff * k[q] - K.damp * k[v]) * s;
        k[q] += k[v] * s;
      }
    }
  }

  /** The seal that shuts it, in the frame's top right corner. */
  private close(g: CanvasRenderingContext2D, p: Pane, H: number): void {
    const u = this.clock.u('corner', 3);
    if (u < D.flight.arrive) return;
    const f = flight(u, p, { x: p.x + p.w - H * 0.022, y: p.y + H * 0.022 }, 0, H);
    g.strokeStyle = `rgba(${INK.r},${INK.g},${INK.b},.8)`;
    g.lineWidth = 2;
    const r = H * 0.006;
    g.beginPath();
    g.moveTo(f.x - r, f.y - r);
    g.lineTo(f.x + r, f.y + r);
    g.moveTo(f.x + r, f.y - r);
    g.lineTo(f.x - r, f.y + r);
    g.stroke();
  }

  /** Keeps the pane the pointer feels over the one that is seen. */
  private lay(p: Pane, W: number, H: number): void {
    const s = screenRect();
    if (!s) return;
    const at = [s.left + ((p.x + W / 2) / W) * s.width, s.top + ((p.y + H / 2) / H) * s.height, (p.w / W) * s.width, (p.h / H) * s.height].map((v) => `${v.toFixed(1)}px`);
    const key = at.join();
    if (key === this.placed) return;
    this.placed = key;
    [this.el.style.left, this.el.style.top, this.el.style.width, this.el.style.height] = at as [string, string, string, string];
  }

  /** A point of the page on the sheet, from its middle. */
  private onSheet(x: number, y: number): P2 {
    const s = screenRect();
    const c = this.sheet?.canvas;
    if (!s || !c) return { x: 1e6, y: 1e6 };
    return { x: ((toUi(x) - s.left) / s.width - 0.5) * c.width - this.knock.x * c.height, y: ((toUi(y) - s.top) / s.height - 0.5) * c.height - this.knock.y * c.height };
  }

  private overText(x: number, y: number): boolean {
    const c = this.sheet?.canvas;
    return !!c && this.onSheet(x, y).x > paneOf(c.width, c.height).split;
  }

  private partAt(x: number, y: number): string | null {
    const q = this.onSheet(x, y);
    return this.live && !this.overText(x, y) ? this.figure.partAt(q.x, q.y) : null;
  }

  // -------------------------------------------------------------------------------------------
  // Pointing at the figure: look, double-click or drag a piece off, drag empty space to turn.

  /** Lights up a part and says what is worn there (a click shows it). */
  private point(region: string | null): void {
    this.figure.hover = region;
    const key = `${region ?? ''}|${this.wornKey}`;
    if (key === this.tipKey) return;
    this.tipKey = key;
    if (!region) {
      delete this.el.dataset.tip;
      this.el.style.cursor = '';
      return;
    }
    const id = this.lastWorn[region];
    const def = id ? itemDef(CONTENT, id) : undefined;
    this.el.dataset.tip = def ? [`${this.slotName(region)}: ${titleOf(id ?? '', def)}`, ...describe(def, id ?? undefined)].join('\n') : `${this.slotName(region)}\n${region === HAND_SLOT ? 'Empty' : 'Nothing worn'}`;
    this.el.style.cursor = id ? 'grab' : '';
  }

  private down(ev: PointerEvent): void {
    if (ev.button !== 0 || this.drag || !this.live) return;
    if (ev.target instanceof Element && ev.target.closest('[data-close]')) return this.toggle(false);
    ev.preventDefault();
    const region = this.partAt(ev.clientX, ev.clientY);
    if (!region && this.overText(ev.clientX, ev.clientY)) return;
    this.el.setPointerCapture(ev.pointerId);
    this.figure.held = !region;
    this.drag = { region, pointer: ev.pointerId, sx: ev.clientX, sy: ev.clientY, x: ev.clientX, at: ev.timeStamp, ghost: null };
  }

  private move(ev: PointerEvent): void {
    this.pointer = { x: ev.clientX, y: ev.clientY };
    const d = this.drag;
    if (!d || d.pointer !== ev.pointerId) {
      if (!d) this.point(this.partAt(ev.clientX, ev.clientY));
      return;
    }
    if (!d.region) {
      this.figure.drag((ev.clientX - d.x) * D.turn.pull, (ev.timeStamp - d.at) / 1000);
      d.x = ev.clientX;
      d.at = ev.timeStamp;
      return;
    }
    if (!d.ghost) {
      if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 4) return;
      const id = this.lastWorn[d.region];
      if (!id) return;
      const g = document.createElement('div');
      g.className = 'bag-item bag-ghost';
      g.style.setProperty('--icon', '40px');
      g.innerHTML = `<img alt="" src="${iconUrl(id)}"><span class="tag"></span>`;
      this.host.appendChild(g);
      d.ghost = g;
    }
    d.ghost.style.left = `${toUi(ev.clientX) - 20}px`;
    d.ghost.style.top = `${toUi(ev.clientY) - 20}px`;
    const t = d.ghost.querySelector<HTMLElement>('.tag');
    const text = this.contains(ev.clientX, ev.clientY) ? '' : 'take off';
    if (t && t.textContent !== text) t.textContent = text;
  }

  private up(ev: PointerEvent): void {
    const d = this.drag;
    if (!d || d.pointer !== ev.pointerId) return;
    // Held still before it was let go, it is no flick.
    if (!d.region && ev.timeStamp - d.at > 80) this.figure.push(0);
    this.cancelDrag();
    if (!d.region) return;
    if (!d.ghost) this.click(d.region);
    else if (!this.contains(ev.clientX, ev.clientY)) this.cb.remove(d.region);
  }

  private cancelDrag(): void {
    const d = this.drag;
    if (!d) return;
    d.ghost?.remove();
    if (this.el.hasPointerCapture(d.pointer)) this.el.releasePointerCapture(d.pointer);
    this.figure.held = false;
    this.drag = null;
  }

  private slotName(region: string): string {
    return region === HAND_SLOT ? CONTENT.gear.hand.name : (CONTENT.gear.regions[region]?.name ?? region);
  }

  /** The body part (or hands) under this screen point, if any; lights it up (the bag asks while a piece is dragged over). */
  slotAt(x: number, y: number): string | null {
    if (!this.live) return null;
    const r = this.partAt(x, y);
    this.figure.hover = r;
    return r;
  }

  private click(region: BodyRegionId): void {
    const now = performance.now();
    if (this.lastClick.region === region && now - this.lastClick.at < 380) {
      this.lastClick = { region: '', at: 0 };
      if (this.lastWorn[region]) this.cb.remove(region);
      return;
    }
    this.lastClick = { region, at: now };
  }
}
