// CO-OP LINE: inputs survive a lossy fast road, updates continue from what is drawn, a ship and all aboard keep together for a guest
import { Simulation, createState } from '../src/sim';
import { isGuestMessage, snapshotFor } from '../src/net/messages';
import { GuestView } from '../src/net/prediction';
import type { Entity, EntitySnapshot, InputSnapshot } from '../src/types';
import { emptyInput } from '../src/types';

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}
function party(seed: number): Simulation {
  const sim = new Simulation(createState(seed));
  sim.enqueue({ type: 'join', playerId: 'local', name: 'Host' });
  sim.step();
  sim.enqueue({ type: 'join', playerId: 'friend', name: 'Friend' });
  sim.step();
  const w = sim.state.weather;
  w.wind = { x: 0, y: 0 };
  w.windTarget = { x: 0, y: 0 };
  w.nextShift = 1e9;
  return sim;
}
function body(sim: Simulation, id: string): Entity {
  const eid = sim.state.players[id];
  const e = eid !== undefined ? sim.state.entities.get(eid) : undefined;
  if (!e) throw new Error(`no ${id}`);
  return e;
}
const copy = (s: EntitySnapshot): EntitySnapshot => JSON.parse(JSON.stringify(s)) as EntitySnapshot;

// A friend walks while the fast road loses every other message: each carries the inputs before it, so the host plays every step.
function walk(lose: boolean): number {
  const host = party(5150);
  const f = body(host, 'friend');
  const x0 = f.pos.x;
  const y0 = f.pos.y;
  const recent: InputSnapshot[] = [];
  let hostSeq = 0;
  for (let t = 1; t <= 60; t++) {
    const input: InputSnapshot = { ...emptyInput(t, 0.4), forward: t <= 40 ? 1 : 0 };
    const msg: unknown = JSON.parse(JSON.stringify({ t: 'input', input, earlier: recent.slice() }));
    recent.push(input);
    if (recent.length > 3) recent.shift();
    if ((!lose || t % 2 === 0) && isGuestMessage(msg) && msg.t === 'input') {
      for (const i of [...(msg.earlier ?? []), msg.input]) host.enqueue({ type: 'input', playerId: 'friend', input: i });
    }
    host.enqueue({ type: 'input', playerId: 'local', input: emptyInput(++hostSeq) });
    host.step();
  }
  return Math.hypot(f.pos.x - x0, f.pos.y - y0);
}
{
  const sure = walk(false);
  const lossy = walk(true);
  check('half the movement messages lost: the host still walks the friend every step', sure > 5 && Math.abs(sure - lossy) < 0.01, `${sure.toFixed(2)} m vs ${lossy.toFixed(2)} m`);
  check('the input message with earlier inputs passes the checks, a bloated one does not', isGuestMessage({ t: 'input', input: emptyInput(1), earlier: [emptyInput(0)] }) && !isGuestMessage({ t: 'input', input: emptyInput(1), earlier: [1, 2, 3, 4, 5] }));
}

// An update that comes early: others move on from where they are drawn, not from their last spot.
{
  const host = party(6262);
  const guest = Simulation.fromSave(host.save());
  if (!guest) throw new Error('no guest');
  const view = new GuestView();
  const hid = host.state.players['local'] ?? -1;
  const step = (n: number): void => {
    for (let i = 0; i < n; i++) {
      host.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(host.state.tick + 1, 0), forward: 1 } });
      host.step();
    }
  };
  step(2);
  view.adopt(guest, 'friend', copy(snapshotFor(host.state, 'friend', 220)));
  step(2);
  view.adopt(guest, 'friend', copy(snapshotFor(host.state, 'friend', 220)));
  const before = guest.state.entities.get(hid);
  const drawnX = before ? before.prev.x + (before.pos.x - before.prev.x) * 0.5 : NaN;
  step(2);
  view.adopt(guest, 'friend', copy(snapshotFor(host.state, 'friend', 220)), 0.5);
  const after = guest.state.entities.get(hid);
  check('an early update moves others on from where they were drawn', !!after && Math.abs(after.prev.x - drawnX) < 1e-6, `${after?.prev.x.toFixed(3)} vs ${drawnX.toFixed(3)}`);
}

// A ship under way, a guest on a laggy line: the ship and the cargo on its deck keep exactly their places to each other.
{
  const host = party(4242);
  const me = body(host, 'local');
  let hostSeq = 0;
  const hostTick = (input: Partial<InputSnapshot> = {}): void => {
    host.enqueue({ type: 'input', playerId: 'local', input: { ...emptyInput(++hostSeq, 0), ...input } });
    host.step();
  };
  hostTick({ useItem: 'skyHorn' });
  const ship = [...host.state.entities.values()].find((e) => e.craft);
  if (!ship?.craft) throw new Error('no ship');
  const dx = me.pos.x - ship.pos.x;
  const dy = me.pos.y - ship.pos.y;
  const dz = host.tiles.ground(me.pos.x, me.pos.y) + 60 - ship.z;
  ship.craft.goal = null;
  for (const o of host.state.entities.values()) {
    if (o !== ship && o.aboard !== ship.id && o.ride?.craft !== ship.id) continue;
    o.pos.x += dx;
    o.pos.y += dy;
    o.z += dz;
  }
  const sail = (): void => {
    if (!ship.craft) return;
    ship.craft.vel = { x: 6, y: 0 };
    ship.craft.vz = 0;
    ship.craft.spin = 0;
  };
  for (let i = 0; i < 10; i++) {
    sail();
    hostTick();
  }
  const cargo = [...host.state.entities.values()].find((e) => e.aboard === ship.id && !e.player);
  if (!cargo) throw new Error('nothing aboard');
  const guest = Simulation.fromSave(host.save());
  if (!guest) throw new Error('no guest');
  const view = new GuestView();
  const LAG = 3;
  const toHost: { at: number; input: InputSnapshot }[] = [];
  const toGuest: { at: number; snap: EntitySnapshot }[] = [];
  let worst = 0;
  for (let t = 0; t < 60; t++) {
    const input = emptyInput(t + 1, 0);
    view.tick(guest, 'friend', input);
    toHost.push({ at: t + LAG, input });
    while (toHost[0] && toHost[0].at <= t) {
      const m = toHost.shift();
      if (m) host.enqueue({ type: 'input', playerId: 'friend', input: m.input });
    }
    sail();
    hostTick();
    if (t % 2 === 0) toGuest.push({ at: t + LAG, snap: copy(snapshotFor(host.state, 'friend', 1e9)) });
    while (toGuest[0] && toGuest[0].at <= t) {
      const m = toGuest.shift();
      if (m) view.adopt(guest, 'friend', m.snap);
    }
    const gs = guest.state.entities.get(ship.id);
    const gc = guest.state.entities.get(cargo.id);
    if (t > 10 && gs && gc) worst = Math.max(worst, Math.hypot(gc.pos.x - gs.pos.x - (cargo.pos.x - ship.pos.x), gc.pos.y - gs.pos.y - (cargo.pos.y - ship.pos.y)));
  }
  check('a guest sees cargo on a moving deck stay put on it (no sliding off between updates)', worst < 0.05, `${worst.toFixed(3)} m at worst`);
}
