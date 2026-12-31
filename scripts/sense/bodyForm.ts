// Judges how a body stands and wears things in its pictures: feet that slide on the ground, body showing through a cape or a tunic's hem, hats that float. Pass marks in FORM_MARKS
import { CONTENT } from '../../src/content';
import { type Assembled, MOVE_FRAMES, assemble, poseFrames, poseSolids } from '../../src/render/entities/assembler';
import type { BodyForm } from '../../src/types/player';
import type { Solid } from '../../src/render/entities/artGrow';
import { intersect } from '../../src/render/entities/bodyHit';
import { dressed } from '../../src/render/entities/gearArt';
import { legsOf as legJoints } from '../../src/render/entities/footing';
import { extent, solidBox } from '../../src/render/entities/posing';

export const FORM_MARKS = {
  /** Metres one foot may slide in all through a blow, and through one stride, while it bears on the ground. */
  slide: 0.03, stride: 0.05,
  /** Pixels of the body showing through a cape (a sleeve brushing it, one picture long), or legs through a tunic's hem (a swung thigh at its lower edge), in the worst picture. */
  cape: 3, hem: 4,
  /** Lowest the hips come in a blow, as a share of their height standing. */
  hips: 0.45,
  /** Share of the head's height a hat comes down over it. */
  hat: 0.25,
} as const;
/** A foot this near the ground (m) bears on it. */
const BEARS = 0.008;
/** Its lowest foot higher than this (m), a body is off the ground. */
const FLIES = 0.008;
const LEGS = ['leg', 'foreleg', 'hindleg'];

/** Each leg's solids (by index), found by the joint they hang from. */
function legsOf(asm: Assembled): number[][] {
  const root = (j: number): number => {
    for (let i = j; i >= 0; i = asm.joints[i]!.parent) if (LEGS.includes(asm.joints[i]!.part.act ?? '')) return i;
    return -1;
  };
  const by = new Map<number, number[]>();
  asm.solids.forEach((s, i) => {
    const r = root(s.joint);
    if (r >= 0) by.set(r, [...(by.get(r) ?? []), i]);
  });
  // What it stands on is its foot, where it has one of its own.
  return [...by.values()].map((leg) => {
    const foot = leg.filter((i) => asm.joints[asm.solids[i]!.joint]!.part.act === 'foot');
    return foot.length ? foot : leg;
  });
}
/** The foot of a leg in a picture: how low it comes, and which point of which part touches there (in the part's own axes). */
function footAt(set: readonly Solid[], leg: readonly number[]): { part: number; own: number[]; low: number } {
  let best = { part: -1, own: [0, 0, 0], low: Infinity };
  for (const i of leg) {
    const s = set[i]!;
    const [o, h] = extent(s, 1);
    if (s.c[1] + o - h >= best.low) continue;
    const up = [s.a[3]!, s.a[4]!, s.a[5]!];
    best = { part: i, low: s.c[1] + o - h, own: up.map((u, k) => (s.shape === 'ball' ? (-u * s.size[k]! ** 2) / h : k === 1 ? -Math.sign(u) * s.size[1] : 0)) };
  }
  return best;
}
/** Where on the ground that point is in another picture. */
const spotIn = (set: readonly Solid[], f: { part: number; own: number[] }): [number, number] => {
  const s = set[f.part]!;
  return [0, 2].map((r) => s.c[r]! + [0, 1, 2].reduce((n, k) => n + s.a[r * 3 + k]! * f.own[k]!, 0)) as [number, number];
};
/** Metres the worst foot slides over `frames` of `pose` while the body goes `on` metres a picture; `loop`: the last picture leads to the first. */
export function footSlide(asm: Assembled, pose: string, frames: readonly number[], on = 0, loop = false): number {
  const sets = frames.map((f) => poseSolids(asm, pose, f));
  // Walking, whichever foot is lowest carries it, however the body rides over it; none near the ground, it is between bounds.
  const ground = sets.map((s) => (loop ? Math.min(...legsOf(asm).map((l) => footAt(s, l).low)) : 0));
  let worst = 0;
  for (const leg of legsOf(asm)) {
    const at = sets.map((s) => footAt(s, leg));
    let sum = 0;
    for (let i = loop ? 0 : 1; i < at.length; i++) {
      const j = (i - 1 + at.length) % at.length;
      const [a, b] = [at[j]!, at[i]!];
      if (Math.max(ground[i]!, ground[j]!) > FLIES) continue;
      if (a.low < ground[j]! + BEARS && b.low < ground[i]! + BEARS) {
        const [from, to] = [spotIn(sets[j]!, a), spotIn(sets[i]!, a)];
        sum += Math.hypot(to[0] - from[0] + on, to[1] - from[1]);
      }
    }
    worst = Math.max(worst, sum);
  }
  return worst;
}
const range = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + i);
/** A blow from `stand` and home to it, feet on the ground. */
export const blowSlide = (asm: Assembled, move: string, stand?: string): number => {
  const pose = stand ? `${stand}*${move}` : move;
  return footSlide(asm, pose, range(MOVE_FRAMES));
};
/** One stride of its walk. */
export function strideSlide(asm: Assembled): number {
  const n = poseFrames(asm.def, 'walk');
  return footSlide(asm, 'walk', range(n), (asm.def.gait?.stride ?? 0) / n, true);
}

/** One solid met by a ray: where it goes in and where it comes out (metres along it), or null. */
function through(s: Solid, o: readonly number[], d: readonly number[]): [number, number] | null {
  const own = (v: readonly number[]): [number, number, number] => [0, 1, 2].map((k) => (s.a[k]! * v[0]! + s.a[3 + k]! * v[1]! + s.a[6 + k]! * v[2]!) / s.size[k]!) as [number, number, number];
  const [q, way] = [own([o[0]! - s.c[0], o[1]! - s.c[1], o[2]! - s.c[2]]), own(d)];
  const far = 6;
  const a = intersect(s.shape, q, way, [0, 0, 0], s.curve);
  if (a < 0) return null;
  const b = intersect(s.shape, [q[0] + way[0] * far, q[1] + way[1] * far, q[2] + way[2] * far], [-way[0], -way[1], -way[2]], [0, 0, 0], s.curve);
  return [a, b < 0 ? a : far - b];
}
/** Deeper than this (m) in a part, the cloth over it is run through by it: it shows. */
const RUN = 0.012;
/** Spots (a pixel wide) where a part of the body is seen to come through colour slot `slot`'s cloth, in the worst picture over every frame of `poses` seen from `dirs`. `of`: only these roles' limbs. */
export function showsThrough(asm: Assembled, slot: string, poses: readonly string[], dirs: readonly number[], airs: readonly number[] = [0], of?: readonly string[]): { most: number; at: string } {
  const region = Object.keys(asm.def.colors).indexOf(slot) + 1;
  const limb = (j: number): boolean => {
    for (let i = j; i >= 0; i = asm.joints[i]!.parent) if (of?.includes(asm.joints[i]!.part.act ?? '')) return true;
    return !of;
  };
  let out = { most: 0, at: '' };
  for (const pose of poses) for (let f = 0; f < poseFrames(asm.def, pose); f++) for (const air of airs) for (const dir of dirs) {
    const set = poseSolids(asm, pose, f, air);
    const cloth = set.filter((s) => s.region === region);
    // A collar or hem that lies over the rest on purpose is not run through by what it lies on.
    const body = set.flatMap((s, i) => (s.region !== region && !s.card && asm.joints[s.joint]?.part.over !== 'torso' && limb(s.joint) ? [i] : []));
    const [sin, cos] = [Math.sin((dir / 8) * Math.PI * 2), Math.cos((dir / 8) * Math.PI * 2)];
    const box = solidBox(cloth);
    const seen = new Set<string>();
    const step = 1 / asm.ppm;
    // Its own edge is not a hole: only what comes through where it lies all round.
    const [w, h] = [Math.ceil(2.4 / step), Math.ceil((box.max[1] - box.min[1]) / step)];
    const lies = new Uint8Array(w * h);
    const come = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const [x, y] = [i * step - 1.2, box.min[1] + j * step];
      const o = [x * cos + 3 * sin, y, x * sin - 3 * cos];
      const d = [-sin, 0, cos];
      let over = Infinity;
      for (const s of cloth) {
        const t = through(s, o, d)?.[0];
        // Seen up under a hem, its open end hides nothing.
        if (t !== undefined && (s.shape !== 'drum' || Math.abs([0, 1, 2].reduce((n, k) => n + s.a[k * 3 + 1]! * (o[k]! + d[k]! * t - s.c[k]!), 0)) < s.size[1] * 0.99)) over = Math.min(over, t);
      }
      if (over === Infinity) continue;
      lies[j * w + i] = 1;
      let [near, far, part] = [Infinity, 0, -1];
      for (const i of body) {
        const t = through(set[i]!, o, d);
        if (t && t[0] < near) [near, far, part] = [t[0], t[1], i];
      }
      if (near < over && far > over + RUN) (come[j * w + i] = 1), seen.add(`${asm.joints[set[part]!.joint]?.part.color} ${asm.joints[set[part]!.joint]?.part.parent ?? ''}`);
    }
    let n = 0;
    come.forEach((c, i) => {
      if (c && [2, -2, 2 * w, -2 * w].every((d) => lies[i + d])) n++;
    });
    if (n > out.most) out = { most: n, at: `${pose} ${f} side ${dir} air ${air}: ${[...seen].join(', ')}` };
  }
  return out;
}

/** Share of the head's height (chin to crown) its hat comes down over. */
export function hatSeat(asm: Assembled): number {
  const skull = asm.solids.find((s) => asm.joints[s.joint]?.part.act === 'head');
  const slot = Object.keys(asm.def.colors).indexOf('hat') + 1;
  const hat = asm.solids.filter((s) => s.region === slot);
  if (!skull || !hat.length) return 0;
  const low = Math.min(...hat.map((s) => s.c[1] + extent(s, 1)[0] - extent(s, 1)[1]));
  return (skull.c[1] + skull.size[1] - low) / (skull.size[1] * 2);
}
/** Lowest the hips come in a blow, as a share of how high they stand: nobody ends sat on the ground. */
export function lowestHips(asm: Assembled, move: string): number {
  const hip = asm.solids.findIndex((s) => asm.joints[s.joint]?.part.act === 'torso' || asm.joints[s.joint]?.part.act === 'trunk');
  const high = (f: number): number => poseSolids(asm, move, f)[hip]!.c[1];
  return Math.min(...range(MOVE_FRAMES).map(high)) / poseSolids(asm, 'idle', 0)[hip]!.c[1];
}
export const MOVES_JUDGED = Object.keys(CONTENT.moves);

/** Every recipe that goes on legs which bend at the knee. */
export const walkers = (): string[] => Object.keys(CONTENT.art).filter((id) => CONTENT.art[id]!.gait && legJoints(assemble(id, CONTENT.art[id]!, 0)));
/** `worn` and `stretch` as on a body in the game; the blows are those of what it `holds`. */
export function judgeForm(id: string, worn: Readonly<Record<string, string>> = {}, holds: string | null = null, stretch?: readonly [number, number, number], form?: BodyForm): { bad: string[]; numbers: string } {
  const M = FORM_MARKS;
  const def = dressed(id, CONTENT.art[id]!, worn, holds, null).def;
  const own = Object.keys(def.features ?? {});
  const build = (features: string[], without: string[]): Assembled => assemble(id, def, 0, { features: features.filter((f) => own.includes(f)), without, ...(stretch ? { stretch } : {}), ...(form ? { form } : {}) });
  const asm = build(['hat'], ['robe', 'cape']);
  const bad: string[] = [];
  const cm = (v: number): string => `${(v * 100).toFixed(0)} cm`;
  const stands = [undefined, 'stance', 'crouch'].filter((p) => !p || Object.keys(CONTENT.postures[p]!.roles).every((r) => asm.joints.some((j) => j.part.act === r.replace(/\..$/, ''))));
  const [way, slide] = MOVES_JUDGED.flatMap((m) => stands.map((s): [string, number] => [`${s ?? 'idle'} ${m}`, blowSlide(asm, m, s)])).reduce((a, b) => (b[1] > a[1] ? b : a));
  if (slide > M.slide) bad.push(`feet slide in ${way}`);
  const stride = def.gait?.hop ? 0 : strideSlide(asm);
  if (stride > M.stride) bad.push('feet slide as it walks');
  const hips = Math.min(...MOVES_JUDGED.map((m) => lowestHips(asm, m)));
  if (hips < M.hips) bad.push('sinks to the ground in a blow');
  let more = '';
  if (own.includes('cape')) {
    const cape = showsThrough(build(['cape'], ['robe', 'hat']), 'cape', ['idle', 'walk', 'overhead', 'right'], [6, 7], [0, 5]);
    const hem = showsThrough(asm, 'tunic', ['idle', 'walk'], [0, 2], [0], ['leg']);
    if (cape.most > M.cape) bad.push(`${cape.most} pixels come through its cape (${cape.at})`);
    if (hem.most > M.hem) bad.push(`${hem.most} pixels come through its hem (${hem.at})`);
    more = `; through cape ${cape.most} px, hem ${hem.most} px`;
  }
  if (own.includes('hat')) {
    const seat = hatSeat(asm);
    if (seat < M.hat) bad.push('its hat floats');
    more += `; hat down over ${(seat * 100).toFixed(0)}% of the head`;
  }
  return { bad, numbers: `slides ${cm(slide)} in a blow (${way}), ${cm(stride)} a stride; hips no lower than ${(hips * 100).toFixed(0)}%${more}` };
}
