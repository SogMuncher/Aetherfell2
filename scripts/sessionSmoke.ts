// CO-OP SESSION: a host and two friends play whole sessions over roads made in memory, through the game's own co-op code (mainCoop.ts)
import { CONTENT } from '../src/content';
import { CoopPlay } from '../src/mainCoop';
import { NetSession } from '../src/net';
import { PREFIX } from '../src/net/peerSetup';
import { Simulation, createState } from '../src/sim';
import type { InputSnapshot, SimEvent } from '../src/types';
import { emptyInput } from '../src/types';
import { MemoryNet } from './netKit';
import { msBudget, slowness } from './machineKit';

function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

/** What one session may cost: host ms per tick (2 friends, the world loading round them) and bytes per second to and from each friend. */
const BUDGET = { hostAvgMs: msBudget(12), hostWorstMs: msBudget(120), downKBs: 40, upKBs: 8 };

// The game's clock, moved by the test: 50 ms a tick, so timing is the same however fast this machine is.
let clock = 0;
const realNow = performance.now.bind(performance);
performance.now = () => clock;
const exit = (globalThis as unknown as { process: { exit: (n: number) => void } }).process.exit;

interface Player {
  name: string;
  play: CoopPlay;
  joined: boolean;
  seen: SimEvent[];
  seq: number;
  yaw: number;
  forward: number;
}

function player(net: MemoryNet, name: string): Player {
  const session = new NetSession(net.meeting);
  session.coop = CONTENT.rules.coop;
  const p: Player = { name, play: undefined as unknown as CoopPlay, joined: false, seen: [], seq: 0, yaw: 0, forward: 0 };
  p.play = new CoopPlay(new Simulation(createState(1)), session, {
    replaced: () => {},
    react: (events) => p.seen.push(...events),
    guestCheat: () => {},
    joined: () => {
      p.joined = true;
    },
  });
  return p;
}

function keys(p: Player): InputSnapshot {
  const i = emptyInput(++p.seq, p.yaw);
  i.forward = p.forward;
  return i;
}

interface Session {
  net: MemoryNet;
  host: Player;
  friends: Player[];
  hostMs: number[];
}

/** One tick for everyone: the network moves, then each game plays its keys and draws a frame. */
function tick(s: Session): void {
  clock += 50;
  s.net.advance();
  const t0 = realNow();
  s.host.play.tick(keys(s.host));
  s.hostMs.push(realNow() - t0);
  for (const f of s.friends) {
    if (!f.joined) continue;
    f.play.tick(keys(f));
    f.play.frame(clock);
  }
}

function open(friends: number, setup: (net: MemoryNet) => void = () => {}): Session {
  const net = new MemoryNet();
  net.delay = 2;
  setup(net);
  const host = player(net, 'Host');
  host.play.sim = new Simulation(createState(4242));
  host.play.play('Host', undefined, true);
  const s: Session = { net, host, friends: [], hostMs: [] };
  for (let i = 0; i < 4; i++) tick(s);
  const code = host.play.net.status.code ?? '';
  for (let i = 0; i < friends; i++) {
    const f = player(net, `Friend${i + 1}`);
    f.play.join(code, f.name);
    s.friends.push(f);
  }
  for (let i = 0; i < 60 && !s.friends.every((f) => f.joined); i++) tick(s);
  return s;
}

function bodyOf(play: CoopPlay, playerId: string): { x: number; y: number } | null {
  const id = play.sim.state.players[playerId];
  const e = id !== undefined ? play.sim.state.entities.get(id) : undefined;
  return e ? { x: e.pos.x, y: e.pos.y } : null;
}

const gap = (a: { x: number; y: number } | null, b: { x: number; y: number } | null): number => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity);

/** How far each friend's world is from the host's: their own body, and every other player as they see them. */
function drift(s: Session): { own: number; others: number } {
  let own = 0;
  let others = 0;
  for (const f of s.friends) {
    for (const id of Object.keys(s.host.play.sim.state.players)) {
      const d = gap(bodyOf(f.play, id), bodyOf(s.host.play, id));
      if (id === f.play.localPlayerId) own = Math.max(own, d);
      else others = Math.max(others, d);
    }
  }
  return { own, others };
}

// 1. Two friends join, walk off in different ways, and every world agrees.
{
  const s = open(2);
  const ids = s.friends.map((f) => f.play.localPlayerId);
  check('both friends got the host\'s world', s.friends.every((f) => f.joined && f.play.guest), ids.join(', '));
  check('each friend has a player of its own', new Set(ids).size === 2 && ids.every((id) => s.host.play.sim.state.players[id] !== undefined));
  const start = s.friends.map((f) => bodyOf(s.host.play, f.play.localPlayerId));
  s.friends.forEach((f, i) => {
    f.forward = 1;
    f.yaw = 1 + i * 2.5;
  });
  s.host.forward = 1;
  s.host.yaw = 4;
  s.hostMs.length = 0;
  const down0 = s.friends.map((f) => s.net.flow(PREFIX + s.host.play.net.status.code, f.play.net.localPeerId ?? ''));
  for (let i = 0; i < 200; i++) tick(s);
  const moved = s.friends.map((f, i) => gap(bodyOf(s.host.play, f.play.localPlayerId), start[i] ?? null));
  // Everyone stops, so what each friend foresaw has been answered.
  for (const p of [s.host, ...s.friends]) p.forward = 0;
  for (let i = 0; i < 20; i++) tick(s);
  const played = s.friends.map((f) => {
    const id = s.host.play.sim.state.players[f.play.localPlayerId];
    return f.seq - (s.host.play.sim.state.entities.get(id ?? -1)?.player?.input.seq ?? 0);
  });
  check('the host plays each friend\'s keys', moved.every((m) => m > 1) && played.every((n) => n <= 3), `moved ${moved.map((m) => m.toFixed(1)).join(', ')} tiles; latest keys ${played.join(', ')} ticks behind`);
  const d = drift(s);
  check('each friend stands where the host has them', d.own < 0.3, `${d.own.toFixed(3)} tiles`);
  check('each friend sees the others where the host has them', d.others < 0.3, `${d.others.toFixed(3)} tiles`);

  const hostId = PREFIX + (s.host.play.net.status.code ?? '');
  const seconds = 220 * 0.05;
  const down = s.friends.map((f, i) => (s.net.flow(hostId, f.play.net.localPeerId ?? '').sure + s.net.flow(hostId, f.play.net.localPeerId ?? '').fast - ((down0[i]?.sure ?? 0) + (down0[i]?.fast ?? 0))) / 1024 / seconds);
  const up = s.friends.map((f) => {
    const fl = s.net.flow(f.play.net.localPeerId ?? '', hostId);
    return (fl.sure + fl.fast) / 1024 / seconds;
  });
  const avg = s.hostMs.reduce((a, b) => a + b, 0) / s.hostMs.length;
  const worst = Math.max(...s.hostMs);
  check('host step stays in budget with two friends walking', avg < BUDGET.hostAvgMs && worst < BUDGET.hostWorstMs, `avg ${avg.toFixed(1)} ms, worst ${worst.toFixed(1)} ms (this machine ${slowness().toFixed(2)}x the budgets' one)`);
  check('each friend\'s updates stay in budget', down.every((k) => k < BUDGET.downKBs), down.map((k) => `${k.toFixed(1)} KB/s`).join(', '));
  check('each friend\'s keys stay in budget', up.every((k) => k < BUDGET.upKBs), up.map((k) => `${k.toFixed(2)} KB/s`).join(', '));

  // 2. A change the host makes reaches every friend.
  const near = bodyOf(s.host.play, s.friends[0]?.play.localPlayerId ?? '') ?? { x: 0, y: 0 };
  const x = Math.floor(near.x) + 2;
  const y = Math.floor(near.y);
  const tiles = s.host.play.sim.tiles;
  const was = tiles.kind(x, y);
  const other = tiles.kind(x + 7, y + 7) !== was ? tiles.kind(x + 7, y + 7) : (((was + 1) % 4) as typeof was);
  tiles.setKind(x, y, other);
  for (let i = 0; i < 8; i++) tick(s);
  check('a tile the host changes changes for every friend', s.friends.every((f) => f.play.sim.tiles.cell(x, y).kind === other), `kind ${was} -> ${other}`);

  // 3. A friend whose game closes is let go, and the other plays on.
  const leaver = s.friends[0];
  const stayer = s.friends[1];
  if (leaver && stayer) {
    leaver.play.net.leave();
    leaver.joined = false;
    s.friends = [stayer];
    for (let i = 0; i < 10; i++) tick(s);
    check('the host lets go of a friend who left', s.host.play.net.status.peers === 1, `${s.host.play.net.status.peers} friend(s) linked`);
    stayer.forward = 1;
    const at = bodyOf(s.host.play, stayer.play.localPlayerId);
    for (let i = 0; i < 40; i++) tick(s);
    stayer.forward = 0;
    for (let i = 0; i < 20; i++) tick(s);
    check('the other friend plays on', gap(at, bodyOf(s.host.play, stayer.play.localPlayerId)) > 2 && drift(s).own < 0.3);
  }
}

// 4. A fast road that loses one message in five: no step is lost, nobody drifts.
{
  const s = open(2, (net) => {
    net.fastLoss = 0.2;
  });
  for (const f of s.friends) f.forward = 1;
  s.friends.forEach((f, i) => {
    f.yaw = 1 + i;
  });
  for (let i = 0; i < 120; i++) tick(s);
  for (const f of s.friends) f.forward = 0;
  for (let i = 0; i < 20; i++) tick(s);
  const d = drift(s);
  check('a lossy fast road loses no steps', s.friends.every((f) => f.joined) && d.own < 0.3 && d.others < 0.3, `own ${d.own.toFixed(3)}, others ${d.others.toFixed(3)} tiles`);
}

// 5. No fast road at all (it never came up): everything goes by the sure road and still agrees.
{
  const s = open(1, (net) => {
    net.fastRoads = false;
  });
  const f = s.friends[0];
  if (f) {
    f.forward = 1;
    for (let i = 0; i < 80; i++) tick(s);
    f.forward = 0;
    for (let i = 0; i < 20; i++) tick(s);
  }
  check('with no fast road, the sure road carries it all', !!f?.joined && drift(s).own < 0.3, `${drift(s).own.toFixed(3)} tiles`);
}

// 6. A friend who cannot reach the host is told why, and nothing changes for the host.
{
  const net = new MemoryNet();
  const host = player(net, 'Host');
  host.play.sim = new Simulation(createState(77));
  host.play.play('Host', undefined, true);
  const s: Session = { net, host, friends: [], hostMs: [] };
  for (let i = 0; i < 4; i++) tick(s);
  const f = player(net, 'Lost');
  f.play.join('NOSUCH', f.name);
  for (let i = 0; i < 10; i++) tick(s);
  check('a wrong code is answered in plain words', !f.joined && f.play.net.status.role === 'solo' && f.play.net.status.message.length > 10, f.play.net.status.message);
  check('the host is untouched', host.play.net.status.peers === 0 && host.play.net.status.role === 'host');
}

exit(0);
