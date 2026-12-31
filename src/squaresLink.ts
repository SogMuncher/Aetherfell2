// The keys that try trees in whole squares (Video setting `squareTrees`): one turns them on and off, one steps how big the squares are, and a line on the screen says which it is
import type { SettingsStore } from './settings';
import { SQUARE_SIZES } from './settings/videoSettings';

const OFF = '0';
let last: string = '67';
let tried = false;
/** Does what key `a` asks. */
export function squaresKey(settings: SettingsStore, a: 'squares' | 'squareSize'): void {
  tried = true;
  const now = settings.str('squareTrees');
  if (now !== OFF) last = now;
  if (a === 'squares') settings.set('squareTrees', now === OFF ? last : OFF);
  else settings.set('squareTrees', now === OFF ? last : (SQUARE_SIZES[(SQUARE_SIZES.findIndex((s) => s.value === now) + 1) % SQUARE_SIZES.length]?.value ?? last));
}
/** What the line on the screen says (empty: never tried, so nothing). */
export function squaresLine(settings: SettingsStore): string {
  const size = SQUARE_SIZES.find((s) => s.value === settings.str('squareTrees'));
  return size ? `Trees: new, ${size.label.toLowerCase()} squares  (F6 old, F7 size)` : tried ? 'Trees: old  (F6 new)' : '';
}
