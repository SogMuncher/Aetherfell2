// The always-on HUD: flasks, quick keys, prepared spell, compass band, day and party plates. Each part can be dragged.
import type { Entity, ItemStack, NetStatus, SimState } from '../../types';
import { bagOf } from '../../types';
import { CONTENT, isNight, itemDef, overcastAt, rainAt, spellFor, spellKey } from '../../content';
import { iconUrl } from './bagParts';
import { makeMovable } from './movable';
import { el, esc } from './pieces';
import { Vessels } from './vessels';

export interface HudCallbacks {
  book(): void;
  bag(): void;
}

export class Hud {
  private readonly vessels: Vessels;
  private readonly quickbar: HTMLElement;
  private quickKey = '';
  private readonly spellbar: HTMLElement;
  private spellbarKey = '';
  private readonly compass: HTMLElement;
  private readonly info: HTMLElement;
  private readonly netEl: HTMLElement;

  constructor(host: HTMLElement, private readonly cb: HudCallbacks) {
    const left = el('div', 'hud-left', host);
    left.dataset.drag = 'all';
    this.quickbar = el('div', 'belt', left);
    this.vessels = new Vessels(el('div', 'shelf vessels', left));
    this.spellbar = el('div', 'slab spellbar', host);
    this.compass = el('div', 'band compass', host);
    this.info = el('div', 'band info', host);
    this.netEl = el('div', 'band net', host);
    for (const [e, name] of [[left, 'hud.flasks'], [this.spellbar, 'hud.spell'], [this.compass, 'hud.compass'], [this.info, 'hud.day'], [this.netEl, 'hud.party']] as const) {
      e.dataset.drag = 'all';
      makeMovable(e, name);
    }
  }

  update(state: SimState, e: Entity | null, quick: readonly string[], net: NetStatus): void {
    const p = e?.player;
    if (e && p) {
      this.vessels.update([[Math.max(0, e.hp), e.maxHp], [p.stamina, p.maxStamina], [p.mana, p.maxMana]], e);
      this.updateSpellbar(e);
      this.updateQuickbar(bagOf(e), quick);
      this.updateCompass(state, e);
    }
    const w = state.weather;
    const hours = Math.floor(w.time * 24);
    const mins = Math.floor((w.time * 24 - hours) * 60);
    const here = e ? rainAt(CONTENT.sky, w, e.pos.x, e.pos.y) : w.rain;
    const over = e ? overcastAt(CONTENT.sky, w, e.pos.x, e.pos.y) : w.cloud;
    const sky = here > 0.6 ? 'storm' : here > 0.15 ? 'rain' : over > 0.5 ? 'overcast' : w.rain > 0.3 ? 'storms about' : 'clear';
    const wind = Math.hypot(w.wind.x, w.wind.y);
    this.info.textContent = `Day ${w.day}  ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}  ${sky}, wind ${wind.toFixed(0)} m/s${w.aurora > 0 && isNight(CONTENT.rules.day, w.time) ? '  ✦ aurora' : ''}`;
    this.netEl.classList.toggle('busy', net.message !== '');
    this.netEl.textContent = net.role === 'solo' ? net.message || 'solo' : `${net.role}${net.code ? `  code ${net.code}` : ''}  ·  ${net.peers + 1} in party${net.message ? `\n${net.message}` : ''}`;
  }

  /** The quick-use belt: a pouch per key with the picture of what is in it and how many you carry. */
  private updateQuickbar(inv: readonly ItemStack[], quick: readonly string[]): void {
    const have = (id: string): number =>
      id === '@throwable' ? inv.filter((s) => itemDef(CONTENT, s.id)?.thrown).reduce((n, s) => n + s.count, 0) : inv.filter((s) => s.id === id).reduce((n, s) => n + s.count, 0);
    const name = (id: string): string => (id === '@throwable' ? 'something to throw' : (itemDef(CONTENT, id)?.name ?? id));
    // What the pouch shows: the item itself, or for 'anything throwable' the first such thing carried.
    const shown = (id: string): string => (id === '@throwable' ? (inv.find((s) => itemDef(CONTENT, s.id)?.thrown)?.id ?? '') : id);
    const parts = quick.map((id, i) => ({ i, id, n: id ? have(id) : 0, pic: id ? shown(id) : '' }));
    const key = parts.map((p) => `${p.i}${p.id}${p.n}${p.pic}`).join('|');
    if (key === this.quickKey) return;
    this.quickKey = key;
    this.quickbar.innerHTML = parts
      .map((p) => `<div class="pocket${p.n > 0 && p.pic ? '' : ' empty'}" data-tip="${esc(p.id ? `${name(p.id)}${p.n ? ` ×${p.n}` : ' (none left)'}` : 'Empty pouch')}\nKey ${p.i + 1}${p.id ? '' : ': click an item in the bag, then this number'}"><kbd>${p.i + 1}</kbd>${p.pic ? `<img alt="" src="${iconUrl(p.pic)}">` : ''}${p.n > 1 ? `<span class="n">${p.n}</span>` : ''}</div>`)
      .join('');
  }

  /** The prepared spell as runes cut in a slate, its cost, and the runebook and bag buttons. */
  private updateSpellbar(e: Entity): void {
    const p = e.player;
    if (!p) return;
    const sp = spellFor(CONTENT, spellKey(p.prepared));
    const low = sp ? p.mana < sp.cost : false;
    const key = `${spellKey(p.prepared)}|${low}`;
    if (key === this.spellbarKey) return;
    this.spellbarKey = key;
    const glyphs = p.prepared.map((r) => `<span class="glyph">${esc(CONTENT.runes[r]?.glyph ?? '?')}</span>`).join('');
    const buttons = '<button data-book>Runebook <kbd>B</kbd></button><button data-bag>Bag <kbd>I</kbd></button>';
    this.spellbar.classList.toggle('low', low);
    this.spellbar.innerHTML = sp
      ? `<div class="glyphs">${glyphs}</div><div class="name">${esc(sp.name)}</div><div class="cost">${sp.cost} aether</div>${buttons}`
      : `<div class="name dim">No spell prepared</div>${buttons}`;
    this.spellbar.querySelector('button[data-book]')?.addEventListener('click', () => this.cb.book());
    this.spellbar.querySelector('button[data-bag]')?.addEventListener('click', () => this.cb.bag());
  }

  private updateCompass(state: SimState, e: Entity): void {
    const width = this.compass.clientWidth || 400;
    const fov = 2.2;
    const parts: string[] = ['<div class="needle"></div>'];
    const mark = (ang: number, cls: string, text: string): void => {
      let d = ang - e.angle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > fov / 2) return;
      parts.push(`<span class="${cls}" style="left:${(0.5 + d / fov) * width}px">${text}</span>`);
    };
    // World +x is east, +y is south (screen-style).
    mark(0, 'cardinal', 'E');
    mark(Math.PI / 2, 'cardinal', 'S');
    mark(Math.PI, 'cardinal', 'W');
    mark(-Math.PI / 2, 'cardinal', 'N');
    for (let i = 0; i < 8; i++) mark((i * Math.PI) / 4 + Math.PI / 8, 'tick', '·');
    for (const l of state.locations) {
      const d = Math.hypot(l.pos.x - e.pos.x, l.pos.y - e.pos.y);
      if (!l.discovered || d > 2500 || d < 6) continue;
      mark(Math.atan2(l.pos.y - e.pos.y, l.pos.x - e.pos.x), 'loc', `◆${esc(l.name)} ${d > 1000 ? `${(d / 1000).toFixed(1)}km` : `${Math.round(d)}m`}`);
    }
    for (const id of Object.values(state.players)) {
      const o = state.entities.get(id);
      if (!o || o === e || !o.player) continue;
      mark(Math.atan2(o.pos.y - e.pos.y, o.pos.x - e.pos.x), 'friend', `● ${esc(o.player.name)}`);
    }
    this.compass.innerHTML = parts.join('');
  }
}
