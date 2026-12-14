/** World motes that are not spells: fire, smoke, sparks, splashes, blood, dust, frost glitter. */
import type { SimEvent } from './events';
import type { SwingDir } from './input';
import type { Surface } from './art';
export type ParticleKind = 'crumb' | 'flame' | 'smoke' | 'spark' | 'water' | 'magic' | 'blood' | 'dust' | 'leaf' | 'frost';

export const PARTICLE_KINDS: readonly ParticleKind[] = ['crumb', 'flame', 'smoke', 'spark', 'water', 'magic', 'blood', 'dust', 'leaf', 'frost'];

/**
 * How one kind of particle moves, lands and fades (content/particles.ts). Every particle in the game is a square pixel
 * moved by the one particle system (render/vfx/motes.ts) from these numbers; the crumble's pixels are the `crumb` kind.
 */
export interface ParticleDef {
  /** Share of gravity pulling it down: 1 falls like a stone, 0 floats, below 0 rises like heat. */
  weight: number;
  /** Per second: how fast it takes on the wind's speed (0 = the wind can't move it). */
  wind: number;
  /** Per second: how fast it takes on a passing push's speed (a blade, a spell, a blast, a body going by: render/vfx/moteGusts.ts). */
  gust: number;
  /** Per second: speed lost to the air in every direction (0 = keeps flying). */
  drag: number;
  /** Turns per second it curls around the vertical, and random flutter in m/s. */
  swirl: number;
  jitter: number;
  /** Hits floors, walls and ceilings (ground tiles and 3D cells alike). */
  collide: boolean;
  /** Hitting a floor: share of the fall speed kept upward; a wall or ceiling: share kept going back off it. */
  bounce: number;
  wall: number;
  /** On every hit it skitters sideways by this share of the hit speed. */
  scatter: number;
  /** Slower than this (m/s) it stops bouncing and slides, losing `slide` of its speed a second, then lies still. */
  rest: number;
  slide: number;
  /** Share of the wind it still feels while on a floor: light things skitter on in a strong wind, the rest settle. */
  roll: number;
  /** Its life runs while it flies (false: only once it is down on a floor, like the crumble's pixels). */
  ageInAir: boolean;
  /** Once it touches a floor it has at most this many seconds left (drops soak in, sparks die). None: lives on. */
  landLife?: number;
  /** Share of its life over which it dissolves in a dither at the end. */
  fade: number;
  /** 1 hides what is behind it; less lets it show through (a dither, or fainter light for shining ones). */
  opacity: number;
  /** Largest size an effect may give it, in pixels (all particles are whole pixels of one size). */
  pixels: number;
  /** Drawn as a streak along its flight: the last this many seconds of its path (a spark's or a drop's motion trail). None: one square. */
  streak?: number;
  /** Multiplies its birth colour to get the colour it dies in. */
  dim: readonly [number, number, number];
}

/** A burst of motes (content/effects.ts). */
export interface BurstDef {
  kind: ParticleKind;
  /** Motes in one burst (continuous effects make one at a time). */
  count: number;
  /** How fast they fly out, m/s. */
  speed: number;
  /** 0xRRGGBB. */
  colour: number;
  /** Each mote is a random mix between colour and this. */
  colourTo?: number;
  /** Shines in the dark. */
  glow?: boolean;
  /** Seconds. */
  life: number;
  /** Metres. */
  size: number;
}

/**
 * A small puff of a content/effects.ts burst when something happens: a door swung, a chest opened, a fire gone out. One row per
 * burst; an event may have several rows. The burst sits at the event's x, y (a tile's middle with `tile`), or at its entity.
 */
export interface EventPuffDef {
  on: SimEvent['type'];
  /** A row of content/effects.ts. */
  burst: string;
  /** The event's x, y name a tile: the puff is at its middle. */
  tile?: boolean;
  /** Metres over the ground (or over a 3D cell's floor, or the entity's feet) where it starts. */
  z: number;
  /** At the entity's hand (in front of it at this height) instead of at x, y. */
  hand?: number;
  /** Starts anywhere in a box this wide (m) and this tall, not at one point: dust along a door's foot, not out of its middle. */
  spread?: number;
  tall?: number;
  /** Scale the burst's count and speed. */
  count?: number;
  speed?: number;
  /** Share of events that puff (many tiles thawing at once need not all drip). */
  chance?: number;
}

/**
 * Where the hand is and how the held item points, in metres in front of the eye (x right, y up, z forward).
 * `lean` tips it sideways (+ = to the right), `pitch` turns its tip away from you (0 = straight up,
 * 1.57 = straight ahead, 3.14 = straight down), `roll` twists its flat, `reach` scales it. The item's flat
 * picture is warped to match (render/entities/spriteWarp.ts).
 */
export interface HandPose {
  x: number;
  y: number;
  z: number;
  lean: number;
  pitch: number;
  roll: number;
  reach: number;
}

/** One moment of a swing: where the hand is (m from the eye, x right, y up, z forward), where the blade points (need not be unit length), and the twist of its flat. */
export interface ArcKey {
  at: readonly [number, number, number];
  d: readonly [number, number, number];
  roll: number;
}

/**
 * A swing as a path: the hand curves about `pivot` (m from the eye) while the blade turns from `from`
 * (drawn back) through `hit` (the moment it lands) to `to` (end of the follow-through), always the short way round.
 */
export interface SwingArcDef {
  pivot: readonly [number, number, number];
  from: ArcKey;
  hit: ArcKey;
  to: ArcKey;
}

/** The first-person held item (content/viewmodel.ts): poses for every swing, and how it moves and reacts. */
/** The other hand bringing a thing up (eating, picking up): from `from` to `to` (m) and back over `time` s, `rise` and `fall` of it moving, `size` m across, tipped `lean` rad and `tip` more at the top. */
export interface BringDef {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  size: number;
  time: number;
  rise: number;
  fall: number;
  lean: number;
  tip: number;
}

export interface ViewmodelDef {
  /** Focal length in screen heights (smaller = the item looks farther off and flatter). */
  focal: number;
  /**
   * How the flat picture is warped: its width in metres, the narrowest its flat gets when twisted edge-on, how much a twist
   * slants it, and how much its far end shrinks. `long`: a picture spanning more than a metre (a halberd) is drawn larger by its metres to this power.
   */
  warp: { side: number; flat: number; shear: number; taper: number; long: number };
  rest: HandPose;
  guard: HandPose;
  /** The thrust's path (render/entities/viewPose.ts): the neutral blow, and the wind-up held while the view is still. */
  thrust: SwingArcDef;
  /**
   * Every cut is made from this, at any analog angle, by the way the blade moves on screen (render/entities/viewArc.ts):
   * the hand at the hit (`hit`), travelling `travel` m along the cut either side and pulled in `sink` m at both ends,
   * curving about a pivot `back` m behind it (and `drop` m below it for a chop). The blade points [along the cut, ahead,
   * up] at drawn back, hit and follow-through (`up` counts only for downward cuts, which hold the blade up longer), its
   * flat twisted `roll.side` by sideways motion and `roll.down` by up/down motion. Angles near up blend into the thrust.
   */
  cut: {
    hit: readonly [number, number, number];
    travel: number;
    sink: number;
    back: number;
    drop: number;
    blade: { from: readonly [number, number, number]; hit: readonly [number, number, number]; to: readonly [number, number, number] };
    roll: { side: number; down: number };
  };
  /**
   * How it moves between poses: `aim` and `home` are how fast (1/s) it settles on the wound-up pose while you
   * turn the mouse, and back to rest after a blow; `draw` = how much further back (share of the arc) a full
   * charge draws it; `windReach` = how far (radians) past the thrust's radius the view must turn from where the blow began to
   * wind fully into a cut; `hold` = how far (m) at most the hand reaches back toward where the blow began; `lag` = how far the tip trails the hand into the blow and whips past it after;
   * `through` = share of the recovery spent following through; `tapWind` = share of a quick tap spent drawing back;
   * `ease` = seconds over which the way home after the follow-through picks up speed (so the blade never jerks back from a standstill).
   */
  motion: { aim: number; home: number; draw: number; lag: number; through: number; tapWind: number; windReach: number; hold: number; ease: number };
  /** The hand dips when carrying something in the other. */
  carry: { y: number };
  /**
   * Walking, breathing and turning move the weapon: metres of travel, and how fast it catches up with the view. Below
   * `winded.from` of your stamina the breath grows up to `depth` times deeper and `rate` times quicker (on top), easing at `ease`/s.
   */
  sway: { walk: number; breath: number; turn: number; follow: number; winded: { from: number; depth: number; rate: number; ease: number } };
  /**
   * The item's weight (render/entities/viewInertia.ts): a change of your eye's speed swings it the other way, `side`,
   * `up` and `ahead` m per m/s (screen right, up, depth), on a spring (`stiff`, `damp`) back to the pose, never over
   * `most` m; `tilt` rad of roll per m it is left aside; a jump of over `reset` m (a door) is ignored. Walking steadily moves nothing.
   */
  inertia: { side: number; up: number; ahead: number; stiff: number; damp: number; most: number; tilt: number; reset: number };
  /**
   * Bare hands (render/entities/viewHands.ts): fists `size` m from middle to knuckles, in your own skin, on your arm (`arm`). The other (left)
   * hand waits at `off` (at `offGuard` with your guard up, at `work` holding the piece you work), rises to `cast` while you gather a spell (glowing `glow` of its
   * size, more as it readies, trembling `shiver` m when nearly ready) and goes `away` below the view when an item is held;
   * it moves there at `follow`/s. Places are like a HandPose's: m right, up and ahead of the eye. The bare right fist
   * rises by `rest` while no swing, guard or charge is under way, so it sits in view rather than at the bottom edge.
   * Holding a chain, what is held goes down and both fists grip it at `climb` (each `x` m either side), reaching
   * `reach` m up and down in turn, one hand's pull every `grip` m climbed. Letting a spell go shoves the hand out by
   * `release.push` (out in `snap` of `time` s, then back) with its glow flared `flare` times; a fizzle judders it `judder` m.
   */
  hands: {
    size: number;
    /**
     * Your arm behind each hand (render/entities/viewArm.ts): from the right `shoulder` (m right, up, ahead of the eye; the
     * left mirrored) the `upper` arm and the `fore`arm (m), the elbow bending toward `bend`, `wrist`/`elbow` m thick at each
     * end of the forearm (whose line starts `inHand` of its length inside the hand), cut where nearer the eye than `near` m. Its colours are your body's `skin` and `sleeve` colour
     * slots, a plain sleeve showing `cuff` of the forearm bare, all painted on a grid `texels` cells from the hand's middle to its knuckles; what you wear on `region` covers it instead, its own parts
     * (bands, plates, studs) laid on as on your body, and a piece of a texture in `overHand` reaches that share over the back of the hand.
     */
    arm: { shoulder: { x: number; y: number; z: number }; upper: number; fore: number; bend: { x: number; y: number; z: number }; wrist: number; elbow: number; inHand: number; near: number; skin: string; sleeve: string; cuff: number; texels: number; region: string; overHand: Readonly<Partial<Record<Surface, number>>> };
    off: { x: number; y: number; z: number };
    offGuard: { x: number; y: number; z: number };
    work: { x: number; y: number; z: number };
    cast: { x: number; y: number; z: number };
    away: { x: number; y: number; z: number };
    rest: { x: number; y: number; z: number };
    climb: { x: number; y: number; z: number; reach: number; grip: number };
    release: { push: { x: number; y: number; z: number }; time: number; snap: number; flare: number; judder: number };
    /**
     * Eating or drinking (render/entities/viewEat.ts): the thing's picture, `size` m across, comes up in the other hand
     * from `from` to `to` over `rise` of `time` s, leans `lean` rad and tips `tip` rad more toward you, and goes down over `fall`.
     */
    eat: BringDef;
    take: BringDef;
    follow: number;
    glow: number;
    shiver: number;
  };
  /** While you swing or wind up, the walk's bob on the hand fades out (and back in after) at this rate (1/s). */
  bobFade: number;
  /**
   * Working a recipe (render/entities/viewWork.ts): the hand moves by `place` toward the work, and each stroke lifts it
   * `lift` m (drawn `back` m and tipped up `tip` rad) over `rise` of the stroke, then brings it down on the beat, ringing
   * it by `ring`; over a fire it stirs `stir` m round instead. Eases in and out at `ease`/s; `pause` s without
   * progress (stepped away) counts as stopped.
   */
  work: { place: { x: number; y: number; z: number }; lift: number; back: number; tip: number; rise: number; ring: number; stir: number; ease: number; pause: number };
  /** Blows ring through the weapon: spring stiffness and damping, how far a blow kicks it back (metres) and twists it (radians). */
  kick: { stiff: number; damp: number; push: number; twist: number };
  /**
   * A blow caught on your guard throws the item the way that strike travelled: a jolt per way of swinging
   * (m/s on screen x / y / depth, rad/s of roll), times base + charge x `charge` + damage / `damage` (at most `cap`);
   * `shove` adds the blow's own push turned into the view. A parry jolts `parry` times as hard; flashes scale by `flash`/`parryFlash`.
   */
  block: { dirs: Readonly<Partial<Record<SwingDir, { x: number; y: number; z: number; roll: number }>>>; base: number; charge: number; damage: number; cap: number; shove: number; parry: number; flash: number; parryFlash: number };
  /** Sheathing and drawing (R): seconds for the whole move, and the pose at the hip the item dips to between. */
  stow: { time: number; pose: HandPose };
  /** Throwing what is held (G): it is shown flung out by (`x`, `y`, `z`) m, tipped `pitch` rad, over `time` s, then gone. */
  fling: { x: number; y: number; z: number; pitch: number; time: number };
  /** Afloat, what is held hangs `low` of the way to the hip (eased at `ease`/s), out of the strokes, coming up at `up`/s when you swing, guard or wind up. */
  swim: { low: number; ease: number; up: number };
  /**
   * A fast sweep leaves a crescent behind the blade: how many seconds it remembers, the tip speed (screen heights per second) it begins at,
   * and its strength. It runs from the tip in to `root` of the way to the hand, narrowing as it ages to `tail` of that width; `fade` = how
   * fast it fades with age (power); `body` = its inner glow, `edge` = a brighter band `width` of the way in along the tip's own path.
   * Each step of the tip is cut into pieces about `bend` screen heights long (at most `pieces`) so the curve stays round at any frame rate.
   */
  trail: { time: number; from: number; strength: number; root: number; tail: number; fade: number; body: number; edge: { width: number; strength: number }; bend: number; pieces: number };
  /** A gleam that runs from the grip to the tip as a blow lands its swing: over `time` s, `size` screen heights across, at `strength`. */
  glint: { time: number; size: number; strength: number };
  /** The flash, sparks and shock that mark a blow: how long they last (s), how many sparks per unit of power, how far they fly (screen heights). */
  impact: { flash: number; sparks: number; fly: number; gravity: number };
  /** A held torch's fire (render/entities/viewFlame.ts). */
  flame: ViewFlameDef;
}

/**
 * A burning head's fire in first person. Sizes are in units of the held picture (about 1/200 of the screen at its usual size).
 * It is `height` tall and `width` across its widest, both trembling by `flicker`; it swings `sway.amount` of its height to the
 * side `sway.hz` times a second. Moving the head drags its tip back by the head's speed x `drag` seconds (speed smoothed at
 * `follow`/s), at most `most` heights; dragged all the way it grows `stretch` longer, `thin` narrower, and its middle stays
 * `bend` of a height nearer upright. Its edges lick (`lick.waves` waves up its height, running at `lick.speed`, `lick.depth`
 * deep); above `fork.from` of its height it parts into tongues `fork.depth` deep, wavering at `fork.wobble`. Heat falls `cool`
 * from head to tip and picks the colour: the first of `bands` whose `heat` it reaches (hottest first), at `alpha`. `halo` is
 * the light round it; `cinders` a second fly up at `rise`, `spread` to the sides, living `life` [shortest, longest] seconds.
 */
export interface ViewFlameDef {
  height: number;
  width: number;
  flicker: number;
  sway: { hz: number; amount: number };
  drag: number;
  follow: number;
  most: number;
  stretch: number;
  thin: number;
  bend: number;
  lick: { waves: number; speed: number; depth: number };
  fork: { from: number; depth: number; wobble: number };
  cool: number;
  bands: readonly { heat: number; colour: number; alpha: number }[];
  halo: { size: number; strength: number };
  cinders: { rate: number; rise: number; spread: number; life: readonly [number, number] };
}

/** How your own view moves in first person (content/viewFeel.ts): shake and flinch from blows and landings. */
export interface ViewFeelDef {
  /**
   * Shake: `trauma` 0..1 (blows add to it, it falls `decay`/s; the shake shown eases up to it at `attack`/s) moves the view by smooth noise at `hz`, up to
   * `yaw`/`pitch`/`roll` radians at full trauma, scaled by trauma to the power `curve` (small jolts stay small).
   */
  shake: { hz: number; attack: number; decay: number; curve: number; yaw: number; pitch: number; roll: number };
  /**
   * Trauma added: per point of damage you take (at most `hurtCap` from one blow) and for a blow caught on your guard;
   * your own blow landing (`blow` + `blowPower` x its power, `kill`/`parried` on top); a blow of yours on something hard
   * close by (`strike` + `strikePower` x power, `recoil` when it bounces); a landing per m/s past `landFrom` (a plain jump
   * lands below it); and the least it holds while a blow is fully wound up (`charged`).
   */
  jolt: { hurt: number; hurtCap: number; blocked: number; blow: number; blowPower: number; kill: number; parried: number; strike: number; strikePower: number; recoil: number; land: number; landFrom: number; charged: number };
  /**
   * Flinch: a blow you take turns the view away from where it came (`perDamage` radians a point, at most `cap`, `roll`
   * of it as lean); a recoil off something hard snaps it up `recoil` rad; a spring (`stiff`, `damp`) brings it back.
   */
  flinch: { perDamage: number; cap: number; roll: number; recoil: number; stiff: number; damp: number };
  /**
   * Your own swing carries the view a little with it as it is let go (on the flinch's spring): `turn` rad/s the way the blade
   * moves (sideways and up or down), `roll` rad/s leaning into it, both times (`base` + the blow's charge).
   */
  swing: { turn: number; roll: number; base: number };
  /**
   * Where your eye rides (render/cameraEye.ts): `height` m over your feet (`downed` when knocked out, the view rolled `downedRoll` rad onto its side), eased at `settle`/s.
   * Walking bobs it: lowest at each footfall (one every `stride` m), `bob` m deep and `side` m across at `ref` m/s, more
   * when faster (at most `most` times), easing in and out at `ease`/s. Landing faster than `land.from` m/s dips it
   * `land.base` m plus `land.per` m a m/s over (at most `land.cap`), sprung back. A step up rising faster than `step.rise`
   * m/s is taken in and eased away at `step.rate`/s, never faster than `step.most` m/s nor over `step.deepest` m behind (stairs
   * glide); a jump over `step.reset` m (a door, a wake) never is. Afloat, the eye rises and sinks `swim.tread` m
   * (`swim.still` times a second treading water, up to `swim.rate` swimming at `ref` m/s, `swim.stroke` m more) and
   * rolls `swim.side` m across with the strokes.
   */
  eye: {
    height: number;
    downed: number;
    downedRoll: number;
    settle: number;
    stride: number;
    bob: number;
    side: number;
    ref: number;
    most: number;
    ease: number;
    land: { from: number; base: number; per: number; cap: number; stiff: number; damp: number };
    step: { rise: number; rate: number; most: number; deepest: number; reset: number };
    swim: { tread: number; still: number; rate: number; stroke: number; side: number };
  };
}

/** A ring of bent air thrown out by an event (content/airWarps.ts): drawn by the post pass bending what is behind it. */
export interface AirRingDef {
  /** The event type it comes from (at its x, y, z; else its entity's place). */
  from: string;
  /** Widest the ring grows (m); a spell's blast times its burst radius. */
  size: number;
  /** Seconds it takes to spread and die. */
  last: number;
  /** Pixels it bends the picture at its start, for a ring about 30 px across on screen (smaller far off). */
  bend: number;
  /** Metres over the event's place (or its entity's feet). */
  height?: number;
  /** Only when this field of the event (power, speed, strength) is at least `at`. */
  over?: { field: string; at: number };
}

/** Air bent by heat and blasts, drawn in the post pass (render/vfx/airWarps.ts, gpu/gpuWarp.ts). */
export interface AirWarpDef {
  /** Most warps drawn at once (the shader's list). */
  most: number;
  /** Heat over big fires (burning ground and cells, campfires and hearths): the nearest `most` within `reach` m shimmer `tall` m up, `width` m each side, `bend` px. */
  heat: { most: number; reach: number; tall: number; width: number; bend: number };
  rings: readonly AirRingDef[];
  /** Share of the screen's height a warp may cover: it fades out from the first to the second, so heat or a blast right by the eye never bends the whole view. */
  fill: [number, number];
}
