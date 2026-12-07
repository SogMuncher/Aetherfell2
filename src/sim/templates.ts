// Builds entities from their definitions: the shared body parts, a character sheet for every actor, and what a new body comes with
import type { Content, Entity, PersonMind, Rng, Sheet, SkillId, SpawnInit, ThingId } from '../types';
import { addItem } from '../types';
import { itemDef, rollLoot, rollOutfit, thingDef } from '../content';

/** Builds an entity from its definition. Only instance data lives on the entity. */
export function makeEntity(content: Content, id: number, def: ThingId, x: number, y: number, init: SpawnInit = {}): Entity {
  const d = thingDef(content, def);
  const hp = d.health?.hp ?? 1;
  const base: Entity = {
    id,
    def,
    pos: { x, y },
    prev: { x, y },
    vel: { x: 0, y: 0 },
    z: 0,
    prevZ: 0,
    vz: 0,
    angle: 0,
    hp,
    maxHp: hp,
    faction: d.faction ?? content.rules.factions.default,
    status: {},
    invuln: 0,
    dead: false,
    heldBy: null,
    thrownBy: null,
    age: 0,
    cooldown: 0,
  };
  if (d.actor) {
    base.actor = { weapon: null, inventory: [], swing: null, guard: null, guardSince: 0, lastAttacker: null, onGround: true, wantSwing: null, wantGuard: false, holding: null, sheet: newSheet(content, d.mind) };
  }
  if (d.brain) base.ai = { mode: 'wander', target: null, goal: null, think: 0, home: { x, y } };
  if (d.container) base.container = { opened: false, locked: !!d.container.lock };
  if (d.station) base.control = { v: 0, by: null };
  if (d.store) base.stored = [];
  return { ...base, ...init, id, def, pos: { x, y }, prev: { x, y } };
}

/**
 * Whatever a newly made body comes with: worn and held gear from its outfit (unless it was handed
 * its own), a bag filled from its `carries` loot table, and a person's own likes.
 */
export function dress(content: Content, e: Entity, rng: Rng): void {
  const d = content.things[e.def];
  if (d?.outfit && !e.worn && !e.actor?.weapon) {
    const got = rollOutfit(content.gear, rng, d.outfit, d.wears ?? []);
    if (got.worn) e.worn = got.worn;
    if (got.held && e.actor) e.actor.weapon = got.held;
  }
  if (d?.carries && e.actor && e.actor.inventory.length === 0) for (const s of rollLoot(content, d.carries, rng, e.deep)) addItem(e.actor.inventory, s.id, s.count);
  // A person's likes stray a little from their kind's, so no two act quite alike.
  if (d?.mind && e.ai && !e.ai.likes) {
    const spread = content.rules.people.spread;
    e.ai.likes = Object.fromEntries(Object.entries(d.mind.likes).map(([k, v]) => [k, (v ?? 0) * (1 + rng.range(-spread, spread))]));
  }
  // People start part way into each need, so a town does not all go hungry at once (from their id: the shared dice are left alone).
  if (d?.mind && e.actor && !e.actor.sheet.needs) e.actor.sheet.needs = Object.fromEntries(Object.keys(content.needs).map((k, i) => [k, (((Math.imul(e.id + 1, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0) % 1000) / 2000]));
}

/** A fresh character sheet (content.rules.sheet), with the runes and spells a person's mind starts out knowing. */
export function newSheet(content: Content, mind?: PersonMind): Sheet {
  const r = content.rules.sheet;
  const skills = Object.fromEntries(Object.keys(content.rules.skills).map((k) => [k, { level: 1, xp: 0 }])) as Record<SkillId, { level: number; xp: number }>;
  const sheet: Sheet = { stamina: r.stamina, maxStamina: r.stamina, mana: r.mana, maxMana: r.mana, runes: [...(mind?.runes ?? [])], prepared: [], stats: { ...r.stats }, skills };
  if (mind?.spells) sheet.spells = mind.spells.map((s) => ({ ...s, runes: [...s.runes] }));
  return sheet;
}

/** A new traveller's kit from content.rules.start: the bag, what is in the hands and what is worn. */
export function startKit(content: Content, e: Entity): void {
  const st = content.rules.start;
  if (e.actor) {
    e.actor.sheet.runes = [...content.startingRunes];
    e.actor.sheet.prepared = st.prepared.filter((r) => content.startingRunes.includes(r));
    e.actor.inventory = st.inventory.map((s) => ({ ...s }));
    if (st.wield) e.actor.weapon = st.wield;
  }
  for (const id of st.worn) {
    const region = itemDef(content, id)?.armour?.region;
    if (region) (e.worn ??= {})[region] = id;
  }
}
