// The beats of a body's act: which posture row it shows, and how many times its stroke has fallen, so picture, sound and motes keep one time
import type { Content, Entity, PostureDef } from '../types';
import { TICK_RATE } from '../types';

/** The row a body's act (or its sleep) shows and the tick it began, if that row keeps time by it (`beat`). */
export function beatRow(c: Content, e: Entity): { id: string; row: PostureDef; since: number } | undefined {
  const lying = e.ai?.asleep;
  const act = e.actor?.act;
  const id = lying ? 'asleep' : act?.stance;
  const row = id === undefined ? undefined : c.postures[id];
  if (id === undefined || !row?.beat) return undefined;
  return { id, row, since: lying ? lying.since : (act?.since ?? 0) };
}

/** Seconds into the act at `tick`. */
export const actTime = (since: number, tick: number): number => Math.max(0, tick - since) / TICK_RATE;

/** How many beats have fallen by `tick`. */
export const beatsBy = (row: PostureDef, since: number, tick: number): number => Math.max(0, Math.floor(actTime(since, tick) / row.pace - (row.beat?.at ?? 0)) + 1);
