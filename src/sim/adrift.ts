// Ships lost far from anyone: which of them are left afloat for a while, how much is still in them, and when the weather keeps a crew in harbour
import type { Group, SimContext, Vec2 } from '../types';
import { rainAt, thingDef, ticksPerHour } from '../content';

/** How hard it blows and rains out at sea there, 0..1. */
export const foul = (ctx: SimContext, at: Vec2): number => Math.min(1, rainAt(ctx.content.sky, ctx.state.weather, at.x, at.y, 0));

const goesBySea = (ctx: SimContext, g: Group): boolean => ctx.content.groups[g.kind]?.way === 'sea';

/** A crew that means to go by sea lies where it is till the worst is past (raiders mind it less). */
export function weatherbound(ctx: SimContext, g: Group, at: Vec2): boolean {
  const { keepsIn } = ctx.content.rules.groups.adrift;
  const to = ctx.content.journeys[g.journey]?.to;
  return goesBySea(ctx, g) && (to === 'home' || to === 'place') && foul(ctx, at) > keepsIn * (ctx.content.groups[g.kind]?.bold ?? 1);
}

/** How many times likelier a leg over the sea goes wrong in this weather. */
export const peril = (ctx: SimContext, g: Group, at: Vec2): number => (goesBySea(ctx, g) ? 1 + foul(ctx, at) * ctx.content.rules.groups.adrift.peril : 1);

/** Her company is gone: she drifts where it happened, with a share of her goods (robbed: what the others left), the oldest such ship going down to make room. */
export function castAway(ctx: SimContext, g: Group, at: Vec2, foes: boolean): void {
  const { state, content } = ctx;
  const G = state.groups;
  const thing = content.groups[g.kind]?.ship?.thing;
  if (!G || !thing || !thingDef(content, thing).craft?.float) return;
  const R = content.rules.groups.adrift;
  const goods = (g.cargo ?? []).map((s) => ({ id: s.id, count: Math.floor(s.count * (foes ? R.left : R.kept)) })).filter((s) => s.count > 0);
  (G.adrift ??= []).push({ name: g.name, thing, at: { x: at.x, y: at.y }, until: state.tick + Math.round(R.days * 24 * ticksPerHour(content)), ...(goods.length ? { goods } : {}), ...(foes ? { foes } : {}) });
  while (G.adrift.length > R.most) {
    const i = G.adrift.findIndex((d) => d.live === undefined);
    if (i < 0) break;
    G.adrift.splice(i, 1);
  }
}
