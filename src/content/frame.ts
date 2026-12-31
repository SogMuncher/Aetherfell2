// What a body's size, build and Grace are worth in play: one table of traits, each better one way and worse another, read by every system that asks
import type { BodyTrait, FrameRules, Sheet } from '../types';

/** Each number is the share a trait gains per 1.0 of height or weight over the middling, or per point of Grace over 5. */
export const FRAME: FrameRules = {
  stoop: 1.9,
  range: [0.35, 1.8],
  grace: 5,
  traits: {
    life: { name: 'Life', better: 1, tall: 0.25, wide: 0.55 },
    carry: { name: 'Bears', better: 1, tall: 0.4, wide: 0.9 },
    reach: { name: 'Reach', better: 1, tall: 0.45 },
    pace: { name: 'Pace', better: 1, tall: 0.35, wide: -0.55 },
    swing: { name: 'Blow speed', better: -1, inverse: true, tall: 0.45, wide: 0.45, grace: -0.02 },
    effort: { name: 'Breath they spend', better: -1, tall: 0.25, wide: 1 },
    hunger: { name: 'Hunger', better: -1, tall: 0.8, wide: 0.9 },
    noise: { name: 'Noise of their steps', better: -1, tall: 0.7, wide: 1.4, grace: -0.05 },
    fall: { name: 'Harm from falls', better: -1, tall: 0.6, wide: 1.1, grace: -0.05 },
  },
  builds: [
    { name: 'Even', about: 'Nothing too much of anything.', form: {}, traits: {} },
    { name: 'Broad', about: 'A mason\'s shoulders over narrow hips.', form: { shoulders: 1.24, chest: 1.12, belly: 0.94, hips: 0.88, arms: 1.22, legs: 0.94 }, traits: { carry: 0.1, swing: 0.06, noise: 0.08 } },
    { name: 'Wiry', about: 'Cord and bone, and quick with it.', form: { shoulders: 0.88, chest: 0.84, belly: 0.78, hips: 0.84, arms: 0.76, legs: 0.76 }, traits: { swing: -0.08, noise: -0.1, life: -0.08, carry: -0.06 } },
    { name: 'Barrel', about: 'A great chest full of breath.', form: { shoulders: 1.08, chest: 1.3, belly: 1.14, hips: 0.94, arms: 1.04, legs: 0.88 }, traits: { effort: -0.14, pace: -0.05 } },
    { name: 'Stout', about: 'A winter\'s stores carried in front.', form: { shoulders: 0.96, chest: 1.06, belly: 1.46, hips: 1.26, arms: 1.06, legs: 1.08 }, traits: { hunger: -0.22, life: 0.05, effort: 0.12, fall: 0.08 } },
    { name: 'Sturdy', about: 'Wide hips on legs like gateposts.', form: { shoulders: 0.88, chest: 0.94, belly: 1.02, hips: 1.3, arms: 0.94, legs: 1.3 }, traits: { fall: -0.22, carry: 0.05, swing: 0.05, reach: -0.03 } },
  ],
};

/** How many times the middling a body has of a trait (1 for whoever was never given a size: townsfolk, beasts). */
export function bodyTrait(c: { rules: { frame: FrameRules } }, s: Pick<Sheet, 'frame'> & { stats?: { grace?: number } } | undefined, trait: BodyTrait): number {
  const F = c.rules.frame;
  const t = F.traits[trait];
  if (!s) return 1;
  let k = 1 + ((s.stats?.grace ?? F.grace) - F.grace) * (t.grace ?? 0);
  if (s.frame) k += (s.frame.tall - 1) * (t.tall ?? 0) + (s.frame.wide - 1) * (t.wide ?? 0) + (F.builds[s.frame.build]?.traits[trait] ?? 0);
  return Math.max(F.range[0], Math.min(F.range[1], k));
}
