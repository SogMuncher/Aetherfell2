// The runebook (B): a bound book of parchment where you lay known runes in a row, see what they make, and prepare it.
import type { Entity, RuneId } from '../../types';
import { CONTENT, composeSpell, describeSpell, spellKey } from '../../content';
import { makeMovable } from './movable';
import { el, esc } from './pieces';

export interface RunebookCallbacks {
  prepare(runes: readonly RuneId[]): void;
  close(): void;
}

export class Runebook {
  readonly el: HTMLElement;
  open = false;
  private key = '';
  /** Runes laid into the book's slots but not prepared yet (local to this screen). */
  private draft: RuneId[] = [];

  constructor(host: HTMLElement, private readonly cb: RunebookCallbacks) {
    this.el = el('div', 'panel book runebook hidden', host);
    makeMovable(this.el, 'runebook', true);
  }

  /** Closing with B (no force) prepares the runes laid in, if they make a spell. */
  toggle(force?: boolean): void {
    if (force === undefined && this.open && this.draft.length && composeSpell(CONTENT, this.draft).ok) this.cb.prepare(this.draft);
    this.open = force ?? !this.open;
    this.draft = [];
    this.key = '';
    this.el.classList.toggle('hidden', !this.open);
  }

  /** The runebook: lay known runes into the row (as many as you like, again and again), see what they make, prepare it. */
  update(e: Entity): void {
    const p = e.player ? e.actor?.sheet : undefined;
    if (!p) return;
    const key = `${this.draft.join('+')}|${p.runes.join(',')}|${spellKey(p.prepared)}|${p.maxMana}`;
    if (key === this.key) return;
    this.key = key;
    const draft = this.draft;
    const slots = Array.from({ length: draft.length + 1 }, (_, i) => {
      const r = draft[i];
      const d = r ? CONTENT.runes[r] : undefined;
      return d ? `<button class="slot full" data-slot="${i}">${esc(d.glyph)}<small>${esc(d.name)}</small></button>` : `<div class="slot"></div>`;
    }).join('');
    let preview = '';
    let canPrepare = false;
    const already = draft.length > 0 && spellKey(draft) === spellKey(p.prepared);
    const now = p.prepared.length ? composeSpell(CONTENT, p.prepared) : null;
    if (!draft.length && now?.ok) preview = `<h3>Prepared</h3><div class="spellname">${esc(now.spell.name)}</div><div class="words">“${esc(now.spell.words)}”</div>`;
    if (draft.length) {
      const made = composeSpell(CONTENT, draft);
      if (made.ok) {
        const sp = made.spell;
        canPrepare = !already;
        const casts = Math.floor(p.maxMana / sp.cost);
        preview = `<div class="spellname">${esc(sp.name)}</div><div class="words">“${esc(sp.words)}”</div>
          <div>${sp.cost} aether a cast · ${casts ? `about ${casts} cast${casts === 1 ? '' : 's'} from full` : 'more than you can hold'} · ${(sp.channel / 20).toFixed(1)} s to channel</div>
          ${describeSpell(CONTENT, sp).map((l) => `<div>· ${esc(l)}</div>`).join('')}`;
      } else preview = `<div class="problem">${esc(made.problem)}</div>`;
    }
    const group = (title: string, pick: (id: RuneId) => boolean): string => {
      const btns = CONTENT.runeOrder
        .filter(pick)
        .map((id) => {
          const d = CONTENT.runes[id];
          if (!d) return '';
          if (!p.runes.includes(id)) return `<div class="rune unknown"><b>?</b></div>`;
          const on = draft.includes(id) ? ' on' : '';
          return `<button class="rune${on}" data-rune="${esc(id)}" data-tip="${esc(`${d.name}\n${d.text}`)}"><b>${esc(d.glyph)}</b><small>${esc(d.name)}</small></button>`;
        })
        .join('');
      return `<h3>${title}</h3><div class="grid">${btns}</div>`;
    };
    this.el.innerHTML = `<div class="leaf"><h2>Runebook</h2>
      <div class="slots">${slots}</div>
      <div class="preview">${preview}</div>
      <div class="row"><button data-act="prepare"${canPrepare ? '' : ' disabled'}>${already ? 'Prepared' : 'Prepare spell'}</button><button data-act="clear">Clear</button><button data-act="close">Close <kbd>B</kbd></button></div>
      </div><div class="leaf">${group('Elements', (id) => !!CONTENT.runes[id]?.essence)}
      ${group('Forms', (id) => !!CONTENT.runes[id]?.form)}
      ${group('Augments', (id) => !!CONTENT.runes[id]?.augment)}</div>`;
    this.el.querySelectorAll<HTMLElement>('button[data-rune]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.rune;
        if (!id) return;
        this.draft = [...this.draft, id];
        this.update(e);
      }),
    );
    this.el.querySelectorAll<HTMLElement>('button[data-slot]').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.slot);
        this.draft = this.draft.filter((_, j) => j !== i);
        this.update(e);
      }),
    );
    this.el.querySelectorAll<HTMLElement>('button[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'prepare' && !already && composeSpell(CONTENT, this.draft).ok) this.cb.prepare(this.draft);
        else if (act === 'clear') {
          this.draft = [];
          this.update(e);
        } else if (act === 'close') this.cb.close();
      }),
    );
  }
}
