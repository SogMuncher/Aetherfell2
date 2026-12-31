// A figure turned by hand: it follows the pointer while held, and let go in motion it keeps the pointer's speed and slows down
import { HAND_TURN as T } from '../../content/holoDoll';

/** All in the world's eighths of a turn; times of pointer events in ms. */
export class HandTurn {
  private seen: { at: number; by: number }[] = [];
  private since = 0;
  /** What it still turns at of itself, a second; 0 once it has run out. */
  speed = 0;

  /** Taken hold of, or stopped. */
  grab(at = 0): void {
    this.seen = [];
    this.since = at;
    this.speed = 0;
  }

  /** The pointer went `px` across: how far that turns it. */
  pull(px: number, at: number): number {
    const by = px * T.pull;
    this.seen.push({ at, by });
    return by;
  }

  /** Let go: only the last moments count, so held still first it stays still. */
  letGo(at: number): void {
    const from = Math.max(this.since, at - T.recall);
    const by = this.seen.reduce((sum, s) => sum + (s.at > from ? s.by : 0), 0);
    this.push((by / Math.max(16, at - from)) * 1000);
  }

  push(speed: number): void {
    this.speed = Math.max(-T.most, Math.min(T.most, speed));
    if (Math.abs(this.speed) < T.least) this.speed = 0;
  }

  /** How far it goes on by itself in `dt` s. */
  coast(dt: number): number {
    const by = this.speed * dt;
    this.push(this.speed * Math.exp(-dt * T.drag));
    return by;
  }
}
