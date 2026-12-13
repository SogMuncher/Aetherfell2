// Changing what is in your hands, in first person: the old thing (or your fists) goes down to the hip and the new comes up.
import type { SimEvent } from '../../types';
import { smooth } from './viewPose';

/**
 * Any change that puts a thing in your hands (drawing with R, taking one from the pack, swapping one for another) and
 * putting one away with R lowers what was shown first, fists included, then raises the new. A thing that just leaves
 * the hand (thrown, broken, let go to the pack) vanishes, and the empty hand rises from the hip.
 */
export class ViewSwap {
  /** What was shown before the change (null: bare hands), while it is still going down. */
  private old: { item: string | null } | null = null;
  private t = 1;

  onEquip(e: Extract<SimEvent, { type: 'equip' }>, last: string | null | undefined): void {
    if (e.sheathe || e.item) {
      this.old = { item: last ?? null };
      this.t = 0;
    } else {
      this.old = null;
      this.t = 0.5;
    }
  }

  /** Advances the move (`time` s for the whole down-and-up). */
  step(dt: number, time: number): void {
    this.t = Math.min(1, this.t + dt / Math.max(0.05, time));
    if (this.t >= 0.5) this.old = null;
  }

  /** What the hand shows now, given what it really holds. */
  shown(holding: string | null): string | null {
    return this.old ? this.old.item : holding;
  }

  /** How far down toward the hip the hand is (0 up .. 1 at the hip). */
  get dip(): number {
    return this.t < 1 ? smooth(1 - Math.abs(this.t * 2 - 1)) : 0;
  }
}
