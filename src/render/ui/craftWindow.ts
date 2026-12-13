// The making window (K): recipes you know, what each needs against what you carry, and the work under way
import type { Entity } from '../../types';
import { bagOf } from '../../types';
import { CONTENT, craftProblem, haveFor, recipeAt, takeName, workTicks } from '../../content';
import { makeMovable } from './movable';
import { el, esc } from './pieces';

export interface CraftCallbacks {
  /** Start working this recipe ('' stops). */
  craft(recipe: string): void;
  close(): void;
}

export class CraftWindow {
  readonly el: HTMLElement;
  open = false;
  private key = '';
  private pick = '';

  constructor(host: HTMLElement, private readonly cb: CraftCallbacks) {
    this.el = el('div', 'panel book runebook craftbook hidden', host);
    makeMovable(this.el, 'craftbook');
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.key = '';
    this.el.classList.toggle('hidden', !this.open);
  }

  update(e: Entity): void {
    const sh = e.actor?.sheet;
    if (!sh || !e.actor) return;
    const known = sh.known ?? [];
    if (!known.includes(this.pick)) this.pick = known[0] ?? '';
    const w = e.actor.working;
    const wr = w ? CONTENT.recipes[w.recipe] : undefined;
    const pct = w && wr ? Math.min(99, Math.floor((100 * w.t) / Math.max(1, workTicks(CONTENT, wr, e, 0.05)))) : -1;
    const key = `${known.join(',')}|${this.pick}|${JSON.stringify(bagOf(e))}|${e.actor.weapon ?? ''}|${w?.recipe ?? ''}|${pct}`;
    if (key === this.key) return;
    this.key = key;
    const list = known
      .map((id) => {
        const r = CONTENT.recipes[id];
        if (!r) return '';
        const ready = craftProblem(CONTENT, e, id) === null ? ' ready' : '';
        return `<button class="rune${id === this.pick ? ' on' : ''}${ready}" data-r="${esc(id)}"><small>${esc(r.name)}</small></button>`;
      })
      .join('');
    const r = CONTENT.recipes[this.pick];
    let detail = '<div class="problem">Pick things up to learn what they make.</div>';
    if (r) {
      const needs = r.takes.map((t) => `<div>· ${t.count} ${esc(takeName(CONTENT, t))} <small>(you have ${haveFor(CONTENT, e, t)})</small></div>`).join('');
      const extra = [r.tool ? `a tool to ${r.tool} with` : '', r.heat ? 'a fire close by' : '', recipeAt(CONTENT, r, e) ? `a ${Object.values(CONTENT.things).find((d) => d.workplace === recipeAt(CONTENT, r, e))?.name ?? ''}` : ''].filter(Boolean).join(', ');
      const why = craftProblem(CONTENT, e, this.pick);
      detail = `<div class="spellname">${esc(r.name)}</div>${needs}
        ${extra ? `<div>Needs ${esc(extra)}.</div>` : ''}
        <div>${esc(r.skill)} · about ${Math.round(workTicks(CONTENT, r, e, 1))} s at your hands</div>
        ${why ? `<div class="problem">${esc(why)}</div>` : ''}`;
    }
    const doing = wr ? `<div>Working on ${esc(wr.name.toLowerCase())}: ${pct}% <small>(stay put)</small></div>` : '';
    this.el.innerHTML = `<div class="leaf"><h2>Making</h2><div class="grid">${list}</div>${doing}</div>
      <div class="leaf"><div class="preview">${detail}</div>
      <div class="row"><button data-act="make"${r && !w ? '' : ' disabled'}>Make</button><button data-act="stop"${w ? '' : ' disabled'}>Stop</button><button data-act="close">Close <kbd>K</kbd></button></div></div>`;
    this.el.querySelectorAll<HTMLElement>('button[data-r]').forEach((b) =>
      b.addEventListener('click', () => {
        this.pick = b.dataset.r ?? '';
        this.update(e);
      }),
    );
    this.el.querySelectorAll<HTMLElement>('button[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'make' && this.pick) this.cb.craft(this.pick);
        else if (act === 'stop') this.cb.craft('');
        else if (act === 'close') this.cb.close();
      }),
    );
  }
}
