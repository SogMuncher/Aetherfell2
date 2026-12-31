// The road a new traveller is made on: what stands along it, the traveller walking it, things tossed to them, all lit and drawn each frame
import type { ArtDef, Entity, ItemId } from '../../../types';
import { TICK_RATE } from '../../../types';
import { CONTENT, bodyTrait, itemDef, showBlow, thingDef } from '../../../content';
import { ROAD, ROAD_ART, type RoadArt } from '../../../content/makingRoad';
import { ArtSprites } from '../../entities/artSprites';
import { ArtBank, type Assembled, artPaintBudget, artPaintNear, artVariants, assemble, NOT_YET, VIEW_DIRS } from '../../entities/assembler';
import { itemCard } from '../../entities/itemCard';
import { itemWorldSize, paintItem } from '../../entities/itemArt';
import type { Sprite } from '../../entities/sprites';
import { rhash } from '../../color';
import { FOCAL, Picture, ppmAt, rowAt, skyAt } from './canvas';
import { Flame, Motes } from './flames';
import { ink, type Ink, type Lamp, lightUp } from './light';

/** Facing you, and walking off to the right (sides of a body, of VIEW_DIRS). */
const FRONT = 2;
const RIGHT = 0;
/** What shows its own colour whatever burns near. */
const NO_LAMPS: readonly Lamp[] = [];
const UNLIT = { shed: [0, 0, 0], sun: 0 };
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** Turned a little aside for a trial blow, so a stab is seen to go out and not only to come at you. */
const ASIDE = -1;
/** What they hold swung as it is made to be, at its own pace, `t` ticks in (null: not begun, or done). */
const trial = (e: Entity, t: number): ReturnType<typeof showBlow> => (t < 0 ? null : showBlow(CONTENT, thingDef(CONTENT, e.def), e.actor?.weapon ?? null, t, e.actor ? bodyTrait(CONTENT, e.actor.sheet, 'swing') : 1));
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** A value on a spring: kicked, it swings about where it wants to be and settles. */
class Spring {
  v = 0;
  constructor(public at: number, public want: number, private readonly k: readonly [number, number]) {}
  step(dt: number): void {
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += ((this.want - this.at) * this.k[0] - this.v * this.k[1]) * h;
      this.at += this.v * h;
    }
  }
}

/** Something standing on the road. */
export interface Prop {
  x: number;
  z: number;
  /** Foot over the ground (m). */
  h: number;
  /** Turned about its middle (radians), and mirrored (-1). */
  ang: number;
  flip: boolean;
  /** Its picture, or null while it is being painted (on another core). */
  make: () => Ink | null;
  /** Picture pixels to each of the screen's: far and leafy things are painted coarser. */
  coarse: number;
  /** It comes out of the haze once painted. */
  seen: number;
  ink: Ink | null;
  lit: Uint32Array | null;
  /** Lift (m) as it is touched, and how brightly it is lit up for it. */
  hop: Spring;
  glow: number;
  wantGlow: number;
  gone: boolean;
  /** Shown in this share of its own colour whatever the light (a dye must be told apart by night). */
  own: number;
  shade: number;
}

interface Toss {
  ink: Ink;
  from: { x: number; h: number; z: number };
  to: { x: number; h: number; z: number };
  t: number;
  time: number;
  spin: number;
  land: () => void;
}

/** A thing let fall by the traveller's feet: it bounces, lies, then is taken up. */
interface Dropped {
  ink: Ink;
  x: number;
  h: number;
  vh: number;
  z: number;
  ang: number;
  va: number;
  t: number;
  item: ItemId;
}

export interface RoadCues {
  step(): void;
  lands(item: ItemId): void;
  taken(item: ItemId): void;
}

export class Road {
  readonly picture = new Picture();
  readonly motes = new Motes();
  readonly flames: Flame[] = [];
  private readonly props: Prop[] = [];
  /** Lanterns on their hooks: each a pendulum the wind and passers-by set going. */
  private readonly hung: { flame: Flame; lamp: Prop; x: number; ang: number; v: number }[] = [];
  private readonly inks = new Map<string, Ink>();
  private readonly banks = new Map<string, ArtBank>();
  private tosses: Toss[] = [];
  private dropped: Dropped[] = [];
  /** Lamps lit by what is chosen (the standing stones), by name. */
  readonly glows = new Map<string, Lamp>();
  private time = 0;
  private wind = 0;
  private turnToLight = 0;

  // The traveller.
  private readonly art = new ArtSprites(ROAD.view.metre / (CONTENT.art.player?.ppm ?? 21));
  private who: Entity | null = null;
  private seen: Sprite | null = null;
  private seenColours: Uint32Array | null = null;
  private body: Ink | null = null;
  private bodyLit = new Uint32Array(0);
  /** The colours they had, giving way from where the dye struck. */
  private before: { px: Uint32Array; w: number; h: number; t: number; at: number } | null = null;
  x = 0;
  private walk: { from: number; to: number; t: number; time: number } | null = null;
  private speed = 0;
  private stride = 0;
  private dir = FRONT;
  /** Turned by hand (half sides) while they stand. */
  turned = 0;
  private spinLeft = 0;
  /** Ticks into the trial swing (below nothing: about to). */
  private swing = 0;
  private swinging = false;
  private readonly wideOf = new Spring(1, 1, ROAD.spring.body);
  private readonly highOf = new Spring(1, 1, ROAD.spring.body);
  /** They go out of sight ahead: the eye stays behind, and the day breaks (0..1). */
  private leaving = false;
  private dawn = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly cues: RoadCues) {
    for (const f of ROAD.fires) {
      const x = f.stop * ROAD.gap + f.x;
      const flame = new Flame(x, f.h, f.z, f.wide, f.bright);
      this.flames.push(flame);
      if (f.hang) {
        this.stand(f.hang.on, x, f.z + 0.01);
        const lamp = this.stand(f.on, x + f.hang.side, f.z, f.h - 0.05, { shade: 0 });
        flame.x = lamp.x;
        this.hung.push({ flame, lamp, x: lamp.x, ang: 0, v: 0 });
      } else this.stand(f.on, x, f.z, 0, { coarse: f.h > 1 ? 1 : 2 });
    }
    const long = ROAD.gap * ROAD.stops.length + 12;
    let n = 0;
    for (const s of ROAD.scatter) for (let i = 0; i < s.count; i++) {
      n++;
      // A few distances and shapes, so pictures are shared.
      const z = s.z[Math.floor(rhash(n, 2, 901) * s.z.length)]!;
      const x = -10 + (long + 6) * ((i + rhash(n, 3, 901)) / s.count);
      this.stand(s.art[Math.floor(rhash(n, 1, 901) * s.art.length)]!, x, z, 0, { variant: n % 2, coarse: 2 });
    }
  }

  /** The art of the game (by id) or of this road, standing at a spot. */
  stand(id: RoadArt | string, x: number, z: number, h = 0, o: { variant?: number; dir?: number; flip?: boolean; shade?: number; coarse?: number; dye?: () => string } = {}): Prop {
    const def: ArtDef | undefined = id in ROAD_ART ? (ROAD_ART as Record<string, ArtDef>)[id] : CONTENT.art[id];
    const coarse = o.coarse ?? 1;
    const ppm = ppmAt(z) / coarse;
    let bank: ArtBank | undefined;
    let assembled: Assembled | undefined;
    // Nobody walks round it here: painted as a picture, not as the solid pixels it is in the world (many times the work).
    const flat = def && { ...def, still: false };
    const make = (): Ink | null => {
      if (!def || !flat) return { w: 1, h: 1, px: new Uint32Array(1), sprite: NOT_YET };
      const v = (o.variant ?? 0) % artVariants(def);
      const dye = o.dye?.();
      const key = `${id}|${v}|${ppm.toFixed(1)}|${o.dir ?? ''}|${dye ?? ''}`;
      let i = this.inks.get(key);
      if (!i) {
        const asm = dye ? { ...assemble(id, flat, v, { colors: { dye: [dye] } }), key, ppm } : (assembled ??= { ...assemble(id, flat, v), ppm });
        bank = this.banks.get(key);
        if (!bank) {
          this.banks.set(key, (bank = new ArtBank(asm, 1, itemCard, false, true, true)));
          bank.patient = true;
        }
        const s = bank.sprite('idle', 0, o.dir ?? bank.nviews / 4);
        if (s === NOT_YET || bank.stoodIn) return null;
        this.inks.set(key, (i = ink(s, asm.colours)));
      }
      return i;
    };
    return this.put(make, x, z, h, o.flip ?? false, o.shade ?? (h > 0.05 ? 0 : 0.5), coarse);
  }

  /** An item's own picture, at its true size, turned so its long side leans `ang` from upright. */
  item(id: ItemId, x: number, z: number, h: number, upright = false): Prop {
    const p = this.put(() => this.itemInk(id, ppmAt(z)), x, z, h, false, 0);
    if (upright) p.ang = this.uprightOf(id);
    return p;
  }

  /** Any picture made elsewhere. */
  put(make: () => Ink | null, x: number, z: number, h: number, flip = false, shade = 0, coarse = 1): Prop {
    const p: Prop = { x, z, h, ang: 0, flip, make, ink: null, lit: null, hop: new Spring(0, 0, ROAD.spring.thing), glow: 0, wantGlow: 0, gone: false, own: 0, shade, coarse, seen: 0 };
    let i = this.props.length;
    while (i > 0 && this.props[i - 1]!.z < z) i--;
    this.props.splice(i, 0, p);
    return p;
  }

  itemInk(id: ItemId, ppm: number): Ink {
    const def = itemDef(CONTENT, id);
    const n = Math.max(8, Math.round(itemWorldSize(def) * ppm));
    const key = `item|${id}|${n}`;
    let i = this.inks.get(key);
    if (!i) this.inks.set(key, (i = { w: n, h: n, px: paintItem(def, n), sprite: NOT_YET }));
    return i;
  }

  uprightOf(id: ItemId): number {
    const a = itemCard(id, 24)?.axis;
    return a ? -Math.atan2(a[0], -a[1]) : 0;
  }

  /** How tall an item stands, end to end (m). */
  lengthOf(id: ItemId): number {
    const c = this.itemInk(id, 40);
    const t = -this.uprightOf(id);
    let lo = 1e9;
    let hi = -1e9;
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.px[y * c.w + x]) {
      const along = x * Math.sin(t) - y * Math.cos(t);
      lo = Math.min(lo, along);
      hi = Math.max(hi, along);
    }
    return (hi - lo) / 40;
  }

  /** Everything within sight of the eye has its picture. */
  get ready(): boolean {
    return this.body !== null && !this.props.some((p) => !p.ink && p.coarse === 1 && this.sees(p, 0));
  }

  private sees(p: Prop, more: number): boolean {
    const x = this.picture.col(p.x, p.z);
    const m = 90 + more;
    return x > -m && x < this.picture.w + m;
  }

  // --- The traveller ---

  /** The size they are to be seen at from now on: drawn stretched to it until they are painted anew. */
  size = { tall: 1, wide: 1 };
  private painted = { tall: 1, wide: 1 };
  private paintedFor: Entity | null = null;

  /** They stand painted as they were last shown. */
  get settled(): boolean {
    return this.paintedFor === this.who;
  }

  /** They look like this from now on. `dyed`: only colours changed, from this height (m) outwards. */
  show(e: Entity, dyed?: number): void {
    if (dyed !== undefined && this.body) this.before = { px: new Uint32Array(this.body.px), w: this.body.w, h: this.body.h, t: 0, at: dyed };
    this.who = { ...e, vel: { x: 0, y: 0 } };
  }

  /** Given a jolt: taller and thinner (+) or squashed (-). */
  jolt(k: number): void {
    this.highOf.v += k * 5;
    this.wideOf.v -= k * 5;
    // The air they stir feeds the fire beside them.
    for (const f of this.flames) if (Math.abs(f.x - this.x) < 2) f.fed = Math.max(f.fed, Math.abs(k));
  }

  spin(): void {
    this.spinLeft = VIEW_DIRS;
  }

  /** A trial swing of what is in the hand, once it is seen to be there. */
  flourish(): void {
    this.swing = -4;
    this.swinging = true;
  }

  /** Has them painted as they are about to be (and swinging, if they are to), so it is there when the thing lands. */
  ahead(e: Entity, swinging = false): void {
    const bare = CONTENT.art.player;
    if (!bare) return;
    artPaintBudget(1000);
    for (let t = -1; t < 0 || (swinging && trial(e, t)); t++) {
      const ghost = { ...e, id: 2, actor: { ...e.actor!, onGround: true, charge: null, swing: null, ...trial(e, t) } } as Entity;
      this.art.pick(ghost, 'player', bare, { dir: t < 0 ? FRONT : FRONT + ASIDE }, this.time);
    }
  }

  get walking(): boolean {
    return this.walk !== null;
  }

  /** Where they are bound (m along the road). */
  goTo(x: number, at?: number): void {
    if (at !== undefined) this.x = this.picture.cam = at;
    const d = Math.abs(x - this.x);
    if (d < 0.02) return;
    this.turned = 0;
    this.spinLeft = 0;
    this.swinging = false;
    this.walk = { from: this.x, to: x, t: 0, time: Math.min(ROAD.walk.most, ROAD.walk.least + ROAD.walk.per * Math.sqrt(d)) };
    // What lies about their feet is taken along.
    for (const d_ of this.dropped) d_.t = Math.max(d_.t, 1);
  }

  /** Off along the road into the morning. */
  leave(): void {
    this.leaving = true;
    this.goTo(this.x + 8);
    if (this.walk) this.walk.time = ROAD.out * 1.15;
  }

  /** Sends a picture through the air to land somewhere. */
  toss(i: Ink, from: Toss['from'], to: Toss['to'], wait: number, spin: number, land: () => void): void {
    this.tosses.push({ ink: i, from, to, t: -wait, time: ROAD.toss.time + Math.abs(to.x - from.x) * 0.04, spin, land });
  }

  /** Whatever is in the air has landed. */
  settle(): void {
    const all = this.tosses;
    this.tosses = [];
    for (const t of all) t.land();
  }

  /** Lets things fall at the traveller's feet; soon they are taken up. */
  drop(items: readonly ItemId[]): void {
    this.dropped = items.map((item, i) => ({ item, ink: this.itemInk(item, ppmAt(3.6)), x: this.x + (i - (items.length - 1) / 2) * 0.42 + 0.5 * (i % 2 ? 1 : -1), h: 1.5 + i * 0.35, vh: 1.2, z: 3.6, ang: (rhash(i, items.length, 3) - 0.5) * 2, va: (i % 2 ? 1 : -1) * 5, t: 0 }));
  }

  // --- Each frame ---

  frame(dt: number, wide: number): void {
    const P = this.picture;
    this.time += dt;
    this.wind = Math.sin(this.time * 0.5) * 0.5 + Math.sin(this.time * 1.7) * 0.25 + 0.3;
    P.size(wide, Math.round(wide * ROAD.view.at));
    this.paintSome();
    this.moveBody(dt);
    if (this.leaving) this.dawn = Math.min(1, this.dawn + dt / (ROAD.out * 0.6));
    const night = clamp(P.cam / (ROAD.gap * ROAD.stops.length - 1), 0, 1);
    const along = night + (1 - night) * ease(this.dawn);
    const sky = skyAt(along);
    this.along = along;

    for (const l of this.hung) {
      // Hung half a metre under its hook, slow to settle.
      l.v += (-l.ang * 19 - l.v * 0.5 + this.wind * 0.35 * Math.sin(this.time * 2.3 + l.x) + (Math.abs(l.x - this.x) < 1.2 ? this.speed * 0.5 : 0)) * dt;
      l.ang = clamp(l.ang + l.v * dt, -0.5, 0.5);
      l.lamp.ang = -l.ang;
      l.lamp.x = l.flame.x = l.x + Math.sin(l.ang) * 0.34;
    }
    const lamps: Lamp[] = [];
    for (const f of this.flames) {
      if (Math.abs(f.x - P.cam) > 12) continue;
      f.step(dt, this.wind - this.speed * 0.02);
      lamps.push(f.lamp());
      if (Math.random() < dt * (f.wide > 0.3 ? 9 : 2)) this.motes.burst(1, f.x, f.h + f.wide, f.z, 0.3, [255, 140, 50], { lit: true, fall: -1.6, life: 1.5, up: 0.7, size: 1, wide: f.wide });
    }
    lamps.push(...this.glows.values());

    P.sky(along, this.time);
    P.ground(along, lamps);
    // A few pictures are lit anew each frame, in turn: their light flickers on, their cost stays small.
    this.turnToLight = (this.turnToLight + 1) % 3;
    let mist = 0;
    let drawnBody = false;
    this.props.forEach((p, i) => {
      if (mist === 0 && p.z < 12) (mist = 1), P.mist(12, along, this.time, 0.75);
      if (mist === 1 && p.z < 6.1) (mist = 2), P.mist(6.6, along, this.time + 40, 0.4);
      if (!drawnBody && p.z < ROAD.view.near) (drawnBody = true), this.drawBody(lamps, sky);
      p.hop.step(dt);
      p.glow += (p.wantGlow - p.glow) * Math.min(1, dt * 16);
      if (p.gone || !p.ink || !this.sees(p, 0)) return;
      const { w, h } = p.ink;
      const ppm = ppmAt(p.z) / p.coarse;
      if (p.coarse > 1) p.seen = Math.min(1, p.seen + dt * 1.6);
      if (!p.lit || i % 3 === this.turnToLight || p.glow > 0.02) {
        if (p.lit?.length !== w * h) p.lit = new Uint32Array(w * h);
        const air = 1 - Math.exp(-p.z / 34);
        if (p.coarse > 1 && p.seen < 0.1) return;
        lightUp(p.ink, p.lit, p.x, p.z, p.h, ppm, p.own ? NO_LAMPS : lamps, p.own ? UNLIT : sky, [sky.low[0]! * 0.55, sky.low[1]! * 0.55, sky.low[2]! * 0.55, air], p.glow, p.own);
      }
      const [x, y] = [P.col(p.x, p.z), rowAt(p.h + Math.max(-0.2, p.hop.at), p.z) + (p.ink.sprite.foot ?? 0) * ppmAt(p.z)];
      const c = p.coarse;
      if (p.shade) P.shade(x, rowAt(0, p.z), w * c * 0.42, Math.max(2, w * c * 0.07), p.shade);
      // Once painted it grows up out of the mist.
      const grown = c > 1 ? 1 - (1 - p.seen) ** 3 : 1;
      P.lay(p.lit, w, h, x, y, (p.flip ? -1 : 1) * c, c * grown, p.ang || (p.flip ? 1e-6 : 0));
    });
    if (!drawnBody) this.drawBody(lamps, sky);
    this.flyThings(dt, lamps, sky);
    for (const f of this.flames) f.draw(P);
    for (const l of this.glows.values()) this.beam(l, dt);
    this.motes.step(dt, this.wind, this.time);
    this.motes.draw(P, sky.shed);
    this.blit();
  }

  /** The light of a stone awake: a shaft going up out of it, a ring opening on the ground, bits of light rising. */
  private beam(l: Lamp, dt: number): void {
    const P = this.picture;
    const [x, y, foot] = [P.col(l.x, l.z), rowAt(l.h, l.z), rowAt(0, l.z)];
    if (x < -60 || x > P.w + 60) return;
    const [r, g, b] = l.rgb;
    const pulse = 0.85 + 0.15 * Math.sin(this.time * 2.6 + l.x);
    P.halo(x | 0, y | 0, 30, r * 30 * pulse, g * 30 * pulse, b * 30 * pulse);
    const high = ROAD.skills.beam * ppmAt(l.z);
    for (let j = 0; j < high; j++) {
      const t = j / high;
      const half = 17 * (1 - t * 0.4);
      for (let i = -Math.ceil(half); i <= half; i++) {
        const k = (1 - Math.abs(i) / half) * (1 - t) ** 1.3 * (0.7 + 0.3 * Math.sin(i * 1.7 + this.time * 1.3 + j * 0.05)) * 80 * pulse;
        if (k > 1) P.add(x + i, y - j, r * k, g * k, b * k);
      }
    }
    for (const at of [0, 0.5]) {
      const t = (this.time * 0.45 + at + l.x) % 1;
      const [rx, ry] = [12 + t * 26, 2 + t * 4.5];
      const k = (1 - t) * 90;
      for (let a = 0; a < 6.28; a += 0.035) P.add(x + Math.cos(a) * rx, foot + Math.sin(a) * ry, r * k * 0.5, g * k * 0.5, b * k * 0.5);
    }
    if (Math.random() < dt * 16) this.motes.burst(1, l.x, 0.1 + Math.random() * 0.9, l.z - 0.1, 0.12, [r * 170, g * 170, b * 170], { lit: true, fall: -1.4, life: 1.3, up: 0.5, wide: 0.6, size: 1 });
  }

  /** The nearest pictures still to be painted: many are asked of other cores, a few are painted here each frame. */
  private paintSome(): void {
    artPaintBudget(1000);
    artPaintNear(0);
    const end = performance.now() + 5;
    const todo = this.props.filter((p) => !p.ink).sort((a, b) => Math.abs(a.x - this.picture.cam) - Math.abs(b.x - this.picture.cam));
    let made = 0;
    for (const p of todo.slice(0, 24)) {
      if (made >= 3 || performance.now() > end) break;
      p.ink = p.make();
      if (p.ink) made++;
    }
  }

  private moveBody(dt: number): void {
    const P = this.picture;
    const w = this.walk;
    const was = this.x;
    if (w) {
      w.t = Math.min(w.time, w.t + dt);
      this.x = w.from + (w.to - w.from) * ease(w.t / w.time);
      if (w.t >= w.time) this.walk = null;
    }
    this.speed = dt > 0 ? (this.x - was) / dt : 0;
    // The eye trails them, but never lets them out from under it.
    if (!this.leaving) P.cam = clamp(P.cam + (this.x - P.cam) * (1 - Math.exp(-dt * ROAD.walk.lag)), this.x - ROAD.walk.trail, this.x + ROAD.walk.trail);
    else P.cam += dt * 0.7;
    this.stride += Math.abs(this.x - was);
    if (this.stride > 0.95) {
      this.stride = 0;
      this.cues.step();
      this.motes.burst(5, this.x, 0.03, ROAD.view.near, 0.5, [120, 98, 74], { up: 0.5, fall: 3, life: 0.5 });
    }
    // Turned a half side at a time toward where they go, or back to you.
    const going = Math.abs(this.speed) > 0.25;
    if (this.spinLeft > 0 && !going) {
      const step = Math.min(this.spinLeft, (dt / ROAD.walk.turn) * 0.62);
      this.spinLeft -= step;
      this.dir += step;
    } else {
      const want = going ? (this.speed > 0 ? RIGHT : RIGHT + VIEW_DIRS / 2) : FRONT + this.turned + (this.swinging ? ASIDE : 0);
      const off = ((((want - this.dir) % VIEW_DIRS) + VIEW_DIRS * 1.5) % VIEW_DIRS) - VIEW_DIRS / 2;
      const most = (dt / ROAD.walk.turn) * 0.5;
      this.dir += clamp(off, -most, most);
    }
    this.wideOf.step(dt);
    this.highOf.step(dt);
    if (this.swinging && (this.swing += dt * TICK_RATE) > 0 && !(this.who && trial(this.who, this.swing))) this.swinging = false;
  }

  private drawBody(lamps: readonly Lamp[], sky: ReturnType<typeof skyAt>): void {
    const e = this.who;
    const id = e ? thingDef(CONTENT, e.def).sprite : null;
    const bare = id ? CONTENT.art[id] : undefined;
    if (!e || !id || !bare) return;
    const v = this.speed;
    // They run in the picture as fast as they cover ground.
    e.vel = { x: Math.abs(v) > 0.2 ? v : 0, y: 0 };
    e.angle = v < -0.2 ? Math.PI : 0;
    if (e.actor) {
      e.actor.onGround = true;
      Object.assign(e.actor, { charge: null, swing: null }, this.swinging ? trial(e, this.swing) : null);
    }
    const got = this.art.pick(e, id, bare, { dir: (Math.round(this.dir * 2) / 2 + VIEW_DIRS) % VIEW_DIRS }, this.time);
    if (got.sprite !== NOT_YET && (got.sprite !== this.seen || got.colours !== this.seenColours)) {
      this.seen = got.sprite;
      this.seenColours = got.colours;
      this.body = ink(got.sprite, got.colours);
    }
    if (got.sprite !== NOT_YET) {
      this.paintedFor = e;
      const l = e.player?.look;
      if (l) this.painted = { tall: l.tall, wide: l.wide };
    }
    const b = this.body;
    if (!b) return;
    const P = this.picture;
    const z = ROAD.view.near;
    if (this.bodyLit.length !== b.w * b.h) this.bodyLit = new Uint32Array(b.w * b.h);
    const px = this.before && this.before.w === b.w && this.before.h === b.h ? this.dyeing(b, this.before) : b.px;
    lightUp({ ...b, px }, this.bodyLit, this.x, z, 0, ppmAt(z), lamps, sky, [0, 0, 0, 0]);
    const [x, y] = [P.col(this.x, z), rowAt(0, z)];
    // Two shadows: the one underfoot, and a long one away from the nearest fire.
    P.shade(x, y - 1, 21, 4, 0.6);
    const f = lamps.reduce<Lamp | null>((a, l) => (Math.abs(l.x - this.x) < Math.abs((a?.x ?? 1e9) - this.x) ? l : a), null);
    if (f && Math.abs(f.x - this.x) < 5) {
      const away = Math.sign(this.x - f.x);
      for (let i = 1; i < 9; i++) P.shade(x + away * i * 7, y - i * 2.1, 14 + i, 3.2, 0.3 * (1 - i / 9));
    }
    P.lay(this.bodyLit, b.w, b.h, x, y + (b.sprite.foot ?? 0) * ppmAt(z), this.wideOf.at * (1 + (this.size.wide / this.painted.wide - 1) * 0.9), (this.highOf.at * this.size.tall) / this.painted.tall);
  }

  /** New colour spreading over the old from where the dye struck, with a ragged wet edge. */
  private dyeing(b: Ink, old: NonNullable<Road['before']>): Uint32Array {
    old.t += 1 / 60;
    const reach = old.t * 230;
    const cy = b.h - old.at * ROAD.view.metre;
    if (reach > b.h * 1.2) {
      this.before = null;
      return b.px;
    }
    const out = new Uint32Array(b.px);
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
      const o = j * b.w + i;
      const d = Math.hypot(i - b.w / 2, j - cy) + rhash(i, j >> 1, 5) * 9;
      if (d > reach && old.px[o]) out[o] = old.px[o]!;
    }
    return out;
  }

  private flyThings(dt: number, lamps: readonly Lamp[], sky: ReturnType<typeof skyAt>): void {
    const P = this.picture;
    const fly = (i: Ink, x: number, h: number, z: number, ang: number): void => {
      const lit = new Uint32Array(i.w * i.h);
      lightUp(i, lit, x, z, h, ppmAt(z), lamps, sky, [0, 0, 0, 0], 0.15);
      P.lay(lit, i.w, i.h, P.col(x, z), rowAt(h, z), 1, 1, ang || 1e-6);
    };
    const landed: Toss[] = [];
    this.tosses = this.tosses.filter((t) => {
      t.t += dt;
      if (t.t < t.time) return true;
      landed.push(t);
      return false;
    });
    for (const t of this.tosses) {
      const u = clamp(t.t / t.time, 0, 1);
      // Drawn back a touch, then quick away and quicker in.
      const k = u < 0.18 ? -0.04 * Math.sin((u / 0.18) * Math.PI) : ((u - 0.18) / 0.82) ** 1.5;
      const x = t.from.x + (t.to.x - t.from.x) * k;
      const h = t.from.h + (t.to.h - t.from.h) * k + Math.sin(clamp(k, 0, 1) * Math.PI) * ROAD.toss.arc;
      fly(t.ink, x, h, t.from.z + (t.to.z - t.from.z) * clamp(k, 0, 1), t.spin * k);
      if (t.t > 0 && Math.random() < 0.5) this.motes.burst(1, x, h + t.ink.h / ppmAt(t.from.z) / 2, t.from.z, 0.2, [150, 120, 80], { lit: true, fall: 2, life: 0.3, size: 1 });
    }
    for (const t of landed) t.land();
    this.dropped = this.dropped.filter((d) => {
      d.t += dt;
      d.vh -= 14 * dt;
      d.h += d.vh * dt;
      d.ang += d.va * dt;
      if (d.h < 0) {
        d.h = 0;
        if (d.vh < -1) {
          this.cues.lands(d.item);
          this.motes.burst(4, d.x, 0.02, d.z, 0.6, [120, 98, 74], { up: 0.5, fall: 5, life: 0.4 });
        }
        d.vh = d.vh < -1 ? d.vh * -0.38 : 0;
        d.va *= 0.35;
        if (d.vh === 0) d.va = 0;
      }
      if (d.t > 1.25) {
        this.toss(d.ink, { x: d.x, h: d.h, z: d.z }, { x: this.x + 0.05, h: 0.85, z: d.z + 0.2 }, 0, 4, () => {
          this.jolt(-0.25);
          this.cues.taken(d.item);
        });
        return false;
      }
      P.shade(P.col(d.x, d.z), rowAt(0, d.z), d.ink.w * 0.35, 3, 0.45);
      fly(d.ink, d.x, d.h, d.z, d.ang);
      return true;
    });
  }

  private blit(): void {
    const { w, h, px } = this.picture;
    const c = this.canvas;
    if (c.width !== w || c.height !== h) (c.width = w), (c.height = h);
    c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), w, h), 0, 0);
  }

  /** How far along the way from night to day it is (0..1), and the nearest fire as it is heard. */
  along = 0;
  heard(): { fire: number; side: number } {
    const f = this.flames.reduce((a, b) => (Math.abs(b.x - this.picture.cam) < Math.abs(a.x - this.picture.cam) ? b : a));
    const d = Math.hypot(f.x - this.picture.cam, 2);
    return { fire: Math.min(1, (f.power * (0.35 + f.wide * 1.8) * 2.2) / d), side: clamp((f.x - this.picture.cam) / 4, -1, 1) };
  }

  /** Where a spot is on the picture (pixels), and how many pixels a metre is there. */
  spot(x: number, h: number, z: number): { x: number; y: number; ppm: number } {
    return { x: this.picture.col(x, z), y: rowAt(h, z), ppm: FOCAL / z };
  }

  /** A bit of turning spark for something chosen. */
  sparkle(x: number, h: number, z: number, rgb: readonly [number, number, number], n = 14, to?: { x: number; h: number }): void {
    this.motes.burst(n, x, h, z, 1.1, rgb, { lit: true, fall: 1.5, life: to ? 0.75 : 0.5, wide: 0.2, ...(to ? { to } : {}) });
  }

}
