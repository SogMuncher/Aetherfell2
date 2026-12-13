// Building by hand: a wall cell laid where you look (from the cart you pull too), stairs climbing away from you, nothing laid in thin air, a two-cell door, paving only on open ground, a kit house where its ghost outline showed and only where nothing stands, homes claimed by a bed (ground and 3D floor)
import { CUBE, STONE, check, failures, run, world } from './matterKit';
import type { SimContext } from '../src/types';
import { bagOf, boundTo } from '../src/types';
import { roadCart } from '../src/sim/world/errandScene';
import { tileCode } from '../src/content/tiles';
import { CONTENT, kitSite } from '../src/content';

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const s = sim.state;
  if (raised) {
    const z0 = Math.floor(me.z) + 2;
    for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) s.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, CUBE, STONE);
    me.z = me.prevZ = z0 + 1;
  }
  let yaw = 0;
  const bag = bagOf(me);
  const known = me.actor ? (me.actor.sheet.known ??= []) : [];
  known.push('woodStair', 'timberWall', 'door', 'paving', 'bed', 'hovelKit', 'workbench');
  if (me.actor) me.actor.sheet.skills.labour.level = 5;
  const craft = (id: string, ticks: number, pitch = 0): void => {
    run(sim, 1, () => ({ craft: id, pitch, yaw }));
    run(sim, ticks, () => ({ pitch, yaw }));
  };
  const solid = (x: number, y: number, z: number): boolean => (sim as unknown as { ctx: { matter: { solid: (x: number, y: number, z: number) => boolean } } }).ctx.matter.solid(x, y, z);
  const kindAt = (x: number, y: number, z: number): number => (sim as unknown as { ctx: { matter: { kind: (x: number, y: number, z: number) => number } } }).ctx.matter.kind(x, y, z);
  const solidAhead = (dz: number): boolean => [1, 2, 3].some((d) => solid(Math.floor(me.pos.x) + d, Math.floor(me.pos.y), Math.floor(me.z) + dz));

  bag.splice(0, bag.length, { id: 'plank', count: 200 }, { id: 'roughStone', count: 40 }, { id: 'log', count: 20 }, { id: 'fibre', count: 60 }, { id: 'cloth', count: 4 }, { id: 'gear:axe:iron:common', count: 1 });
  // A stair laid by hand climbs away from you, whichever way you face.
  let climbing = 0;
  for (const turn of [0, 1, 2, 3]) {
    yaw = (turn * Math.PI) / 2;
    craft('woodStair', 80);
    const [dx, dy] = [Math.round(Math.cos(yaw)), Math.round(Math.sin(yaw))];
    const fz = Math.floor(me.z);
    for (let d = 1; d <= 3; d++) {
      const [x, y] = [Math.floor(me.pos.x) + dx * d, Math.floor(me.pos.y) + dy * d];
      if (!solid(x, y, fz)) continue;
      const near = s.volume.floorBelow(x + 0.5 - dx * 0.3, y + 0.5 - dy * 0.3, fz + 2);
      const far = s.volume.floorBelow(x + 0.5 + dx * 0.3, y + 0.5 + dy * 0.3, fz + 2);
      if (far - near > 0.3) climbing++;
      s.volume.set(x, y, fz, 0, 0);
    }
  }
  check(`a stair laid by hand climbs away from you every way you face${where}`, climbing === 4, `${climbing} of 4`);
  // Every hand-laid piece goes down as its own stuff; a ridge runs across your view, its slopes falling to front and back.
  known.push('logWall', 'daubWall', 'lowWall', 'stoneStair', 'fence', 'thatchRidge', 'shingleRoof', 'shingleRidge');
  bag.push({ id: 'clay', count: 4 });
  yaw = 0;
  const laidWrong: string[] = [];
  for (const id of ['logWall', 'daubWall', 'lowWall', 'stoneStair', 'fence', 'thatchRidge', 'shingleRoof', 'shingleRidge']) {
    run(sim, 1, () => ({ craft: id, yaw }));
    const at = run(sim, 100, () => ({ yaw })).find((e) => e.type === 'crafted')?.at;
    const c = at ? [Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)] as const : undefined;
    if (!c || kindAt(c[0], c[1], c[2]) !== tileCode(CONTENT.recipes[id]?.makes.tile ?? '')) laidWrong.push(id);
    else if (id === 'thatchRidge') {
      const top = (dx: number, dy: number): number => s.volume.floorBelow(c[0] + 0.5 + dx, c[1] + 0.5 + dy, c[2] + 2);
      if (!(top(0, 0) - top(-0.35, 0) > 0.2 && top(0, 0) - top(0.35, 0) > 0.2)) laidWrong.push('ridge across');
    }
    if (c) s.volume.set(c[0], c[1], c[2], 0, 0);
  }
  check(`log, daub, low wall, stone stair, fence, ridges and shingles are laid by hand${where}`, laidWrong.length === 0, laidWrong.join(','));
  yaw = 0;
  bag.splice(0, bag.length, { id: 'plank', count: 200 }, { id: 'roughStone', count: 40 }, { id: 'log', count: 20 }, { id: 'fibre', count: 60 }, { id: 'cloth', count: 4 }, { id: 'gear:axe:iron:common', count: 1 });
  craft('timberWall', 60);
  check(`a timber wall cell is laid in front of you${where}`, solidAhead(0) && (bag.find((x) => x.id === 'plank')?.count ?? 0) === 198);
  craft('timberWall', 60);
  check(`the next one goes on top of it${where}`, solidAhead(1));

  // Turning away while you work: the cell still goes where you looked when you began, and the work said where.
  const side = (): boolean => [1, 2, 3].some((d) => solid(Math.floor(me.pos.x), Math.floor(me.pos.y) + d, Math.floor(me.z)));
  run(sim, 1, () => ({ craft: 'timberWall', yaw: 0 }));
  const aimed = me.actor?.working?.at;
  const laid = run(sim, 60, () => ({ yaw: Math.PI / 2 })).find((e) => e.type === 'crafted');
  check(`a cell laid while you turn away goes where you looked when you began${where}`, !!aimed && solid(aimed.x, aimed.y, aimed.z) && aimed.x > Math.floor(me.pos.x) && !side(), `${JSON.stringify(aimed)} side ${side()}`);
  check(`its making is heard and seen at the cell${where}`, laid?.type === 'crafted' && !!laid.at && !!aimed && Math.floor(laid.at.x) === aimed.x && Math.floor(laid.at.y) === aimed.y, JSON.stringify(laid));
  // What you lack is taken from the cart you pull: the making window and the work both count its goods.
  const kept = bag.splice(0, bag.length, ...bag.filter((x) => x.id !== 'plank'));
  const tug = (sim as unknown as { ctx: SimContext }).ctx.spawn('handcart', me.pos.x, me.pos.y - 1.5, { z: me.z, prevZ: me.z });
  tug.stored = [{ id: 'plank', count: 10 }];
  if (me.actor) me.actor.towing = tug.id;
  tug.towedBy = me.id;
  const told = run(sim, 1, () => ({ craft: 'timberWall', yaw: Math.PI / 2 })).concat(run(sim, 60, () => ({ yaw: Math.PI / 2 })));
  check(`a cell is built from planks in the handcart you pull${where}`, (tug.stored.find((x) => x.id === 'plank')?.count ?? 0) === 8 && told.some((e) => e.type === 'notice' && e.text.includes('handcart')), JSON.stringify(tug.stored));
  if (me.actor) me.actor.towing = null;
  delete tug.towedBy;
  tug.dead = true;
  bag.splice(0, bag.length, ...kept);
  yaw = Math.PI;
  craft('door', 120);
  const x = Math.floor(me.pos.x) - 2;
  const kind = (cx: number, cy: number, cz: number): number => (sim as unknown as { ctx: { matter: { kind: (x: number, y: number, z: number) => number } } }).ctx.matter.kind(cx, cy, cz);
  const doorCells = [x - 2, x - 1, x, x + 1].reduce((n, cx) => n + [0, 1].filter((k) => kind(cx, Math.floor(me.pos.y), Math.floor(me.z) + k) === tileCode('door')).length, 0);
  check(`a door stands two cells tall${where}`, doorCells === 2, `${doorCells}`);

  if (!raised) {
    yaw = Math.PI / 2;
    craft('paving', 80);
    const k = sim.tiles.kind(Math.floor(me.pos.x), Math.floor(me.pos.y + 1.2));
    check('paving lays flagstones on the ground', k === tileCode('flagstone'), `${k} ${tileCode('flagstone')}`);
    const stone = (): number => bag.find((b) => b.id === 'roughStone')?.count ?? 0;
    const had = stone();
    craft('paving', 80);
    check('paving where it is already paved takes no stone', stone() === had, `${had} -> ${stone()}`);
    const [tx, ty] = [Math.floor(me.pos.x + 1.2), Math.floor(me.pos.y)];
    sim.tiles.setKind(tx, ty, tileCode('oak'));
    yaw = 0;
    craft('paving', 80);
    check('paving does not bury a tree', sim.tiles.kind(tx, ty) === tileCode('oak') && stone() === had, `${sim.tiles.kind(tx, ty)} ${stone()}`);
    sim.tiles.setKind(tx, ty, tileCode('grass'));
    const later = s.later.size;
    sim.tiles.setKind(Math.floor(me.pos.x) + 5, Math.floor(me.pos.y) + 5, tileCode('stump'));
    check('a felled tree\'s stump is due to grow back', s.later.size === later + 1);
  }

  if (raised) {
    const had = bag.find((b) => b.id === 'roughStone')?.count ?? 0;
    craft('paving', 80);
    check('paving is not laid on the ground from up on a floor', (bag.find((b) => b.id === 'roughStone')?.count ?? 0) === had);
  }

  yaw = -Math.PI / 2;
  const box = (): number => {
    let n = 0;
    for (let j = -18; j <= -1; j++) for (let i = -9; i <= 9; i++) for (let k = 0; k < 4; k++) if (solid(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, Math.floor(me.z) + k)) n++;
    return n;
  };
  const kitBefore = box();
  const cells = (): Set<string> => {
    const out = new Set<string>();
    // From below your feet too: on a slope the hovel stands partly lower than you.
    for (let j = -24; j <= 4; j++) for (let i = -14; i <= 14; i++) for (let k = -4; k < 6; k++) {
      const [x, y, z] = [Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, Math.floor(me.z) + k];
      if (solid(x, y, z)) out.add(`${x},${y},${z}`);
    }
    return out;
  };
  const was = cells();
  craft('hovelKit', 500);
  check(`a kit raises a whole hovel${where}`, box() > kitBefore + 40, `${box() - kitBefore}`);
  const ghost = kitSite(CONTENT.structures.hovel!, me, CONTENT.rules.crafting.kitDistance);
  let inside = 0;
  let outside = 0;
  for (const c of cells()) {
    if (was.has(c)) continue;
    const [x = 0, y = 0] = c.split(',').map(Number);
    if (x >= ghost.x0 && x <= ghost.x1 && y >= ghost.y0 && y <= ghost.y1) inside++;
    else if (x < ghost.x0 - 1 || x > ghost.x1 + 1 || y < ghost.y0 - 1 || y > ghost.y1 + 1) outside++;
  }
  check(`the ghost outline shown while raising is where the kit stands${where}`, inside > 40 && outside === 0, `${inside} in, ${outside} out`);
  check(`its bed makes it your home${where}`, (s.homes ?? []).length === 1 && !(s.homes?.[0]?.guarded ?? true), JSON.stringify(s.homes));
  // A kit never cuts into what stands there already: a building, a boulder at its edge or someone in the way.
  const refill = (): void => {
    bag.splice(0, bag.length, { id: 'plank', count: 200 }, { id: 'roughStone', count: 40 }, { id: 'log', count: 20 }, { id: 'fibre', count: 60 }, { id: 'cloth', count: 4 }, { id: 'gear:axe:iron:common', count: 1 });
  };
  const planks = (): number => bag.find((b) => b.id === 'plank')?.count ?? 0;
  refill();
  craft('hovelKit', 500);
  check(`a second kit is not raised into the first${where}`, planks() === 200 && (s.homes ?? []).length === 1, `${planks()} planks, ${(s.homes ?? []).length} homes`);
  me.pos.x += 40;
  me.prev.x = me.pos.x;
  const site = kitSite(CONTENT.structures.hovel!, me, CONTENT.rules.crafting.kitDistance);
  const ctx0 = (sim as unknown as { ctx: SimContext }).ctx;
  const stander = ctx0.spawn('villager', (site.x0 + site.x1 + 1) / 2, (site.y0 + site.y1 + 1) / 2, { z: me.z, prevZ: me.z });
  craft('hovelKit', 500);
  check(`a kit is not raised over someone standing there${where}`, planks() === 200, `${planks()}`);
  s.entities.delete(stander.id);
  if (!raised) {
    const was = sim.tiles.kind(site.x1 + 1, site.y0);
    sim.tiles.setKind(site.x1 + 1, site.y0, tileCode('rock'));
    craft('hovelKit', 500);
    check('a boulder at its edge keeps a kit from rising', planks() === 200 && sim.tiles.kind(site.x1 + 1, site.y0) === tileCode('rock'), `${planks()}`);
    sim.tiles.setKind(site.x1 + 1, site.y0, was);
  }
  me.pos.x -= 40;
  me.prev.x = me.pos.x;
  yaw = Math.PI / 2;
  me.pos.x += 20;
  me.prev.x = me.pos.x;
  craft('workbench', 300);
  craft('bed', 300);
  check(`a bed set down far off claims a second home${where}`, (s.homes ?? []).length === 2, `${(s.homes ?? []).length}`);
  const bed = [...s.entities.values()].filter((o) => o.def === 'bed' && !o.dead).sort((p, q) => Math.hypot(p.pos.x - me.pos.x, p.pos.y - me.pos.y) - Math.hypot(q.pos.x - me.pos.x, q.pos.y - me.pos.y))[0];
  bag.push({ id: 'returnScroll', count: 1 });
  if (bed) s.queues.use.push({ player: me.id, tileX: 0, tileY: 0, z: 0, entity: bed.id });
  run(sim, 2, () => ({ yaw }));
  check(`resting in your own bed binds your return scroll to home${where}`, !!boundTo(bag.find((x) => x.id.startsWith('returnScroll'))?.id ?? ''), bag.map((x) => x.id).join(','));

  // Theft from a guarded home that is not yours is seen and told; a trader on the road pulls a loaded cart.
  const ctx = (sim as unknown as { ctx: SimContext }).ctx;
  const home = s.homes?.[0];
  const folk = ctx.spawn('villager', me.pos.x + 1, me.pos.y + 1, { z: me.z, prevZ: me.z, npc: { name: 'Ada', role: 'farmer', home: { x: me.pos.x, y: me.pos.y }, haunts: {}, locationId: 999, questId: null, stock: [] } });
  if (home) Object.assign(home, { x: me.pos.x, y: me.pos.y, guarded: true, owners: ['ghost'] });
  s.absent['ghost'] = folk;
  const box2 = ctx.spawn('storeCrate', me.pos.x - 1, me.pos.y, { z: me.z, prevZ: me.z });
  box2.stored = [{ id: 'ironBar', count: 2 }];
  run(sim, 1, () => ({ yaw, stow: { entity: box2.id, item: 'ironBar', put: false } }));
  run(sim, 3, () => ({ yaw }));
  check(`taking from a guarded home not yours is seen as theft${where}`, (folk.ai?.news ?? []).some((n) => n.did === 'stole'), JSON.stringify(folk.ai?.news ?? []));
  const trader = ctx.spawn('villager', me.pos.x + 4, me.pos.y + 4, { z: me.z, prevZ: me.z, npc: { name: 'Bo', role: 'trader', home: { x: me.pos.x, y: me.pos.y }, haunts: {}, locationId: 999, questId: null, stock: [] } });
  trader.errand = { kind: 'journey', stage: 'out', way: [{ x: trader.pos.x, y: trader.pos.y }, { x: trader.pos.x + 200, y: trader.pos.y }], start: s.tick, end: s.tick + 9999, next: 1 };
  roadCart(ctx, trader);
  const cart = s.entities.get(trader.actor?.towing ?? -1);
  check(`a trader on the road pulls a loaded handcart${where}`, cart?.def === 'handcart' && cart.towedBy === trader.id, `${cart?.def}`);
}

if (failures()) throw new Error(`${failures()} build check(s) failed`);
