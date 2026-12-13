// How fast this machine is against the one the checks' time budgets were set on, so a slower runner (a small CI box)
// gets as much more time as it needs and a time check fails only when the game itself got slower.

/** What `work` takes on the machine the budgets were set on (ms, the middle of several runs). */
const REFERENCE_MS = 6.5;

/** A fixed piece of work much like a game step: numbers, maps of things, text written and read. */
function work(): number {
  const things = new Map<number, { x: number; y: number; hp: number; name: string }>();
  let sum = 0;
  for (let i = 0; i < 4000; i++) things.set(i, { x: Math.sin(i) * 100, y: Math.cos(i) * 100, hp: i % 97, name: `thing ${i}` });
  for (let pass = 0; pass < 6; pass++) {
    for (const t of things.values()) {
      t.x += Math.cos(t.y * 0.01) * 0.5;
      t.y += Math.sin(t.x * 0.01) * 0.5;
      sum += Math.hypot(t.x, t.y);
    }
  }
  const text = JSON.stringify([...things.values()]);
  sum += (JSON.parse(text) as unknown[]).length;
  return sum;
}

let measured: number | null = null;

/**
 * How many times slower than the budgets' machine this one is (1 at least, 4 at most): multiply a check's ms budget by
 * it. The middle of seven runs, after one to warm up, so a busy moment does not count.
 */
export function slowness(): number {
  if (measured !== null) return measured;
  const clock = (globalThis as unknown as { performance: { now(): number } }).performance;
  const now = (): number => clock.now();
  work();
  const times: number[] = [];
  for (let i = 0; i < 7; i++) {
    const t = now();
    work();
    times.push(now() - t);
  }
  times.sort((a, b) => a - b);
  measured = Math.min(4, Math.max(1, (times[3] ?? REFERENCE_MS) / REFERENCE_MS));
  return measured;
}

/** A ms budget for this machine. */
export const msBudget = (ms: number): number => ms * slowness();
