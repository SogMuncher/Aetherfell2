// The choices of a new traveller as they are first given: by chance, or as the last one was made (but always with empty hands)
import type { Making, SkillId } from '../../../types';
import { CONTENT } from '../../../content';

const MK = CONTENT.making;
const KEPT = 'no-grave-but-the-road.traveller';

/** The styles of a group as the look keeps them, first none ('') where the body need not have one. */
export const stylesOf = (group: string): string[] => [...(group in (CONTENT.art.player?.features ?? {}) ? [''] : []), ...(MK.styles[group] ?? []).map((w) => `${group}.${w}`)];

/** A traveller by chance; by name (`h`) the same each time, so friends start apart. What they carry they still choose themselves unless `armed`. */
export function anyMaking(h: number, armed = false): Making {
  let s = h >>> 0;
  const roll = (): number => (s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0);
  const any = <T>(list: readonly T[]): T => list[roll() % list.length]!;
  // Nearer the middling than the ends: two throws make one.
  const size = ([a, b]: readonly [number, number]): number => Math.round((a + ((b - a) * ((roll() % 1000) + (roll() % 1000))) / 2000) * 100) / 100;
  const skills = Object.keys(CONTENT.rules.skills) as SkillId[];
  const taken: SkillId[] = [];
  while (taken.length < MK.picks) {
    const k = any(skills);
    if (!taken.includes(k)) taken.push(k);
  }
  return {
    origin: any(Object.keys(MK.origins)),
    skills: taken,
    weapon: armed ? any(MK.weapons) : '',
    armour: armed ? any(Object.keys(MK.armours)) : '',
    look: {
      shape: roll() % CONTENT.rules.frame.builds.length,
      tall: size(MK.tall),
      wide: size(MK.wide),
      colors: Object.fromEntries(Object.entries(MK.colors).map(([k, list]) => [k, any(list)])),
      features: [...(any([0, 1]) ? ['cape'] : []), ...Object.keys(MK.styles).map((g) => any(stylesOf(g))).filter((f) => f)],
    },
  };
}

/** The traveller made last time, if every choice of theirs is still to be had. */
export function keptMaking(): Making | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Making | null;
    const within = ([a, b]: readonly [number, number], v: number): boolean => v >= a && v <= b;
    const ok = m && m.origin && m.origin in MK.origins && m.skills.length === MK.picks && m.skills.every((s) => s in CONTENT.rules.skills) && m.look.shape < CONTENT.rules.frame.builds.length
      && within(MK.tall, m.look.tall) && within(MK.wide, m.look.wide) && Array.isArray(m.look.features) && Object.entries(MK.colors).every(([k, list]) => list.includes(m.look.colors[k] ?? ''));
    return ok ? { ...m, weapon: '', armour: '' } : null;
  } catch {
    return null;
  }
}

export function keep(m: Making): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify(m));
  } catch {
    /* storage may be blocked */
  }
}
