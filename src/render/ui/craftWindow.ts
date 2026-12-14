// The making window (K): recipes you know, what each needs against what you carry, and the work under way
import type { Entity, ItemStack, RecipeDef } from '../../types';
import { bagOf } from '../../types';
import { CONTENT, aName, craftProblem, dialsOf, haveFor, parseGear, recipeAt, takeName, workProgress, workTicks } from '../../content';
import { makeMovable } from './movable';
import { el, esc } from './pieces';

export interface CraftCallbacks {
  /** Start working this recipe ('' stops). */
  craft(recipe: string): void;
  close(): void;
}

/** Where what a recipe makes ends up, for what is built or set down rather than packed: each is made as a piece to hold and place (sim/rpg/pieces). */
function where(r: RecipeDef): string {
  const m = r.makes;
  const hold = 'Made as a piece for your pack. Hold it and a ghost shows where it goes as you look; click to place it, T to turn it.';
  if (m.structure) return `${hold} It stands a few steps ahead with its door toward you, where nothing stands yet.`;
  if (m.ground) return `${hold} It paves the bare ground you look at.`;
  if (m.tile) return `${hold} It needs the ground or a piece beside it to hold it up.`;
  if (m.thing) return CONTENT.things[m.thing]?.claims ? `${hold} Where it stands becomes your home.` : hold;
  return '';
}

export class CraftWindow {
  readonly el: HTMLElement;
  open = false;
  private key = '';
  private pick = '';
  private pct: HTMLElement | null = null;
  /** The make chosen for forged pieces: dial -> option (left out = as it comes). */
  private want: Record<string, string> = {};
  private cart: readonly ItemStack[] = [];
  private cartName = '';

  constructor(host: HTMLElement, private readonly cb: CraftCallbacks) {
    this.el = el('div', 'panel book runebook craftbook hidden', host);
    makeMovable(this.el, 'craftbook', true);
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.key = '';
    this.el.classList.toggle('hidden', !this.open);
  }

  /** `cart` is what is stored in the cart you pull (called `cartName`): recipes take from it too. */
  update(e: Entity, cart: readonly ItemStack[] = this.cart, cartName = this.cartName): void {
    this.cart = cart;
    this.cartName = cartName;
    const sh = e.actor?.sheet;
    if (!sh || !e.actor) return;
    const known = sh.known ?? [];
    if (!known.includes(this.pick)) this.pick = known[0] ?? '';
    const w = e.actor.working;
    const wp = workProgress(CONTENT, e);
    const wr = wp?.recipe;
    const pct = wp ? Math.min(99, Math.floor(100 * wp.share)) : -1;
    // The share done is left out: rebuilding the window at every percent swallowed clicks and hover. It is written in place below.
    const key = `${known.join(',')}|${this.pick}|${JSON.stringify(bagOf(e))}|${JSON.stringify(cart)}|${e.actor.weapon ?? ''}|${w?.recipe ?? ''}|${wp?.away ?? ''}|${JSON.stringify(this.want)}`;
    if (key === this.key) {
      if (this.pct && this.pct.textContent !== `${pct}%`) this.pct.textContent = `${pct}%`;
      return;
    }
    this.key = key;
    // What you could make right now comes first and stands out; the rest keep the order they were learned in.
    const ready = new Set(known.filter((id) => craftProblem(CONTENT, e, id, cart) === null));
    const list = [...known.filter((id) => ready.has(id)), ...known.filter((id) => !ready.has(id))]
      .map((id) => {
        const r = CONTENT.recipes[id];
        if (!r) return '';
        return `<button class="rune${id === this.pick ? ' on' : ''}${ready.has(id) ? ' ready' : ''}" data-r="${esc(id)}"><small>${esc(r.name)}</small></button>`;
      })
      .join('');
    const r = CONTENT.recipes[this.pick];
    const form = r?.grade && r.makes.item ? parseGear(CONTENT.gear, r.makes.item)?.form : undefined;
    const dials = form ? dialsOf(CONTENT.gear, form) : [];
    let detail = '<div class="problem">Pick things up to learn what they make.</div>';
    if (r) {
      const needs = r.takes
        .map((t) => {
          const all = haveFor(CONTENT, e, t, cart);
          const inCart = all - haveFor(CONTENT, e, t);
          return `<div${all < t.count ? ' class="short"' : ''}>· ${t.count} ${esc(takeName(CONTENT, t))} <small>(you have ${all}${inCart ? `, ${inCart} in the ${esc(cartName)}` : ''})</small></div>`;
        })
        .join('');
      const extra = [r.tool ? `a tool to ${r.tool} with` : '', r.heat ? 'a fire close by' : '', recipeAt(CONTENT, r, e) ? aName(Object.values(CONTENT.things).find((d) => d.workplace === recipeAt(CONTENT, r, e))?.name ?? 'workplace') : ''].filter(Boolean).join(', ');
      const why = craftProblem(CONTENT, e, this.pick, cart);
      detail = `<div class="spellname">${esc(r.name)}</div>${needs}
        ${extra ? `<div>Needs ${esc(extra)}.</div>` : ''}
        ${where(r) ? `<div><small>${esc(where(r))}</small></div>` : ''}
        <div>${esc(r.skill)} · about ${Math.round(workTicks(CONTENT, r, e, 1))} s at your hands</div>
        ${dials.length ? `<div>Made as you choose:</div>${dials.map((d) => `<div><small>${esc(d.id.replace(/([A-Z])/g, ' $1').toLowerCase())}</small> ${['', ...d.options].map((o) => `<button class="rune${(this.want[d.id] ?? '') === o ? ' on' : ''}" data-d="${esc(d.id)}" data-o="${esc(o)}"><small>${esc(o || 'any')}</small></button>`).join('')}</div>`).join('')}` : ''}
        ${why ? `<div class="problem">${esc(why)}</div>` : ''}`;
    }
    const doing = wr ? `<div class="doing${wp?.away ? ' away' : ''}">Working on ${esc(wr.name.toLowerCase())}: <span class="pct">${pct}%</span> <small>${wp?.away ? '(paused: go back to where you began)' : '(stay put)'}</small></div>` : '';
    this.el.innerHTML = `<div class="leaf"><h2>Making</h2><div class="grid">${list}</div>${doing}</div>
      <div class="leaf"><div class="preview">${detail}</div>
      <div class="row"><button data-act="make"${r && !w ? '' : ' disabled'}>Make</button><button data-act="stop"${w ? '' : ' disabled'}>Stop</button><button data-act="close">Close <kbd>K</kbd></button></div></div>`;
    this.pct = this.el.querySelector('.pct');
    this.el.querySelectorAll<HTMLElement>('button[data-r]').forEach((b) =>
      b.addEventListener('click', () => {
        this.pick = b.dataset.r ?? '';
        this.update(e);
      }),
    );
    this.el.querySelectorAll<HTMLElement>('button[data-d]').forEach((b) =>
      b.addEventListener('click', () => {
        const d = b.dataset.d ?? '';
        if (b.dataset.o) this.want[d] = b.dataset.o;
        else delete this.want[d];
        this.update(e);
      }),
    );
    this.el.querySelectorAll<HTMLElement>('button[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'make' && this.pick) this.cb.craft(dials.length ? `${this.pick}?${dials.flatMap((d) => (this.want[d.id] ? [`${d.id}=${this.want[d.id]}`] : [])).join('&')}` : this.pick);
        else if (act === 'stop') this.cb.craft('');
        else if (act === 'close') this.cb.close();
      }),
    );
  }
}
