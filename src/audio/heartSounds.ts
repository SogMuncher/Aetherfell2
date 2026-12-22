// A wonder's heart that beats: two low knocks felt in the ground, louder the nearer you stand, in time for everyone
import type { Entity, SimState } from '../types';
import { CONTENT } from '../content';
import { heartDef, heartReach } from '../sim/hearts';
import type { GameAudio } from './gameAudio';

/** `half`: metres away it is half as loud; the knocks' pitch, length and loudness; `rest`: s between them. */
const BEAT = { half: 90, first: { freq: 46, dur: 0.34, level: 0.34 }, second: { freq: 38, dur: 0.42, level: 0.24 }, rest: 0.34, least: 0.01 };
const TICK = 0.05;

export class HeartSounds {
  private readonly last = new Map<string, number>();

  update(a: GameAudio, state: SimState, me: Entity): void {
    const e = a.e;
    if (!e || !state.hearts?.length || CONTENT.realms[state.realm]?.ground !== 'surface') return;
    for (const h of state.hearts) {
      const def = heartDef(CONTENT, h);
      if (!def?.beat || h.lost) continue;
      const d = Math.hypot(h.x - me.pos.x, h.y - me.pos.y, h.z - me.z);
      const reach = Math.max(def.near, heartReach(def, h.high));
      const key = `${h.thing}:${h.seat?.cx}:${h.seat?.cy}`;
      const beat = Math.floor((state.tick * TICK) / def.beat);
      if (d > reach || this.last.get(key) === beat) continue;
      this.last.set(key, beat);
      const loud = (BEAT.half / (BEAT.half + d)) * Math.min(1, 3 * (1 - d / reach));
      if (loud < BEAT.least) continue;
      for (const [k, at] of [[BEAT.first, 0], [BEAT.second, BEAT.rest]] as const) {
        e.tone(e.sfx, 'sine', k.freq, e.now + at, k.dur, k.level * loud, { attack: 0.012, to: k.freq * 0.6 });
        e.burst(e.sfx, e.now + at, k.dur * 0.5, k.level * loud * 0.35, 'lowpass', 120, { attack: 0.01 });
      }
    }
  }
}
