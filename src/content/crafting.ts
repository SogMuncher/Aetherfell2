// Gathering and making, shared by the sim and the craft window: what broken stuff yields to whom, tools, recipe checks, cart drag
import type { Content, Entity, ItemStack, RecipeDef, RecipeTake, Rng, TileInfo, YieldDef } from '../types';
import { bagOf } from '../types';
import { itemDef } from './itemDefs';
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
