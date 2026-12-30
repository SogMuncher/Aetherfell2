// Making a new traveller: they walk a road from stop to stop, every choice a thing that stands there, and set out along it when their letter is sealed
import type { BodyRegionId, Entity, ItemId, Making, SkillId } from '../../../types';
import { CONTENT, carryLimit, itemDef } from '../../../content';
import { ROAD, type StopId } from '../../../content/makingRoad';
import { ArtSprites } from '../../entities/artSprites';
import { artVariants, NOT_YET } from '../../entities/assembler';
import type { UiCallbacks } from '../uiTypes';
import { el } from '../pieces';
import { describe, iconUrl } from '../bagParts';
import { rowAt } from './canvas';
import { ink, type Ink } from './light';
import { Letter, type LetterLine } from './letter';
import { type Prop, Road } from './road';

const MK = CONTENT.making;
const KEPT = 'no-grave-but-the-road.traveller';
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** What the screen asks of the game around it. */
export type MakingCalls = Pick<UiCallbacks, 'preview' | 'hands' | 'wake'>;

/** The styles of a group as the look keeps them, first none ('') where the body need not have one. */
const stylesOf = (group: string): string[] => [...(group in (CONTENT.art.player?.features ?? {}) ? [''] : []), ...(MK.styles[group] ?? []).map((w) => `${group}.${w}`)];

/** A traveller by chance; by name (`h`) the same each time, so friends start apart. */
function anyMaking(h: number): Making {
  let s = h >>> 0;
  const any = <T>(list: readonly T[]): T => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return list[s % list.length]!;
  };
  const skills = Object.keys(CONTENT.rules.skills) as SkillId[];
  const taken: SkillId[] = [];
  while (taken.length < MK.picks) {
    const k = any(skills);
    if (!taken.includes(k)) taken.push(k);
  }
  return {
    origin: any(Object.keys(MK.origins)),
    skills: taken,
    weapon: any(MK.weapons),
    armour: any(Object.keys(MK.armours)),
    look: {
      shape: any([0, 1, 2, 3, 4, 5]),
      tall: any(MK.tall),
      wide: any(MK.wide),
      colors: Object.fromEntries(Object.entries(MK.colors).map(([k, list]) => [k, any(list)])),
      features: [...(any([0, 1]) ? ['cape'] : []), ...Object.keys(MK.styles).map((g) => any(stylesOf(g))).filter((f) => f)],
    },
  };
}

/** The traveller made last time, if every choice of theirs is still to be had. */
function keptMaking(): Making | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Making | null;
    const ok = m && m.origin && m.origin in MK.origins && MK.weapons.includes(m.weapon) && m.armour in MK.armours && m.skills.length === MK.picks && m.skills.every((s) => s in CONTENT.rules.skills)
      && MK.tall.includes(m.look.tall) && MK.wide.includes(m.look.wide) && Array.isArray(m.look.features) && Object.entries(MK.colors).every(([k, list]) => list.includes(m.look.colors[k] ?? ''));
    return ok ? m : null;
  } catch {
    return null;
  }
}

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
  const page = el('div', 'page letter', menu);
  const nav = el('div', 'stones', menu);
  const foot = el('div', 'making-foot', menu, '<button data-m="back">Back</button><button data-m="chance">By chance</button>');
  const seal = el('button', 'seal', page, '<b>Set out</b>');
  seal.dataset.m = 'go';
  const curtain = el('div', 'curtain', menu);

  const road = new Road(canvas, {
    step: () => calls.hands('step'),
    lands: (id) => calls.hands('lay', id),
    taken: (id) => calls.hands('take', id),
  });
  const letter = new Letter(el('div', 'lines', page), () => calls.hands('pen'));
  page.appendChild(seal);
  const spots: Spot[] = [];
  const signs: { el: HTMLElement; stop: number; x: number; h: number; z: number }[] = [];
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

  const spot = (id: StopId, label: string, x: number, h: number, z: number, wide: number, high: number, props: Prop[], on: () => boolean, press: () => void, words = ''): Spot => {
    const b = el('button', `spot ${id}`, layer, words ? `<span>${words}</span>` : '');
    b.setAttribute('aria-label', label);
    const s: Spot = { stop: ROAD.stops.findIndex((q) => q.id === id), el: b, x: at(id) + x, h, z, wide, high, props, on };
    b.addEventListener('click', () => {
      for (const p of props) p.hop.v += 1.5;
      if (!on()) press();
      refresh();
    });
    spots.push(s);
    return s;
  };

  const lines = (): LetterLine[] => {
    const o = MK.origins[m.origin ?? ''];
    const sheet = made.actor!.sheet;
    const armour = MK.armours[m.armour];
    const weapon = itemDef(CONTENT, m.weapon);
    const count = (n: number): string => '●'.repeat(Math.max(0, n));
    const kit = o?.kit ?? [];
    const worn = Object.values(made.worn ?? {}).filter((id): id is ItemId => !!id && !!itemDef(CONTENT, id)?.armour);
    return [
      { look: 'name', text: name },
      { look: 'from', text: o?.name ?? '' },
      { look: 'about', text: o?.about ?? '' },
      { look: 'know', text: m.skills.map((s) => `${cap(s)} ${sheet.skills[s].level}`).join(' · ') },
      { look: 'has', text: weapon?.name ?? '', icons: [iconUrl(m.weapon)], ...(weapon ? { tip: [weapon.name, ...describe(weapon)].join('\n') } : {}) },
      { look: 'has', text: armour?.name ?? '', icons: worn.slice(0, 4).map(iconUrl), tip: worn.map((id) => { const d = itemDef(CONTENT, id)!; return `${d.name}: ${describe(d)[0] ?? ''}`; }).join('\n') },
      { look: 'has', text: kit.map((s) => `${s.count > 1 ? `${s.count} ` : ''}${itemDef(CONTENT, s.id)?.name.toLowerCase() ?? s.id}`).join(', '), icons: kit.map((s) => iconUrl(s.id)) },
      { look: 'stat', text: `Might ${count(sheet.stats.might)}` },
      { look: 'stat', text: `Grace ${count(sheet.stats.grace)}` },
      { look: 'stat', text: `Will ${count(sheet.stats.will)}` },
      { look: 'stat', text: `Stamina ${sheet.maxStamina} · Aether ${sheet.maxMana}` },
      { look: 'stat', text: `Life ${made.maxHp} · Bears ${Math.round(carryLimit(CONTENT, sheet))} kg` },
    ];
  };
  const refresh = (): void => {
    letter.write(lines());
    for (const s of spots) s.el.classList.toggle('on', s.on());
    for (const [k, l] of skillLamps) {
      if (m.skills.includes(k)) road.glows.set(k, l);
      else road.glows.delete(k);
    }
  };
  /** A new choice made: the sim builds them again, and the road shows it. */
  const remake = (): void => void (made = calls.preview(m));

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
    spot(id, `${cap(slot)} ${hex}`, x, h, z, 0.21, 0.24, [p, paint], () => m.look.colors[slot] === hex, () => {
      m.look = { ...m.look, colors: { ...m.look.colors, [slot]: hex } };
      remake();
      calls.hands('dye');
      const rgb = rgbOf(hex);
      road.motes.burst(12, at(id) + x, h + 0.08, z, 0.9, rgb, { up: 1.2, fall: 6, life: 0.5 });
      road.toss(dropInk(hex), { x: at(id) + x, h: h + 0.05, z }, { x: road.x, h: part, z: ROAD.view.near }, 0, 0, () => {
        wear({}, part);
        road.jolt(-0.12);
        road.motes.burst(22, road.x, part, ROAD.view.near, 1.6, rgb, { up: 0.6, fall: 7, life: 0.5 });
      });
    });
  };
  (MK.colors.skin ?? []).forEach((c, i, all) => bowl('body', 'skin', c, B.shelf.x + (i - (all.length - 1) / 2) * B.skin.step, B.skin.h, B.shelf.z, 1.62));
  const shapes = artVariants(CONTENT.art.player ?? { colors: {}, parts: [] });
  /** One carved of plain wood. */
  const carved = (shape: number): Entity => {
    const e = calls.preview({ ...m, look: { shape, tall: 1, wide: 1, colors: {}, features: [] } });
    const wood = Object.fromEntries(Object.keys(MK.colors).map((k) => [k, k === 'eye' ? '#4a3420' : '#a8845c']));
    if (e.player) e.player.look = { shape, tall: 1, wide: 1, colors: { ...wood, sleeve: '#a8845c', boots: '#a8845c', belt: '#7a5c3c' }, features: [] };
    return { ...e, worn: {}, actor: undefined } as Entity;
  };
  for (let i = 0; i < shapes; i++) {
    const x = B.shelf.x + (i - (shapes - 1) / 2) * B.shapes.step;
    const p = figure(() => carved(i), (ROAD.view.metre * ROAD.view.near / B.shelf.z) * B.shapes.scale, bx + x, B.shelf.z - 0.03, B.shapes.h);
    spot('body', `Frame ${i + 1}`, x, B.shapes.h, B.shelf.z, 0.3, 0.84, [p], () => m.look.shape % shapes === i, () => {
      m.look = { ...m.look, shape: i };
      remake();
      wear({});
      road.jolt(0.45);
      calls.hands('cloth');
    });
  }
  road.stand('strap', bx + B.shelf.x, B.shelf.z - 0.05, B.belt.h - 0.07);
  const buckle = road.stand('buckle', bx + B.shelf.x, B.shelf.z - 0.08, B.belt.h - 0.1);
  MK.wide.forEach((w, i, all) => spot('body', `Build ${i + 1}`, B.shelf.x + (i - (all.length - 1) / 2) * B.belt.step, B.belt.h - 0.1, B.shelf.z, 0.28, 0.2, [buckle], () => m.look.wide === w, () => {
    const was = m.look.wide;
    m.look = { ...m.look, wide: w };
    remake();
    wear({});
    road.grew(1, was / w);
    calls.hands('buckle');
  }));
  road.stand('gauge', bx + B.gauge.x, B.gauge.z);
  const peg = road.stand('peg', bx + B.gauge.x, B.gauge.z - 0.06, 1.75);
  MK.tall.forEach((t, i) => spot('body', `Height ${i + 1}`, B.gauge.x - 0.1, 1.75 * t - 0.043, B.gauge.z, 0.5, 0.086, [peg], () => m.look.tall === t, () => {
    const was = m.look.tall;
    m.look = { ...m.look, tall: t };
    remake();
    wear({});
    road.grew(was / t, 1);
    calls.hands('wood');
  }));

  // --- Looks: dyes on a shelf, heads of hair and beards carved on another.
  const L = ROAD.looks;
  road.stand('dyeShelf', at('looks') + L.shelf.x, L.shelf.z);
  const partOf: Record<string, number> = { hair: 1.7, eye: 1.64, tunic: 1.2, legs: 0.6, cape: 1.1 };
  Object.entries(MK.colors).filter(([k]) => k !== 'skin').forEach(([slot, list], r) => {
    const h = L.dyes.heights[r] ?? 0.4;
    const sign = el('span', 'sign', layer, cap(slot));
    signs.push({ el: sign, stop: 1, x: at('looks') + L.shelf.x - 0.86, h: h + 0.1, z: L.shelf.z });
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
  for (const f of MK.features) heads.push({ label: cap(f), features: () => [f], on: () => has(f), set: () => (m.look = { ...m.look, features: [...m.look.features, f] }) });
  const busts: Prop[] = [];
  heads.forEach((b, i) => {
    const x = L.busts.x + ((i % 4) - 1.5) * L.busts.step;
    const h = L.busts.heights[Math.floor(i / 4)] ?? 0;
    const p = figure(() => ({ ...calls.preview({ ...m, look: { ...m.look, tall: 1, wide: 1, features: b.features() } }), worn: {}, actor: undefined }) as Entity, (ROAD.view.metre * ROAD.view.near / L.busts.z) * L.busts.scale, at('looks') + x, L.busts.z - 0.03, h, L.busts.cut, L.busts.wide);
    busts.push(p);
    const s = spot('looks', b.label, x, h, L.busts.z, 0.38, 0.44, [p], b.on, () => {
      b.set();
      change();
    });
    // A hat or a cape comes off again as it went on.
    if (!b.label.includes(':')) s.el.addEventListener('click', () => {
      if (toggled) return void (toggled = false);
      m.look = { ...m.look, features: m.look.features.filter((f) => f !== b.label.toLowerCase()) };
      change();
      refresh();
    });
  });
  let toggled = false;
  function change(): void {
    toggled = true;
    remake();
    wear({});
    road.jolt(0.3);
    road.motes.burst(16, road.x, 1.68, ROAD.view.near, 1, rgbOf(m.look.colors.hair ?? '#886644'), { up: 0.8, fall: 4, life: 0.6, wide: 0.25 });
    calls.hands('cloth');
  }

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
    }, o.name);
  });

  // --- Skills: standing stones, two of them awake.
  const skillLamps = new Map<SkillId, Parameters<typeof road.glows.set>[1]>();
  (Object.keys(CONTENT.rules.skills) as SkillId[]).forEach((k, i) => {
    const [x, z] = ROAD.skills.at[i] ?? [i, 5];
    const p = road.stand('menhir', at('skills') + x, z, 0, { variant: i });
    const rgb = rgbOf(ROAD.skills.hues[k] ?? '#ffd080');
    skillLamps.set(k, { x: at('skills') + x, h: 0.95, z: z - 0.35, rgb: rgb.map((v) => (v / 255) * 1.5) as [number, number, number], reach: 2.6 });
    const s = spot('skills', cap(k), x, 0, z, 0.72, 1.35, [p], () => m.skills.includes(k), () => {
      // The one woken longest ago goes back to sleep.
      const old = m.skills.length >= MK.picks ? m.skills[0] : undefined;
      m.skills = [...m.skills.filter((q) => q !== old), k];
      remake();
      wear({});
      calls.hands('stone');
      road.sparkle(at('skills') + x, 0.95, z - 0.2, rgb, 34, { x: road.x, h: 1.2 });
      const from = old ? skillLamps.get(old) : undefined;
      if (from) road.motes.burst(16, road.x, 1.2, ROAD.view.near, 0.8, [from.rgb[0] * 170, from.rgb[1] * 170, from.rgb[2] * 170], { lit: true, fall: 0, life: 0.7, to: { x: from.x, h: 0.9 } });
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
      const back = arms.get(old);
      road.ahead({ ...made, worn: shown.worn } as Entity, true);
      wear({ weapon: null });
      if (back) fly(back, old, 0.7, true, 0, () => {
        back.gone = false;
        back.hop.v += 1;
        calls.hands('lay', old);
      });
      p.gone = true;
      calls.hands('take', id);
      fly(p, id, 0.75, false, 0.1, () => {
        wear({ weapon: id });
        road.jolt(-0.3);
        road.flourish();
        calls.hands('lay', id);
        calls.hands('swing');
        road.motes.burst(8, road.x - 0.2, 0.9, ROAD.view.near, 1.4, [255, 210, 130], { lit: true, life: 0.3 });
      });
    });
  });
  const hung = new Map<string, { region: BodyRegionId; id: ItemId; p: Prop }[]>();
  const hangs: Partial<Record<BodyRegionId, number>> = { head: 1.56, torso: 1.12, arms: 0.98, legs: 0.5 };
  const goes: Partial<Record<BodyRegionId, number>> = { head: 1.5, torso: 1, arms: 0.85, legs: 0.3 };
  const suits = Object.entries(MK.armours);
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
      const old = hung.get(m.armour) ?? [];
      m.armour = key;
      remake();
      let on = { ...shown.worn };
      old.forEach((r, n) => {
        const { [r.region]: _, ...rest } = on;
        on = rest;
        fly(r.p, r.id, goes[r.region] ?? 1, true, n * ROAD.toss.gap * 0.6, () => {
          r.p.gone = false;
          r.p.hop.v += 0.8;
        });
      });
      wear({ worn: on });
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
          road.motes.burst(7, road.x, (goes[r.region] ?? 1) + 0.25, ROAD.view.near, 1.2, [220, 190, 130], { lit: true, life: 0.28, wide: 0.3 });
        });
      });
    });
  });
  /** Whatever they have on or in hand is not on the rack. */
  const taken = (): void => {
    for (const [id, p] of arms) p.gone = id === m.weapon;
    for (const [k, rows] of hung) for (const r of rows) r.p.gone = k === m.armour;
  };

  // --- Getting about.
  const go = (i: number): void => {
    if (ended || i < 0 || i >= ROAD.stops.length || i === stop) return;
    road.settle();
    const was = shown.worn;
    stop = i;
    road.goTo(xOf(i));
    dress();
    if (Object.keys(was ?? {}).length !== Object.keys(shown.worn ?? {}).length) {
      calls.hands('cloth');
      road.jolt(0.3);
    }
    // The carved heads wear the colours chosen since.
    if (ROAD.stops[i]?.id === 'looks') for (const p of busts) (p.ink = null), (p.lit = null);
    for (const [k, b] of [...nav.children].entries()) b.classList.toggle('on', k === i);
  };
  ROAD.stops.forEach((s, i) => {
    const b = el('button', `slab${i === 0 ? ' on' : ''}`, nav, s.name);
    b.addEventListener('click', () => go(i));
  });
  let drag: { x: number; was: number } | null = null;
  grab.addEventListener('pointerdown', (ev) => {
    drag = { x: ev.clientX, was: road.turned };
    grab.setPointerCapture(ev.pointerId);
  });
  grab.addEventListener('pointermove', (ev) => {
    if (drag) road.turned = drag.was + Math.round((ev.clientX - drag.x) / 22) / 2;
  });
  grab.addEventListener('pointerup', () => (drag = null));
  menu.addEventListener('wheel', wheel, { passive: false });
  function wheel(ev: WheelEvent): void {
    ev.preventDefault();
    road.turned += ev.deltaY > 0 ? 0.5 : -0.5;
  }
  const keys = (ev: KeyboardEvent): void => {
    if (document.getElementById('ui')?.classList.contains('covered')) return;
    if (ev.key === 'ArrowRight') go(stop + 1);
    else if (ev.key === 'ArrowLeft') go(stop - 1);
  };
  window.addEventListener('keydown', keys);

  const chance = (): void => {
    road.settle();
    m = anyMaking(Math.floor(Math.random() * 2 ** 32));
    remake();
    dress();
    taken();
    road.jolt(0.6);
    road.spin();
    for (const c of Object.values(m.look.colors)) road.motes.burst(8, road.x, 0.4 + Math.random() * 1.3, ROAD.view.near, 2, rgbOf(c), { up: 0.8, fall: 5, life: 0.7, wide: 0.4 });
    calls.hands('dice');
    if (ROAD.stops[stop]?.id === 'looks') for (const p of busts) (p.ink = null), (p.lit = null);
    refresh();
  };
  let out = 0;
  const close = (made_: Making | null): void => {
    ended = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys);
    menu.removeEventListener('wheel', wheel);
    menu.classList.remove('making', 'leaving');
    menu.classList.add('panel');
    menu.replaceChildren();
    done(made_);
  };
  foot.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
    if (ended) return;
    if (b === 'back') close(null);
    else if (b === 'chance') chance();
  });
  seal.addEventListener('click', () => {
    if (ended) return;
    ended = true;
    try {
      localStorage.setItem(KEPT, JSON.stringify(m));
    } catch {
      /* storage may be blocked */
    }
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
    road.frame(dt, wide);
    if (curtain.isConnected && (road.ready || began > 3)) {
      curtain.classList.add('up');
      if (began > 0.6) letter.frame(dt);
    }
    // The belt's buckle and the gauge's peg slide to what is chosen.
    const slide = (v: number, to: number): number => v + (to - v) * (1 - Math.exp(-dt * 18));
    buckle.x = slide(buckle.x, bx + B.shelf.x + (MK.wide.indexOf(m.look.wide) - (MK.wide.length - 1) / 2) * B.belt.step);
    peg.h = slide(peg.h, 1.75 * m.look.tall - 0.04);
    if (cw / wide !== k) layer.style.setProperty('--px', `${(k = cw / wide)}px`);
    const still = !road.walking && !ended;
    for (const s of spots) {
      const here = still && s.stop === stop;
      s.el.classList.toggle('far', Math.abs(s.stop - stop) > 1 && !here);
      s.el.disabled = !here;
      for (const p of s.props) p.wantGlow = here && s.el.matches(':hover, :focus-visible') ? 1 : s.on() && s.stop !== 4 && s.props[0] !== buckle && s.props[0] !== peg ? 0.45 : 0;
      place(s.el, s.x, s.h, s.z, s.wide, s.high);
    }
    // One thing moved by several spots shows the touch of any.
    for (const p of [buckle, peg]) p.wantGlow = spots.some((s) => s.props[0] === p && s.el.matches(':hover')) ? 1 : 0.3;
    for (const s of signs) place(s.el, s.x, s.h, s.z, 0, 0);
    place(grab, road.x, 0, ROAD.view.near, 0.7, 1.8);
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
  dress();
  taken();
  refresh();
  road.goTo(0, -3.2);
  raf = requestAnimationFrame(frame);
}

/** Dye in a bowl: a flat round of colour with a glint. */
function dyeInk(hex: string, ppm: number): Ink {
  const [r, g, b] = rgbOf(hex);
  const w = Math.max(5, Math.round(0.18 * ppm));
  const h = Math.max(3, Math.round(w * 0.45));
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1];
    if (u * u + v * v > 1) continue;
    const s = u < -0.2 && u > -0.6 && v < 0 ? 1.6 : v < -0.4 ? 0.8 : 1.15;
    px[y * w + x] = (0xff000000 | (Math.min(255, b * s + 14) << 16) | (Math.min(255, g * s + 14) << 8) | Math.min(255, r * s + 14)) >>> 0;
  }
  return { w, h, px, sprite: { w, h, px, worldW: 0, worldH: 0 } };
}

function dropInk(hex: string): Ink {
  return dyeInk(hex, 62);
}
