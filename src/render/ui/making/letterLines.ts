// What the letter says at each stop: who they are, then all that hangs on the choices made there, in numbers, good and bad
import type { BodyTrait, Entity, ItemId, Making } from '../../../types';
import { CONTENT, bodyOf, bodyTrait, burdenOf, carryLimit, itemDef, stackWeight, wornWeight } from '../../../content';
import { SKILL_WORTH } from '../../../content/making';
import type { StopId } from '../../../content/makingRoad';
import { describe, iconUrl } from '../bagParts';
import type { LetterLine } from './letter';

const MK = CONTENT.making;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const metres = (e: Entity): string => `${bodyOf(CONTENT, 0, e).height.toFixed(2)} m`;
export const kilos = (e: Entity): string => `${Math.round(bodyOf(CONTENT, 0, e).mass)} kg`;
const change = (k: number): string => (Math.round(k * 100) === 100 ? 'even' : `${k > 1 ? '+' : '−'}${Math.abs(Math.round((k - 1) * 100))}%`);

/** Every trait of the body they have, against a middling one: ink of one colour where it helps them, another where it costs them. */
function traits(e: Entity): LetterLine[] {
  const s = e.actor!.sheet;
  const own: Partial<Record<BodyTrait, string>> = { life: `${e.maxHp}`, carry: `${Math.round(carryLimit(CONTENT, s))} kg` };
  return (Object.keys(CONTENT.rules.frame.traits) as BodyTrait[]).map((t) => {
    const def = CONTENT.rules.frame.traits[t];
    const k = bodyTrait(CONTENT, s, t);
    const gain = Math.round((k - 1) * 100) * def.better;
    return { look: 'trait', text: own[t] ? `${def.name} ${own[t]}` : def.name, val: change(def.inverse ? 1 / k : k), ...(gain ? { tone: gain > 0 ? ('good' as const) : ('bad' as const) } : {}) };
  });
}

export function letterLines(stop: StopId, name: string, m: Making, e: Entity): LetterLine[] {
  const s = e.actor!.sheet;
  const o = MK.origins[m.origin ?? ''];
  const build = CONTENT.rules.frame.builds[m.look.shape];
  const dots = (n: number): string => '●'.repeat(Math.max(0, n));
  const stats: LetterLine[] = [['Might', s.stats.might], ['Grace', s.stats.grace], ['Will', s.stats.will]].map(([k, v]) => ({ look: 'stat', text: String(k), val: dots(Number(v)) }));
  const kit = o?.kit ?? [];
  const brought: LetterLine = { look: 'has', text: kit.map((k) => `${k.count > 1 ? `${k.count} ` : ''}${itemDef(CONTENT, k.id)?.name.toLowerCase() ?? k.id}`).join(', '), icons: kit.map((k) => iconUrl(k.id)) };
  const weapon = m.weapon ? itemDef(CONTENT, m.weapon) : undefined;
  const pieces = Object.values(e.worn ?? {}).filter((id): id is ItemId => !!id && !!itemDef(CONTENT, id)?.armour && !MK.wornToo.includes(id));
  const arms: LetterLine[] = [
    { look: 'has', text: weapon?.name ?? 'Nothing in hand', ...(weapon ? { icons: [iconUrl(m.weapon)], tip: [weapon.name, ...describe(weapon)].join('\n') } : {}) },
    { look: 'has', text: pieces.length ? (MK.armours[m.armour]?.name ?? '') : 'Only what they stand in', ...(pieces.length ? { icons: pieces.slice(0, 4).map(iconUrl), tip: pieces.map((id) => `${itemDef(CONTENT, id)!.name}: ${describe(itemDef(CONTENT, id)!)[0] ?? ''}`).join('\n') } : {}) },
  ];
  const head: LetterLine[] = [
    { look: 'greet', text: 'Let the bearer pass,' },
    { look: 'name', text: name },
    { look: 'from', text: `${metres(e)}, ${kilos(e)}, ${build?.name.toLowerCase() ?? ''}` },
  ];
  const known: LetterLine = { look: 'know', text: m.skills.map((k) => `${cap(k)} ${s.skills[k].level}`).join(' · ') };
  if (stop === 'body') return [...head, { look: 'about', text: build?.about ?? '' }, ...traits(e)];
  if (stop === 'home') return [...head, { look: 'title', text: `of ${o?.name ?? ''}` }, { look: 'about', text: o?.about ?? '' }, brought, ...stats, { look: 'stat', text: 'Bears', val: `${Math.round(carryLimit(CONTENT, s))} kg` }];
  if (stop === 'skills') return [
    ...head,
    ...m.skills.flatMap((k): LetterLine[] => [{ look: 'title', text: `${cap(k)} ${s.skills[k].level}` }, { look: 'about', text: SKILL_WORTH[k] }]),
    { look: 'stat', text: 'Life', val: `${e.maxHp}` },
    { look: 'stat', text: 'Stamina', val: `${s.maxStamina}` },
    { look: 'stat', text: 'Aether', val: `${s.maxMana}` },
  ];
  if (stop === 'gear') {
    const w = weapon?.weapon;
    const load = wornWeight(CONTENT, e.worn) + stackWeight(e.actor!.inventory) + (weapon?.weight ?? 0);
    const armour = pieces.reduce((n, id) => n + (itemDef(CONTENT, id)?.armour?.armor ?? 0), 0);
    const slow = Math.min(CONTENT.rules.burden.most, burdenOf(CONTENT, e) * CONTENT.rules.burden.pace);
    const time = (w?.speed ?? 1) * bodyTrait(CONTENT, s, 'swing');
    return [
      ...head,
      arms[0]!,
      ...(w ? [
        { look: 'trait', text: 'Harm', val: `${w.damage} ${w.kind}` },
        { look: 'trait', text: 'Reach', val: `${(w.reach * bodyTrait(CONTENT, s, 'reach')).toFixed(1)} m` },
        { look: 'trait', text: 'Blow speed', val: change(1 / time), ...(Math.round(time * 100) === 100 ? {} : { tone: time < 1 ? ('good' as const) : ('bad' as const) }) },
      ] : []),
      arms[1]!,
      ...(pieces.length ? [{ look: 'trait', text: 'Turns aside', val: `${Math.round(armour * 10) / 10}` }, { look: 'trait', text: 'Pace in it', val: change(1 - slow), ...(slow >= 0.005 ? { tone: 'bad' as const } : {}) }] : []),
      { look: 'stat', text: 'Load', val: `${load.toFixed(0)} of ${Math.round(carryLimit(CONTENT, s))} kg` },
    ];
  }
  return [...head, { look: 'title', text: `of ${o?.name ?? ''}` }, known, brought, ...stats, { look: 'stat', text: 'Life', val: `${e.maxHp}` }];
}
