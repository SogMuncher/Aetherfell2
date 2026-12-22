import type { Entity, ItemDef, ItemId, PlayerData, SimContext, SimSystem, SkillId } from '../../types';
import { hangRope } from './ropes';
import { bagOf, addItem, boundTo, countItem, removeItem } from '../../types';
import { burdenOf, fillText, isDisabled, itemDef, kindCount, pluralName, raiseSkill, restStamina, skillXp, thingDef } from '../../content';
import { changeClothes, followerNear, hold, putOn, sheathe } from './gearHandling';
import { outFrom, pickFromView, throwFromBag, throwHeld, tookFrom } from './throwing';
import { heave, lift, tow } from './carrying';
import { crafterWork, startWork, touchBag, watchCrafters, work } from './crafting';
import { noteTheft } from './placing';
import { readWrit } from './reading';
import { handlePiece } from './pieces';

/**
 * Progression: skills that grow by doing (blade, evocation, athletics, charisma, craft, labour), picking things up, making things,
 * using and dropping items, and keeping the shared party quest log up to date.
 */
export const rpgSystem: SimSystem = (ctx: SimContext) => {
  const { state } = ctx;

  // Pick up loose items.
  for (const u of state.queues.use) {
    if (u.entity === null) continue;
    const it = state.entities.get(u.entity);
    const pl = state.entities.get(u.player);
    if (!it?.item || it.dead || !pl?.player) continue;
    addItem(bagOf(pl), it.item.id, it.item.count);
    it.dead = true;
    ctx.emit({ type: 'pickup', player: pl.id, item: it.item.id, count: it.item.count });
    tookFrom(ctx, pl, it, it.item.id, it.item.count);
  }

  // Everyone lifts and heaves big things the same way (players' keys and creatures' brains ask alike).
  for (const e of ctx.query.lively()) {
    const a = e.actor;
    if (!a || e.dead) continue;
    if (a.holding !== null && ctx.state.entities.get(a.holding)?.dead !== false) a.holding = null;
    if (a.wantHeave) heave(ctx, e, a.wantHeave);
    else if (a.wantLift != null) lift(ctx, e, a.wantLift);
    a.wantHeave = null;
    a.wantLift = null;
    if (a.towing != null) tow(ctx, e);
  }

  // Creatures pick up and throw with the same hands players use (their brain asks via wantPick / wantThrow); a loosed launcher asks the same for anyone.
  for (const e of ctx.query.lively()) {
    const a = e.actor;
    if (!a || e.dead) continue;
    if (a.wantThrow) throwFromBag(ctx, e, a.wantThrow);
    a.wantThrow = null;
    if (e.player) continue;
    const pick = a.wantPick ?? null;
    if (pick !== null) pickFromView(ctx, e, pick);
    if (a.wantUse) consume(ctx, e, a.wantUse);
    if (e.npc && a.working) work(ctx, e);
    else if (e.npc && (ctx.state.tick + e.id) % 40 === 0) crafterWork(ctx, e);
    a.wantPick = null;
    a.wantUse = null;
  }

  for (const id of Object.values(state.players)) {
    const e = state.entities.get(id);
    const p = e?.player;
    if (!e || !p) continue;
    if (p.input.craft !== null) startWork(ctx, e, p.input.craft);
    work(ctx, e);
    if ((state.tick + e.id) % 10 === 0) {
      touchBag(ctx, e);
      watchCrafters(ctx, e);
    }
    if (p.input.useItem) useItem(ctx, e, p, p.input.useItem);
    handlePiece(ctx, e, p);
    if (p.input.dropItem && removeItem(bagOf(e), p.input.dropItem, 1)) {
      const z = e.z + 1;
      const at = outFrom(ctx, e, Math.cos(e.angle), Math.sin(e.angle), 0.8, z);
      ctx.spawn('looseItem', at.x, at.y, {
        z,
        prevZ: z,
        vel: { x: Math.cos(e.angle) * 2, y: Math.sin(e.angle) * 2 },
        vz: 1.5,
        item: { id: p.input.dropItem, count: 1 },
      });
    }
    if (p.input.throwItem) throwFromBag(ctx, e, p.input.throwItem);
    if (p.input.throwHeld) throwHeld(ctx, e, p);
    if (p.input.sheathe && p.downed <= 0) sheathe(ctx, e);
    if (p.input.pickUp !== null) pickFromView(ctx, e, p.input.pickUp);
    if (p.input.wear) changeClothes(ctx, e, p, p.input.wear);
    if (p.input.stow) stow(ctx, e, p.input.stow);
    // Skill growth from what the player has been doing.
    const moved = Math.hypot(e.pos.x - e.prev.x, e.pos.y - e.prev.y);
    if (p.input.sprint && moved > 0.1 && e.actor) e.actor.sheet.skills.athletics.xp += 0.05;
  }

  // Eating, drinking, reading (any item with a channel): hurt or down, it is broken off; done, it is used.
  for (const e of ctx.query.lively()) {
    const u = e.actor?.using;
    if (!u) continue;
    const def = itemDef(ctx.content, u.item);
    if (!def?.channel || e.dead || e.hp < u.hp || (e.player?.downed ?? 0) > 0 || isDisabled(ctx.content, e.status) || countItem(bagOf(e), u.item) < 1) {
      delete e.actor?.using;
      if (e.player) ctx.emit({ type: 'notice', player: e.id, text: `Your ${doing(ctx, def)} is broken off.` });
    } else if (++u.t >= def.channel) consume(ctx, e, u.item, true);
  }

  // Everyone's sheet: rune stones teach, skills grow by doing, and stamina comes back (players' in sim/player, with sprinting).
  for (const e of ctx.query.lively()) {
    const a = e.actor;
    if (!a || e.dead) continue;
    learnRunes(ctx, e);
    if (!e.player) restStamina(ctx.content, a, ctx.dt, burdenOf(ctx.content, e));
    for (const sk of Object.keys(a.sheet.skills) as SkillId[]) {
      const s = a.sheet.skills[sk];
      if (s.xp < skillXp(s.level)) continue;
      s.xp -= skillXp(s.level);
      raiseSkill(ctx.content, e, sk);
      if (e.player) ctx.emit({ type: 'skillUp', player: e.id, skill: sk, level: s.level });
    }
  }

  if (state.tick % 20 === 0) questProgress(ctx);

  // Kills feed quests (Blade grows from the blows that led to them, sim/effects/guarding.ts).
  for (const k of state.queues.kills) {
    const killer = state.entities.get(k.killer);
    giverGone(ctx, k.victim);
    // Quests are the travellers' business: only a traveller's kill counts.
    if (!killer?.player) continue;
    for (const q of state.quests) {
      if (q.state !== 'active' || q.kind !== 'cull' || q.targetKind !== k.def) continue;
      if (q.progress >= q.needed) continue;
      q.progress++;
      if (q.progress >= q.needed) {
        const text = `Quest: enough ${pluralName(thingDef(ctx.content, q.targetKind))} are dead. Return to ${q.giverName}.`;
        state.journal.push({ tick: state.tick, day: state.weather.day, text });
        ctx.emit({ type: 'journal', text });
      }
    }
  }
};

/** A quest giver died: their job, taken on or not, has nobody left to be done for (the journal says so if it was taken on). */
function giverGone(ctx: SimContext, id: number): void {
  const { state } = ctx;
  for (const q of state.quests) {
    if (q.giver !== id || q.state === 'done' || q.state === 'lost') continue;
    if (q.state === 'active') {
      const text = `Quest lost: ${q.title}. ${q.giverName} is dead, and nobody else will pay for it.`;
      state.journal.push({ tick: state.tick, day: state.weather.day, text });
      ctx.emit({ type: 'journal', text });
    }
    q.state = 'lost';
  }
}

/**
 * Fetch and explore jobs: a fetch counts the most any traveller carries (it is handed over when
 * reporting back); an explore job is done once a place of its kind is found after it was taken on.
 */
function questProgress(ctx: SimContext): void {
  const { state } = ctx;
  for (const q of state.quests) {
    if (q.state !== 'active') continue;
    const before = q.progress;
    if (q.kind === 'fetch') {
      let most = 0;
      for (const id of Object.values(state.players)) {
        const inv = state.entities.get(id)?.actor?.inventory;
        if (inv) most = Math.max(most, kindCount(ctx.content, inv, q.targetKind));
      }
      q.progress = Math.min(q.needed, most);
    } else if (q.kind === 'explore' && q.progress < q.needed) {
      const since = q.since ?? 0;
      const found = state.locations.find((l) => l.kind === q.targetKind && l.discovered && (l.discoveredAt ?? -1) >= since);
      if (found) q.progress = q.needed;
    } else if (q.kind === 'escort' && q.progress < q.needed) {
      // Escort: done when the caravan next comes to the end of a leg with a traveller by; lost if it is gone or got there alone.
      const b = state.groups?.list.find((x) => x.id === q.band);
      if (!b || b.lost || ((b.came ?? 0) > (q.came ?? 0) && !b.seen)) {
        q.state = 'lost';
        const text = `Quest failed: ${q.targetKind} did not come safe to their stop.`;
        state.journal.push({ tick: state.tick, day: state.weather.day, text });
        ctx.emit({ type: 'journal', text });
        continue;
      }
      if ((b.came ?? 0) > (q.came ?? 0)) q.progress = q.needed;
    } else if (q.kind === 'find' && q.at && q.progress < q.needed && (q.realm ?? 'overworld') === state.realm) {
      // Find: a traveller reaches the spot in its realm.
      const { x, y } = q.at;
      const reach = ctx.content.rules.places.quests.reach;
      for (const id of Object.values(state.players)) {
        const p = state.entities.get(id);
        if (p && Math.hypot(p.pos.x - x, p.pos.y - y) < reach) q.progress = q.needed;
      }
    }
    if (before < q.needed && q.progress >= q.needed) {
      const found = q.event ? ctx.content.eventQuests[q.event]?.found : undefined;
      const text = q.kind === 'fetch' ? `Quest: you have what ${q.giverName} asked for. Bring it back.` : found ? `Quest: ${fillText(found, { by: q.targetKind, giver: q.giverName })}` : `Quest: you found ${q.what ?? 'the place'}. Return to ${q.giverName}.`;
      state.journal.push({ tick: state.tick, day: state.weather.day, text });
      ctx.emit({ type: 'journal', text });
    }
  }
}

/**
 * Using an item does whatever its definition says: drink or eat it (effects on you), throw it
 * (it flies and bursts), wear it (armour, a glider on the back) or wield it (swap weapons). Keys work just by being carried.
 */
function useItem(ctx: SimContext, e: Entity, p: PlayerData, wanted: ItemId): void {
  // '@throwable' means "whatever I can throw".
  const id = wanted === '@throwable' ? (bagOf(e).find((s) => itemDef(ctx.content, s.id)?.thrown)?.id ?? '') : wanted;
  const def = itemDef(ctx.content, id);
  if (!def || !bagOf(e).some((s) => s.id === id)) return;
  // Armour is worn, not used up; weapons go into the hands (anything else can be put there on the paperdoll).
  if (def.armour) {
    putOn(ctx, e, id);
    if (def.glide && Object.values(e.worn ?? {}).includes(id)) ctx.emit({ type: 'notice', player: e.id, text: 'Jump, then hold Space in the air to open the glider. Fires below lift you.' });
    return;
  }
  if (def.weapon || def.places) {
    hold(ctx, e, id);
    if (def.places) ctx.emit({ type: 'notice', player: e.id, text: 'Look where it goes and click to place it. T turns it, R puts it away.' });
    return;
  }
  if (def.thrown) {
    if (e.actor?.holding != null) return;
    removeItem(bagOf(e), id, 1);
    const pitch = p.input.pitch * 0.9;
    const sp = def.thrown.speed * (1 + (e.actor?.sheet.stats.might ?? 5) * 0.03);
    const cos = Math.cos(e.angle);
    const sin = Math.sin(e.angle);
    const z = e.z + 1.4;
    const at = outFrom(ctx, e, cos, sin, 0.5, z);
    const it = ctx.spawn('looseItem', at.x, at.y, {
      z,
      prevZ: z,
      vel: { x: cos * sp * Math.cos(pitch) + e.vel.x, y: sin * sp * Math.cos(pitch) + e.vel.y },
      vz: 2.5 + Math.sin(pitch) * sp,
      item: { id, count: 1 },
      thrownBy: e.id,
    });
    ctx.emit({ type: 'thrown', entity: it.id, x: it.pos.x, y: it.pos.y });
    return;
  }
  if (readWrit(ctx, e, id)) return;
  if (def.use) {
    if (!consume(ctx, e, id)) return;
    const what = doing(ctx, def);
    ctx.emit({ type: 'notice', player: e.id, text: def.channel ? `${what[0].toUpperCase()}${what.slice(1)} the ${def.name.toLowerCase()}…` : `Used ${def.name.toLowerCase()}.` });
    return;
  }
  if (def.hangs) {
    hangRope(ctx, e, id, def.hangs);
    return;
  }
  if (def.calls) {
    ctx.state.queues.calls.push({ thing: def.calls, x: e.pos.x, y: e.pos.y, by: e.id, horn: id });
    ctx.emit({ type: 'call', entity: e.id, x: e.pos.x, y: e.pos.y });
    ctx.emit({ type: 'notice', player: e.id, text: `You blow the ${def.name.toLowerCase()}.` });
    return;
  }
  if (def.category === 'key') ctx.emit({ type: 'notice', player: e.id, text: 'Keys work by themselves: open the lock it fits with E.' });
  else ctx.emit({ type: 'notice', player: e.id, text: `You can't use the ${def.name.toLowerCase()} like that.` });
}

/** Rune stones in the satchel teach their rune; the stone crumbles the first time. */
function learnRunes(ctx: SimContext, e: Entity): void {
  const known = e.actor?.sheet.runes;
  if (!known) return;
  for (const s of [...bagOf(e)]) {
    const rune = itemDef(ctx.content, s.id)?.teaches;
    if (!rune || known.includes(rune)) continue;
    known.push(rune);
    removeItem(bagOf(e), s.id, 1);
    if (!e.player) continue;
    const name = ctx.content.runes[rune]?.name ?? rune;
    ctx.emit({ type: 'runeLearned', player: e.id, rune });
    ctx.state.journal.push({ tick: ctx.state.tick, day: ctx.state.weather.day, text: `${e.player.name} learned the ${name} rune.` });
  }
}

/** Moves one stack between the bag and a store within reach (a ship's hold, or a party member's bag): in while there is room, or back out. */
function stow(ctx: SimContext, e: Entity, s: { entity: number; item: ItemId; put: boolean }): void {
  const mate = followerNear(ctx, e, s.entity);
  const t = mate ?? ctx.state.entities.get(s.entity);
  const room = t && !mate ? thingDef(ctx.content, t.def).store : undefined;
  const kept = mate ? bagOf(mate) : t?.stored;
  if (!t || !kept || (!mate && !room) || t.dead || Math.hypot(t.pos.x - e.pos.x, t.pos.y - e.pos.y) > 3.5 || Math.abs(t.z - e.z) > 2.5) return;
  const from = s.put ? bagOf(e) : kept;
  const to = s.put ? kept : bagOf(e);
  const n = countItem(from, s.item);
  if (n === 0) return;
  if (room && s.put && !to.some((x) => x.id === s.item) && to.length >= room.slots) {
    ctx.emit({ type: 'notice', player: e.id, text: 'The hold is full.' });
    return;
  }
  removeItem(from, s.item, n);
  addItem(to, s.item, n);
  if (room && !s.put) noteTheft(ctx, e, t);
  if (room && !s.put) tookFrom(ctx, e, t, s.item, n);
  if (room?.spent && kept.length === 0) t.dead = true;
}

/** Travellers too far from `e` to be carried along with it. */
function strayed(ctx: SimContext, e: Entity): string[] {
  const gather = ctx.content.realms[ctx.state.realm]?.gather ?? 8;
  const out: string[] = [];
  for (const id of Object.values(ctx.state.players)) {
    const p = ctx.state.entities.get(id);
    if (p?.player && p !== e && Math.hypot(p.pos.x - e.pos.x, p.pos.y - e.pos.y) > gather) out.push(p.player.name);
  }
  return out;
}

/** What one is doing while this item channels: 'eating', 'drinking', else 'reading' (rules.items.doing). */
function doing(ctx: SimContext, def: ItemDef | undefined): string {
  return (def && ctx.content.rules.items.doing[def.category]) ?? 'reading';
}

/** Food whose every sated need is already below rules.travel.full: a full belly takes no more. */
function full(ctx: SimContext, e: Entity, def: ItemDef): boolean {
  const needs = e.actor?.sheet.needs;
  const sates = (def.use ?? []).flatMap((f) => (f.type === 'sate' ? [f.need] : []));
  return !!needs && sates.length > 0 && sates.every((n) => (needs[n] ?? 0) < ctx.content.rules.travel.full);
}

/** Drinks or eats one of this item from the bag: its `use` effects land on the user (players and creatures alike).
 * False if it was refused (a full belly, the party apart). */
function consume(ctx: SimContext, e: Entity, id: ItemId, done = false): boolean {
  const def = itemDef(ctx.content, id);
  const a = e.actor;
  if (!def?.use || !a || !bagOf(e).some((s) => s.id === id)) return false;
  if (full(ctx, e, def)) {
    delete a.using;
    ctx.emit({ type: 'notice', player: e.id, text: `You are too full for the ${def.name.toLowerCase()}.` });
    return false;
  }
  const away = def.use.some((f) => f.type === 'travel') ? strayed(ctx, e) : [];
  if (away.length > 0) {
    delete a.using;
    ctx.emit({ type: 'notice', player: e.id, text: `Wait for ${away.join(' and ')} — the whole party must be near to go together.` });
    return false;
  }
  if (def.channel && !done) {
    if (a.using?.item === id) return false;
    a.using = { item: id, t: 0, hp: e.hp };
    ctx.emit({ type: 'charge', entity: e.id, stage: 'start', x: e.pos.x, y: e.pos.y });
    return true;
  }
  delete a.using;
  removeItem(bagOf(e), id, 1);
  const to = boundTo(id);
  const use = to ? def.use.map((f) => (f.type === 'travel' && f.x === undefined ? { ...f, ...to } : f)) : def.use;
  ctx.state.queues.effects.push({ target: { kind: 'entity', id: e.id }, effects: use, source: e.id, from: null });
  ctx.emit({ type: 'consumed', entity: e.id, item: id, x: e.pos.x, y: e.pos.y, z: e.z + thingDef(ctx.content, e.def).body.height * 0.85 });
  return true;
}
