// Your own body in trouble, as the whole view shows it: badly hurt (colour drains, the edges beat red with your heart) and
// freezing (frost creeps in from the edges, melting back by a fire). Numbers in content/screenFeel.ts; drawn in gpuPost.
import type { Entity, ReadonlyTiles, SimState } from '../types';
import { CONTENT } from '../content';
import { chillAt } from './vfx/breath';
import { feltCold } from '../sim/world/feltCold';
import type { Env } from './env';

/** What the finishing pass gets: wound (drain, red edge now, reach) and frost (amount, grain, cover) and their colours. */
export interface ScreenFeelOut {
  wound: [number, number, number];
  woundCol: readonly [number, number, number];
  frost: [number, number, number];
  frostCol: readonly [number, number, number];
}

const sq = (v: number): number => v * v;
/** A heartbeat at `p` (0..1 of one beat): a strong knock, then a softer one. */
export const heartbeat = (p: number): number => Math.max(Math.exp(-sq((p - 0.06) / 0.05)), 0.6 * Math.exp(-sq((p - 0.26) / 0.05)));

export class ScreenFeel {
  wound = 0;
  cold = 0;
  private beat = 0;
  private coldAim = 0;
  private wait = 0;
  private readonly out: ScreenFeelOut;

  constructor() {
    const d = CONTENT.screenFeel;
    this.out = { wound: [0, 0, 0], woundCol: d.wound.colour, frost: [0, 0, 0], frostCol: d.cold.colour };
  }

  step(dt: number, state: SimState, tiles: ReadonlyTiles, env: Pick<Env, 'open' | 'night'>, me: Entity | undefined): ScreenFeelOut {
    const { wound: W, cold: C } = CONTENT.screenFeel;
    const alive = !!me && !((me.player?.downed ?? 0) > 0);
    const aim = alive && me.maxHp > 0 ? Math.max(0, Math.min(1, (W.from - me.hp / me.maxHp) / W.from)) : 0;
    this.wound += Math.max(-W.fall * dt, Math.min(W.rise * dt, aim - this.wound));
    this.beat = (this.beat + (dt * (W.bpm[0] + (W.bpm[1] - W.bpm[0]) * this.wound)) / 60) % 1;
    const red = this.wound * W.edge * (1 - W.pulse + W.pulse * heartbeat(this.beat));
    this.out.wound[0] = this.wound * W.drain;
    this.out.wound[1] = red;
    this.out.wound[2] = W.reach;

    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = C.every;
      this.coldAim = me && alive ? this.chill(state, tiles, env, me) : 0;
    }
    const d = this.coldAim - this.cold;
    this.cold += d > 0 ? Math.min(d, C.creep * dt) : Math.max(d, -C.melt * dt);
    this.out.frost[0] = this.cold;
    this.out.frost[1] = C.grain;
    this.out.frost[2] = C.cover;
    return this.out;
  }

  /** How frosted the view should be here and now, 0..most: the land's chill, wet clothes, cold on you, less by a fire. */
  private chill(state: SimState, tiles: ReadonlyTiles, env: Pick<Env, 'open' | 'night'>, me: Entity): number {
    return feltCold(state, me, chillAt(state, tiles, env, me.pos.x, me.pos.y));
  }
}
