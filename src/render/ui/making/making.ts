// Making a new traveller: they walk a road from stop to stop, every choice a thing that stands there, and set out along it when their letter is sealed
import type { BodyRegionId, Entity, HandAct, ItemId, Making, SkillId } from '../../../types';
import { CONTENT, itemDef } from '../../../content';
import { ROAD, type StopId } from '../../../content/makingRoad';
import { ArtSprites } from '../../entities/artSprites';
import { NOT_YET } from '../../entities/assembler';
import type { UiCallbacks } from '../uiTypes';
import { HandTurn } from '../handTurn';
import { el } from '../pieces';
import { rowAt } from './canvas';
import { ink, type Ink } from './light';
import { Letter } from './letter';
import { kilos, letterLines, metres } from './letterLines';
import { slider } from './slider';
import { paperUrl, waxUrl } from './stationery';
import { anyMaking, keep, keptMaking, stylesOf } from './traveller';
import { type Prop, Road } from './road';

const MK = CONTENT.making;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** What the screen asks of the game around it. */
export type MakingCalls = Pick<UiCallbacks, 'preview' | 'hands' | 'road' | 'wake'>;

/** A thing on the road you can press. */
interface Spot {
  stop: number;
  el: HTMLButtonElement;
  x: number;
  h: number;
  z: number;
  wide: number;
  high: number;
  props: Prop[];
  /** It is what stands chosen now. */
  on: () => boolean;
  /** Pressed again it is given back. */
  off?: () => void;
}

/**
 * Fills the menu with the road. The traveller on it is built by the sim from these very choices (`calls.preview`), so
 * what you see walk is who sets out. `done` with null goes back.
 */
export function buildMaking(menu: HTMLElement, name: string, calls: MakingCalls, done: (m: Making | null) => void): void {
  let hash = 7;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  let m = keptMaking() ?? anyMaking(hash);
  calls.wake();
  menu.classList.remove('panel');
  menu.classList.add('making');
  menu.replaceChildren();
  const canvas = el('canvas', 'road', menu);
  const layer = el('div', 'spots', menu);
  const grab = el('div', 'grab', layer);
  const page = el('div', 'letter', menu);
  const nav = el('div', 'stones', menu);
  const foot = el('div', 'making-foot', menu, '<button data-m="back">Back</button><button data-m="chance">By chance</button>');
  const lines = el('div', 'lines', page);
  const next = el('button', 'next', page, 'Next');
  next.dataset.m = 'next';
  const seal = el('button', 'seal bare', page, '<img alt=""><b>Set out</b>');
  seal.dataset.m = 'go';
  const sheet = new ResizeObserver(() => {
    if (page.offsetWidth) page.style.backgroundImage = `url(${paperUrl(page.offsetWidth, page.offsetHeight)})`;
    const wax = seal.firstElementChild as HTMLImageElement;
    if (wax.offsetWidth) wax.src = waxUrl(wax.offsetWidth);
  });
  sheet.observe(page);
  sheet.observe(seal);
  const curtain = el('div', 'curtain', menu);

  const road = new Road(canvas, {
    step: () => calls.hands('step', undefined, shown),
    lands: (id) => calls.hands('lay', id),
    taken: (id) => calls.hands('take', id),
  });
  const letter = new Letter(lines, () => calls.hands('pen'));
  const spots: Spot[] = [];
  const signs: { el: HTMLElement; stop: number; x: number; h: number; z: number; follow?: Prop; dx?: number; dh?: number }[] = [];
  let stop = 0;
  let ended = false;
  const xOf = (i: number): number => i * ROAD.gap;
  const at = (id: StopId): number => xOf(ROAD.stops.findIndex((s) => s.id === id));

  /** What the traveller is seen in: what they chose, but for pieces still in the air. */
  let made = calls.preview(m);
  let shown: Entity = made;
  const wear = (over: { worn?: Entity['worn']; weapon?: ItemId | null }, dyed?: number): void => {
    shown = { ...made, worn: over.worn ?? shown.worn, actor: { ...made.actor!, weapon: over.weapon !== undefined ? over.weapon : (shown.actor?.weapon ?? null) } } as Entity;
    road.show(shown, dyed);
  };

  /** Where body and clothes are chosen, armour and weapon are off: what is chosen there is to be seen. */
  const dress = (): void => {
    const off = ROAD.stops[stop]?.id === 'body' || ROAD.stops[stop]?.id === 'looks';
    const kept = Object.fromEntries(Object.entries(made.worn ?? {}).filter(([, id]) => !off || MK.wornToo.includes(id ?? '')));
    wear({ worn: kept, weapon: off ? null : (made.actor?.weapon ?? null) });
  };

  const spot = (id: StopId, label: string, x: number, h: number, z: number, wide: number, high: number, props: Prop[], on: () => boolean, press: () => void, words = '', off?: () => void): Spot => {
    const b = el('button', `spot bare ${id}`, layer, words ? `<span>${words}</span>` : '');
    b.setAttribute('aria-label', label);
    const s: Spot = { stop: ROAD.stops.findIndex((q) => q.id === id), el: b, x: at(id) + x, h, z, wide, high, props, on, ...(off ? { off } : {}) };
    b.addEventListener('pointerenter', () => !b.disabled && calls.hands('touch'));
    b.addEventListener('click', () => {
      for (const p of props) p.hop.v += 1.5;
      if (!on()) press();
      else s.off?.();
      refresh();
    });
    spots.push(s);
    return s;
  };

  /** What they say of themselves, not at every touch. */
  let spoke = 0;
  const says = (what: 'hm' | 'heave' | 'breath' | 'awe' | 'laugh', wait = 1.6): void => {
    if (performance.now() - spoke < wait * 1000) return;
    spoke = performance.now();
    calls.hands(what, undefined, made);
  };
  const stopId = (): StopId => ROAD.stops[stop]!.id;
  const refresh = (now = false): void => {
    letter.write(letterLines(stopId(), name, m, made), now);
    for (const s of spots) s.el.classList.toggle('on', s.on());
    for (const [k, l] of skillLamps) {
      if (m.skills.includes(k)) road.glows.set(k, l);
      else road.glows.delete(k);
    }
    for (const q of stones) {
      const awake = m.skills.includes(q.k);
      if ((q.sign.own > 0.5) === awake && q.sign.ink) continue;
      Object.assign(q.sign, { own: awake ? 1.25 : 0.4, ink: null, lit: null });
    }
  };
  /** A new choice made: the sim builds them again, and the road shows it. */
  const remake = (): void => {
    made = calls.preview(m);
    road.size = { tall: m.look.tall, wide: m.look.wide };
  };

  // --- Body: small figures of each frame, a belt let out hole by hole, a gauge to stand against, and skins.
  const cutOut = (art: ArtSprites, e: Entity, k: number, cut = 0, wide = 9): Ink | null => {
    const bare = CONTENT.art.player!;
    const g = art.pick(e, 'player', bare, { dir: 2 }, 0);
    if (g.sprite === NOT_YET) return null;
    const whole = ink(g.sprite, g.colours);
    if (!cut) return whole;
    // From the chest up.
    const rows = Math.max(4, Math.round(whole.h - cut * k));
    const half = Math.min(whole.w >> 1, Math.round(wide * k));
    const out: Ink = { w: half * 2, h: rows, px: new Uint32Array(half * 2 * rows), shape: new Uint8Array(half * 8 * rows), sprite: g.sprite };
    const x0 = (whole.w >> 1) - half;
    for (let y = 0; y < rows; y++) for (let x = 0; x < half * 2; x++) {
      const [a, b] = [y * half * 2 + x, y * whole.w + x0 + x];
      out.px[a] = whole.px[b] ?? 0;
      for (let q = 0; q < 4; q++) out.shape![a * 4 + q] = whole.shape?.[b * 4 + q] ?? 0;
    }
    return out;
  };
  /** A figure's picture, painted when it can be; `sprite.foot` is of the whole body, so it is dropped. */
  const figure = (e: () => Entity, k: number, x: number, z: number, h: number, cut = 0, wide = 9): Prop => {
    const art = new ArtSprites(k / (CONTENT.art.player?.ppm ?? 21));
    const p = road.put(() => {
      const i = cutOut(art, e(), k, cut, wide);
      return i && { ...i, sprite: { ...i.sprite, foot: 0 } };
    }, x, z, h);
    return p;
  };
  const B = ROAD.body;
  const bx = at('body');
  road.stand('bodyShelf', bx + B.shelf.x, B.shelf.z);
  const bowl = (id: StopId, slot: string, hex: string, x: number, h: number, z: number, part: number): void => {
    const p = road.stand('bowl', at(id) + x, z - 0.02, h, { shade: 0 });
    const paint = road.put(() => dyeInk(hex, ROAD.view.metre * ROAD.view.near / z), at(id) + x, z - 0.03, h + 0.05);
    paint.own = 0.9;
    const s = spot(id, `${cap(slot)} ${hex}`, x, h, z, 0.165, 0.19, [p, paint], () => m.look.colors[slot] === hex, () => {
      m.look = { ...m.look, colors: { ...m.look.colors, [slot]: hex } };
      remake();
      if (slot === 'hat' || slot === 'cape') for (const c of clothes) if (c.f === slot) (c.p.ink = null), (c.p.lit = null);
      calls.hands('dye');
      const rgb = rgbOf(hex);
      road.motes.burst(12, at(id) + x, h + 0.08, z, 0.9, rgb, { up: 1.2, fall: 6, life: 0.5 });
      road.toss(dropInk(hex), { x: at(id) + x, h: h + 0.05, z }, { x: road.x, h: part, z: ROAD.view.near }, 0, 0, () => {
        wear({}, part);
        road.jolt(-0.12);
        road.motes.burst(22, road.x, part, ROAD.view.near, 1.6, rgb, { up: 0.6, fall: 7, life: 0.5 });
      });
    });
    s.el.classList.add('dye');
  };
  (MK.colors.skin ?? []).forEach((c, i, all) => {
    const row = Math.ceil(all.length / B.skin.heights.length);
    bowl('body', 'skin', c, B.shelf.x + ((i % row) - (row - 1) / 2) * B.skin.step, B.skin.heights[Math.floor(i / row)] ?? 1.5, B.shelf.z, 1.62);
  });
  const builds = CONTENT.rules.frame.builds;
  /** One carved of plain wood. */
  const carved = (shape: number): Entity => {
    const e = calls.preview({ ...m, look: { shape, tall: 1, wide: 1, colors: {}, features: [] } });
    const wood = Object.fromEntries(Object.keys(MK.colors).map((k) => [k, k === 'eye' ? '#4a3420' : '#a8845c']));
    if (e.player) e.player.look = { shape, tall: 1, wide: 1, colors: { ...wood, sleeve: '#a8845c', boots: '#a8845c', belt: '#7a5c3c' }, features: [] };
    return { ...e, worn: {}, actor: undefined } as Entity;
  };
  builds.forEach((b, i) => {
    const x = B.shelf.x + (i - (builds.length - 1) / 2) * B.shapes.step;
    const p = figure(() => carved(i), (ROAD.view.metre * ROAD.view.near / B.shelf.z) * B.shapes.scale, bx + x, B.shelf.z - 0.03, B.shapes.h);
    spot('body', b.name, x, B.shapes.h - 0.1, B.shelf.z, 0.3, 0.94, [p], () => m.look.shape === i, () => {
      m.look = { ...m.look, shape: i };
      remake();
      wear({});
      road.jolt(0.45);
      calls.hands('cloth');
      says('breath');
    }, b.name);
  });
  // A belt let out and a peg on a measuring stick: both slide, and the traveller fills out or grows as they do.
  road.stand('strap', bx + B.shelf.x, B.shelf.z - 0.05, B.belt.h - 0.07);
  const buckle = road.stand('buckle', bx + B.shelf.x, B.shelf.z - 0.08, B.belt.h - 0.1);
  road.stand('gauge', bx + B.gauge.x, B.gauge.z);
  const peg = road.stand('peg', bx + B.gauge.x, B.gauge.z - 0.06, 1.75);
  let resized = false;
  const sized = (part: 'tall' | 'wide') => (v: number): void => {
    m.look = { ...m.look, [part]: v };
    resized = true;
  };
  const slid = (tick: HandAct, end: HandAct) => (what: 'take' | 'notch' | 'let'): void => {
    calls.hands(what === 'let' ? end : tick);
    if (what === 'let') says('breath');
  };
  const slides = [
    { s: slider(layer, 'Weight', false, MK.wide, () => m.look.wide, sized('wide'), slid('strap', 'buckle')), prop: buckle, x: bx + B.shelf.x, h: B.belt.h - 0.1, z: B.shelf.z, wide: B.belt.half * 2, high: 0.2 },
    { s: slider(layer, 'Height', true, MK.tall, () => m.look.tall, sized('tall'), slid('notch', 'wood')), prop: peg, x: bx + B.gauge.x - 0.06, h: B.gauge.from, z: B.gauge.z, wide: 0.5, high: B.gauge.to - B.gauge.from },
  ];
  const share = ([a, b]: readonly [number, number], v: number): number => (v - a) / (b - a);
  const [heavy, high] = [el('span', 'sign read', layer), el('span', 'sign read', layer)];
  signs.push({ el: heavy, stop: 0, x: 0, h: 0, z: B.shelf.z, follow: buckle, dx: 0.1, dh: 0.13 }, { el: high, stop: 0, x: 0, h: 0, z: B.gauge.z, follow: peg, dx: 0.12, dh: 0.1 });

  // --- Looks: dyes on a shelf, heads of hair and beards carved on another.
  const L = ROAD.looks;
  road.stand('dyeShelf', at('looks') + L.shelf.x, L.shelf.z);
  const partOf: Record<string, number> = { hair: 1.7, eye: 1.64, hat: 1.8, tunic: 1.2, sleeve: 1.1, legs: 0.6, boots: 0.15, cape: 1.1 };
  Object.entries(MK.colors).filter(([k]) => k !== 'skin').forEach(([slot, list], r) => {
    const h = L.dyes.heights[r] ?? 0.4;
    const sign = el('span', 'sign', layer, cap(slot));
    signs.push({ el: sign, stop: 1, x: at('looks') + L.shelf.x - 0.98, h: h + 0.1, z: L.shelf.z });
    list.forEach((c, i) => bowl('looks', slot, c, L.shelf.x + L.dyes.from + i * L.dyes.step, h, L.shelf.z, partOf[slot] ?? 1));
  });
  road.stand('bustShelf', at('looks') + L.busts.x, L.busts.z);
  const has = (f: string): boolean => m.look.features.includes(f);
  const heads: { label: string; features: () => string[]; on: () => boolean; set: () => void }[] = [];
  for (const g of Object.keys(MK.styles)) for (const f of stylesOf(g)) {
    const others = stylesOf(g);
    heads.push({
      label: `${cap(g)}: ${f.split('.')[1] ?? 'none'}`,
      features: () => (f ? [f] : []),
      on: () => (f ? has(f) : !others.some(has)),
      set: () => (m.look = { ...m.look, features: [...m.look.features.filter((x) => !others.includes(x)), ...(f ? [f] : [])] }),
    });
  }
  const busts: Prop[] = [];
  // Each kind of head on boards of its own, its name on the edge of the first.
  let row = -1;
  let col = 0;
  let kind = '';
  heads.forEach((b) => {
    const g = b.label.split(':')[0]!;
    if (g !== kind || col === 4) (row++, (col = 0));
    const h = L.busts.heights[row] ?? 0;
    if (g !== kind) signs.push({ el: el('span', 'sign', layer, g), stop: 1, x: at('looks') + L.busts.x - 0.6, h: h + 0.005, z: L.busts.z - 0.1 });
    kind = g;
    const x = L.busts.x + (col++ - 1.5) * L.busts.step;
    const p = figure(() => ({ ...calls.preview({ ...m, look: { ...m.look, shape: 0, tall: 1, wide: 1, features: b.features() } }), worn: {}, actor: undefined }) as Entity, (ROAD.view.metre * ROAD.view.near / L.busts.z) * L.busts.scale, at('looks') + x, L.busts.z - 0.03, h, L.busts.cut, L.busts.wide);
    busts.push(p);
    spot('looks', b.label, x, h, L.busts.z, L.busts.step, 0.44, [p], b.on, () => {
      b.set();
      remake();
      wear({});
      road.jolt(0.3);
      road.motes.burst(16, road.x, 1.68 * m.look.tall, ROAD.view.near, 1, rgbOf(m.look.colors.hair ?? '#886644'), { up: 0.8, fall: 4, life: 0.6, wide: 0.25 });
      calls.hands('hair');
      says('hm', 4);
    });
  });
  // Hat and cape hang on a pole of their own: pressed, they are put on; pressed again, hung back up.
  const px = at('looks') + L.pole.x;
  road.stand('clothesPole', px, L.pole.z + 0.04);
  const clothes = ([['hat', 'hungHat', L.pole.hat, 0.4, 0.22, 1.74], ['cape', 'hungCape', L.pole.cape, 0.46, 0.92, 0.9]] as const).map(([f, id, h, wide, tall, goes]) => {
    const p = road.stand(id, px, L.pole.z, h, { shade: 0, dye: () => m.look.colors[f] ?? '#808080' });
    const send = (back: boolean, land: () => void): void => {
      if (!p.ink) return land();
      const [here, them] = [{ x: p.x, h, z: p.z }, { x: road.x, h: goes * m.look.tall, z: ROAD.view.near }];
      road.toss(p.ink, back ? them : here, back ? here : them, 0, back ? 0 : 0.4, land);
    };
    const without = (): string[] => m.look.features.filter((x) => x !== f);
    spot('looks', cap(f), L.pole.x, h - 0.06, L.pole.z, wide, tall, [p], () => has(f), () => {
      road.settle();
      m.look = { ...m.look, features: [...without(), f] };
      remake();
      p.gone = true;
      calls.hands('take');
      send(false, () => {
        wear({});
        road.jolt(-0.22);
        calls.hands(f, undefined, made);
        says('hm', 4);
      });
    }, `<i></i>${cap(f)}`, () => {
      road.settle();
      m.look = { ...m.look, features: without() };
      remake();
      wear({});
      calls.hands('turn');
      send(true, () => {
        p.gone = false;
        p.hop.v += 1;
        calls.hands('cloth');
      });
    }).el.classList.add('peg', f);
    return { f, p };
  });
  /** What stands about in their colours is painted anew: the carved heads, the hat and the cape. */
  const recolour = (): void => {
    for (const p of [...busts, ...clothes.map((c) => c.p)]) (p.ink = null), (p.lit = null);
  };

  // --- Home: a fingerpost, an arm to each.
  const H = ROAD.home;
  const hx = at('home');
  road.stand('finger', hx + H.post.x, H.post.z);
  Object.entries(MK.origins).forEach(([id, o], i) => {
    const side = i % 2 ? -1 : 1;
    const h = H.arms.h - i * H.arms.step;
    const p = road.stand('arm', hx + H.post.x + side * H.arms.off, H.post.z - 0.05, h - 0.13, { flip: side < 0, shade: 0 });
    spot('home', o.name, H.post.x + side * H.arms.off, h - 0.13, H.post.z, 1.15, 0.27, [p], () => m.origin === id, () => {
      m.origin = id;
      remake();
      wear({});
      p.hop.v += 2;
      calls.hands('wood');
      road.drop(o.kit.map((s) => s.id));
      road.sparkle(p.x, h, H.post.z, [200, 150, 70], 12);
      says('hm', 3);
    }, o.name);
  });

  // --- Skills: standing stones, two of them awake.
  const stones: { k: SkillId; p: Prop; sign: Prop }[] = [];
  const skillLamps = new Map<SkillId, Parameters<typeof road.glows.set>[1]>();
  (Object.keys(CONTENT.rules.skills) as SkillId[]).forEach((k, i) => {
    const [x, z] = ROAD.skills.at[i] ?? [i, 5];
    const p = road.stand('menhir', at('skills') + x, z, 0, { variant: i });
    const rgb = rgbOf(ROAD.skills.hues[k] ?? '#ffd080');
    skillLamps.set(k, { x: at('skills') + x, h: 0.95, z: z - 0.35, rgb: rgb.map((v) => (v / 255) * 2.3) as [number, number, number], reach: 2.6 });
    const sign = road.put(() => markInk(ROAD.skills.signs[k] ?? [], m.skills.includes(k) ? rgb : [14, 13, 12], ROAD.view.metre * ROAD.view.near / z), at('skills') + x, z - 0.2, ROAD.skills.sign);
    sign.own = 0.01;
    stones.push({ k, p, sign });
    const s = spot('skills', cap(k), x, 0, z, 0.72, 1.35, [p, sign], () => m.skills.includes(k), () => {
      // The one woken longest ago goes back to sleep.
      const old = m.skills.length >= MK.picks ? m.skills[0] : undefined;
      m.skills = [...m.skills.filter((q) => q !== old), k];
      remake();
      wear({});
      calls.hands('stone');
      if (old) calls.hands('sleep');
      says('awe', 2.5);
      road.sparkle(at('skills') + x, 0.95, z - 0.2, rgb, 34, { x: road.x, h: 1.2 });
      const from = old ? skillLamps.get(old) : undefined;
      if (from) road.motes.burst(16, road.x, 1.2, ROAD.view.near, 0.8, [from.rgb[0] * 170, from.rgb[1] * 170, from.rgb[2] * 170], { lit: true, fall: 0, life: 0.7, to: { x: from.x, h: 0.9 } });
      const fell = stones.find((q) => q.k === old);
      if (fell) road.motes.burst(18, fell.p.x, 0.05, fell.p.z, 1.3, [120, 98, 74], { up: 0.7, fall: 5, life: 0.6, wide: 0.5 });
      road.jolt(0.25);
    }, cap(k));
    s.el.style.setProperty('--hue', ROAD.skills.hues[k] ?? '#ffd080');
  });

  // --- Gear: weapons against a rail, armour on stands; what is chosen flies to them, what it replaces flies back.
  const G = ROAD.gear;
  const gx = at('gear');
  road.stand('rack', gx + G.rack.x, G.rack.z + 0.05);
  const ppm = (ROAD.view.metre * ROAD.view.near) / G.rack.z;
  const arms = new Map<ItemId, Prop>();
  const hangUp = (id: ItemId): void => {
    const p = arms.get(id);
    if (p) fly(p, id, 0.7, true, 0, () => {
      p.gone = false;
      p.hop.v += 1;
      calls.hands('lay', id);
    });
  };
  const fly = (p: Prop, id: ItemId, h: number, back: boolean, wait: number, land: () => void): void => {
    const here = { x: p.x, h: p.h, z: p.z };
    const them = { x: road.x, h, z: ROAD.view.near };
    road.toss(road.itemInk(id, ppm), back ? them : here, back ? here : them, wait, back ? p.ang : 6.3 + p.ang, land);
  };
  MK.weapons.forEach((id, i) => {
    const long = road.lengthOf(id);
    const size = road.itemInk(id, ppm).h / ppm;
    // Long ones stand on the ground, short ones hang from the rail by the head.
    const foot = long > G.rail ? 0.03 : G.rail - long + 0.08;
    const x = G.rack.x + (i - (MK.weapons.length - 1) / 2) * G.step;
    const p = road.item(id, gx + x, G.rack.z, foot + long / 2 - size / 2, true);
    p.ang += (i % 2 ? 1 : -1) * 0.05;
    arms.set(id, p);
    spot('gear', itemDef(CONTENT, id)?.name ?? id, x, foot, G.rack.z, 0.3, long, [p], () => m.weapon === id, () => {
      road.settle();
      const old = m.weapon;
      m.weapon = id;
      remake();
      road.ahead({ ...made, worn: shown.worn } as Entity, true);
      wear({ weapon: null });
      hangUp(old);
      p.gone = true;
      calls.hands('take', id);
      fly(p, id, 0.75, false, 0.1, () => {
        wear({ weapon: id });
        road.jolt(-0.3);
        road.flourish();
        calls.hands('lay', id);
        calls.hands('swing', id, made);
        says('heave', 0);
        road.motes.burst(8, road.x - 0.2, 0.9, ROAD.view.near, 1.4, [255, 210, 130], { lit: true, life: 0.3 });
      });
    }, '', () => {
      road.settle();
      m.weapon = '';
      remake();
      wear({ weapon: null });
      hangUp(id);
      calls.hands('turn');
    });
  });
  const hung = new Map<string, { region: BodyRegionId; id: ItemId; p: Prop }[]>();
  const hangs: Partial<Record<BodyRegionId, number>> = { head: 1.56, torso: 1.12, arms: 0.98, legs: 0.5 };
  const goes: Partial<Record<BodyRegionId, number>> = { head: 1.5, torso: 1, arms: 0.85, legs: 0.3 };
  const suits = Object.entries(MK.armours);
  /** What they had on flies back to its stand, and `key` ('' for nothing) is what they are to wear: what is left on them. */
  const strip = (key: string): NonNullable<Entity['worn']> => {
    const old = hung.get(m.armour) ?? [];
    m.armour = key;
    remake();
    let on = { ...shown.worn } as NonNullable<Entity['worn']>;
    old.forEach((r, n) => {
      const { [r.region]: _, ...rest } = on;
      on = rest as typeof on;
      fly(r.p, r.id, goes[r.region] ?? 1, true, n * ROAD.toss.gap * 0.6, () => {
        r.p.gone = false;
        r.p.hop.v += 0.8;
        calls.hands('lay', r.id);
      });
    });
    wear({ worn: on });
    return on;
  };
  suits.forEach(([key, a], i) => {
    const x = G.stands.x + i * G.stands.step;
    road.stand('stand', gx + x, G.stands.z + 0.05);
    // What they would be given of it, each piece by where it is worn.
    const worn = calls.preview({ ...m, armour: key }).worn ?? {};
    const rows = (Object.entries(worn) as [BodyRegionId, ItemId][]).filter(([r, id]) => hangs[r] !== undefined && itemDef(CONTENT, id)?.armour).map(([region, id]) => {
      const size = road.itemInk(id, ppm).h / ppm;
      return { region, id, p: road.item(id, gx + x, G.stands.z - (region === 'legs' ? 0.01 : region === 'arms' ? 0.04 : 0.02), (hangs[region] ?? 1) - size / 2) };
    });
    hung.set(key, rows);
    spot('gear', a.name, x, 0.05, G.stands.z, 0.56, 1.7, rows.map((r) => r.p), () => m.armour === key, () => {
      road.settle();
      const on = strip(key);
      calls.hands('cloth');
      // Legs first, up to the head: dressed the way one dresses.
      let next = { ...on };
      [...rows].sort((p, q) => (goes[p.region] ?? 0) - (goes[q.region] ?? 0)).forEach((r, n) => {
        next = { ...next, [r.region]: r.id };
        road.ahead({ ...made, worn: next } as Entity);
        r.p.gone = true;
        fly(r.p, r.id, goes[r.region] ?? 1, false, 0.12 + n * ROAD.toss.gap * 1.6, () => {
          wear({ worn: { ...shown.worn, [r.region]: r.id } });
          road.jolt(-0.16);
          calls.hands('lay', r.id);
          if (n === rows.length - 1) {
            calls.hands('worn', undefined, shown);
            says('heave', 0);
          }
          road.motes.burst(7, road.x, (goes[r.region] ?? 1) + 0.25, ROAD.view.near, 1.2, [220, 190, 130], { lit: true, life: 0.28, wide: 0.3 });
        });
      });
    }, '', () => {
      road.settle();
      strip('');
      calls.hands('cloth');
    });
  });
  /** Whatever they have on or in hand is not on the rack. */
  const taken = (): void => {
    for (const [id, p] of arms) p.gone = id === m.weapon;
    for (const [k, rows] of hung) for (const r of rows) r.p.gone = k === m.armour;
    for (const c of clothes) c.p.gone = has(c.f);
  };

  // --- Getting about.
  const go = (i: number): void => {
    if (ended || i < 0 || i >= ROAD.stops.length || i === stop) return;
    road.settle();
    const was = shown.worn;
    stop = i;
    hand.grab();
    road.goTo(xOf(i));
    dress();
    if (Object.keys(was ?? {}).length !== Object.keys(shown.worn ?? {}).length) {
      calls.hands('cloth');
      road.jolt(0.3);
    }
    // The carved heads wear the colours chosen since.
    if (stopId() === 'looks') recolour();
    calls.hands('slab');
    seal.classList.remove('set');
    if (i === ROAD.stops.length - 1) window.setTimeout(() => !ended && stop === i && (seal.classList.add('set'), calls.hands('wax')), 350);
    page.classList.toggle('ready', i === ROAD.stops.length - 1);
    refresh();
    for (const [k, b] of [...nav.children].entries()) b.classList.toggle('on', k === i);
  };
  ROAD.stops.forEach((s, i) => {
    const b = el('button', `slab${i === 0 ? ' on' : ''}`, nav, s.name);
    b.addEventListener('click', () => go(i));
  });
  for (const b of [...nav.children, ...foot.children, next]) b.addEventListener('pointerenter', () => calls.hands('touch'));
  next.addEventListener('click', () => go(stop + 1));
  /** Turned about by hand: their clothes and what they carry go round with them. */
  function turn(to: number): void {
    if (Math.floor(to) !== Math.floor(road.turned)) calls.hands('turn');
    road.turned = to;
  }
  const hand = new HandTurn();
  let held: number | null = null;
  grab.addEventListener('pointerdown', (ev) => {
    held = ev.clientX;
    hand.grab(ev.timeStamp);
    grab.setPointerCapture(ev.pointerId);
  });
  grab.addEventListener('pointermove', (ev) => {
    if (held === null) return;
    turn(road.turned + hand.pull(ev.clientX - held, ev.timeStamp));
    held = ev.clientX;
  });
  grab.addEventListener('pointerup', (ev) => {
    if (held !== null) hand.letGo(ev.timeStamp);
    held = null;
  });
  for (const k of ['pointercancel', 'lostpointercapture'] as const) grab.addEventListener(k, () => (held = null));
  menu.addEventListener('wheel', wheel, { passive: false });
  function wheel(ev: WheelEvent): void {
    ev.preventDefault();
    turn(road.turned + (ev.deltaY > 0 ? 0.5 : -0.5));
  }
  const keys = (ev: KeyboardEvent): void => {
    if (document.getElementById('ui')?.classList.contains('covered')) return;
    if (ev.key === 'ArrowRight') go(stop + 1);
    else if (ev.key === 'ArrowLeft') go(stop - 1);
  };
  window.addEventListener('keydown', keys);

  const chance = (): void => {
    road.settle();
    m = anyMaking(Math.floor(Math.random() * 2 ** 32), stopId() === 'gear');
    remake();
    dress();
    taken();
    road.jolt(0.6);
    hand.grab();
    road.spin();
    for (const c of Object.values(m.look.colors)) road.motes.burst(8, road.x, 0.4 + Math.random() * 1.3, ROAD.view.near, 2, rgbOf(c), { up: 0.8, fall: 5, life: 0.7, wide: 0.4 });
    calls.hands('dice');
    says('laugh', 5);
    recolour();
    refresh();
  };
  let out = 0;
  const close = (made_: Making | null): void => {
    ended = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys);
    menu.removeEventListener('wheel', wheel);
    sheet.disconnect();
    calls.road(null);
    menu.classList.remove('making', 'leaving');
    menu.classList.add('panel');
    menu.replaceChildren();
    done(made_);
  };
  foot.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
    if (ended) return;
    if (b === 'back') {
      calls.hands('fold');
      close(null);
    }
    else if (b === 'chance') chance();
  });
  seal.addEventListener('click', () => {
    if (ended) return;
    ended = true;
    keep(m);
    road.settle();
    out = ROAD.out;
    calls.hands('seal');
    menu.classList.add('leaving');
    wear({ worn: made.worn, weapon: made.actor?.weapon ?? null });
    road.leave();
  });

  // --- Each frame: the road, then what lies over it at the same spots.
  let last = 0;
  let began = 0;
  let raf = 0;
  let k = 0;
  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    began += dt;
    const [cw, ch] = [menu.clientWidth || 640, menu.clientHeight || 360];
    const wide = Math.max(200, Math.min(700, Math.round((ROAD.view.high * cw) / ch)));
    if (hand.speed) turn(road.turned + hand.coast(dt));
    road.frame(dt, wide);
    if (curtain.isConnected && (road.ready || began > 3)) {
      if (!curtain.classList.contains('up')) calls.hands('unroll');
      curtain.classList.add('up');
      if (began > 0.6) letter.frame(dt);
    }
    // The belt's buckle and the gauge's peg slide to what is chosen.
    const slide = (v: number, to: number): number => v + (to - v) * (1 - Math.exp(-dt * 18));
    buckle.x = slide(buckle.x, bx + B.shelf.x + (share(MK.wide, m.look.wide) - 0.5) * B.belt.half * 2);
    peg.h = slide(peg.h, B.gauge.from + share(MK.tall, m.look.tall) * (B.gauge.to - B.gauge.from) - 0.04);
    // A size changing under the hand: the sim makes them again as soon as the last one is painted, stretched to it till then.
    if (resized) {
      made = calls.preview(m);
      road.size = { tall: m.look.tall, wide: m.look.wide };
      refresh(true);
      if (road.settled) {
        resized = false;
        wear({});
      }
    }
    heavy.textContent = kilos(made);
    high.textContent = metres(made);
    for (const q of stones) {
      const awake = m.skills.includes(q.k);
      q.p.hop.want = q.sign.hop.want = awake ? ROAD.skills.lift + Math.sin(began * 1.7 + q.p.x) * 0.025 : 0;
    }
    calls.road({ ...road.heard(), night: Math.max(0, 1 - road.along) });
    if (cw / wide !== k) layer.style.setProperty('--px', `${(k = cw / wide)}px`);
    const still = !road.walking && !ended;
    for (const s of spots) {
      const here = still && s.stop === stop;
      s.el.classList.toggle('far', Math.abs(s.stop - stop) > 1 && !here);
      s.el.disabled = !here;
      for (const p of s.props) p.wantGlow = here && s.el.matches(':hover, :focus-visible') ? 1 : s.on() && s.stop !== 4 && p.own !== 0.9 ? 0.5 : 0;
      place(s.el, s.x, s.h, s.z, s.wide, s.high);
    }
    for (const q of slides) {
      const here = still && stop === 0;
      q.s.el.classList.toggle('far', !here);
      place(q.s.el, q.x, q.h, q.z, q.wide, q.high);
      q.prop.wantGlow = here && (q.s.held || q.s.el.matches(':hover, :focus-visible')) ? 1 : 0.3;
    }
    for (const s of signs) {
      s.el.classList.toggle('far', !still || s.stop !== stop);
      if (s.follow) place(s.el, s.follow.x + (s.dx ?? 0), s.follow.h + (s.dh ?? 0), s.z, 0, 0);
      else place(s.el, s.x, s.h, s.z, 0, 0);
    }
    place(grab, road.x, 0, ROAD.view.near, 0.7, 1.8 * m.look.tall);
    if (out > 0 && (out -= dt) <= 0) close(m);
  };
  const place = (e: HTMLElement, x: number, h: number, z: number, wide: number, high: number): void => {
    const a = road.spot(x, h, z);
    const top = rowAt(h + high, z);
    e.style.transform = `translate(${((a.x - (wide * a.ppm) / 2) * k).toFixed(1)}px, ${(top * k).toFixed(1)}px)`;
    if (wide) {
      e.style.width = `${(wide * a.ppm * k).toFixed(1)}px`;
      e.style.height = `${(high * a.ppm * k).toFixed(1)}px`;
    }
  };
  remake();
  dress();
  taken();
  refresh();
  road.goTo(0, -3.2);
  raf = requestAnimationFrame(frame);
}

/** Dye in a bowl: a flat round of colour with a glint. */
function dyeInk(hex: string, ppm: number): Ink {
  const [r, g, b] = rgbOf(hex);
  const w = Math.max(5, Math.round(0.14 * ppm));
  const h = Math.max(3, Math.round(w * 0.45));
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1];
    if (u * u + v * v > 1) continue;
    const s = u < -0.2 && u > -0.6 && v < 0 ? 1.3 : v < -0.4 ? 0.74 : 1;
    px[y * w + x] = (0xff000000 | (Math.min(255, b * s + 14) << 16) | (Math.min(255, g * s + 14) << 8) | Math.min(255, r * s + 14)) >>> 0;
  }
  return { w, h, px, sprite: { w, h, px, worldW: 0, worldH: 0 } };
}

function dropInk(hex: string): Ink {
  return dyeInk(hex, 62);
}

/** A sign of rows of # as a picture `ppm` pixels to the metre, each # a whole block. */
function markInk(rows: readonly string[], rgb: readonly number[], ppm: number): Ink {
  const n = rows[0]?.length ?? 1;
  const c = Math.max(1, Math.round((0.27 * ppm) / n));
  const [w, h] = [n * c, Math.max(1, rows.length * c)];
  const px = new Uint32Array(w * h);
  const ink_ = (0xff000000 | (rgb[2]! << 16) | (rgb[1]! << 8) | rgb[0]!) >>> 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[Math.floor(y / c)]?.[Math.floor(x / c)] === '#') px[y * w + x] = ink_;
  return { w, h, px, sprite: { w, h, px, worldW: 0, worldH: 0 } };
}
