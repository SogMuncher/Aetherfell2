// Headless checks: one against one, a traveller can see every blow coming in time to parry it, and a wound-up blow of theirs often lands though the foe still guards, backs off and strikes back
import type { Entity, SimEvent } from '../src/types';
import { shapeByte } from '../src/types';
import { shapeId } from '../src/content/shapes';
import { tileCode } from '../src/content/tiles';
import { CONTENT, chargeTicks, actorHandling, dirAngle, thingDef } from '../src/content';
import { nextSeq, check, failures, hearOut, spawner, world } from './smokeKit';
import { emptyInput, type InputSnapshot } from '../src/types';

/** Ticks a person takes to see a blow begin and answer it (0.3 s). */
const REACT = 6;
/** What each fighter holds (null: its own teeth and claws). */
const FOES: readonly [string, string | null][] = [
  ['raider', 'gear:dagger:iron:common'], ['raider', 'gear:spear:iron:common'], ['raider', 'gear:axe:iron:common'], ['guard', 'gear:sword:iron:common'], ['wolf', null], ['bear', null],
];

for (const raised of [false, true]) {
  const where = raised ? 'on a 3D floor' : 'on the ground';
  const { sim, me } = world();
  let z = me.z;
  if (raised) {
    const z0 = Math.floor(me.z) + 2;
    for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) sim.state.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, shapeByte(shapeId('cube'), 0), tileCode('stoneWall'));
    z = z0 + 1;
  }
  const home = { x: me.pos.x, y: me.pos.y };
  me.hp = me.maxHp = 1e7;
  if (me.player) me.player.cheats = { ...me.player.cheats, endless: true };
  const face = (e: Entity): number => Math.atan2(e.pos.y - me.pos.y, e.pos.x - me.pos.x);
  /** Looking at its middle, not over a low beast. */
  const down = (e: Entity, d: number): number => Math.atan2(thingDef(CONTENT, e.def).body.height * 0.6 - 1.6 + e.z - me.z, Math.max(0.8, d));
  const step = (input: Partial<InputSnapshot>): SimEvent[] => {
    sim.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(nextSeq(), 0), ...input } });
    const ev = sim.step() as unknown as SimEvent[] | undefined;
    hearOut(sim);
    return ev ?? [];
  };
  const foe = (kind: string, weapon: string | null): Entity => {
    for (const o of [...sim.state.entities.values()]) if (!o.player) sim.state.entities.delete(o.id);
    Object.assign(me.pos, home);
    Object.assign(me.prev, home);
    me.z = me.prevZ = z;
    me.status = {};
    // (Rested, with a whole sword: they press one who is winded, or whose blade broke in the last bout.)
    if (me.actor) {
      Object.assign(me.actor, { swing: null, charge: null, guard: null, weapon: 'gear:sword:iron:common' });
      me.actor.sheet.stamina = me.actor.sheet.maxStamina;
    }
    const e = spawner(sim).spawn(kind, me.pos.x + 4, me.pos.y, { z, prevZ: z });
    e.hp = e.maxHp = 1e7;
    e.angle = Math.PI;
    if (e.ai) e.ai.feels = { ...(e.ai.feels ?? {}), [me.id]: -1 };
    if (e.actor) {
      if (weapon) e.actor.weapon = weapon;
      e.actor.inventory = [];
      e.actor.lastAttacker = me.id;
    }
    return e;
  };

  let quickest = Infinity;
  let blows = 0;
  let landed = 0;
  let parried = 0;
  let tries = 0;
  let hits = 0;
  let wound = 0;
  for (const [kind, weapon] of raised ? FOES.filter((_, i) => i % 2 === 1) : FOES) {
    // Standing still, guard put up toward the side the blow is seen to come from, a person's time after it is let go.
    let e = foe(kind, weapon);
    const was = [blows, landed, parried, tries, hits];
    const leads: number[] = [];
    let seen = 0;
    let yaw = 0;
    let drag = { yaw: 0, pitch: 0 };
    for (let t = 0; t < 900; t++) {
      const sw = e.actor?.swing;
      if (!sw || sw.struck) {
        seen = 0;
        yaw = face(e);
      } else if (++seen === 1) {
        blows++;
        leads.push(sw.strikeAt - sw.t);
        const side = Math.atan2(-Math.sin(sw.angle), Math.cos(sw.angle));
        drag = sw.dir === 'thrust' ? { yaw: 0, pitch: 0 } : { yaw: Math.cos(side) * 0.2, pitch: -Math.sin(side) * 0.2 };
      }
      // Waited for, once seen: up as the cut comes, a little early or late.
      const from = Math.max(REACT, (sw?.strikeAt ?? 0) - 4 + (blows % 3) - 1);
      const up = seen > from;
      const more = seen > from + 1 ? 1 : 0;
      for (const ev of step({ yaw: yaw + drag.yaw * more, pitch: drag.pitch * more, block: up })) {
        if (ev.type !== 'hit' || ev.source !== e.id || ev.target !== me.id) continue;
        landed++;
        if (ev.parried) parried++;
      }
      if (t % 40 === 0) me.kb = undefined;
    }
    quickest = Math.min(quickest, ...leads);

    // Walking at it with a blow wound up, let go once full and in reach.
    e = foe(kind, weapon);
    let on = false;
    let reachless = 0;
    let begun = 0;
    let foeBlows = 0;
    for (let t = 0; t < 1500; t++) {
      const d = Math.hypot(e.pos.x - me.pos.x, e.pos.y - me.pos.y);
      const c = me.actor?.charge;
      if (c?.t === 1) {
        begun++;
        wound++;
      }
      const full = !!c && c.t >= chargeTicks(CONTENT, me.actor ? actorHandling(CONTENT, thingDef(CONTENT, me.def), me.actor.weapon) : null, dirAngle('thrust'));
      // Knocked out of it: begin again.
      if (on && reachless++ > 2 && !c) on = false;
      else if (!on && !me.actor?.swing && !c && d < 3.5) {
        on = true;
        reachless = 0;
      }
      if (on && full && (d < 2 || reachless > 60)) {
        on = false;
        tries++;
      }
      for (const ev of step({ yaw: face(e), pitch: down(e, d), forward: d > 1.4 ? 1 : 0, attack: on })) if (ev.type === 'hit' && ev.source === e.id) foeBlows++; else if (ev.type === 'hit' && ev.source === me.id && ev.target === e.id && (ev.power ?? 0) > 0.6 && !ev.parried && !ev.blocked) hits++;
    }
    // Tapping away at it: quick blows alone do not keep it from ever striking.
    e = foe(kind, weapon);
    let tapped = 0;
    if (me.player) me.player.cheats = { ...me.player.cheats, endless: false };
    let tapHurt = 0;
    for (let t = 0; t < 600; t++) {
      const d = Math.hypot(e.pos.x - me.pos.x, e.pos.y - me.pos.y);
      for (const ev of step({ yaw: face(e), pitch: down(e, d), forward: d > 1.4 ? 1 : 0, attack: d < 2.2 && t % 4 < 2 })) if (ev.type === 'hit' && ev.source === e.id) tapHurt++; else if (ev.type === 'hit' && ev.source === me.id) tapped++;
    }
    if (me.player) me.player.cheats = { ...me.player.cheats, endless: true };
    const [b0, l0, p0, t0, h0] = was;
    console.log(`     ${kind} ${weapon ?? ''}: ${blows - b0} blows, quickest ${Math.min(...leads)} ticks, ${landed - l0} met you, ${parried - p0} parried; charged: ${hits - h0} clean of ${tries - t0} let go, ${begun} begun, hit ${foeBlows} times meanwhile; tapping: ${tapped} landed, hit ${tapHurt} times`);
  }
  // A mind of its own: slow to see a blow begun as people are, and it takes its risks when they are worth it.
  let soonest = Infinity;
  let answers = 0;
  for (let i = 0; i < 24; i++) {
    const e = foe('raider', 'gear:axe:iron:common');
    e.pos.x = e.prev.x = me.pos.x + 2.2;
    for (let t = 0; t < 8; t++) step({ yaw: face(e) });
    for (let t = 0; t < 20; t++) {
      step({ yaw: face(e), attack: true });
      const c = me.actor?.charge;
      if (!c || !e.ai?.answer || e.ai.answer.how === 'open' || sim.state.tick < e.ai.answer.at) continue;
      soonest = Math.min(soonest, t + 1);
      answers++;
      break;
    }
  }
  check(`it answers a wound-up blow, but no quicker than a person could (${where})`, answers > 3 && soonest >= 5, `${answers} of 24, soonest after ${soonest} ticks`);
  const strikes = (mine: number, yours: number): number => {
    const e = foe('raider', 'gear:axe:iron:common');
    let n = 0;
    // (Of middling nerve: a born coward or daredevil would tell of itself, not of the fight.)
    if (e.ai) e.ai.likes = { ...thingDef(CONTENT, e.def).mind?.likes };
    for (let t = 0; t < 700; t++) {
      // (Breath and health held where they are; no draught to drink, nowhere to hide.)
      if (e.actor) e.actor.sheet.stamina = e.actor.sheet.maxStamina * mine;
      e.hp = e.maxHp * Math.max(0.55, mine);
      // (Nor heartened by how easily a dummy is hit.)
      delete e.ai?.morale;
      me.hp = me.maxHp * yours;
      for (const ev of step({ yaw: face(e) })) if (ev.type === 'swing' && ev.entity === e.id) n++;
    }
    me.hp = me.maxHp;
    return n;
  };
  const shy = strikes(0.5, 1);
  const sure = strikes(1, 0.3);
  check(`tired and hurt it holds back, with the upper hand it presses (${where})`, sure > shy * 1.3 && shy > 0, `${shy} blows against ${sure}`);
  check(`every blow shows long enough to answer (${where})`, quickest > REACT + 1, `quickest ${quickest} ticks`);
  check(`blows still come and still reach (${where})`, landed > 40, `${landed} of ${blows}`);
  check(`most blows can be parried on sight (${where})`, parried > landed * 0.7, `${parried} of ${landed}`);
  check(`a wound-up blow often lands clean, not always (${where})`, hits > wound * 0.35 && hits < wound * 0.85, `${hits} of ${wound} begun, ${tries} let go`);
}
if (failures()) throw new Error(`${failures()} duel check(s) failed`);
