import type { Entity, SimContext, SimSystem } from '../../types';
import { isDisabled, spellFor, spellKey, thingDef } from '../../content';
import { cast } from './magicCast';
import { stepFlight } from './magicFlight';

/**
 * Casting. The prepared spell is composed from runes (content/spellcraft.ts). Pressing cast starts
 * channelling it; when its channel time is up the aether is spent and it is let go in its form
 * (magicCast.ts). Spells out in the world move in magicFlight.ts; auras pulse here.
 *
 * Creatures cast through the very same code: their brain's `cast` behaviour (sim/ai) gathers the
 * spell for its channel time, then asks for it (`wantCast`); anything with `actor.caster` can spend aether.
 */
export const magicSystem: SimSystem = (ctx: SimContext) => {
  const { state, dt, content } = ctx;
  for (const id of Object.values(state.players)) {
    const e = state.entities.get(id);
    const p = e?.player;
    if (!e || !p || e.dead) continue;
    p.mana = Math.min(p.maxMana, p.mana + (2.5 + p.stats.will * 0.25) * dt);
    if (p.downed > 0 || isDisabled(content, e.status)) {
      delete p.channel;
      continue;
    }
    if (p.channel) {
      const def = spellFor(content, p.channel.spell);
      if (!def) delete p.channel;
      else if (++p.channel.t >= def.channel) {
        delete p.channel;
        if (p.mana < def.cost) ctx.emit({ type: 'fizzle', entity: e.id });
        else {
          p.mana -= def.cost;
          cast(ctx, e, def, p.input.pitch * 0.9, 1 + (p.skills.evocation.level - 1) * 0.08);
        }
      }
      continue;
    }
    if (!p.input.cast) continue;
    const def = spellFor(content, spellKey(p.prepared));
    if (!def) ctx.emit({ type: 'notice', player: e.id, text: 'No spell prepared. Open your runebook (B).' });
    else if (p.mana < def.cost) ctx.emit({ type: 'fizzle', entity: e.id });
    else {
      p.channel = { spell: def.id, t: 0 };
      ctx.emit({ type: 'charge', entity: e.id, stage: 'start', x: e.pos.x, y: e.pos.y });
    }
  }

  // Creatures that can cast: their aether refills, and a spell their brain asked for is let go.
  for (const e of ctx.query.lively()) {
    const a = e.actor;
    if (!a || e.player || e.dead) continue;
    const caster = thingDef(content, e.def).actor?.caster;
    if (!caster) continue;
    a.mana = Math.min(caster.mana, (a.mana ?? caster.mana) + caster.regen * dt);
    if ((a.castCooldown ?? 0) > 0) a.castCooldown = (a.castCooldown ?? 0) - 1;
    const want = a.wantCast;
    a.wantCast = null;
    if (!want || isDisabled(content, e.status) || (e.freeze ?? 0) > 0) continue;
    const def = spellFor(content, want);
    if (!def || (a.mana ?? 0) < def.cost) continue;
    a.mana = (a.mana ?? 0) - def.cost;
    // Aim at what it is fighting: up or down to the target's chest.
    const target = e.ai?.target != null ? state.entities.get(e.ai.target) : undefined;
    let pitch = 0;
    if (target) {
      const td = thingDef(content, target.def);
      const dist = Math.hypot(target.pos.x - e.pos.x, target.pos.y - e.pos.y) || 1;
      pitch = Math.atan2(target.z + td.body.height * 0.6 - (e.z + 1.45), dist);
    }
    cast(ctx, e, def, pitch, caster.power);
  }

  for (const e of state.entities.values()) {
    if (e.dead) continue;
    if (e.projectile) stepFlight(ctx, e);
    else if (e.actor?.aura || e.actor?.brand) soaked(ctx, e);
  }
};

/** An aura pulses its spell on the body every so often; an aura or brand fades when its time is up. */
function soaked(ctx: SimContext, e: Entity): void {
  const a = e.actor;
  if (!a) return;
  const b = a.brand;
  if (b && (--b.ticks <= 0 || b.left <= 0)) delete a.brand;
  const aura = a.aura;
  if (!aura) return;
  const def = spellFor(ctx.content, aura.spell);
  if (!def || def.delivery.type !== 'body' || --aura.ticks < 0) {
    delete a.aura;
    return;
  }
  if (--aura.left > 0) return;
  aura.left = def.delivery.every;
  ctx.state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: def.hit, source: e.id, from: { x: e.pos.x, y: e.pos.y }, scale: aura.power });
}
