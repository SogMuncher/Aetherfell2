// Gathering and making, shared by the sim and the craft window: what broken stuff yields to whom, tools, recipe checks, cart drag
import type { Content, Entity, GearMaterialDef, ItemId, ItemStack, RecipeDef, RecipeTake, Rng, TileInfo, YieldDef } from '../types';
import { bagOf } from '../types';
import { itemDef, mended, withWear } from './itemDefs';
import { gearId, parseGear } from './gearItems';
import { rollLoot, stackWeight, thingDef } from './helpers';

/** The tool kind of what is in the hands, if it is one. */
export function heldTool(c: Content, e: Entity | undefined): string | undefined {
  const id = e?.actor?.weapon;
  return id ? itemDef(c, id)?.tool : undefined;
}

/** A tool of this kind in the hands or the bag. */
export function hasTool(c: Content, e: Entity, kind: string): boolean {
  return heldTool(c, e) === kind || bagOf(e).some((s) => itemDef(c, s.id)?.tool === kind);
}

/** What a tile or 3D cell yields when it breaks: its own yield, else its material's. */
export function spotYield(c: Content, inf: TileInfo): YieldDef | undefined {
  return inf.yield ?? c.materials[inf.material]?.yield;
}

/** How much harder a blow lands on stuff because the hands hold the tool that gathers it. */
export function gatherStrike(c: Content, y: YieldDef | undefined, by: Entity | undefined): number {
  return y && heldTool(c, by) === y.tool ? c.rules.gather.toolStrike : 1;
}

/** Rolls what broken stuff drops for whoever broke it: all of it with the right tool (and skill adds), a share without. */
export function gather(c: Content, y: YieldDef, by: Entity | undefined, rng: Rng): ItemStack[] {
  const right = heldTool(c, by) === y.tool;
  const keep = right ? 1 : (y.without ?? c.rules.gather.without);
  const level = by?.actor?.sheet.skills[y.skill].level ?? 1;
  const out: ItemStack[] = [];
  for (const s of rollLoot(c, y.loot, rng)) {
    const share = s.count * keep;
    let n = Math.floor(share) + (rng.chance(share - Math.floor(share)) ? 1 : 0);
    if (right && rng.chance((level - 1) * c.rules.gather.perLevel)) n++;
    if (n > 0) out.push({ id: s.id, count: n });
  }
  if (by?.actor && out.length) by.actor.sheet.skills[y.skill].xp += c.rules.gather.xp;
  return out;
}

/** Whether a bag stack counts for a recipe input (the item itself, or anything carrying the tag). */
export function fits(c: Content, take: RecipeTake, id: string): boolean {
  return take.item !== undefined ? take.item === id : !!take.tag && !!itemDef(c, id)?.tags?.includes(take.tag);
}

export function haveFor(c: Content, e: Entity, take: RecipeTake): number {
  return bagOf(e).reduce((n, s) => n + (fits(c, take, s.id) ? s.count : 0), 0);
}

/** Why this person cannot start the recipe now (heat is the sim's to judge), or null. */
export function craftProblem(c: Content, e: Entity, id: string): string | null {
  const r = c.recipes[id];
  const sh = e.actor?.sheet;
  if (!r || !sh) return 'You do not know how.';
  if (!sh.known?.includes(id)) return `You do not know how to make ${r.name.toLowerCase()} yet.`;
  if (sh.skills[r.skill].level < (r.level ?? 1)) return `Your ${r.skill} is not good enough for ${r.name.toLowerCase()}.`;
  if (r.tool && !hasTool(c, e, r.tool)) return `You need a tool to ${r.tool} with.`;
  if (r.mend) return mendProblem(c, e);
  if (r.enchant) {
    const plan = enchantPlan(c, e);
    if (typeof plan === 'string') return plan;
  }
  const short = r.takes.find((t) => haveFor(c, e, t) < t.count);
  return short ? `You need ${short.count} ${takeName(c, short)}.` : null;
}

/** "log", "any hide". */
export function takeName(c: Content, t: RecipeTake): string {
  return t.item !== undefined ? (itemDef(c, t.item)?.name.toLowerCase() ?? t.item) : `any ${t.tag ?? ''}`;
}

/** Ticks a recipe takes this person: quicker with skill above what it needs, at most twice as fast. */
export function workTicks(c: Content, r: RecipeDef, e: Entity, dt: number): number {
  const over = (e.actor?.sheet.skills[r.skill].level ?? 1) - (r.level ?? 1);
  return Math.round((r.seconds / dt) * (1 - Math.min(0.5, over * c.rules.crafting.faster)));
}

/** Puller's speed share with this cart behind: heavier loads and softer ground drag more. */
export function towSpeed(c: Content, cart: Entity, ground: string): number {
  const d = thingDef(c, cart.def);
  if (!d.hitch) return 1;
  const kg = d.body.mass + stackWeight(cart.stored ?? []);
  return 1 / (1 + kg * d.hitch.drag * (c.materials[ground]?.roll ?? 1));
}

/** What the piece in these hands is worked from, if it can be worked at all. */
export function workedOf(c: Content, id: ItemId | null | undefined): GearMaterialDef['worked'] {
  const g = id ? parseGear(c.gear, mended(id)) : null;
  return g ? c.gear.materials[g.material]?.worked : undefined;
}

/** The workplace a recipe needs: its own, or for mending, the one the held piece is worked at. */
export function recipeAt(c: Content, r: RecipeDef, e: Entity): string | undefined {
  return r.mend ? workedOf(c, e.actor?.weapon)?.at : r.at;
}

function mendProblem(c: Content, e: Entity): string | null {
  const id = e.actor?.weapon;
  const w = workedOf(c, id);
  const d = id ? itemDef(c, id) : undefined;
  if (!w || !d) return 'Hold the piece you want to mend.';
  if ((d.wear ?? 0) >= (d.durability ?? 0)) return 'It needs no mending.';
  return bagOf(e).some((s) => s.id === w.item) ? null : `You need ${itemDef(c, w.item)?.name.toLowerCase() ?? w.item} to mend it.`;
}

/** What a recipe gives this maker: graded gear comes out crude, plain, fine or masterwork by skill, each piece shaped its own way. */
export function madeItem(c: Content, r: RecipeDef, e: Entity, rng: Rng): ItemId | undefined {
  const base = r.makes.item;
  const g = base && r.grade ? parseGear(c.gear, base) : null;
  if (!base || !g) return base;
  const over = (e.actor?.sheet.skills[r.skill].level ?? 1) - (r.level ?? 1);
  const q = c.rules.crafting.grade;
  const quality = over >= q.master && rng.chance(0.5) ? 'masterwork' : over >= q.fine ? 'fine' : over <= 0 && rng.chance(q.crude) ? 'crude' : 'common';
  return gearId({ ...g, quality, make: 1 + rng.int(999999) });
}

export interface EnchantPlan {
  /** The held piece as it will be. */
  id: ItemId;
  rune: ItemId;
  shards: number;
  strength: number;
  enchant: string;
}

/** Binding a rune into the held piece: the first rune stone in the bag that fits it, and every shard it can take; or why not. */
export function enchantPlan(c: Content, e: Entity): EnchantPlan | string {
  const held = e.actor?.weapon;
  const g = held ? parseGear(c.gear, mended(held)) : null;
  if (!held || !g) return 'Hold the piece you want to enchant.';
  const slot = c.gear.forms[g.form]?.slot;
  const bag = bagOf(e);
  const fitting = (en: string): boolean => !g.enchant || g.enchant === en;
  const pick = bag.map((s) => s.id).find((id) => {
    const en = Object.entries(c.gear.enchants).find(([, d]) => d.rune !== undefined && `rune:${d.rune}` === id);
    return en && fitting(en[0]) && (!en[1].slots || (slot !== undefined && en[1].slots.includes(slot)));
  });
  const entry = pick ? Object.entries(c.gear.enchants).find(([, d]) => `rune:${d.rune ?? ''}` === pick) : undefined;
  if (!pick || !entry) return g.enchant ? `It is bound to ${c.gear.enchants[g.enchant]?.name.replace(/^of /, '') ?? 'another rune'}: only that rune takes.` : 'You need a rune stone that can be bound into it.';
  const now = g.enchant ? (g.strength ?? 1) : 0;
  const room = c.gear.rules.strongest - now;
  if (room <= 0) return 'It can hold no more.';
  const shards = Math.min(room, bagOf(e).reduce((n, s) => n + (itemDef(c, s.id)?.tags?.includes('shard') ? s.count : 0), 0));
  if (shards < 1) return 'You need a shard to bind it with.';
  const strength = now + shards;
  const fresh = gearId({ ...g, enchant: entry[0], strength });
  const wear = itemDef(c, held)?.wear;
  const id = held === mended(held) || wear === undefined ? fresh : withWear(c, fresh, wear);
  return { id, rune: pick, shards, strength, enchant: entry[0] };
}

/** Chance the binding misfires: more for stronger bindings, less with skill above what it needs. */
export function misfireChance(c: Content, r: RecipeDef, e: Entity, strength: number): number {
  const m = c.rules.crafting.misfire;
  const over = (e.actor?.sheet.skills[r.skill].level ?? 1) - (r.level ?? 1);
  return Math.max(0, Math.min(1, m.base + m.perStrength * (strength - 1) - m.perLevel * over));
}
