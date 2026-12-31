// A person's size, weight and build laid over their drawn figure: trunk and limbs thicken each by its own share, the head hardly, arms clear the belly
import type { BodyForm, Vec3 } from '../../types';
import type { Joint, Solid } from './artGrow';
import { curveAt, curveOf } from './bodyCurve';

/** Heights (m) on the plain figure where each part of the trunk is measured; between them it runs smoothly. */
const TRUNK = [[0.86, 'hips'], [1.0, 'belly'], [1.2, 'chest'], [1.4, 'shoulders']] as const;
/** How much of the weight each part takes on (1 = all of it). */
const TAKES = { hips: 1, belly: 1.25, chest: 0.95, shoulders: 0.7, arms: 0.75, legs: 0.85, head: 0.2 } as const;
/** Half widths (m) of the plain figure: how far out arms and legs are borne, and what the hands hang beside. */
const HALF = { shoulders: 0.2, hips: 0.2, belly: 0.14, leg: 0.084 } as const;
const NECK = 1.52;
/** A tall one's head grows by this share of their height. */
const HEAD = 0.6;

type Region = 'trunk' | 'arm' | 'leg' | 'head';

function regionOf(joints: readonly Joint[], j: number): Region {
  for (let n = 0; j >= 0 && n < 12; n++) {
    const id = joints[j]?.part.id ?? '';
    if (id === 'head') return 'head';
    if (/^(arm|fore)/.test(id)) return 'arm';
    if (/^(leg|shin)/.test(id)) return 'leg';
    j = joints[j]?.parent ?? -1;
  }
  return 'trunk';
}

/** `size` is [forward, up, side] over the plain figure; every solid and joint is moved and thickened in place. */
export function reshape(solids: readonly Solid[], joints: readonly Joint[], form: BodyForm, size: Vec3): void {
  const [wide, tall] = [size[0], size[1]];
  const by = (p: keyof BodyForm): number => (form[p] ?? 1) * (1 + (wide - 1) * TAKES[p]);
  const trunk = (u: number): number => {
    let i = 1;
    while (i < TRUNK.length - 1 && u > TRUNK[i]![0]) i++;
    const [a, b] = [TRUNK[i - 1]!, TRUNK[i]!];
    const t = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])));
    return by(a[1]) + (by(b[1]) - by(a[1])) * t * t * (3 - 2 * t);
  };
  // Out at the shoulder with the shoulders; the hand hangs beside whatever is widest below.
  const out = HALF.shoulders * (by('shoulders') - 1);
  const low = Math.max(out, HALF.hips * (by('hips') - 1) * 0.9, HALF.belly * (by('belly') - 1));
  const armOut = (u: number): number => low + (out - low) * Math.max(0, Math.min(1, (u - 1) / 0.36));
  const head = { up: 1 + (tall - 1) * HEAD, wide: 1 + (tall - 1) * HEAD + (wide - 1) * TAKES.head };
  const move = (c: readonly number[], r: Region): [number, number, number] => {
    const [f, u, s] = [c[0]!, c[1]!, c[2]!];
    if (r === 'head') return [f * head.wide, NECK * tall + (u - NECK) * head.up, s * head.wide];
    if (r === 'arm') return [f, u * tall, s + Math.sign(s) * armOut(u)];
    if (r === 'leg') return [f, u * tall, s + Math.sign(s) * HALF.leg * (by('hips') - 1) * 0.9];
    return [f * trunk(u), u * tall, s * trunk(u)];
  };
  for (const s of solids) {
    const r = regionOf(joints, s.joint);
    const [u, half] = [s.c[1], s.size[1]];
    s.c = move(s.c, r);
    // What they hold is as big as it is.
    if (s.card) continue;
    const k = r === 'head' ? head.wide : r === 'arm' ? by('arms') : r === 'leg' ? by('legs') : trunk(u);
    const up = r === 'head' ? head.up : tall;
    const along = (ax: number): number => Math.hypot((s.a[ax] ?? 0) * k, (s.a[3 + ax] ?? 0) * up, (s.a[6 + ax] ?? 0) * k);
    s.size = [s.size[0] * along(0), s.size[1] * along(1), s.size[2] * along(2)];
    if (r === 'trunk' && s.curve && (s.a[4] ?? 0) > 0.8) s.curve = curveOf([curveAt(s.curve.k, -1) * (trunk(u - half) / k), curveAt(s.curve.k, 0), curveAt(s.curve.k, 1) * (trunk(u + half) / k)]);
  }
  for (const j of joints) j.pivot = move(j.pivot, regionOf(joints, joints.indexOf(j)));
}
