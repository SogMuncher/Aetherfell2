// Whether a cart is being pulled right now, by someone who is there and still has hold of it
import type { Entity, SimState } from '../types';

/** Whoever died, left the game or went to another realm let go of it, whatever the cart still says. */
export function isTowed(state: SimState, cart: Entity): boolean {
  const by = cart.towedBy === undefined ? undefined : state.entities.get(cart.towedBy);
  return !!by && !by.dead && by.actor?.towing === cart.id;
}
