// What the side of the paperdoll says, line by line: health, protection, what is in the hands, stats, skills, afflictions, scars
import type { DamageKind, Entity } from '../../types';
import { bagOf, DAMAGE_KINDS } from '../../types';
import { CONTENT, carryLimit, gearCondition, gearEffect, itemDef, skillXp, stackWeight, thingDef, weaponStats, wornWeight } from '../../content';

export interface DollLine {
  /** Stays the same while what it says changes, so only what is new about it is written anew. */
  key: string;
  col: 0 | 1;
  kind: 'title' | 'head' | 'text' | 'bar' | 'skill';
  text: string;
  tone?: 'dim' | 'warn' | 'hp' | 'st' | 'mp';
  /** How full a bar is, 0..1. */
  share?: number;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const part = (v: number, max: number): number => Math.max(0, Math.min(1, v / Math.max(1, max)));

/** The same for a traveller and for anyone who follows one: they all have a sheet. */
export function dollLines(e: Entity): DollLine[] {
  const sheet = e.actor?.sheet;
  if (!sheet) return [];
  const out: DollLine[] = [];
  const add = (col: 0 | 1, kind: DollLine['kind'], key: string, text: string, more: Partial<DollLine> = {}): number => out.push({ key, col, kind, text, ...more });
  const bar = (key: 'hp' | 'st' | 'mp', name: string, v: number, max: number): number => add(0, 'bar', key, `${name} ${Math.ceil(v)} / ${Math.round(max)}`, { tone: key, share: part(v, max) });
  const def = thingDef(CONTENT, e.def);
  const worn = e.worn ?? {};
  add(0, 'title', 'name', e.player?.name ?? e.npc?.name ?? cap(def.name));
  bar('hp', 'Health', e.hp, e.maxHp);
  bar('st', 'Stamina', sheet.stamina, sheet.maxStamina);
  bar('mp', 'Aether', sheet.mana, sheet.maxMana);
  // Protection: what each body part turns off a blow, and the kinds of harm that worn pieces change.
  add(0, 'head', 'protection', 'Protection');
  const base = def.health?.armor ?? 0;
  const harm: Partial<Record<DamageKind, number>> = {};
  for (const [region, rd] of Object.entries(CONTENT.gear.regions)) {
    if (!def.wears?.includes(region)) continue;
    const id = worn[region];
    const item = id ? itemDef(CONTENT, id) : undefined;
    const a = item?.armour;
    const val = base + (item && a ? a.armor * gearEffect(CONTENT.gear, item) : 0);
    add(0, 'text', `part.${region}`, `${rd.name} ${val.toFixed(1)}`, a ? {} : { tone: 'dim' });
    if (item && a) add(0, 'text', `worn.${region}`, `   ${item.name}, ${gearCondition(item)}`, { tone: 'dim' });
    if (a) for (const k of DAMAGE_KINDS) if (a.resist[k] !== undefined) harm[k] = (harm[k] ?? 1) * (a.resist[k] ?? 1);
  }
  const kinds = Object.entries(harm).filter(([, v]) => Math.abs((v ?? 1) - 1) > 0.01).map(([k, v]) => `${k} ${(v ?? 1) < 1 ? '−' : '+'}${Math.round(Math.abs(1 - (v ?? 1)) * 100)}%`);
  if (kinds.length) add(0, 'text', 'harm', `Harm taken: ${kinds.join(', ')}`, { tone: 'dim' });
  const wpn = e.actor ? weaponStats(CONTENT, def, e.actor.weapon) : null;
  const held = e.actor?.weapon ? itemDef(CONTENT, e.actor.weapon) : undefined;
  add(1, 'head', 'hands', 'In hands');
  add(1, 'text', 'hand', wpn ? `${cap(wpn.name)}, ${wpn.damage} ${wpn.kind}` : 'Bare fists');
  if (wpn && held) add(1, 'text', 'edge', `   ${held.wear}/${held.durability} blows left`, { tone: 'dim' });
  add(1, 'head', 'stats', 'Stats');
  add(1, 'text', 'stat', `Might ${sheet.stats.might} · Grace ${sheet.stats.grace} · Will ${sheet.stats.will}`);
  const load = stackWeight(bagOf(e)) + wornWeight(CONTENT, e.worn);
  const limit = carryLimit(CONTENT, sheet);
  add(1, 'text', 'load', `Load ${load.toFixed(1)} / ${limit} kg`, { tone: load > limit ? 'warn' : 'dim' });
  add(1, 'head', 'skills', 'Skills');
  for (const [k, s] of Object.entries(sheet.skills)) add(1, 'skill', `skill.${k}`, `${cap(k)} ${s.level}`, { share: part(s.xp, skillXp(s.level)) });
  const ills = Object.entries(e.status).filter(([, t]) => t > 0);
  if (ills.length) add(1, 'head', 'ills', 'Afflictions');
  for (const [id, t] of ills) add(1, 'text', `ill.${id}`, `${CONTENT.statuses[id]?.name ?? id}${CONTENT.statuses[id]?.lasting ? '' : ` ${Math.ceil(t / 20)}s`}`);
  const scars = e.player?.scars ?? [];
  if (scars.length) add(1, 'head', 'scars', 'Scars');
  scars.forEach((s, i) => add(1, 'text', `scar.${i}`, `${CONTENT.gear.regions[s.part]?.name ?? s.part}: ${s.by ? `${s.by}, ` : ''}day ${s.day}`, { tone: 'dim' }));
  return out;
}
