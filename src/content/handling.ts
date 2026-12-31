// How a weapon handles, worked out: its damage kind's profile, its weight, then its own overrides (data in rules.combat.handling).
import type { ActorData, Content, Entity, Handling, HandlingDef, HandlingTune, ItemId, SwingDir, SwingFeel, ThingDef, WeaponStats } from '../types';
import { SWING_DIRS } from '../types/input';
import { aimAngle, dirAngle, nearestDir, rowAt } from './swingAngle';
import { wieldOf } from './wields';
import { itemDef, itemWeapon, weaponStats } from './itemDefs';
import { thingDef } from './helpers';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const FEEL_KEYS = ['windup', 'swing', 'damage', 'knock', 'stamina'] as const;

/** Writes data over `h`, noting every per-angle number it set in `said`. */
function apply(h: Handling, d: HandlingDef | undefined, said: Set<string>): void {
  if (!d) return;
  for (const dir of SWING_DIRS) {
    const a = d.angles?.[dir];
    if (!a) continue;
    Object.assign(h.angles[dir], a);
    for (const k of Object.keys(a)) said.add(`${dir}.${k}`);
  }
  if (d.charge !== undefined) h.charge = d.charge;
  if (d.chargeDamage !== undefined) h.chargeDamage = d.chargeDamage;
  if (d.stamina !== undefined) h.stamina = d.stamina;
  if (d.hitstop !== undefined) h.hitstop = d.hitstop;
  if (d.hitstun !== undefined) h.hitstun = d.hitstun;
  if (d.thrown !== undefined) h.thrown = d.thrown;
}

/**
 * Everything about how `w` handles, made fresh each call (cheap), so patching `w.handling` takes effect at once.
 * `kg` = the item's weight (natural weapons: none, counted as `mid`).
 */
export function handlingOf(c: Content, w: WeaponStats, kg?: number): Handling {
  const r = c.rules.combat.handling;
  const feel = (): SwingFeel => ({ windup: 1, swing: 1, damage: 1, knock: 1, stamina: 1 });
  const angles = {} as Record<SwingDir, SwingFeel>;
  for (const d of SWING_DIRS) angles[d] = feel();
  const h: Handling = { angles, charge: 1, chargeDamage: c.rules.combat.charge.damage, stamina: 1, hitstop: 1, hitstun: 1, thrown: 1 };
  const said = new Set<string>();
  apply(h, r.kinds[w.kind], said);
  // Weight: heavier = slower to charge and tiring, but lands with more impact; knockback (push) adds impact too.
  const over = clamp((kg ?? r.mid) - r.mid, -r.mid, 8);
  const slow = Math.pow(r.slow, over);
  const heft = Math.pow(r.heft, over) * (0.85 + 0.15 * w.push);
  h.charge *= slow;
  h.stamina *= slow;
  h.hitstop *= heft;
  h.hitstun *= heft;
  apply(h, w.handling, said);
  // A diagonal data leaves out handles as the mix of the two ways beside it (its kind only when they share one).
  const n = SWING_DIRS.length;
  SWING_DIRS.forEach((d, i) => {
    if (i % 2 === 0) return;
    const p = h.angles[SWING_DIRS[(i + n - 1) % n] ?? d];
    const q = h.angles[SWING_DIRS[(i + 1) % n] ?? d];
    const f = h.angles[d];
    for (const k of FEEL_KEYS) if (!said.has(`${d}.${k}`)) f[k] = (p[k] + q[k]) / 2;
    if (!said.has(`${d}.kind`) && p.kind === q.kind && p.kind) f.kind = p.kind;
  });
  for (const d of SWING_DIRS) h.angles[d].damage = Math.min(1, h.angles[d].damage);
  return h;
}

/** How a weapon handles at an analog swing angle (radians, see SwingDir): the two ways beside it, blended. */
export function feelAt(hd: Handling, angle: number): SwingFeel {
  return rowAt(hd.angles, angle);
}

/** Ticks of winding up to a full charge with this handling at this analog angle. */
export function chargeTicks(c: Content, hd: Handling | null, angle: number): number {
  const ch = c.rules.combat.charge;
  return ch.tap + Math.max(1, Math.round((ch.full - ch.tap) * (hd ? hd.charge * feelAt(hd, angle).windup : 1)));
}

/**
 * Ticks a blow at `angle` takes from being let go: until it lands, and until its bearer can act again. `frac` = how wound up (0: a tap, all its
 * windup still ahead), `pace` = the weapon's own (and whatever slows the arm), so a hammer comes round slowly even fully wound and a knife is there at once.
 */
export function blowTicks(c: Content, hd: Handling | null, pace: number, angle: number, frac: number, flow = 1, held = 0): { strikeAt: number; recover: number } {
  const r = c.rules.combat;
  const sh = rowAt(r.swings, angle);
  const feel = hd ? feelAt(hd, angle) : undefined;
  // (Never so quick that the cut itself cannot be seen.)
  const strikeAt = frac > 0 ? Math.max(2, Math.round(r.charge.snap * pace * (feel?.swing ?? 1))) : Math.max(1, Math.round(sh.windup * pace * (feel?.windup ?? 1) * flow) - held);
  return { strikeAt, recover: strikeAt + Math.round(sh.recover * pace * (feel?.swing ?? 1) * (1 + frac * 0.35)) };
}

/** A full blow of the kind `held` is made for, `t` ticks in, for showing it off: wound up, let go and brought home at its own pace (`body`: its bearer's own share in that). Null once done. */
export function showBlow(c: Content, def: ThingDef, held: ItemId | null, t: number, body = 1): Pick<ActorData, 'charge' | 'swing'> | null {
  const w = weaponStats(c, def, held);
  const hd = actorHandling(c, def, held);
  const angle = aimAngle(dirAngle(wieldOf(c, held).best), w?.swings);
  const dir = nearestDir(angle);
  const wound = chargeTicks(c, hd, angle);
  if (t < wound) return { charge: { dir, angle, t, hold: wound, full: false }, swing: null };
  const shot = w?.shoots;
  const { strikeAt, recover } = shot ? { strikeAt: 0, recover: Math.max(1, Math.round(shot.nock * (w.speed ?? 1))) + 10 } : blowTicks(c, hd, (w?.speed ?? 1) * body, angle, 1);
  return t < wound + recover ? { charge: null, swing: { dir, angle, t: t - wound, strikeAt, recover, struck: t - wound >= strikeAt, power: 1 } } : null;
}

/** How whatever an actor swings handles (its held item, else its natural weapon). */
export function actorHandling(c: Content, def: ThingDef, held: ItemId | null): Handling | null {
  const w = weaponStats(c, def, held);
  if (!w) return null;
  const fromItem = held !== null && itemWeapon(c, held) === w;
  return handlingOf(c, w, fromItem && held !== null ? itemDef(c, held)?.weight : undefined);
}

/** How much harder (or softer) an item hits when thrown. */
export function thrownDamage(c: Content, id: ItemId): number {
  const w = itemDef(c, id)?.weapon;
  return w ? handlingOf(c, w, itemDef(c, id)?.weight).thrown : c.rules.combat.handling.thrown;
}

/** The handling number `t` of whatever `e` holds (its natural weapon if empty-handed), as it is now. */
export function tunedValue(c: Content, e: Entity, t: HandlingTune): number | undefined {
  const def = thingDef(c, e.def);
  const h = e.actor ? actorHandling(c, def, e.actor.weapon) : null;
  if (!h) return undefined;
  return t.angle ? h.angles[t.angle][t.key] : h[t.key];
}

/**
 * Sets handling number `t` of what `e` holds to `v`, live: it is written into the weapon's own overrides,
 * so every item of that kind handles so until the game is reloaded. Returns the weapon's name, or null.
 */
export function tuneHeld(c: Content, e: Entity, t: HandlingTune, v: number): string | null {
  const def = thingDef(c, e.def);
  const w = e.actor ? weaponStats(c, def, e.actor.weapon) : null;
  if (!w) return null;
  const h = (w.handling ??= {});
  if (t.angle) ((h.angles ??= {})[t.angle] ??= {})[t.key] = v;
  else h[t.key] = v;
  return w.name;
}
