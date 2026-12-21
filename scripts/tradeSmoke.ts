// Trade: the barter box (fair, short, refused, overpaid), prices by charisma, favours and needs, the healer, the return scroll (ground and 3D floor)
import { CUBE, STONE, check, failures, run, world } from './matterKit';
import { spawner } from './smokeKit';
import { CONTENT, feelingOf, itemDef } from '../src/content';
import type { Entity, ItemStack, RoleId } from '../src/types';
import { addItem, bagOf, boundTo, countItem } from '../src/types';

const coin = CONTENT.rules.currency;

for (const raised of [false, true]) {
  const where = raised ? ' on a 3D floor' : '';
  const { sim, me } = world();
  const s = sim.state;
  const { spawn } = spawner(sim);
  if (raised) {
    const z0 = Math.floor(me.z) + 2;
    for (let j = -30; j <= 30; j++) for (let i = -30; i <= 30; i++) s.volume.set(Math.floor(me.pos.x) + i, Math.floor(me.pos.y) + j, z0, CUBE, STONE);
    me.z = me.prevZ = z0 + 1;
  }
  const at = { z: me.z, prevZ: me.z };
  const person = (role: RoleId, dx: number): Entity => {
    const stock = (CONTENT.roles[role]?.stock ?? []).map((x) => ({ ...x }));
    const p = spawn('villager', me.pos.x + dx, me.pos.y, { ...at, npc: { name: role, role, home: { x: me.pos.x, y: me.pos.y }, haunts: {}, locationId: 999, questId: null, stock } });
    if (p.actor) p.actor.sheet.needs = { hunger: 0, coin: 0 };
    return p;
  };
  const inn = person('innkeeper', 1.2);
  const tailor = person('tailor', -1.2);
  const healer = person('healer', 0.2);
  const open = (npc: Entity, action: string): void => {
    s.queues.use.push({ player: me.id, tileX: 0, tileY: 0, z: 0, entity: npc.id });
    run(sim, 1);
    const i = me.player?.dialogue?.options.findIndex((o) => o.action === action) ?? -1;
    run(sim, 1, () => ({ choice: i }));
  };
  const deal = (give: ItemStack[], take: ItemStack[]): void => void run(sim, 1, () => ({ barter: { give, take } }));
  const askOf = (id: string): number => me.player?.dialogue?.trade?.goods.find((g) => g.id === id)?.ask ?? -1;

  bagOf(me).splice(0, bagOf(me).length);
  addItem(bagOf(me), coin, 500);
  open(inn, 'trade');
  const view = me.player?.dialogue?.trade;
  check(`every person has a trade box with their goods${where}`, !!view && view.goods.some((g) => g.id === 'bread') && view.goods.some((g) => g.id === 'returnScroll'));
  const bread = askOf('bread');
  check(`they ask more than its worth${where}`, bread >= (itemDef(CONTENT, 'bread')?.value ?? 0), `${bread}`);

  const feel0 = feelingOf(s.factions, inn, me);
  deal([{ id: coin, count: Math.floor(bread * 0.3) }], [{ id: 'bread', count: 1 }]);
  check(`a poor offer is refused${where}`, countItem(bagOf(me), 'bread') === 0 && countItem(bagOf(me), coin) === 500);
  const purse = countItem(bagOf(inn), coin);
  deal([{ id: coin, count: bread }], [{ id: 'bread', count: 1 }]);
  check(`a fair offer buys it${where}`, countItem(bagOf(me), 'bread') === 1 && countItem(bagOf(inn), coin) === purse + bread);
  const four = askOf('bread') * 4;
  deal([{ id: coin, count: Math.floor(four * 0.93) }], [{ id: 'bread', count: 4 }]);
  const feel1 = feelingOf(s.factions, inn, me);
  check(`a little short is taken, but they like you less${where}`, countItem(bagOf(me), 'bread') === 5 && feel1 < feel0, `${four} ${feel0} -> ${feel1}`);
  deal([{ id: coin, count: askOf('bread') * 2 }], [{ id: 'bread', count: 1 }]);
  check(`overpaying warms them${where}`, feelingOf(s.factions, inn, me) > feel1);

  const scrollAsk = askOf('returnScroll');
  deal([{ id: coin, count: scrollAsk }], [{ id: 'returnScroll', count: 1 }]);
  const scroll = bagOf(me).find((x) => x.id.startsWith('returnScroll'))?.id ?? '';
  const to = boundTo(scroll);
  check(`a return scroll is bound to the inn it was bought at${where}`, !!to && Math.hypot(to.x - inn.pos.x, to.y - inn.pos.y) < 0.2, scroll);

  // Favours and needs: food is the innkeeper's trade, not the tailor's; a hungry tailor pays more for it.
  addItem(bagOf(me), 'venison', 1);
  open(inn, 'trade');
  const innBid = me.player?.dialogue?.trade?.bids.venison ?? 0;
  open(tailor, 'trade');
  const tailorBid = me.player?.dialogue?.trade?.bids.venison ?? 0;
  check(`favoured goods fetch more${where}`, innBid > tailorBid, `${innBid} vs ${tailorBid}`);
  if (tailor.actor?.sheet.needs) tailor.actor.sheet.needs.hunger = 1;
  open(tailor, 'trade');
  const hungryBid = me.player?.dialogue?.trade?.bids.venison ?? 0;
  check(`a hungry person pays more for food${where}`, hungryBid > tailorBid, `${hungryBid} vs ${tailorBid}`);
  const plain = askOf(tailor.npc?.stock[0]?.id ?? '');
  if (me.actor) me.actor.sheet.skills.charisma.level = 10;
  open(tailor, 'trade');
  check(`charisma brings prices down${where}`, askOf(tailor.npc?.stock[0]?.id ?? '') < plain, `${plain}`);
  const loc = tailor.npc?.locationId ?? 999;
  const liked = askOf(tailor.npc?.stock[0]?.id ?? '');
  s.ledger = { books: { ...(s.ledger?.books ?? {}), [loc]: { safety: 1, standing: { [me.player?.name ?? '']: -1 }, empty: [], log: [], kept: 0 } } };
  open(tailor, 'trade');
  const hated = askOf(tailor.npc?.stock[0]?.id ?? '');
  if (s.ledger) delete s.ledger.books[loc];
  open(tailor, 'trade');
  check(`a bad name in their town costs you: they ask more${where}`, hated > liked, `${liked} -> ${hated}`);
  deal([{ id: 'venison', count: 1 }], [{ id: coin, count: 1 }]);
  check(`you can sell for plain coin, and they eat what they need${where}`, countItem(bagOf(tailor), 'venison') === 1 || countItem(bagOf(me), 'venison') === 0);

  // The healer mends a battered limb and grows a lost one back, for coin.
  me.hp = Math.round(me.maxHp / 2);
  me.severed = { leftArm: 1 };
  me.limbHarm = { rightLeg: 5 };
  open(healer, 'tend');
  run(sim, 2);
  check(`the healer tends wounds and limbs for coin${where}`, !me.severed && Object.keys(me.limbHarm ?? {}).length === 0 && me.hp === me.maxHp, JSON.stringify({ s: me.severed, h: me.limbHarm, hp: me.hp }));

  // Reading the scroll: hurt mid-way breaks it off; read through, the party lands in the inn.
  if (me.player) me.player.dialogue = null;
  me.pos.x = me.prev.x = me.pos.x + 6;
  run(sim, 1, () => ({ useItem: scroll }));
  me.hp -= 1;
  run(sim, 2);
  check(`getting hurt breaks the reading off${where}`, !me.actor?.using && countItem(bagOf(me), scroll) === 1);
  run(sim, 1, () => ({ useItem: scroll }));
  run(sim, (itemDef(CONTENT, scroll)?.channel ?? 0) + 4);
  check(`a read return scroll carries you back to its inn${where}`, !!to && Math.hypot(me.pos.x - to.x, me.pos.y - to.y) < 1 && Math.abs(me.z - to.z) < 0.6 && countItem(bagOf(me), scroll) === 0, `${me.pos.x},${me.pos.y},${me.z} vs ${JSON.stringify(to)}`);
}

console.log(failures() === 0 ? 'tradeSmoke: all passed' : `tradeSmoke: ${failures()} failed`);
