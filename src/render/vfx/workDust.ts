// Making seen: a puff of what is worked at the hands on each stroke of anyone working close by (in step with its sound), and a glint when it is done
import type { BurstDef, SimEvent, SimState } from '../../types';
import { CONTENT, itemDef, madeMaterial, workMaterials } from '../../content';
import { fx } from './particleKinds';
import type { MoteSink } from './thingEmitters';

/** Metres in front and above the feet where the hands work. */
const HANDS = { ahead: 0.55, up: 0.9, own: 1.1, range: 50 } as const;

const tint = (d: BurstDef, colour: number | undefined): BurstDef => (colour === undefined ? d : { ...d, colour, colourTo: d.colourTo ?? colour });

export class WorkDust {
  private seen = new Map<number, string>();

  emit(out: MoteSink, state: SimState, camX: number, camY: number): void {
    const every = CONTENT.rules.crafting.stroke;
    const now = new Map<number, string>();
    for (const o of state.entities.values()) {
      const w = o.actor?.working;
      const d0 = Math.hypot(o.pos.x - camX, o.pos.y - camY);
      if (!w || o.dead || d0 > HANDS.range) continue;
      const mark = `${w.recipe}:${Math.floor(w.t / every)}`;
      now.set(o.id, mark);
      const was = this.seen.get(o.id);
      const r = CONTENT.recipes[w.recipe];
      if (!r || was === undefined || was === mark || w.t < every) continue;
      const m = CONTENT.materials[workMaterials(CONTENT, r, o).worked];
      const d = tint(fx('workDust'), m?.debris?.colour);
      // Motes at your own eye are faded out: yours (the body the eye is in) fly up a little farther ahead.
      const ahead = d0 < 0.6 ? HANDS.own : HANDS.ahead;
      const x = o.pos.x + Math.cos(o.angle) * ahead;
      const y = o.pos.y + Math.sin(o.angle) * ahead;
      for (let i = 0; i < d.count; i++) out.one(d, x, y, o.z + HANDS.up, (Math.random() - 0.5) * d.speed, (Math.random() - 0.5) * d.speed, Math.random() * d.speed);
    }
    this.seen = now;
  }

  onEvent(out: MoteSink, e: SimEvent, state: SimState, localId: number | null): void {
    if (e.type !== 'crafted') return;
    const r = CONTENT.recipes[e.recipe];
    const who = state.entities.get(e.entity);
    if (!r || !who) return;
    const made = r.makes.item ? itemDef(CONTENT, r.makes.item)?.tint : CONTENT.materials[madeMaterial(CONTENT, r)]?.debris?.colour;
    const d = fx('crafted');
    const glint: BurstDef = made === undefined ? d : { ...d, colourTo: made };
    const ahead = e.entity === localId ? HANDS.own : HANDS.ahead;
    const x = who.pos.x + Math.cos(who.angle) * ahead;
    const y = who.pos.y + Math.sin(who.angle) * ahead;
    for (let i = 0; i < d.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = d.speed * (0.4 + Math.random() * 0.6);
      out.one(glint, x, y, who.z + HANDS.up + Math.random() * 0.2, Math.cos(a) * s, Math.sin(a) * s, d.speed * (0.3 + Math.random()), 0.7 + Math.random() * 0.6);
    }
  }
}
