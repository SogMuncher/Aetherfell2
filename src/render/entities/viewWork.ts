// Working a recipe, in first person: the hand rises and comes down on every stroke (in step with its sound), or stirs over a fire.
import type { Entity, HandPose, ViewmodelDef } from '../../types';
import { CONTENT, workMaterials } from '../../content';
import { smooth } from './viewPose';

/**
 * Each stroke of work (`rules.crafting.stroke` ticks) lifts the hand slowly and brings it down fast, landing as the
 * stroke sounds; work over a fire with no workplace (a hiss, not a blow) stirs in a small circle instead. The motion
 * eases in when work starts and out when it ends or pauses (you stepped away from it).
 */
export class ViewWork {
  /** How much of the motion shows (0..1). */
  mix = 0;
  private lastT = -1;
  private idle = 0;
  private stroke = -1;
  private phase = 0;
  private stirring = false;
  private stirs = new Map<string, boolean>();

  /** Moves `pose` for the work under way; true on the frame a stroke lands. */
  apply(pose: HandPose, e: Entity, alpha: number, dt: number, def: ViewmodelDef['work']): boolean {
    const w = e.actor?.working;
    const every = Math.max(1, CONTENT.rules.crafting.stroke);
    if (w && w.t !== this.lastT) this.idle = 0;
    else this.idle += dt;
    const on = !!w && this.idle < def.pause;
    this.mix += ((on ? 1 : 0) - this.mix) * (1 - Math.exp(-def.ease * dt));
    let p = this.phase;
    let landed = false;
    if (w) {
      const going = w.t !== this.lastT;
      this.lastT = w.t;
      const at = w.t + (going || this.idle < 0.06 ? alpha : 0);
      p = this.phase = (at % every) / every;
      this.stirring = this.stir(w.recipe, e);
      const n = Math.floor(w.t / every);
      landed = this.stroke >= 0 && n !== this.stroke && on && !this.stirring;
      this.stroke = n;
    } else {
      this.lastT = -1;
      this.stroke = -1;
    }
    if (this.mix < 1e-3) return false;
    const m = smooth(this.mix);
    pose.x += def.place.x * m;
    pose.y += def.place.y * m;
    pose.z += def.place.z * m;
    if (this.stirring) {
      const a = p * Math.PI * 2;
      pose.x += Math.cos(a) * def.stir * m;
      pose.z += Math.sin(a) * def.stir * 0.6 * m;
      pose.roll += Math.sin(a) * def.stir * 3 * m;
      return false;
    }
    // Up over `rise` of the stroke (easing to a stop at the top), then down, quickening, to land on the beat.
    const lift = p < def.rise ? smooth(p / def.rise) : 1 - ((p - def.rise) / (1 - def.rise)) ** 2;
    pose.y += lift * def.lift * m;
    pose.z -= lift * def.back * m;
    pose.pitch -= lift * def.tip * m;
    return landed;
  }

  private stir(recipe: string, e: Entity): boolean {
    let s = this.stirs.get(recipe);
    if (s === undefined) {
      const r = CONTENT.recipes[recipe];
      s = !!r?.heat && !(r && workMaterials(CONTENT, r, e).at);
      this.stirs.set(recipe, s);
    }
    return s;
  }
}
