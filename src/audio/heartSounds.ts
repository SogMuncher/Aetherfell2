// A wonder's heart that beats: two low knocks felt in the ground, louder the nearer you stand, in time for everyone
import type { Entity, Heart, HeartDef, SimState } from '../types';
import { CONTENT } from '../content';
import { heartDef, leanPull, heartReach, landReach, realmShare } from '../sim/hearts';
import type { AudioEngine } from './engine';
import type { GameAudio } from './gameAudio';

/** `half`: metres away it is half as loud; the knocks' pitch, length and loudness; `rest`: s between them. */
const BEAT = { half: 90, first: { freq: 46, dur: 0.34, level: 0.34 }, second: { freq: 38, dur: 0.42, level: 0.24 }, rest: 0.34, least: 0.01 };
const TICK = 0.05;
/** A bell's own partials (times its note), their loudness, and how long each rings (s). */
const TOLL = { level: 0.3, parts: [[0.5, 0.7, 9], [1, 1, 7], [1.19, 0.5, 5], [1.5, 0.35, 4], [2, 0.4, 3], [2.74, 0.2, 1.6]] } as const;

export class HeartSounds {
  private readonly last = new Map<string, number>();
  private readonly seated = new Map<string, boolean>();

  /** The wonder itself is heard, a long way off, when what lived in it goes or comes back. */
  private toll(e: AudioEngine, s: NonNullable<Heart['seat']>, home: boolean, def: HeartDef, me: Entity): void {
    const key = `${s.cx}:${s.cy}`;
    const was = this.seated.get(key);
    this.seated.set(key, home);
    const f = def.toll ?? 0;
    const d = Math.hypot(s.x - me.pos.x, s.y - me.pos.y);
    const reach = heartReach(def, s.high);
    if (was === undefined || was === home || d > reach) return;
    const at = e.now + Math.min(4, d / 340);
    const loud = TOLL.level * (0.25 + 0.75 * (1 - d / reach));
    for (const [k, level, dur] of TOLL.parts) e.tone(e.sfx, 'sine', f * k, at, dur, loud * level, { attack: 0.02, to: f * k * (home ? 1 : 0.985) });
  }

  update(a: GameAudio, state: SimState, me: Entity): void {
    const e = a.e;
    if (!e || !state.hearts?.length) return;
    for (const h of state.hearts) {
      const def = heartDef(CONTENT, h);
      const share = realmShare(state, CONTENT, h);
      if (def?.toll && h.seat && CONTENT.realms[state.realm]?.ground === 'surface') this.toll(e, h.seat, !h.away && !h.lost, def, me);
      if (!def?.beat || h.lost || share <= 0) continue;
      const d = Math.hypot(h.x - me.pos.x, h.y - me.pos.y, h.z - me.z);
      const reach = Math.max(def.near, landReach(CONTENT, def, h));
      const key = `${h.thing}:${h.seat?.cx}:${h.seat?.cy}`;
      const beat = Math.floor((state.tick * TICK) / def.beat);
      if (d > reach || this.last.get(key) === beat) continue;
      this.last.set(key, beat);
      const loud = share * (BEAT.half / (BEAT.half + d)) * Math.min(1, 3 * (1 - d / reach)) * leanPull(state, CONTENT, me.pos.x, me.pos.y, (o) => o.sound);
      if (loud < BEAT.least) continue;
      for (const [k, at] of [[BEAT.first, 0], [BEAT.second, BEAT.rest]] as const) {
        e.tone(e.sfx, 'sine', k.freq, e.now + at, k.dur, k.level * loud, { attack: 0.012, to: k.freq * 0.6 });
        e.burst(e.sfx, e.now + at, k.dur * 0.5, k.level * loud * 0.35, 'lowpass', 120, { attack: 0.01 });
      }
    }
  }
}
