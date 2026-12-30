// Props, trees and bushes rocking on their feet after a blow, a lid thrown open or a lever pulled, and hung things swinging: one lean per thing per frame
import type { Entity, SimEvent, SimState, ThingDef } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { PROP_ROCKS, ROCK, STRUCK } from '../../content/propRocks';
import { TILES } from '../../content/tiles';
import { rhash } from '../color';

interface Rock {
  at: number;
  secs: number;
  hz: number;
  /** First throw at its top (m), east and south. */
  x: number;
  y: number;
}
export interface Lean {
  x: number;
  y: number;
  /** Swings from its top, not on its foot. */
  hung: boolean;
}

/** One number for a tile. */
const spot = (x: number, y: number): number => x * 2 ** 21 + y;

const vary = (): number => 1 + (Math.random() * 2 - 1) * ROCK.vary;

export class PropRocks {
  private readonly live = new Map<number, Rock>();
  /** Plants still shuddering from a blow, by tile: their throw as a share of their height. */
  private readonly struck = new Map<number, Rock>();
  private readonly out: Lean = { x: 0, y: 0, hung: false };

  onEvent(e: SimEvent, state: SimState, time: number): void {
    if (e.type === 'strike') this.strike(e, state, time);
    for (const r of PROP_ROCKS) {
      if (r.on !== e.type) continue;
      const f = e as unknown as Readonly<Record<string, number | undefined>>;
      const it = state.entities.get(f[r.who] ?? -1);
      const def = it ? thingDef(CONTENT, it.def) : undefined;
      if (!it || !def || def.actor || !def.sprite) continue;
      const by = state.entities.get(f['source'] ?? -1);
      const a = by ? Math.atan2(it.pos.y - by.pos.y, it.pos.x - by.pos.x) + (Math.random() - 0.5) * 0.6 : Math.random() * Math.PI * 2;
      const k = (ROCK.mass / Math.max(1, def.body.mass)) ** ROCK.heavy;
      const throwBy = Math.min(ROCK.most, r.lean * k * vary()) * def.body.height;
      this.live.set(it.id, { at: time, secs: r.secs * vary(), hz: ROCK.hz * Math.min(1.6, k) * vary(), x: Math.cos(a) * throwBy, y: Math.sin(a) * throwBy });
    }
  }

  private strike(e: Extract<SimEvent, { type: 'strike' }>, state: SimState, time: number): void {
    const t = TILES[e.tile];
    if (!t?.sway) return;
    const from = state.entities.get(e.source)?.pos ?? { x: Math.floor(e.x) * 2 + 1 - e.x, y: Math.floor(e.y) * 2 + 1 - e.y };
    const far = Math.hypot(e.x - from.x, e.y - from.y) || 1;
    const [dx, dy] = [(e.x - from.x) / far, (e.y - from.y) / far];
    const hz = Math.min(STRUCK.most, STRUCK.hz / Math.max(1, t.height * STRUCK.slow)) * vary();
    const lean = STRUCK.lean * Math.sqrt(t.sway) * (0.5 + e.power) * vary();
    for (const [k, r] of this.struck) if (time - r.at > r.secs) this.struck.delete(k);
    this.struck.set(spot(Math.floor(e.x + dx * STRUCK.deep), Math.floor(e.y + dy * STRUCK.deep)), { at: time, secs: STRUCK.beats / hz, hz, x: dx * lean, y: dy * lean });
  }

  /** How far (share of its height) the plant on this tile still leans from a blow, or null. */
  plant(x: number, y: number, time: number): Lean | null {
    const r = this.struck.size ? this.struck.get(spot(Math.floor(x), Math.floor(y))) : undefined;
    const u = r ? (time - r.at) / r.secs : 1;
    if (!r || u >= 1 || u < 0) return null;
    const s = Math.sin((time - r.at) * r.hz * Math.PI * 2) * (1 - u) ** 2;
    this.out.x = r.x * s;
    this.out.y = r.y * s;
    return this.out;
  }

  /** How far a thing leans now, or null: it stands still. */
  lean(e: Entity, def: ThingDef, wind: { x: number; y: number }, open: () => boolean, time: number): Lean | null {
    const r = this.live.get(e.id);
    const o = this.out;
    o.x = o.y = 0;
    o.hung = !!def.hangs;
    if (r) {
      const u = (time - r.at) / r.secs;
      if (u >= 1 || u < 0) this.live.delete(e.id);
      else {
        // Thrown over, then back and forth less each time.
        const s = Math.sin((time - r.at) * r.hz * Math.PI * 2) * (1 - u) ** 2;
        o.x = r.x * s;
        o.y = r.y * s;
      }
    }
    if (def.hangs) {
      const speed = Math.hypot(wind.x, wind.y);
      const k = Math.max(ROCK.still, open() ? Math.min(1, speed / ROCK.full) : 0) * ROCK.wind * def.hangs * def.body.height;
      const p = rhash(e.id, 6, 55) * 40;
      const t = time * (1.5 + rhash(e.id, 7, 55) * 0.8);
      const s = Math.sin(t + p) * 0.7 + Math.sin(t * 0.43 + p * 2) * 0.5;
      const [wx, wy] = speed > 0.1 ? [wind.x / speed, wind.y / speed] : [1, 0];
      o.x += (wx * s - wy * Math.sin(t * 0.71 + p) * 0.3) * k;
      o.y += (wy * s + wx * Math.sin(t * 0.71 + p) * 0.3) * k;
    }
    return o.x || o.y ? o : null;
  }
}
