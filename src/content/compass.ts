// The way from one spot to another in words ("north-east")
import type { Vec2 } from '../types';

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

export function direction(from: Vec2, to: Vec2): string {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const i = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return COMPASS[i] ?? 'north';
}
