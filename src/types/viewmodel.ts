// The first-person view: the held item's pose and swings, your hands and arm, eating, and a burning head's fire
import type { SwingDir } from './input';
import type { Surface } from './art';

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
/** How a hand is closed: `curl` of each finger (index to little, 0 straight .. 1 a tight fist), `spread` 0..1 fanned apart, `thumb` 0 out to the side .. 1 wrapped over the fingers. */
export interface HandShape {
  curl: readonly number[];
  spread: number;
  thumb: number;
}
export type HandShapeId = 'fist' | 'grip' | 'open' | 'rest' | 'claw' | 'cup';
/** A free hand's way of being held: `fingers` the way the knuckles point from the wrist, `back` the way the back of the hand faces (the right hand's, mirrored for the left), and its shape. */
export interface HandGestureDef {
  fingers: { x: number; y: number; z: number };
  back: { x: number; y: number; z: number };
  shape: HandShapeId;
}
export type HandGesture = 'punch' | 'rest' | 'guard' | 'cast' | 'release' | 'fizzle' | 'work' | 'reach' | 'hold';
/** How a hand closes round a thing held: square across the palm, or diagonally (at most `slant` rad) when it points on along the forearm; the wrist bends at most `bend` rad toward the palm or the back of the hand; closed as `shape`. */
export interface HandGripDef {
  slant: number;
  bend: number;
  shape: HandShapeId;
}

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
   * slants it, and how much its far end shrinks. `long`: a picture spanning more than a metre (a halberd) is drawn larger by its metres to this power. One picture width is `side` x metres^`long` m, for its width and its length alike.
   */
  warp: { side: number; flat: number; shear: number; taper: number; long: number };
  rest: HandPose;
  /** At rest with something that hangs from the hand by its top (ItemLook.hangs). */
  hangs: HandPose;
  guard: HandPose;
  /** A guard held toward a side moves the hand that way (x per unit right, y per unit up) and rolls the blade across it. */
  guardSide: { x: number; y: number; roll: number };
  /** The thrust's path (render/entities/viewPose.ts): the neutral blow, and the wind-up held while the view is still. */
  thrust: SwingArcDef;
  /**
   * Every cut is made from this, at any analog angle, by the way the blade moves on screen (render/entities/viewArc.ts):
   * hand, blade and forearm swing as one stiff piece round `pivot` (the body's turn), the hand at `hit` in front, the
   * blade `lead` rad ahead of straight out from it (0: hilt toward you, point away), the forearm trailing it; `sweep` = rad drawn back before the hit and carried on after it (each
   * under PI). Its flat is twisted `roll.side` by sideways motion and `roll.down` by up/down motion. Angles near up blend into the thrust.
   */
  cut: {
    /** The pivot: `side` m toward where the cut goes, `back` m ahead of the eye, `drop` m off the eye's plane toward the shoulder. */
    side: number;
    back: number;
    drop: number;
    /** Hand to pivot (m). */
    reach: number;
    sweep: { from: number; to: number };
    /** Share (0..1) of the way from the blade's line round to the shoulder the forearm runs, at least `wrist` rad off the line. */
    low: number;
    wrist: number;
    /** Rad a thrust's forearm runs above the blade's line (nearly on it, as a real arm stabs). */
    stab: number;
    /** The most (0..1) the forearm points back toward the eye. */
    face: number;
    lead: number;
    roll: { side: number; down: number };
  };
  /**
   * How it moves between poses: `aim` and `home` are how fast (1/s) it settles on the wound-up pose while you
   * turn the mouse, and back to rest after a blow; `snap` = how late the blow gathers speed (power of its ease from the wind-up into the hit); `ready` = where on the arc (0 = drawn back off the view, 1 = the hit) the hand waits, in view, while you aim; `draw` = how much further back (share of the arc) a full
   * charge draws it; `windReach` = how far (radians) past the thrust's radius the view must turn from where the blow began to
   * wind fully into a cut; `hold` = how far (m) at most the hand reaches back toward where the blow began; `lag` = how far the tip trails the hand into the blow and whips past it after;
   * `whip` = how far the tip runs ahead of the hand after the hit; `edge` (0..1) = how much of the blade's turn after the hit the
   * arm carries (the wrist holding its angle, the edge in line with the cut), reached `settle` of the way into the follow-through; `turn` = how many times the arm's own turn round the pivot the blade turns
   * through it (shoulder and elbow together sweep it further than the hand's path alone);
   * `through` = share of the recovery spent following through; `tapWind` = share of a quick tap spent drawing back;
   * `lead` = rad the knuckles may turn off the leading edge in a locked blow; `cock` = rad the wrist cocks the tip back in a cut's wind-up (`rest` of it before any charge, all at full charge), let go late into the hit, and flung `past` rad on after it;
   * `ease` = seconds over which the way home after the follow-through picks up speed (so the blade never jerks back from a standstill); a cut, ended out of view, comes home up from below (`stow.pose`) instead of back along its path.
   */
  motion: { aim: number; home: number; ready: number; snap: number; draw: number; lag: number; whip: number; edge: number; settle: number; turn: number; through: number; tapWind: number; windReach: number; hold: number; ease: number; square: number; lead: number; cock: { back: number; rest: number; past: number } };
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
   * hand stays `away` below the view unless it has something to do: at `work` holding the piece you work, at `cast` while you gather a spell (glowing `glow` of its
   * size, more as it readies, trembling `shiver` m when nearly ready);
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
     * end of the forearm (whose line starts `inHand` of its length inside the hand), cut where nearer the eye than `near` m. The wrist tips the hand at most `ulnar` rad toward the little finger and `radial` toward the thumb; the forearm thins away from `fade.from` to `fade.to` of its length. Only hand and forearm show:
     * past the elbow the forearm runs straight on `past` m, out of view; swung round to spare the wrist (lockBlade), the elbow keeps `clear` m from the eye. The hand is gloved: a plain `glove` (colour 0xRRGGBB, texture) whose cuff covers `cuff` of the forearm
     * below your `sleeve` colour slot, all painted on a grid `texels` cells from the hand's middle to its knuckles in flat bands of brightness `tones`; what you wear on `region` covers
     * arm and hand instead, its own parts (bands, plates, studs) laid on as on your body.
     */
    arm: { shoulder: { x: number; y: number; z: number }; upper: number; fore: number; past: number; clear: number; bend: { x: number; y: number; z: number }; wrist: number; elbow: number; inHand: number; near: number; ulnar: number; radial: number; fade: { from: number; to: number }; sleeve: string; glove: { rgb: number; surface: Surface }; cuff: number; texels: number; tones: readonly number[]; region: string };
    work: { x: number; y: number; z: number };
    cast: { x: number; y: number; z: number };
    away: { x: number; y: number; z: number };
    rest: { x: number; y: number; z: number };
    climb: { x: number; y: number; z: number; reach: number; grip: number };
    /**
     * The hand itself (render/entities/handRig.ts), jointed in 3D: shapes it can close into, eased between at `shapeRate`/s; how it closes round a thing held, by the
     * held thing's form (gear form, else the picture's form, else `default`); a free hand's gestures. A thing held runs through the hand `hold.y` sizes toward the
     * wrist from the knuckles and `hold.z` sizes in front of them (toward the palm side).
     */
    shapes: Readonly<Record<HandShapeId, HandShape>>;
    shapeRate: number;
    grips: Readonly<Record<string, HandGripDef>> & { default: HandGripDef };
    gestures: Readonly<Record<HandGesture, HandGestureDef>>;
    hold: { y: number; z: number };
    release: { push: { x: number; y: number; z: number }; time: number; snap: number; flare: number; judder: number };
    /**
     * Eating or drinking (render/entities/viewEat.ts): the thing's picture, `size` m across, comes up in the other hand
     * from `from` to `to` over `rise` of `time` s, leans `lean` rad and tips `tip` rad more toward you, and goes down over `fall`.
     */
    eat: BringDef;
    take: BringDef;
    /** The runebook raised (render/entities/viewRunes.ts): `time` x `rise` s to come up or go down, tipped `tip` rad open toward you. */
    book: BringDef;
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
  /** A piece you place: the hand pushes it `push` m out and `dip` m down onto its spot, then springs back. */
  place: { push: number; dip: number };
  /**
   * A blow caught on your guard throws the item the way that strike travelled: a jolt per way of swinging
   * (m/s on screen x / y / depth, rad/s of roll), times base + charge x `charge` + damage / `damage` (at most `cap`);
   * `shove` adds the blow's own push turned into the view. A parry jolts `parry` times as hard; flashes scale by `flash`/`parryFlash`.
   */
  block: { dirs: Readonly<Partial<Record<SwingDir, { x: number; y: number; z: number; roll: number }>>>; base: number; charge: number; damage: number; cap: number; shove: number; parry: number; flash: number; parryFlash: number };
  /** Sheathing and drawing (R): seconds for the whole move, and the pose at the hip the item dips to between. */
  stow: { time: number; pose: HandPose };
  /**
   * A launcher in hand (a bow): held at `rest`, raised and drawn toward `drawn` as the blow is wound up (it trembles once
   * full, `strain`), and `kick`ed when let go. The nocked shaft lies from `cheek` (m from the eye) to the grip, its point
   * `ahead` m past the grip undrawn, none at full draw, drawn `thin` of its picture's width.
   */
  shoot: { rest: HandPose; drawn: HandPose; strain: number; kick: number; cheek: { x: number; y: number; z: number }; ahead: number; thin: number };
  /** Throwing what is held (G): it is shown flung out by (`x`, `y`, `z`) m, tipped `pitch` rad, over `time` s, then gone. */
  fling: { x: number; y: number; z: number; pitch: number; time: number };
  /** Afloat, what is held hangs `low` of the way to the hip (eased at `ease`/s), out of the strokes, coming up at `up`/s when you swing, guard or wind up. */
  swim: { low: number; ease: number; up: number };
  /**
   * A fast sweep leaves a crescent behind the blade: how many seconds it remembers, the tip speed (screen heights per second) it begins at,
   * and its strength. It runs from the tip in to `root` of the way to the hand, narrowing as it ages to `tail` of that width; `fade` = how
   * fast it fades with age (power); `body` = its inner glow, `edge` = a brighter band `width` of the way in along the tip's own path.
   * Each step of the tip is cut into pieces about `bend` screen heights long (at most `pieces`) so the curve stays round at any frame rate.
   * What a blow drags after it (see `bite`) is painted over it at `smear` strength, and a fully smeared trail lasts `linger` times as long.
   */
  trail: { time: number; from: number; strength: number; root: number; tail: number; fade: number; body: number; edge: { width: number; strength: number }; bend: number; pieces: number; smear: number; linger: number };
  /** A gleam that runs from the grip to the tip as a blow lands its swing: over `time` s, `size` screen heights across, at `strength`. */
  glint: { time: number; size: number; strength: number };
  /** The flash, sparks and shock that mark a blow: how long they last (s), how many sparks per unit of power, how far they fly (screen heights). */
  impact: { flash: number; sparks: number; fly: number; gravity: number };
  /**
   * How a blow you land meets what it struck: a body that bleeds (`flesh`), caught on a guard (`hard`), else its material,
   * `soft` to `hard` by its hardness. `colour` = what the trail drags after the blow (packed; null: the material's own dust,
   * none if it has none), `smear` = how much of the trail it takes over, fading over `time` s; `drops`/`sparks` = how many fly
   * off the tip as it cuts on; `sink` = how far (m) the blade presses on into it while the blow is held (hitstop), `shake` =
   * how hard (m) it trembles there; `drag` = how slowly it cuts on through after (0..1); `ring` = how hard the weapon rings
   * back (times the usual). `body`: the struck body trembles `shake` m side to side, `hz` a second, while the blow holds it.
   */
  bite: { flesh: BiteLook; soft: BiteLook; hard: BiteLook; body: { shake: number; hz: number } };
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

/** One kind of meeting between a blade and what it struck (ViewmodelDef['bite']). */
export interface BiteLook {
  colour: number | null;
  smear: number;
  time: number;
  drops: number;
  sparks: number;
  sink: number;
  shake: number;
  drag: number;
  ring: number;
}
