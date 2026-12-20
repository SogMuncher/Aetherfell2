// Every creature hears the moments loud enough to reach it (rules.senses.loud): `startle` brains bolt, others go to see what a noise they could not see was
import type { BrainDef, Entity, SimContext, SimEvent } from '../../types';
import { feelingOf, isCreature, thingDef, wornWeight } from '../../content';

const heeds = new WeakMap<BrainDef, boolean>();
const heedful = (b: BrainDef): boolean => {
  let v = heeds.get(b);
  if (v === undefined) heeds.set(b, (v = b.behaviours.some((w) => w.do === 'heed')));
  return v;
};

/** Who made the noise (the striker, the struck, the walker). */
function makers(ev: SimEvent): number[] {
  const out: number[] = [];
  if ('entity' in ev && typeof ev.entity === 'number') out.push(ev.entity);
  if ('source' in ev && typeof ev.source === 'number') out.push(ev.source);
  if ('target' in ev && typeof ev.target === 'number') out.push(ev.target);
  return out;
}

/** How far this moment carries (m): footsteps by the walker's speed, armour and the ground underfoot. */
function loudness(ctx: SimContext, ev: SimEvent): number {
  const S = ctx.content.rules.senses;
  const m = S.loud[ev.type] ?? 0;
  if (m <= 0 || ev.type !== 'footstep') return m;
  const e = ctx.state.entities.get(ev.entity);
  if (!e) return 0;
  const speed = Math.hypot(e.vel.x, e.vel.y) / S.step.pace;
  return Math.min(S.step.most, m * speed * (1 + wornWeight(ctx.content, e.worn) * S.step.worn) * (S.step.ground[ev.surface] ?? 1) * (e.actor?.crouch ? S.step.crouch : 1));
}

/** Runs after every other system of the tick has had its say, so every noise of the tick is heard. */
export function startle(ctx: SimContext): void {
  const sides = ctx.state.factions;
  for (const ev of ctx.heard) {
    if (!('x' in ev) || !('y' in ev)) continue;
    const far = loudness(ctx, ev);
    if (far <= 0) continue;
    const who = makers(ev);
    const ez = ('z' in ev && typeof ev.z === 'number' ? ev.z : ctx.tiles.ground(ev.x, ev.y)) + 0.8;
    for (const o of ctx.query.near(ev.x, ev.y, far)) {
      if (!isCreature(o) || o.dead || o.ai.mode === 'fly') continue;
      // Its own blows and cries do not frighten it.
      if (who.includes(o.id)) continue;
      const brain = ctx.content.brains[thingDef(ctx.content, o.def).brain ?? ''];
      if (!brain) continue;
      const d = Math.hypot(o.pos.x - ev.x, o.pos.y - ev.y);
      if (d > far) continue;
      if (brain.startle !== undefined) {
        if (!o.ai.startled && d <= brain.startle) {
          o.ai.startled = { x: ev.x, y: ev.y };
          o.ai.think = 0;
        }
        continue;
      }
      if (!heedful(brain) || o.ai.mode === 'attack' || o.ai.mode === 'chase' || o.ai.mode === 'spar' || o.ai.mode === 'flee') continue;
      // Only noise someone makes is looked into (not a fire catching or thunder), and not its own side's, nor a step of someone it does not mind.
      const parties = who.map((id) => ctx.state.entities.get(id)).filter((e): e is Entity => !!e);
      if (!parties.length || parties.every((e) => e.faction === o.faction)) continue;
      if (ev.type === 'footstep' && parties.every((e) => feelingOf(sides, o, e) >= 0)) continue;
      const h = o.ai.heard;
      if (h && Math.hypot(h.x - ev.x, h.y - ev.y) < 4) {
        h.at = ctx.state.tick;
        continue;
      }
      // What it can see happen it already knows of; only the unseen draws it over.
      const eye = o.z + thingDef(ctx.content, o.def).body.height * 0.85;
      if (ctx.matter.clearLine(o.pos.x, o.pos.y, eye, ev.x, ev.y, ez)) continue;
      o.ai.heard = { x: ev.x, y: ev.y, at: ctx.state.tick };
      o.ai.think = 0;
    }
  }
}
