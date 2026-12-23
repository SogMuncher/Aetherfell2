// The held item in first person: its picture warped along the swing paths, sheathing, trail, impact flash and flame.
import type { Entity, HandPose, SimEvent, SimState, SwingDir } from '../../types';
import { CONTENT, actorHandling, chargeTicks, heldLight, itemDef, lookDrag, spellFor, thingDef } from '../../content';
import type { Env, LightMap } from '../lighting';
import type { Surface } from '../vfx/glow';
import { VIEW_ART, heldSprite, warpPoints } from './spriteWarp';
import { ViewStains } from './viewStains';
import { drawHeld, projectWarp, heldWarp } from './viewHeld';
import type { WarpPoints } from './spriteWarp';
import { ViewKick } from './viewKick';
import { ViewInertia } from './viewInertia';
import { ViewHands } from './viewHands';
import { ViewRunes } from './viewRunes';
import { armLook } from './viewArm';
import { ViewSwap } from './viewSwap';
import { ViewWork } from './viewWork';
import { ViewSwingFx, type SwingColours } from './viewSwingFx';
import { ViewBreath } from './viewBreath';
import { itemWorldSize } from './itemArt';
import { flightStrip } from './flightStrip';
import { drawNock } from './viewNock';
import { ViewMotes } from './viewFx';
import { ViewFlame } from './viewFlame';
import { arcAt, fromHand, mix, settle, smooth, swingIn, toHand } from './viewPose';
import { arcFor, followThrough, lockBlade, lockTo, type BladeLock } from './viewArc';
import { ViewBite } from './viewBite';
import type { Pose3, SwingStart } from './viewPose';
import type { ViewFrame } from './viewFrame';

/**
 * The item in your hand: its flat item picture (itemArt.ts), tilted, foreshortened, slanted and
 * tapered by the swing's pose so it reads as 3D motion (spriteWarp.ts), with a swing trail, hit
 * flashes and sparks. One animation for every held item, torches included. All numbers are in
 * content/viewmodel.ts; the flame (viewFlame.ts) from the item's light and content/viewmodel.ts `flame`, sparks from the world's effect table.
 */

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export type { ViewFrame } from './viewFrame';

export class ViewModel {
  private readonly pts: WarpPoints = { tip: { x: 0, y: 0 }, mid: { x: 0, y: 0 }, hand: { x: 0, y: 0 } };
  private readonly motes = new ViewMotes();
  private readonly fire = new ViewFlame();
  /** The pose being shown (settles toward where the hand should be), and where the current swing set off from. */
  private cur: Pose3 | null = null;
  private start: SwingStart | null = null;
  private cock0 = 0;
  private swingAngle: number | null = null;
  /** While winding up: the way the blade leans (screen x / y) times how far into it, following the turning view smoothly. */
  private swingT = 0;
  /** While winding up: how far along the arc the hand is aiming (below 0 = drawn back past the start) and how drawn back it is (0..1). */
  private aimS = 0;
  private drawn = 0;
  /** Remembered tip and ribbon-start positions on screen, newest last. */
  private readonly fx = new ViewSwingFx();
  /** Whether this swing has been let go yet, and seconds since the hand last stopped following through. */
  private let = false;
  /** The blow's follow-through has ended and the hand was taken round below to come home. */
  private under = false;
  private homeT = 1;
  private readonly light = new Float32Array(3);
  private readonly kick = new ViewKick();
  private readonly inertia = new ViewInertia();
  private readonly hands = new ViewHands();
  private readonly runes = new ViewRunes();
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
  private readonly stains = new ViewStains();
  /** The forearm's way the grip holds through a blow (see lockBlade). */
  private readonly wrist = { x: 0, y: 0, z: 0, k: 0 };
  private readonly lock: BladeLock = { k: 0, n: [0, 1, 0], sweep: 0, p: [0, 0, 0], roll: 0, d: [0, 0, 1], f: [0, 0, -1], c: 0 };
  /** The sweep's turn axis and how much it counts, for the edge and knuckles leading (viewHeld). */
  private readonly edge = { x: 0, y: 1, z: 0, k: 0, s: 0 };
  private readonly bite = new ViewBite();

  /** Remembers blows you land so the next frames can flash, throw sparks and kick the weapon. */
  onEvent(e: SimEvent, state: SimState, localId: number | null): void {
    if (localId === null) return;
    const me = state.entities.get(localId);
    if (!me?.actor) return;
    this.stains.onEvent(e, state, localId);
    const ring = this.bite.onEvent(e, state, localId)?.ring ?? 1;
    // Only your own swings ring the item (a hit with a way of swinging); a thrown thing landing or breaking does not.
    if (e.type === 'hit' && e.source === localId && e.dir) {
      // Heavier blows (longer hitstop) ring harder.
      this.kick.landed(clamp((e.power ?? 0) + Math.min(0.6, e.damage / 40) + (e.hold ?? 0) * 0.08, 0, 1.4) * ring);
    } else if (e.type === 'hit' && e.target === localId && (e.blocked || e.parried)) {
      this.kick.caught(e, me.angle);
    } else if (e.type === 'placed' && e.entity === localId && !e.course) {
      this.kick.setDown();
    } else if (e.type === 'strike' && e.source === localId) {
      this.kick.landed(clamp(e.power, 0, 1.2) * ring);
    } else if (e.type === 'thrown' && state.entities.get(e.entity)?.thrownBy === localId) {
      this.swap.onThrown();
    } else if (e.type === 'spellCast' || e.type === 'fizzle' || e.type === 'consumed' || e.type === 'pickup') {
      this.hands.onEvent(e, localId, CONTENT.viewmodel.hands);
    } else if (e.type === 'equip' && e.entity === localId) {
      this.fx.clear();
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
      this.fx.clear();
      this.lastTip = null;
    }
    const held = heldLight(CONTENT, e);
    const ch = CONTENT.rules.combat.charge;
    // A solid blow holds still for its hitstop.
    const frozen = (e.freeze ?? 0) > 0;
    const al = frozen ? 0 : f.alpha;
    this.bite.step(dt, frozen);

    // --- Where the hand is: along the swing's arc (content/viewmodel.ts), settling smoothly between poses.
    const mo = vm.motion;
    // How fast the view turns (radians/s): it drags the item behind it.
    const dyaw = Math.atan2(Math.sin(f.yaw - this.lastYaw), Math.cos(f.yaw - this.lastYaw)) / dt;
    const dpit = (f.pitch - this.lastPitch) / dt;
    this.lastYaw = f.yaw;
    this.lastPitch = f.pitch;
    // A launcher is held and drawn its own way (content/viewmodel.ts `shoot`), never swung along an arc.
    const bow = item?.weapon?.shoots;
    const ga = a.guardAngle;
    const gp = a.guard && ga !== null && ga !== undefined ? { ...vm.guard, x: vm.guard.x + Math.cos(ga) * vm.guardSide.x, y: vm.guard.y - Math.sin(ga) * vm.guardSide.y, roll: vm.guard.roll + Math.cos(ga) * vm.guardSide.roll } : vm.guard;
    const rest = fromHand(bow ? vm.shoot.rest : a.guard ? gp : item?.look?.hangs ? vm.hangs : vm.rest);
    let nockDraw = -1;
    const cur = this.cur ?? (this.cur = { ...rest });
    let shake = 0;
    let glow = 0;
    const sw = a.swing;
    const c = a.charge;
    if (bow && (sw || c)) {
      this.start = null;
      this.aimS = 0;
      this.lock.k *= Math.exp(-mo.home * dt);
      if (c) {
        const full = chargeTicks(CONTENT, actorHandling(CONTENT, thingDef(CONTENT, e.def), a.weapon), c.angle);
        const frac = Math.min(1, (c.t + al) / Math.max(1, full));
        settle(cur, mix(rest, fromHand(vm.shoot.drawn), smooth(frac)), mo.aim, dt);
        shake = c.full ? vm.shoot.strain * (1 + Math.min(2, (c.t - full) / 20)) : 0;
        nockDraw = frac;
        this.swingT = -1;
      } else if (sw) {
        // Let go: the bow jumps in the hand, then comes down to be set again.
        if (this.swingT < 0 || sw.t < this.swingT) this.kick.knock(vm.shoot.kick);
        this.swingT = sw.t;
        settle(cur, rest, mo.home, dt);
      }
    } else if (sw) {
      const arc = arcFor(vm, sw.angle);
      // A new swing sets off from wherever the hand was.
      if (!this.start || sw.angle !== this.swingAngle || sw.t < this.swingT) {
        this.start = { pose: { ...cur }, s0: this.aimS, drawn: this.drawn };
        this.cock0 = this.lock.c;
        this.let = false;
        this.under = false;
        this.bite.done();
      }
      this.swingAngle = sw.angle;
      this.swingT = sw.t;
      const at = sw.t + al;
      const after = (at - sw.strikeAt) / Math.max(1, sw.recover - sw.strikeAt);
      if (at >= sw.strikeAt && !this.let) {
        this.let = true;
        this.fx.release(vm);
      }
      this.homeT = arc && after < mo.through ? 0 : this.homeT + dt;
      const through = !!arc && (at < sw.strikeAt || after < mo.through);
      lockTo(vm, arc, this.lock, through ? mo.square : 0, mo.aim, dt);
      const u = at / Math.max(1, sw.strikeAt);
      // Uncocked late, as the hand's own speed comes, so the tip whips out through the hit.
      this.lock.c = u < 1 ? this.cock0 * (1 - Math.pow(u, mo.snap)) : -mo.cock.past * smooth(Math.min(1, after / mo.through));
      if (arc && at < sw.strikeAt) Object.assign(cur, swingIn(arc, this.start, at / Math.max(1, sw.strikeAt), mo.tapWind, mo.lag, mo.snap));
      // Cutting on through what it met drags the first of the follow-through.
      else if (arc && after < mo.through) followThrough(vm, arc, Math.pow(after / mo.through, 1 + this.bite.drag()), cur);
      else {
        // A cut ends out of view: going home back along its path would read as the arm bouncing back.
        if (!this.under && this.lock.sweep > 0.5) {
          Object.assign(cur, fromHand(vm.stow.pose));
          this.fx.clear();
          this.lastTip = null;
        }
        this.under = true;
        settle(cur, rest, mo.home * smooth(this.homeT / mo.ease), dt);
      }
      glow = sw.power * (1 - Math.min(1, sw.t / Math.max(1, sw.recover)));
    } else {
      this.bite.done();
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
        this.aimS = mo.ready * this.lock.sweep - mo.draw * frac;
        this.lock.c = mo.cock.back * this.drawn * (mo.cock.rest + (1 - mo.cock.rest) * frac);
        const goal = mix(rest, arcAt(arc, this.aimS), this.drawn);
        if (back) {
          goal.x += Math.cos(back.angle) * reach * this.drawn;
          goal.y -= Math.sin(back.angle) * reach * this.drawn;
        }
        settle(cur, goal, mo.aim, dt);
        lockTo(vm, arc, this.lock, mo.square * this.drawn, mo.aim, dt);
        shake = frac * 0.006 + (c.full ? 0.004 : 0);
        glow = c.full ? 0.6 + 0.4 * Math.sin((c.t + al) * 0.9) : frac * 0.35;
      } else {
        // Home after a blow speeds up from a standstill rather than jerking back.
        this.homeT += dt;
        this.lock.k *= Math.exp(-mo.home * dt);
        settle(cur, rest, a.guard ? mo.aim : mo.home * Math.max(0.15, smooth(this.homeT / mo.ease)), dt);
      }
    }
    // Changing what is held: down to the hip and the new thing back up.
    const low = f.swim && !sw && !c && !a.guard ? vm.swim.low : 0;
    this.swimMix += (low - this.swimMix) * (1 - Math.exp(-(low < this.swimMix ? vm.swim.up : vm.swim.ease) * dt));
    const dip = Math.max(this.swap.dip, smooth(this.hands.climb), this.swimMix);
    const locked = { ...cur };
    lockBlade(vm, locked, this.lock, this.wrist);
    this.edge.x = this.lock.n[0];
    this.edge.y = this.lock.n[1];
    this.edge.z = this.lock.n[2];
    this.edge.k = this.lock.k * this.lock.sweep;
    if (this.edge.k <= 0.5) this.edge.s = 0;
    const pose: HandPose = toHand(dip > 0 ? mix(locked, fromHand(vm.stow.pose), dip) : locked);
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
    const buzz = frozen ? this.bite.hold(pose, true, sw?.angle ?? 0) || 0.006 : shake;
    if (buzz) {
      pose.x += Math.sin(f.time * 90) * buzz;
      pose.y += Math.cos(f.time * 77) * buzz;
    }

    // --- Pose to picture: the same flat sprite, tilted and foreshortened so it reads as 3D.
    const light = this.light;
    lm.sample(e.pos.x, e.pos.y, e.z + 1.4, light);
    const metres = shown ? Math.max(1, itemWorldSize(itemDef(CONTENT, shown))) : 1;
    const warp = heldWarp(vm, W, H, pose, metres, env, light, held, glow, f.time, this.edge);
    const gx = warp.x;
    const gy = warp.y;
    const pts = this.pts;
    pts.tip.x = pts.mid.x = gx;
    pts.tip.y = pts.mid.y = gy;
    this.stains.step(shown, dt, env.rain * (1 - env.snow) > 0 && env.open, !!f.swim);
    const sprite = item && shown !== null ? this.stains.sprite(shown, heldSprite(shown, item)) : null;
    if (sprite) projectWarp(warp, sprite, pose, vm, H, metres, this.edge);
    const tx = (): number => pts.tip.x;
    const ty = (): number => pts.tip.y;
    // Measure first (the trail is painted under the item), then paint the item.
    if (sprite) warpPoints(sprite, warp, pts);
    // How fast the tip moves, in screen heights per second.
    if (sprite && this.lastTip) this.tipSpeed += (Math.hypot(tx() - this.lastTip.x, ty() - this.lastTip.y) / H / dt - this.tipSpeed) * (1 - Math.exp(-22 * dt));
    else this.tipSpeed = 0;
    if (sprite && this.lastTip) this.bite.fling(this.motes, tx(), ty(), (tx() - this.lastTip.x) / dt, (ty() - this.lastTip.y) / dt, H);
    this.lastTip = sprite ? { x: tx(), y: ty() } : null;
    if (frozen) this.tipSpeed *= 0.5;

    // --- The sweep behind a fast blade, under the item. A spell soaked into the weapon colours it and clings to the blade.
    const tr = vm.trail;
    const strength = clamp((this.tipSpeed - tr.from) / tr.from, 0, 1) * tr.strength * (frozen ? 0.5 : 1);
    const brand = e.actor?.brand ? spellFor(CONTENT, e.actor.brand.spell)?.look.motes : undefined;
    const colours: SwingColours = { tint: item?.weapon?.tint, brand, flame: held?.flame ? { g: held.g ?? 0.6, b: held.b ?? 0.3 } : null };
    if (sprite) this.fx.push(pts.tip, pts.hand ?? pts.mid, f.time, vm, this.bite.smear());
    this.fx.under(vp, strength, colours, vm, this.bite.colour());

    // --- The item itself, and the hand closed round it (warmed by its flame, which is drawn after).
    const look = armLook(e, vm.hands.arm);
    if (sprite) drawHeld(vp, sprite, warp, pts, pose, item, shown ?? '', look, vm, this.wrist, this.edge);
    const nocked = bow && nockDraw >= 0 ? a.inventory.find((st) => st.count > 0 && itemDef(CONTENT, st.id)?.ammo === bow.ammo)?.id : undefined;
    if (nocked && sprite) {
      // The point rests at the grip as it is drawn on screen (the hand's own place, not the pose's), and runs back past the cheek.
      const sh = vm.shoot;
      const g = pts.hand ?? pts.mid;
      const F = vm.focal * H;
      const zt = pose.z + sh.ahead * (1 - smooth(nockDraw));
      const tip = { x: ((g.x - W / 2) * zt) / F, y: (-(g.y - H / 2) * zt) / F + 0.02, z: zt };
      const dx = tip.x - sh.cheek.x;
      const dy = tip.y - sh.cheek.y;
      const dz = tip.z - sh.cheek.z;
      const len = Math.max(1e-3, Math.hypot(dx, dy, dz));
      const L = flightStrip(nocked)?.length ?? 0.75;
      drawNock(vp, nocked, { x: tip.x - (dx / len) * L, y: tip.y - (dy / len) * L, z: tip.z - (dz / len) * L }, tip, vm.focal, sh.thin, warp.r, warp.g, warp.b);
    }

    // --- Light on top: the flame and its glow, a charged item's gleam.
    if (sprite && held?.flame) this.fire.paint(vp, pts.tip.x, pts.tip.y, warp.side / VIEW_ART, ((H / 200) * warp.side) / (H * 0.65), held, vm.flame, f.time, dt);
    else this.fire.reset();
    if (sprite && brand) this.motes.brand(vp, pts.mid, pts.tip, brand, f, dt, H);
    const kick = this.kick;
    const flash = kick.flash > 0 && (sprite || shown === null) ? kick.flash / Math.max(0.01, vm.impact.flash) : 0;
    if (sprite || flash > 0) this.fx.over(vp, pts.tip, pts.hand ?? pts.mid, sprite ? glow : 0, flash, kick.flashPower, colours, vm, dt);
    kick.flash = Math.max(0, kick.flash - dt);
    // Bare hands (nothing held, not hauling something in both arms), and the other hand raised to gather a spell.
    const bare = shown === null && a.holding == null;
    this.hands.draw(vp, { main: bare ? pose : null, guard: !!a.guard, still: !a.swing && !a.guard && !a.charge, work: this.work.mix, climbing: !!p.climbing, eyeZ: f.eye.z, book: this.runes.busy, channel: a.sheet.channel ?? null, moved, look, r: warp.r, g: warp.g, b: warp.b, dt, time: f.time }, vm.hands, vm.focal);
    this.runes.draw(vp, e, f, vm.hands.book, vm.focal, warp, moved, look);
    this.motes.fx(vp, dt, H);
  }
}

export type { SwingDir };
