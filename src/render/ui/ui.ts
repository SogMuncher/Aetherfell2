// GameUI: owns the HUD and every window, opens and closes them, routes sim events to them.
import type { ItemId, SimEvent, SimState, WorldSampler } from '../../types';
import { CONTENT, itemDef, spellFor } from '../../content';
import { LAYOUT_CSS } from './layout';
import { dressPieces, el, esc, piecesCss, setHtml, setText, themeCss } from './pieces';
import { Hud } from './hud';
import { drawDialogue, drawJournal } from './pages';
import { buildTitleMenu } from './titleMenu';
import { Runebook } from './runebook';
import { CraftWindow } from './craftWindow';
import { MapWindow } from './mapWindow';
import { makeMovable } from './movable';
import { BagWindow } from './bag';
import { promptText } from './prompt';
import { StoreWindow } from './storeWindow';
import { TradeBox } from './tradeBox';
import { PaperdollWindow } from './paperdoll';
import { SettingsMenu } from './settingsMenu';
import { TIP_CSS, Tooltips } from './tooltip';
import { cursorCss } from './cursor';
import { SpeechBubbles } from './speechBubbles';
import type { SpokenLine } from './speechBubbles';
import type { SettingsStore } from '../../settings';

import type { UiCallbacks, UiFrame } from './uiTypes';
export type { MenuAction, UiCallbacks, UiFrame } from './uiTypes';

export class GameUI {
  private root: HTMLElement;
  private hud: Hud;
  private book: Runebook;
  private making: CraftWindow;
  private map: MapWindow;
  private prompt: HTMLElement;
  private toastEl: HTMLElement;
  private log: HTMLElement;
  private dialogue: HTMLElement;
  private side: HTMLElement;
  private menuEl: HTMLElement;
  private debugEl: HTMLElement;
  private downedEl: HTMLElement;
  private sideMode: 'journal' | null = null;
  private bag: BagWindow;
  private doll: PaperdollWindow;
  private store: StoreWindow;
  private trade: TradeBox;
  /** Settings and the Debug cheats sub-menu (settingsMenu.ts). */
  readonly settings: SettingsMenu;
  private debugOn = false;
  private toastTimer = 0;
  private toastNext = 0;
  private toastShown = '';
  private readonly toasts: string[] = [];
  private dialogueKey = '';
  private sideKey = '';
  /** The answer Escape gives in a conversation: step back, else farewell (-1: none). */
  private leaveAt = -1;
  private says: SpeechBubbles;
  /** The timing of the line a speaker just voiced (set by main from the audio), so bubbles type in step. */
  spokenBy: (speaker: number) => SpokenLine | null = () => null;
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
    this.hud = new Hud(host);
    this.prompt = el('div', 'prompt', host);
    el('div', 'cross', host);
    this.toastEl = el('div', 'toast', host);
    this.log = el('div', 'note log', host);
    makeMovable(this.log, 'hud.log');
    this.says = new SpeechBubbles(el('div', 'says', host));
    this.dialogue = el('div', 'panel page dialogue hidden', host);
    makeMovable(this.dialogue, 'dialogue');
    this.trade = new TradeBox(host, (give, take) => this.cb.barter(give, take));
    this.side = el('div', 'panel book side hidden', host);
    makeMovable(this.side, 'journal');
    this.side.addEventListener('click', (ev) => {
      if (ev.target instanceof Element && ev.target.closest('[data-close]')) this.toggle('journal');
    });
    this.book = new Runebook(host, { prepare: (r) => this.cb.prepare(r), close: () => this.toggle('runebook') });
    this.making = new CraftWindow(host, { craft: (r) => this.cb.craft(r), close: () => this.toggle('craft') });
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
    this.map = new MapWindow(host, sampler, () => this.toggle('map'));
    this.debugEl = el('div', 'debug hidden', host);
    this.downedEl = el('div', 'downed hidden', host, 'You are down…');
    this.menuEl = el('div', 'panel menu', host);
    this.settings = new SettingsMenu(host, store, { cheat: (id, v) => this.cb.cheat(id, v) });
    buildTitleMenu(this.menuEl, hasSave, () => this.settings.toggle(), (a, name, code, making) => this.cb.menu(a, name, code, making), (m) => this.cb.preview(m));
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
    return this.menuOpen || this.settings.open || this.sideMode !== null || this.map.open || this.book.open || this.making.open || this.bag.open || this.doll.open || this.store.open || !this.dialogue.classList.contains('hidden');
  }

  /** The frame-rate and details corner (F3, or the Video setting). */
  setDebug(on: boolean): void {
    this.debugOn = on;
    this.debugEl.classList.toggle('hidden', !on);
  }

  toggle(what: 'inventory' | 'paperdoll' | 'journal' | 'map' | 'runebook' | 'craft' | 'debug' | 'escape' | 'settings'): void {
    if (what === 'debug') {
      this.setDebug(!this.debugOn);
      return;
    }
    if (what === 'settings') {
      this.settings.toggle();
      return;
    }
    if (what === 'escape') {
      // Escape closes whatever is open; in a conversation it steps back or says farewell; with nothing open it opens the settings.
      const talking = !this.dialogue.classList.contains('hidden');
      if (talking && this.leaveAt >= 0 && !this.settings.open) {
        this.cb.choose(this.leaveAt);
        return;
      }
      const anyOpen = this.settings.open || this.sideMode !== null || this.bag.open || this.doll.open || this.store.open || this.map.open || this.book.open || this.making.open;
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
      this.making.toggle(false);
    } else if (what === 'craft') {
      this.making.toggle();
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

  /** Big centred news (a place found, a skill up). Several at once take turns instead of overwriting each other. */
  toast(title: string, sub = ''): void {
    const html = `${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    if (html === this.toastShown && this.toastTimer) return;
    if (this.toasts.includes(html)) return;
    this.toasts.push(html);
    if (this.toasts.length > 4) this.toasts.shift();
  }

  private showToasts(now: number): void {
    if (this.toastTimer && now > this.toastTimer) {
      this.toastEl.style.opacity = '0';
      this.toastTimer = 0;
      this.toastNext = now + 900; // let it fade before the next one comes up
    }
    if (this.toastTimer || now < this.toastNext) return;
    const next = this.toasts.shift();
    if (next === undefined) return;
    this.toastEl.innerHTML = this.toastShown = next;
    this.toastEl.style.opacity = '1';
    this.toastTimer = now + (this.toasts.length ? 2600 : 3500);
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
        if (state.entities.has(e.speaker)) this.says.add(e.speaker, e.text, this.spokenBy(e.speaker));
        break;
      }
      default:
        break;
    }
  }

  update(f: UiFrame): void {
    const now = performance.now();
    this.showToasts(now);
    const e = f.local;
    const p = e?.player;
    if (e && p) {
      if (this.book.open) this.book.update(e);
      if (this.making.open) this.making.update(e);
      this.downedEl.classList.toggle('hidden', p.downed <= 0);
      if (p.downed > 0) setText(this.downedEl, `You are down — a friend can revive you (E). Waking in ${Math.ceil(p.downed / 20)}s`);
      setHtml(this.prompt, promptText(f.state, e));
      this.dialogueKey = drawDialogue(this.dialogue, e, this.dialogueKey, (i) => this.cb.choose(i));
      const opts = p.dialogue?.options ?? [];
      const back = opts.findIndex((o) => o.action === 'back');
      this.leaveAt = back >= 0 ? back : opts.findIndex((o) => o.action === 'farewell');
      this.trade.update(e);
      if (this.sideMode) this.sideKey = drawJournal(this.side, f.state, this.sideKey);
      this.bag.update(e, f.proj, f.state);
      this.store.update(f.state, e);
      this.doll.update(this.store.mate(f.state) ?? e);
      if (this.map.open) this.map.update(f.state, e);
    }
    this.hud.update(f.state, f.local, f.quick, f.net);
    if (this.debugOn) setText(this.debugEl, `${f.fps.toFixed(0)} fps\n${f.debug}`);
    this.settings.update(f.state, f.local, f.net.role, !this.menuOpen);
    this.says.update(f.state, f.proj);
  }

  /** A quick key was pressed: its pouch lights up (or shakes red when it is empty). */
  quickUsed(slot: number): void {
    this.hud.flash(slot);
  }

  /** The item picked in the open bag, for the quick keys. */
  pickedItem(): ItemId | null {
    return this.bag.picked();
  }

  get element(): HTMLElement {
    return this.root;
  }
}
