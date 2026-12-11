// Room sound: rays from the listener size up the space round them (echo, early reflections off the real walls) and test walls between a sound and the ear
import type { Entity, MatterAccess } from '../types';

/** One kind of space the echo can sound like; the mix blends the two nearest by the space's size. */
interface Space {
  /** Typical distance (m) from the listener to the walls/ceiling of this kind of space. */
  size: number;
  /** Seconds for the echo to die away. */
  seconds: number;
  /** Seconds before the first reflection. */
  predelay: number;
  /** How quickly the tail loses its highs (0 bright .. 1 dull). */
  dark: number;
  level: number;
}

const SPACES: readonly Space[] = [
  { size: 2.5, seconds: 0.4, predelay: 0.003, dark: 0.35, level: 0.5 },
  { size: 8, seconds: 1.3, predelay: 0.012, dark: 0.45, level: 0.65 },
  { size: 22, seconds: 3.6, predelay: 0.035, dark: 0.6, level: 0.85 },
  { size: 45, seconds: 6.5, predelay: 0.06, dark: 0.72, level: 0.95 },
];

/** Early reflections: the first echoes off the nearest walls, timed and placed from where the probe rays hit. */
const REFLECT = {
  taps: 8,
  /** Level of a tap at the wall's distance d: level / (1 + d / falloff). */
  level: 0.5,
  falloff: 5,
  /** Walls soak up the highs (Hz). */
  tone: 4500,
  /** Seconds the taps take to follow a moving listener. */
  glide: 0.12,
};

/** Underground every space is rock: it sounds this much bigger and holds its echo longer. */
const DEEP = { size: 1.35, wet: 1.15 };

/** A sound's way to the ear: from the head to the source's body, and round its sides / over its top when that is shut. */
const OCCLUDE = { head: 1.6, body: 1, around: 1.6, over: 2.5, leak: 0.5 };

const PROBE = {
  /** Rays reach this far (m); a ray that gets this far counts as open air. */
  far: 40,
  /** Seconds between probes. */
  every: 0.3,
  /** Rays around the horizon, and around a ring looking up. */
  around: 12,
  up: 8,
  /** Upward ring's angle above the horizon. */
  tilt: 0.75,
  /** How much walls (around) and a roof (overhead) count toward being enclosed. */
  walls: 0.55,
  roof: 0.45,
  /** Seconds the echo takes to settle on a new space. */
  glide: 0.5,
};

export class RoomVerb {
  /** Sounds send here; how much comes back depends on the space. */
  readonly input: GainNode;
  private readonly sends: GainNode[] = [];
  private readonly taps: { delay: DelayNode; gain: GainNode; pan: StereoPannerNode }[] = [];
  private timer = 0;
  /** 0 open air .. 1 sealed in, and the size (m) of the space, for the console and checks. */
  readonly now = { enclosed: 0, size: 0 };

  constructor(private readonly ctx: AudioContext, out: AudioNode) {
    this.input = ctx.createGain();
    for (const s of SPACES) {
      const send = ctx.createGain();
      send.gain.value = 0;
      const conv = ctx.createConvolver();
      conv.buffer = this.impulse(s);
      this.input.connect(send);
      send.connect(conv);
      conv.connect(out);
      this.sends.push(send);
    }
    for (let i = 0; i < REFLECT.taps; i++) {
      const delay = ctx.createDelay(0.5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = REFLECT.tone;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      this.input.connect(delay);
      delay.connect(lp);
      lp.connect(gain);
      gain.connect(pan);
      pan.connect(out);
      this.taps.push({ delay, gain, pan });
    }
  }

  /** Re-probes the space a few times a second and glides the echo toward it. */
  update(dt: number, me: Entity, matter: Pick<MatterAccess, 'reach'>, closedWorld: boolean): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = PROBE.every;
    const { enclosed, size, walls } = probe(me, matter, closedWorld);
    this.now.enclosed = enclosed;
    this.now.size = size;
    const wet = Math.pow(enclosed, 1.3) * (closedWorld ? DEEP.wet : 1);
    const w = blend(closedWorld ? size * DEEP.size : size);
    const t = this.ctx.currentTime;
    this.sends.forEach((g, i) => g.gain.setTargetAtTime(wet * (w[i] ?? 0), t, PROBE.glide));
    const near = [...walls].sort((a, b) => a.d - b.d);
    this.taps.forEach((tap, i) => {
      const h = near[i];
      tap.gain.gain.setTargetAtTime(h ? (REFLECT.level * Math.sqrt(enclosed)) / (1 + h.d / REFLECT.falloff) : 0, t, REFLECT.glide);
      if (!h) return;
      tap.delay.delayTime.setTargetAtTime(Math.min(0.45, (2 * h.d) / 343), t, REFLECT.glide);
      tap.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, h.right)), t, REFLECT.glide);
    });
  }

  /** Decorrelated stereo noise dying away, darker as it goes, with a few early reflections off near walls. */
  private impulse(s: Space): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const n = Math.floor(rate * (s.seconds + s.predelay));
    const buf = this.ctx.createBuffer(2, n, rate);
    const pre = Math.floor(rate * s.predelay);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / rate;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - s.dark * 0.6 * Math.min(1, t / s.seconds));
        d[i] = lp * Math.exp((-6.9 * t) / s.seconds) * Math.min(1, (i - pre) / 200);
      }
      for (let k = 1; k <= 6; k++) {
        const at = pre + Math.floor(((s.size * (0.6 + Math.random() * 1.4) * k) / 343) * rate * 0.5);
        if (at < n) d[at] = (d[at] ?? 0) + (Math.random() < 0.5 ? -1 : 1) * (0.5 / k);
      }
      let e = 0;
      for (let i = 0; i < n; i++) e += (d[i] ?? 0) ** 2;
      const norm = s.level / Math.sqrt(Math.max(1e-9, e));
      for (let i = 0; i < n; i++) d[i] = (d[i] ?? 0) * norm;
    }
    return buf;
  }
}

/** How enclosed the listener is and how big the space is, from rays cast around and above the head. */
export function probe(
  me: Entity,
  matter: Pick<MatterAccess, 'reach'>,
  closedWorld: boolean,
): { enclosed: number; size: number; walls: { d: number; right: number }[] } {
  const x = me.pos.x;
  const y = me.pos.y;
  const z = me.z + 1.6;
  let wallHits = 0;
  let roofHits = 0;
  let sum = 0;
  let hits = 0;
  const walls: { d: number; right: number }[] = [];
  const ray = (dx: number, dy: number, dz: number): boolean => {
    const r = matter.reach(x, y, z, x + dx * PROBE.far, y + dy * PROBE.far, z + dz * PROBE.far);
    if (r < 1) walls.push({ d: r * PROBE.far, right: Math.sin(Math.atan2(dy, dx) - me.angle) * Math.hypot(dx, dy) });
    // Below, the world is shut in even where the rock lies past the rays' reach.
    if (r >= 1 && !closedWorld) return false;
    sum += r * PROBE.far;
    hits++;
    return true;
  };
  for (let i = 0; i < PROBE.around; i++) {
    const a = (i / PROBE.around) * Math.PI * 2;
    if (ray(Math.cos(a), Math.sin(a), 0)) wallHits++;
  }
  const c = Math.cos(PROBE.tilt);
  for (let i = 0; i < PROBE.up; i++) {
    const a = ((i + 0.5) / PROBE.up) * Math.PI * 2;
    if (ray(Math.cos(a) * c, Math.sin(a) * c, Math.sin(PROBE.tilt))) roofHits++;
  }
  if (ray(0, 0, 1)) roofHits++;
  const enclosed = (wallHits / PROBE.around) * PROBE.walls + (roofHits / (PROBE.up + 1)) * PROBE.roof;
  return { enclosed, size: hits ? sum / hits : PROBE.far, walls };
}

/**
 * How clear the way is from the listener's head to a sound (1 clear .. 0 shut off). When the straight line is blocked,
 * each way round its sides or over its top that is open lets some of it through, as sound bends round corners and doors.
 */
export function openness(matter: Pick<MatterAccess, 'reach'>, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number): number {
  const hz = lz + OCCLUDE.head;
  const bz = sz + OCCLUDE.body;
  if (matter.reach(lx, ly, hz, sx, sy, bz) >= 1) return 1;
  const l = Math.hypot(sx - lx, sy - ly) || 1;
  const px = (-(sy - ly) / l) * OCCLUDE.around;
  const py = ((sx - lx) / l) * OCCLUDE.around;
  let n = 0;
  if (matter.reach(lx, ly, hz, sx + px, sy + py, bz) >= 1) n++;
  if (matter.reach(lx, ly, hz, sx - px, sy - py, bz) >= 1) n++;
  if (matter.reach(lx, ly, hz, sx, sy, bz + OCCLUDE.over) >= 1) n++;
  return (OCCLUDE.leak * n) / 3;
}

/** Weights of each space for a size: the two nearest (by ratio) share it. */
function blend(size: number): number[] {
  const w = SPACES.map(() => 0);
  const first = SPACES[0];
  const lastIdx = SPACES.length - 1;
  if (!first || size <= first.size) {
    w[0] = 1;
    return w;
  }
  for (let i = 0; i < lastIdx; i++) {
    const a = SPACES[i];
    const b = SPACES[i + 1];
    if (a && b && size <= b.size) {
      const t = Math.log(size / a.size) / Math.log(b.size / a.size);
      w[i] = Math.cos((t * Math.PI) / 2);
      w[i + 1] = Math.sin((t * Math.PI) / 2);
      return w;
    }
  }
  w[lastIdx] = 1;
  return w;
}
