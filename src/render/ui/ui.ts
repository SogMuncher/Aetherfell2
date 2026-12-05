// GameUI: owns the HUD and every window, opens and closes them, routes sim events to them.
import type { BodyRegionId, CheatValue, Entity, ItemId, NetStatus, ThrowAim, RuneId, SimEvent, SimState, WorldSampler } from '../../types';
import { CONTENT, itemDef, spellFor, thingDef } from '../../content';
import type { Projection } from '../raycaster/camera';
import { toScreen } from '../raycaster/camera';
import { LAYOUT_CSS } from './layout';
import { dressPieces, el, esc, piecesCss, themeCss } from './pieces';
import { Hud } from './hud';
import { drawDialogue, drawJournal } from './pages';
import { buildTitleMenu } from './titleMenu';
import { Runebook } from './runebook';
import { MapWindow } from './mapWindow';
import { makeMovable } from './movable';
import { BagWindow } from './bag';
import { promptText } from './prompt';
import { StoreWindow } from './storeWindow';
import { PaperdollWindow } from './paperdoll';
import { SettingsMenu } from './settingsMenu';
import { TIP_CSS, Tooltips } from './tooltip';
import { cursorCss } from './cursor';
import type { SettingsStore } from '../../settings';

export type MenuAction = 'solo' | 'host' | 'join' | 'continue';

export interface UiCallbacks {
  use(id: ItemId): void;
  drop(id: ItemId): void;
  /** The bag: an item let go over the view, to be thrown toward that point. */
  throwItem(aim: ThrowAim): void;
  /** The bag: a loose item in the view was dragged into it (entity id). */
  pickUp(entity: number): void;
  /** The paperdoll: put this piece of armour from the bag on (or, with a slot of the hands, hold anything). */
  wear(id: ItemId, slot?: string, on?: number): void;
  /** The paperdoll: put on a piece of armour lying in the view (entity id). */
  wearFrom(entity: number): void;
  /** The paperdoll: take what is worn on this part of the body off. */
  remove(region: BodyRegionId, on?: number): void;
  choose(i: number): void;
  /** The hold window: move a stack into (put) or out of a store. */
  stow(entity: number, item: ItemId, put: boolean): void;
  /** Runebook: make these runes the prepared spell. */
  prepare(runes: readonly RuneId[]): void;
  menu(action: MenuAction, name: string, code: string): void;
  /** Settings menu, Debug cheats: ask for a cheat (the host's sim decides). */
  cheat(id: string, value: CheatValue): void;
}

export interface UiFrame {
  state: SimState;
  local: Entity | null;
  net: NetStatus;
  proj: Projection | null;
  /** Quick-use keys 1..4: item id, '@throwable' or ''. */
  quick: readonly string[];
  fps: number;
  debug: string;
}

export class GameUI {
  private root: HTMLElement;
  private hud: Hud;
  private book: Runebook;
  private map: MapWindow;
  private prompt: HTMLElement;
  private toastEl: HTMLElement;
  private log: HTMLElement;
  private dialogue: HTMLElement;
  private side: HTMLElement;
  private menuEl: HTMLElement;
  private debugEl: HTMLElement;
  private downedEl: HTMLElement;
  private sayLayer: HTMLElement;
  private sideMode: 'journal' | null = null;
  private bag: BagWindow;
  private doll: PaperdollWindow;
  private store: StoreWindow;
  /** Settings and the Debug cheats sub-menu (settingsMenu.ts). */
  readonly settings: SettingsMenu;
  private debugOn = false;
  private toastTimer = 0;
  private dialogueKey = '';
  private sideKey = '';
  private says: { speaker: number; text: string; until: number; el: HTMLElement }[] = [];
  menuOpen = true;

  constructor(
    host: HTMLElement,
    private readonly cb: UiCallbacks,
    sampler: () => WorldSampler | null,
    hasSave: boolean,
    store: SettingsStore,
  ) {
    const style = document.createElement('style');
    style.textContent = themeCss(CONTENT.hud) + piecesCss(CONTENT.ui) + LAYOUT_CSS + TIP_CSS + cursorCss(CONTENT.hud);
    document.head.appendChild(style);
    new Tooltips(host);
    this.root = host;
    host.classList.add('prestart');
    this.hud = new Hud(host, { book: () => this.toggle('runebook'), bag: () => this.toggle('inventory') });
    this.prompt = el('div', 'prompt', host);
    el('div', 'cross', host);
    this.toastEl = el('div', 'toast', host);
    this.log = el('div', 'note log', host);
    makeMovable(this.log, 'hud.log');
    this.sayLayer = el('div', '', host);
    this.dialogue = el('div', 'panel page dialogue hidden', host);
    makeMovable(this.dialogue, 'dialogue');
    this.side = el('div', 'panel book side hidden', host);
    makeMovable(this.side, 'journal');
    this.book = new Runebook(host, { prepare: (r) => this.cb.prepare(r), close: () => this.toggle('runebook') });
    this.bag = new BagWindow(host, {
      use: (id) => this.cb.use(id),
      throwItem: (aim) => this.cb.throwItem(aim),
      pickUp: (id) => this.cb.pickUp(id),
      wear: (id, slot) => this.cb.wear(id, slot, this.doll.who),
      wearFrom: (id) => this.cb.wearFrom(id),
    });
    this.doll = new PaperdollWindow(host, { remove: (r) => this.cb.remove(r, this.doll.who) });
    this.store = new StoreWindow(host, (id, item, put) => this.cb.stow(id, item, put), this.bag);
    this.bag.dollAt = (x, y) => this.doll.contains(x, y);
    this.bag.dollSlotAt = (x, y) => this.doll.slotAt(x, y);
    this.bag.dollOpen = () => this.doll.open;
    this.map = new MapWindow(host, sampler);
    this.debugEl = el('div', 'debug hidden', host);
    this.downedEl = el('div', 'downed hidden', host, 'You are down…');
    this.menuEl = el('div', 'panel menu', host);
    this.settings = new SettingsMenu(host, store, { cheat: (id, v) => this.cb.cheat(id, v) });
    buildTitleMenu(this.menuEl, hasSave, () => this.settings.toggle(), (a, name, code) => this.cb.menu(a, name, code));
    dressPieces(host, CONTENT.ui);
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.menuEl.classList.add('hidden');
    this.root.classList.remove('prestart');
    this.settings.toggle(false);
  }

  /** True while a panel that needs the mouse is open. */
  get blocking(): boolean {
    return this.menuOpen || this.settings.open || this.sideMode !== null || this.map.open || this.book.open || this.bag.open || this.doll.open || this.store.open || !this.dialogue.classList.contains('hidden');
  }

  /** The frame-rate and details corner (F3, or the Video setting). */
  setDebug(on: boolean): void {
    this.debugOn = on;
    this.debugEl.classList.toggle('hidden', !on);
  }

  toggle(what: 'inventory' | 'paperdoll' | 'journal' | 'map' | 'runebook' | 'debug' | 'escape' | 'settings'): void {
    if (what === 'debug') {
      this.setDebug(!this.debugOn);
      return;
    }
    if (what === 'settings') {
      this.settings.toggle();
      return;
    }
    if (what === 'escape') {
      // Escape closes whatever is open; with nothing open it opens the settings.
      const anyOpen = this.settings.open || this.sideMode !== null || this.bag.open || this.doll.open || this.store.open || this.map.open || this.book.open;
      if (!anyOpen) {
        this.settings.toggle(true);
        return;
      }
      this.settings.toggle(false);
      this.sideMode = null;
      this.bag.toggle(false);
      this.doll.toggle(false);
      this.store.toggle(null);
      this.map.toggle(false);
      this.book.toggle(false);
    } else if (what === 'runebook') {
      this.book.toggle();
      if (this.book.open) {
        this.sideMode = null;
        this.map.toggle(false);
      }
    } else if (what === 'map') {
      this.map.toggle();
    } else if (what === 'paperdoll') {
      this.doll.toggle();
    } else if (what === 'inventory') {
      // The bag and the journal share the right side of the screen.
      this.bag.toggle();
      if (this.bag.open) this.sideMode = null;
    } else {
      this.sideMode = this.sideMode === what ? null : what;
      if (this.sideMode) this.bag.toggle(false);
    }
    this.side.classList.toggle('hidden', this.sideMode === null);
    this.sideKey = '';
  }

  toast(title: string, sub = ''): void {
    this.toastEl.innerHTML = `${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.toastEl.style.opacity = '1';
    this.toastTimer = performance.now() + 3500;
  }

  line(text: string): void {
    const d = el('div', '', this.log, esc(text));
    setTimeout(() => (d.style.opacity = '0'), 6000);
    setTimeout(() => d.remove(), 7000);
    while (this.log.children.length > 6) this.log.firstElementChild?.remove();
  }

  onEvent(e: SimEvent, localId: number | null, state: SimState): void {
    switch (e.type) {
      case 'storeOpened':
        if (e.player !== localId) break;
        this.store.toggle(e.entity);
        if (!state.entities.get(e.entity)?.stored) this.doll.toggle(true);
        break;
      case 'discovered':
        this.toast(e.name, 'discovered');
        break;
      case 'journal':
        this.line(e.text);
        break;
      case 'notice':
        if (e.player === localId) this.line(e.text);
        break;
      case 'pickup':
        if (e.player === localId) this.line(`+${e.count} ${itemDef(CONTENT, e.item)?.name ?? e.item}`);
        break;
      case 'skillUp':
        if (e.player === localId) this.toast(`${e.skill[0]?.toUpperCase() ?? ''}${e.skill.slice(1)} ${e.level}`, 'skill improved');
        break;
      case 'doorJammed':
        this.line('Something heavy is blocking the door.');
        break;
      case 'fizzle':
        if (e.entity === localId) this.line('Not enough aether.');
        break;
      case 'runeLearned':
        if (e.player === localId) this.toast(`${CONTENT.runes[e.rune]?.glyph ?? ''} ${CONTENT.runes[e.rune]?.name ?? e.rune}`, 'rune learned · open your runebook (B)');
        break;
      case 'spellPrepared':
        if (e.entity === localId) {
          const sp = spellFor(CONTENT, e.spell);
          this.line(sp ? `Prepared ${sp.name} — "${sp.words}"` : 'Your hands are empty of magic.');
        }
        break;
      case 'playerJoined':
        this.line(`${e.name} joined.`);
        break;
      case 'say': {
        const s = state.entities.get(e.speaker);
        if (!s) break;
        const bubble = el('div', 'say note', this.sayLayer, esc(e.text.length > 64 ? `${e.text.slice(0, 61)}…` : e.text));
        this.says.push({ speaker: e.speaker, text: e.text, until: performance.now() + 4000, el: bubble });
        break;
      }
      default:
        break;
    }
  }

  update(f: UiFrame): void {
    const now = performance.now();
    if (this.toastTimer && now > this.toastTimer) {
      this.toastEl.style.opacity = '0';
      this.toastTimer = 0;
    }
    const e = f.local;
    const p = e?.player;
    if (e && p) {
      if (this.book.open) this.book.update(e);
      this.downedEl.classList.toggle('hidden', p.downed <= 0);
      if (p.downed > 0) this.downedEl.textContent = `You are down — a friend can revive you (E). Waking in ${Math.ceil(p.downed / 20)}s`;
      this.prompt.innerHTML = promptText(f.state, e);
      this.dialogueKey = drawDialogue(this.dialogue, e, this.dialogueKey, (i) => this.cb.choose(i));
      if (this.sideMode) this.sideKey = drawJournal(this.side, f.state, this.sideKey);
      this.bag.update(e, f.proj, f.state);
      this.store.update(f.state, e);
      this.doll.update(this.store.mate(f.state) ?? e);
      if (this.map.open) this.map.update(f.state, e);
    }
    this.hud.update(f.state, f.local, f.quick, f.net);
    if (this.debugOn) this.debugEl.textContent = `${f.fps.toFixed(0)} fps\n${f.debug}`;
    this.settings.update(f.state, f.local, f.net.role, !this.menuOpen);
    // Speech bubbles follow their speaker.
    this.says = this.says.filter((s) => {
      const sp = f.state.entities.get(s.speaker);
      const pos = { sx: 0, sy: 0, depth: 0 };
      if (now > s.until || !sp || !f.proj || !toScreen(f.proj, sp.pos.x, sp.pos.y, sp.z + thingDef(CONTENT, sp.def).body.height + 0.3, pos) || pos.depth > 30) {
        if (now > s.until || !sp) {
          s.el.remove();
          return false;
        }
        s.el.style.display = 'none';
        return true;
      }
      const canvas = document.getElementById('screen');
      const rect = canvas?.getBoundingClientRect();
      if (!rect) return true;
      s.el.style.display = '';
      s.el.style.left = `${rect.left + (pos.sx / f.proj.W) * rect.width}px`;
      s.el.style.top = `${rect.top + (pos.sy / f.proj.H) * rect.height}px`;
      return true;
    });
  }

  /** The item picked in the open bag, for the quick keys. */
  pickedItem(): ItemId | null {
    return this.bag.picked();
  }

  get element(): HTMLElement {
    return this.root;
  }
}
