// The held item in first person: its picture warped along the swing paths, sheathing, trail, impact flash and flame.
import type { Entity, HandPose, SimEvent, SimState, SwingDir } from '../../types';
import { CONTENT, actorHandling, chargeTicks, heldLight, itemDef, lookDrag, spellFor, thingDef } from '../../content';
import type { Env, LightMap } from '../lighting';
import { glowDisc, glowLine } from '../vfx/glow';
import type { Surface } from '../vfx/glow';
import { blitWarped, heldSprite, warpPoints } from './spriteWarp';
import type { Warp, WarpPoints } from './spriteWarp';
import { ViewKick } from './viewKick';
import { ViewInertia } from './viewInertia';
import { ViewHands } from './viewHands';
import { armLook, drawHand } from './viewArm';
import { ViewSwap } from './viewSwap';
import { ViewWork } from './viewWork';
import { ViewTrail } from './viewTrail';
import { ViewBreath } from './viewBreath';
import { itemWorldSize } from './itemArt';
import { ViewMotes } from './viewFx';
import { arcAt, fromHand, mix, settle, smooth, swingIn, swingOut, toHand } from './viewPose';
import { arcFor } from './viewArc';
import type { Pose3, SwingStart } from './viewPose';

/**
 * The item in your hand: its flat item picture (itemArt.ts), tilted, foreshortened, slanted and
 * tapered by the swing's pose so it reads as 3D motion (spriteWarp.ts), with a swing trail, hit
 * flashes and sparks. One animation for every held item, torches included. All numbers are in
 * content/viewmodel.ts; the flame comes from the item's light, sparks from the world's effect table.
 */

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface ViewFrame {
  yaw: number;
  pitch: number;
  /** The walk's phase (a footfall each half turn) and strength (0 still, 1 walking, more running). */
  bob: number;
  bobAmp: number;
  /** Your eye's place in the world without the walk's bob (the item's weight swings against its changes of speed). */
  eye: { x: number; y: number; z: number };
  /** 0..1 between sim ticks, for your own traveller. */
  alpha: number;
  dt: number;
  time: number;
  /** The wind where you are (m/s). */
  wind: { readonly x: number; readonly y: number };
  /** Afloat in deep water. */
  swim?: boolean;
}

export class ViewModel {
  private readonly pts: WarpPoints = { tip: { x: 0, y: 0 }, mid: { x: 0, y: 0 }, hand: { x: 0, y: 0 } };
  private readonly motes = new ViewMotes();
  /** The pose being shown (settles toward where the hand should be), and where the current swing set off from. */
  private cur: Pose3 | null = null;
  private start: SwingStart | null = null;
  private swingAngle: number | null = null;
  /** While winding up: the way the blade leans (screen x / y) times how far into it, following the turning view smoothly. */
  private swingT = 0;
  /** While winding up: how far along the arc the hand is aiming (below 0 = drawn back past the start) and how drawn back it is (0..1). */
  private aimS = 0;
  private drawn = 0;
  /** Remembered tip and ribbon-start positions on screen, newest last. */
  private readonly trail = new ViewTrail();
  private readonly light = new Float32Array(3);
  private readonly kick = new ViewKick();
  private readonly inertia = new ViewInertia();
  private readonly hands = new ViewHands();
  /** How much of the walk's bob the hand shows: none mid-swing, eased back after. */
  private walkMix = 1;
  private swimMix = 0;
  private readonly breath = new ViewBreath();
  private readonly swap = new ViewSwap();
  private readonly work = new ViewWork();
  private swayX = 0;
  private swayY = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private away = false;
  private tipSpeed = 0;
  private lastTip: { x: number; y: number } | null = null;
  private lastWeapon: string | null | undefined = undefined;

  /** Remembers blows you land so the next frames can flash, throw sparks and kick the weapon. */
  onEvent(e: SimEvent, state: SimState, localId: number | null): void {
    if (localId === null) return;
    const me = state.entities.get(localId);
    if (!me?.actor) return;
    // Only your own swings ring the item (a hit with a way of swinging); a thrown thing landing or breaking does not.
    if (e.type === 'hit' && e.source === localId && e.dir) {
      // Heavier blows (longer hitstop) ring harder.
      this.kick.landed(clamp((e.power ?? 0) + Math.min(0.6, e.damage / 40) + (e.hold ?? 0) * 0.08, 0, 1.4));
    } else if (e.type === 'hit' && e.target === localId && (e.blocked || e.parried)) {
      this.kick.caught(e, me.angle);
    } else if (e.type === 'strike' && e.source === localId) {
      this.kick.landed(clamp(e.power, 0, 1.2));
    } else if (e.type === 'thrown' && state.entities.get(e.entity)?.thrownBy === localId) {
      this.swap.onThrown();
    } else if (e.type === 'spellCast' || e.type === 'fizzle' || e.type === 'consumed' || e.type === 'pickup') {
      this.hands.onEvent(e, localId, CONTENT.viewmodel.hands);
    } else if (e.type === 'equip' && e.entity === localId) {
      this.trail.clear();
      this.lastTip = null;
      this.swap.onEquip(e, this.lastWeapon);
    }
  }

  draw(vp: Surface, e: Entity, env: Env, lm: LightMap, f: ViewFrame): void {
    const a = e.actor;
    const p = e.player;
    if (!a || !p) return;
    if (p.downed > 0 || p.gliding) {
      // Out of the hands for now: when they come back, what is held rises in, and the turn made meanwhile is no swing.
      this.away = true;
      this.lastYaw = f.yaw;
      this.lastPitch = f.pitch;
      return;
    }
    if (this.away) this.swap.raise();
    this.away = false;
    const vm = CONTENT.viewmodel;
    const W = vp.width;
    const H = vp.height;
    const dt = Math.max(0.0005, Math.min(0.1, f.dt));
    this.swap.step(dt, vm.stow.time, vm.fling.time);
    const shown = this.swap.shown(a.weapon);
    const item = shown === null ? null : itemDef(CONTENT, shown) ?? null;
    if (a.weapon !== this.lastWeapon) {
      this.lastWeapon = a.weapon;
      this.trail.clear();
      this.lastTip = null;
    }
    const held = heldLight(CONTENT, e);
    const ch = CONTENT.rules.combat.charge;
    // A solid blow holds still for its hitstop.
    const frozen = (e.freeze ?? 0) > 0;
    const al = frozen ? 0 : f.alpha;

    // --- Where the hand is: along the swing's arc (content/viewmodel.ts), settling smoothly between poses.
    const mo = vm.motion;
    // How fast the view turns (radians/s): it drags the item behind it.
    const dyaw = Math.atan2(Math.sin(f.yaw - this.lastYaw), Math.cos(f.yaw - this.lastYaw)) / dt;
    const dpit = (f.pitch - this.lastPitch) / dt;
    this.lastYaw = f.yaw;
    this.lastPitch = f.pitch;
    const rest = fromHand(a.guard ? vm.guard : vm.rest);
    const cur = this.cur ?? (this.cur = { ...rest });
    let shake = 0;
    let glow = 0;
    const sw = a.swing;
    const c = a.charge;
    if (sw) {
      const arc = arcFor(vm, sw.angle);
      // A new swing sets off from wherever the hand was.
      if (!this.start || sw.angle !== this.swingAngle || sw.t < this.swingT) this.start = { pose: { ...cur }, s0: this.aimS, drawn: this.drawn };
      this.swingAngle = sw.angle;
      this.swingT = sw.t;
      const at = sw.t + al;
      const after = (at - sw.strikeAt) / Math.max(1, sw.recover - sw.strikeAt);
      if (arc && at < sw.strikeAt) Object.assign(cur, swingIn(arc, this.start, at / Math.max(1, sw.strikeAt), mo.tapWind, mo.lag));
      else if (arc && after < mo.through) Object.assign(cur, swingOut(arc, after / mo.through, mo.lag));
      else settle(cur, rest, mo.home, dt);
      glow = sw.power * (1 - Math.min(1, sw.t / Math.max(1, sw.recover)));
    } else {
      this.start = null;
      this.aimS = 0;
      this.drawn = 0;
      if (c) {
        // Winding up: the item stays pointed where the view looked when the blow began, so turning the view away
        // draws it back into the cut that turn will make (drawn further the longer it is held). Near the start look
        // (or turned straight up) it is the thrust's wind-up; turned further it leans all the way into the cut.
        const d = c.look ? lookDrag(c.look.yaw, c.look.pitch, f.yaw, f.pitch) : null;
        const wind = d ? Math.max(0, Math.min(1, (d.dist - ch.aimRadius) / Math.max(1e-3, mo.windReach))) : 0;
        const arc = arcFor(vm, d && wind > 0 ? d.angle : c.angle, wind);
        // Where the start look now is on screen, from the eye: the hand reaches back toward it.
        const back = c.look ? lookDrag(f.yaw, f.pitch, c.look.yaw, c.look.pitch) : null;
        const reach = back ? Math.min(mo.hold, Math.tan(Math.min(1.2, back.dist)) * mo.hold * 3) : 0;
        const hd = actorHandling(CONTENT, thingDef(CONTENT, e.def), a.weapon);
        const full = chargeTicks(CONTENT, hd, c.angle);
        const frac = c.t <= ch.tap ? 0 : Math.min(1, (c.t + al - ch.tap) / Math.max(1, full - ch.tap));
        this.drawn = smooth((c.t + al) / 6);
        this.aimS = -mo.draw * frac;
        const goal = mix(rest, arcAt(arc, this.aimS), this.drawn);
        if (back) {
          goal.x += Math.cos(back.angle) * reach * this.drawn;
          goal.y -= Math.sin(back.angle) * reach * this.drawn;
        }
        settle(cur, goal, mo.aim, dt);
        shake = frac * 0.006 + (c.full ? 0.004 : 0);
        glow = c.full ? 0.6 + 0.4 * Math.sin((c.t + al) * 0.9) : frac * 0.35;
      } else {
        settle(cur, rest, a.guard ? mo.aim : mo.home, dt);
      }
    }
    // Changing what is held: down to the hip and the new thing back up.
    const low = f.swim && !sw && !c && !a.guard ? vm.swim.low : 0;
    this.swimMix += (low - this.swimMix) * (1 - Math.exp(-(low < this.swimMix ? vm.swim.up : vm.swim.ease) * dt));
    const dip = Math.max(this.swap.dip, smooth(this.hands.climb), this.swimMix);
    const pose: HandPose = toHand(dip > 0 ? mix(cur, fromHand(vm.stow.pose), dip) : cur);
    if (this.work.apply(pose, e, al, dt, vm.work)) this.kick.knock(vm.work.ring);
    this.swap.fling(pose, vm.fling);
    const base = { x: pose.x, y: pose.y, z: pose.z };
    const walk = Math.abs(Math.sin(f.bob));
    // Walking bobs the hand in a figure of eight (faded out while swinging, never cut); breathing lifts it, more when winded.
    this.walkMix += ((sw || c || a.working ? 0 : 1) - this.walkMix) * (1 - Math.exp(-vm.bobFade * dt));
    const bob = f.bobAmp * this.walkMix;
    pose.y += (walk - 0.4) * vm.sway.walk * bob + this.breath.step(dt, a.sheet.stamina / Math.max(1, a.sheet.maxStamina), vm.sway) * this.walkMix;
    pose.x += Math.sin(f.bob) * vm.sway.walk * 0.6 * bob;
    this.inertia.apply(pose, f.eye, f.yaw, dt, vm.inertia);
    if (e.actor?.holding != null) pose.y += vm.carry.y;
    // Turning the view drags the item behind it, then it catches up.
    const catchUp = 1 - Math.exp(-vm.sway.follow * dt);
    this.swayX += (clamp(dyaw * 0.012 * vm.sway.turn, -0.07, 0.07) - this.swayX) * catchUp;
    this.swayY += (clamp(-dpit * 0.012 * vm.sway.turn, -0.05, 0.05) - this.swayY) * catchUp;
    pose.x += this.swayX;
    pose.y += this.swayY;
    pose.roll += this.swayX * 2;
    const moved = { x: pose.x - base.x, y: pose.y - base.y, z: pose.z - base.z };
    // A blow rings through it (spring), and a held-still blow trembles.
    this.kick.apply(pose, dt);
    const buzz = frozen ? 0.006 : shake;
    if (buzz) {
      pose.x += Math.sin(f.time * 90) * buzz;
      pose.y += Math.cos(f.time * 77) * buzz;
    }

    // --- Pose to picture: the same flat sprite, tilted and foreshortened so it reads as 3D.
    const wv = vm.warp;
    const z = Math.max(0.15, pose.z);
    const sc = (vm.focal * H) / z;
    const gx = W / 2 + pose.x * sc;
    const gy = H / 2 - pose.y * sc;
    const light = this.light;
    lm.sample(e.pos.x, e.pos.y, e.z + 1.4, light);
    const flick = held ? 1 - held.flicker * 0.5 + Math.sin(f.time * 17) * held.flicker * 0.25 + Math.sin(f.time * 29) * held.flicker * 0.25 : 1;
    const lit = (amb: number, sun: number, l: number, own: number): number => Math.min(1.5, (Math.max(0.22, amb * 0.8 + l * 0.55) + sun * 0.3 + own * flick * 0.35));
    const warp: Warp = {
      x: gx,
      y: gy,
      side: wv.side * pose.reach * sc * (shown ? Math.max(1, itemWorldSize(itemDef(CONTENT, shown))) ** wv.long : 1),
      angle: pose.lean,
      along: Math.cos(pose.pitch),
      across: lerp(wv.flat, 1, Math.abs(Math.cos(pose.roll))),
      shear: Math.sin(pose.roll) * wv.shear,
      taper: Math.sin(pose.pitch) * wv.taper,
      r: lit(env.ambR, env.sunR, light[0] ?? 0, held?.r ?? 0),
      g: lit(env.ambG, env.sunG, light[1] ?? 0, held?.g ?? 0),
      b: lit(env.ambB, env.sunB, light[2] ?? 0, held?.b ?? 0),
      flare: glow,
    };
    const pts = this.pts;
    pts.tip.x = pts.mid.x = gx;
    pts.tip.y = pts.mid.y = gy;
    const sprite = item && shown !== null ? heldSprite(shown, item) : null;
    const tx = (): number => pts.tip.x;
    const ty = (): number => pts.tip.y;
    // Measure first (the trail is painted under the item), then paint the item.
    if (sprite) warpPoints(sprite, warp, pts);
    // How fast the tip moves, in screen heights per second.
    if (sprite && this.lastTip) this.tipSpeed += (Math.hypot(tx() - this.lastTip.x, ty() - this.lastTip.y) / H / dt - this.tipSpeed) * (1 - Math.exp(-22 * dt));
    else this.tipSpeed = 0;
    this.lastTip = sprite ? { x: tx(), y: ty() } : null;
    if (frozen) this.tipSpeed *= 0.5;

    // --- The ribbon behind a fast sweep, under the item.
    if (sprite) this.trail.push(tx(), ty(), pts.mid.x, pts.mid.y, f.time, vm.trail.time);
    const tr = vm.trail;
    const strength = clamp((this.tipSpeed - tr.from) / tr.from, 0, 1) * tr.strength * (frozen ? 0.5 : 1);
    // A spell soaked into the weapon colours its trail and its flash, and clings to the blade.
    const brand = e.actor?.brand ? spellFor(CONTENT, e.actor.brand.spell)?.look.motes : undefined;
    if (strength > 0.02) {
      const fire = held?.flame && !brand;
      const tc = brand?.core ?? item?.weapon?.tint ?? { r: 220, g: 220, b: 230 };
      const wl = brand ? 0.2 : 0.55;
      const cg = fire ? lerp(held?.g ?? 0.6, 1, 0.3) * 255 : lerp(tc.g, 255, wl);
      this.trail.paint(vp, strength, fire ? 255 : lerp(tc.r, 255, wl), cg, fire ? (held?.b ?? 0.3) * 255 : lerp(tc.b, 255, wl));
    }

    // --- The item itself, and the hand closed round it (warmed by its flame, which is drawn after).
    const look = armLook(e, vm.hands.arm);
    if (sprite) {
      blitWarped(vp, sprite, warp, pts);
      const h = pts.hand ?? pts.mid;
      const gl = Math.hypot(pts.tip.x - h.x, pts.tip.y - h.y);
      const grip = gl > 1 ? { x: (pts.tip.x - h.x) / gl, y: (pts.tip.y - h.y) / gl } : { x: Math.sin(pose.lean), y: -Math.cos(pose.lean) };
      drawHand(vp, pose, h.x, h.y, vm.hands.size * sc, 1, look, warp.r, warp.g, warp.b, grip);
    }

    // --- Light on top: the flame and its glow, a charged item's gleam.
    if (sprite && held?.flame) this.motes.flame(vp, pts.tip.x, pts.tip.y, warp.side / (H * 0.65), held, f, dt, H);
    if (sprite && brand) this.motes.brand(vp, pts.mid, pts.tip, brand, f, dt, H);
    if (glow > 0.05 && sprite) {
      const gr = item?.weapon?.tint ?? { r: 255, g: 220, b: 160 };
      glowDisc(vp, pts.tip.x, pts.tip.y, H * (0.02 + glow * 0.05), lerp(gr.r, 255, 0.5), lerp(gr.g, 255, 0.5), lerp(gr.b, 255, 0.4), 0.25 + glow * 0.4);
    }
    // A landed blow flashes where the weapon meets it: a bright core and a short star of streaks.
    const kick = this.kick;
    if (kick.flash > 0 && (sprite || shown === null)) {
      const k = Math.min(1.5, kick.flash / Math.max(0.01, vm.impact.flash));
      const r = H * (0.025 + Math.min(1.5, kick.flashPower) * 0.03) * (1.4 - k * 0.4);
      const ic = brand?.core ?? { r: 255, g: 236, b: 200 };
      const il = brand?.edge ?? { r: 255, g: 245, b: 220 };
      glowDisc(vp, pts.tip.x, pts.tip.y, r * (brand ? 2.6 : 1.8), ic.r, ic.g, ic.b, 0.35 * k);
      glowDisc(vp, pts.tip.x, pts.tip.y, r * 0.6, 255, 255, 255, 0.8 * k);
      for (let i = 0; i < 4; i++) {
        const an = i * 1.5708 + 0.4;
        glowLine(vp, pts.tip.x, pts.tip.y, pts.tip.x + Math.cos(an) * r * 2.4, pts.tip.y + Math.sin(an) * r * 2.4, il.r, il.g, il.b, 0.7 * k, 0.15);
      }
      kick.flash = Math.max(0, kick.flash - dt);
    }
    // Bare hands (nothing held, not hauling something in both arms), and the other hand raised to gather a spell.
    const bare = shown === null && a.holding == null;
    this.hands.draw(vp, { main: bare ? pose : null, guard: !!a.guard, still: !a.swing && !a.guard && !a.charge, work: this.work.mix, climbing: !!p.climbing, eyeZ: f.eye.z, channel: a.sheet.channel ?? null, moved, look, r: warp.r, g: warp.g, b: warp.b, dt, time: f.time }, vm.hands, vm.focal);
    this.motes.fx(vp, dt, H);
  }
}

export type { SwingDir };
