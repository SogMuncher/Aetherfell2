/**
 * No Grave but the Road — the single place where everything is wired together:
 *   input → sim (or a replica of the host's sim when you are a guest) → net / audio / render.
 */
import { InputSystem } from './input';
import { CONTENT, hasTool, itemDef, soakAt } from './content';
import type { UiAction } from './input';
import { Simulation, createState, previewTraveller } from './sim';
import { CoopPlay } from './mainCoop';
import { Autosave, openSave, saveSlots } from './mainSave';
import { NetSession } from './net';
import { GameAudio } from './audio';
import { Renderer, GameUI } from './render';
import { RideTurn } from './render/rideTurn';
import type { MenuAction } from './render';
import { SettingsStore } from './settings';
import { SettingsLink } from './settingsLink';
import type { BodyRegionId, CheatValue, Command, ItemId, ItemStack, Making, RuneId, SimEvent, SimState, ThrowAim } from './types';
import { TickClock, startTicker } from './clock';
import { JobPool } from './jobs/jobPool';
import JobWorker from './jobs/jobWorker?worker&inline';
import { TICK_DT } from './types';

const TICK_MS = TICK_DT * 1000;

const canvas = document.getElementById('screen');
const uiRoot = document.getElementById('ui');
if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) throw new Error('missing #screen or #ui');

const input = new InputSystem(canvas, CONTENT.rules.quickUse);
const audio = new GameAudio();
const net = new NetSession();
const settings = new SettingsStore();

/** The world we draw. Solo/host: the real sim. Guest: a replica updated from the host. */
let sim = new Simulation(createState(Math.floor(Math.random() * 1e9)));
// The far land and towns are built on other CPU cores (src/jobs), the same pool for every world loaded.
const jobs = new JobPool(() => new JobWorker());
let renderer = new Renderer(canvas, sim.sampler, sim.tiles, jobs);
let running = false;
net.coop = CONTENT.rules.coop;
/** Co-op: our player, and each tick as host or guest (mainCoop.ts). */
const play = new CoopPlay(sim, net, {
  replaced: (next) => {
    sim = next;
    renderer.dispose();
    renderer = new Renderer(canvas, sim.sampler, sim.tiles, jobs);
    settingsLink.apply();
  },
  react: (events) => react(events),
  guestCheat: (c) => guestCheat(c),
  joined: () => {
    running = true;
    ui.closeMenu();
  },
});
const ui = new GameUI(
  uiRoot,
  {
    use: (id: ItemId) => input.queueUse(id),
    drop: (id: ItemId) => input.queueDrop(id),
    throwItem: (aim: ThrowAim) => input.queueThrow(aim),
    pickUp: (entity: number) => input.queuePickUp(entity),
    wear: (id: ItemId, slot?: string, on?: number) => input.queueWear(id, slot, on),
    wearFrom: (entity: number) => input.queueWearFrom(entity),
    remove: (region: BodyRegionId, on?: number) => input.queueRemove(region, on),
    choose: (i: number) => input.queueChoice(i),
    stow: (entity: number, item: ItemId, put: boolean) => input.queueStow(entity, item, put),
    barter: (give: ItemStack[], take: ItemStack[]) => input.queueBarter(give, take),
    craft: (recipe: string) => input.queueCraft(recipe),
    prepare: (runes: readonly RuneId[]) => {
      input.queuePrepare(runes);
      ui.toggle('escape');
      void canvas?.requestPointerLock();
    },
    menu: (a: MenuAction, name: string, code: string, making?: Making) => startGame(a, name, code, making),
    preview: (m: Making) => previewTraveller(CONTENT, m),
    cheat: (id: string, value: CheatValue) => requestCheat(id, value),
  },
  saveSlots(),
  settings,
);
/** A window needs the pointer, or Left Alt is held for it. */
const pointerFree = (): boolean => ui.blocking || input.pointerHeld;
input.mouse.wantsLock = () => running && !pointerFree();
/** Escape while the mouse is captured frees it in the browser: treat that as "open the settings". */
let unlockedAt = -1e9;
input.mouse.onUnlock = () => {
  if (!running || ui.blocking) return;
  unlockedAt = performance.now();
  ui.toggle('settings');
};

function startInto(state: SimState): void {
  play.replace(new Simulation(state));
  sim.parkPlayers();
}
const autosave = new Autosave(settings, () => (running && play.keepsSave ? play.wholeWorld() : null), (l) => ui.line(l));

const settingsLink = new SettingsLink(settings, audio, input, ui, () => renderer);
settingsLink.apply();

/**
 * Debug cheats from the settings menu. They are commands like everything else: solo and host
 * run them in their own sim; a guest asks the host, whose settings decide.
 */
function requestCheat(cheat: string, value: CheatValue): void {
  if (!running) return;
  if (play.net.status.role === 'guest') {
    ui.line(play.net.sendCheat(cheat, value) ? 'Asked the host. If nothing happens, they have not allowed cheats for friends.' : 'Not connected to the host.');
    return;
  }
  sim.enqueue({ type: 'cheat', playerId: play.localPlayerId, cheat, value });
}

/** Host: a friend asked for a cheat. */
function guestCheat(c: Extract<Command, { type: 'cheat' }>): void {
  if (settings.bool('allowGuestCheats')) sim.enqueue(c);
}

function localEntityId(): number | null {
  return sim.state.players[play.localPlayerId] ?? null;
}

function startGame(action: MenuAction, name: string, code: string, making?: Making): void {
  audio.start();
  if (action === 'join') {
    if (!code) return;
    play.join(code, name, making);
    return;
  }
  if (action === 'continue') {
    // A missing or damaged save keeps the player on the menu, told why, never in a fresh world they did not ask for.
    if (!openSave(startInto, (l) => ui.line(l))) return;
  }
  autosave.restart();
  play.play(name, making, action === 'host');
  running = true;
  ui.closeMenu();
  void canvas?.requestPointerLock();
}

function react(events: SimEvent[]): void {
  const me = localEntityId();
  for (const e of events) {
    renderer.onEvent(e, sim.state, me);
    audio.onEvent(e, sim.state, me);
    ui.onEvent(e, me, sim.state);
  }
}

function handleUi(actions: UiAction[]): void {
  for (const a of actions) {
    if (a === 'save') {
      if (!play.keepsSave) ui.line('Only the host can save the world.');
      else autosave.save(play.wholeWorld());
    } else if (a === 'load') {
      if (play.net.status.role !== 'solo') {
        ui.line('Loading is only possible in solo play.');
        continue;
      }
      if (openSave(startInto, (l) => ui.line(l))) {
        sim.enqueue({ type: 'join', playerId: play.localPlayerId, name: 'Wanderer' });
        ui.line('World loaded.');
      }
    } else if (a === 'host') {
      // reserved
    } else if (a === 'debug') {
      // F3 and the Video setting are the same switch.
      settings.set('showFps', !settings.bool('showFps'));
    } else if (a === 'escape' && performance.now() - unlockedAt < 400) {
      // This Escape already freed the mouse and opened the settings (see below).
    } else {
      ui.toggle(a);
    }
  }
}


let last = performance.now();
let fps = 60;
/** The world's own clock: 50 ms steps by the real clock, and where a drawn frame falls between two of them. */
const clock = new TickClock(TICK_MS, performance.now());
const rideTurn = new RideTurn();

/**
 * Advances the world in fixed 50 ms ticks by the real clock. Called by the background-proof ticker
 * and at the start of every drawn frame, so it neither waits for drawing nor stops in a hidden tab.
 * Solo/host: run the real sim. Guest: send the input and move ourselves straight away (predict).
 */
function stepWorld(now = performance.now()): void {
  // A frame runs only the steps due by its own time, so what it draws is never a step ahead of it.
  const steps = clock.advance(now, running);
  for (let i = 0; i < steps; i++) {
    const snap = input.snapshot(ui.blocking && !input.dialogueOpen, ui.menuOpen || ui.settings.open);
    play.tick(snap);
  }
  // A party all lying down: the world runs on fast, every step a real one, as far as the frame's budget allows.
  if (steps > 0 && play.restFast) {
    const R = CONTENT.rules.rest;
    const end = performance.now() + R.budget;
    for (let n = steps; n < steps * R.speed && performance.now() < end && play.restFast; n++) play.tick(input.snapshot(ui.blocking && !input.dialogueOpen, ui.menuOpen || ui.settings.open));
  }
}
startTicker(() => stepWorld());

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) settingsLink.resolution(dt);
  fps = fps * 0.95 + (1 / Math.max(0.001, dt)) * 0.05;
  input.dialogueOpen = (() => {
    const id = localEntityId();
    return id !== null && (sim.state.entities.get(id)?.player?.dialogue ?? null) !== null;
  })();
  const uiActions = input.poll();
  if (running) handleUi(uiActions);
  ui.pointerHeld = input.pointerHeld;
  if (running) input.mouse.follow(pointerFree());
  if (running) input.turn(dt);

  stepWorld(now);
  if (running) {
    autosave.tick(now);
    play.frame(now);
  }

  const me = localEntityId();
  const meEntity = me !== null ? (sim.state.entities.get(me) ?? null) : null;
  const sinceTick = clock.alpha(now);
  const alpha = sinceTick;
  const menuYaw = now * 0.00004;
  if (running) input.mouse.yaw += rideTurn.follow(sim.state, me, alpha);
  renderer.miniMap.open = ui.mapOpen;
  renderer.render({ state: sim.state, tiles: sim.tiles, localId: me, alpha, selfAlpha: sinceTick, yaw: running ? input.mouse.yaw : menuYaw, pitch: running ? input.mouse.pitch : -0.05, dt, runes: running ? input.runeView() : null });
  // The miniature folds away by itself when you walk off from where you opened it: the map key follows.
  if (renderer.miniMap.folded) {
    renderer.miniMap.folded = false;
    if (ui.mapOpen) ui.toggle('map');
  }
  audio.update(sim.state, sim.tiles, sim.matter, meEntity, dt);
  const st = renderer.stats;
  ui.update({
    state: sim.state,
    local: meEntity,
    net: play.net.status,
    proj: renderer.lastProjection,
    mapLabels: renderer.mapLabels,
    quick: input.quick.slots,
    fps,
    debug: meEntity
      ? `pos ${meEntity.pos.x.toFixed(1)}, ${meEntity.pos.y.toFixed(1)}  z ${meEntity.z.toFixed(1)}\ntick ${sim.state.tick}  entities ${sim.state.entities.size}\nchunks ${sim.state.chunks.size}  lod blocks ${renderer.lod.size}\nburning ${sim.state.burning.size}  wet ${soakAt(sim.state.weather, meEntity.pos.x, meEntity.pos.y).toFixed(2)}\nframe ${st.totalMs.toFixed(1)}ms  gpu ${st.gpuMs.toFixed(1)}`
      : '',
  });
  requestAnimationFrame(frame);
}

input.pickedItem = () => ui.pickedItem();
input.runebook = () => {
  const id = localEntityId();
  const me = id !== null ? sim.state.entities.get(id) : undefined;
  if (!me?.actor) return null;
  if (hasTool(CONTENT, me, 'runebook')) return me.actor.sheet.runes;
  ui.toast('No runebook', 'you carry no book to draw a spell in');
  return null;
};
ui.spokenBy = (id) => audio.takeSpoken(id);
input.onQuickUse = (slot) => ui.quickUsed(slot);
input.onQuickSet = (key, id) => ui.line(`Key ${key}: ${itemDef(CONTENT, id)?.name ?? id}`);

// Expose a tiny handle for debugging in the console (read-only use).
(window as unknown as { aetherfell: { sim: () => Simulation; input: InputSystem } }).aetherfell = { sim: () => sim, input };

requestAnimationFrame(frame);
