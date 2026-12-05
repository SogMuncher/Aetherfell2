// The runebook (B): a bound book of parchment where you lay up to three known runes, see what they make, and prepare it.
import type { Entity, RuneId } from '../../types';
import { CONTENT, MAX_SPELL_RUNES, composeSpell, describeSpell, spellFor, spellKey } from '../../content';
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
    makeMovable(this.el, 'runebook');
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.draft = [];
    this.key = '';
    this.el.classList.toggle('hidden', !this.open);
  }

  /** The runebook: lay up to three known runes into the slots, see what they make, prepare it. */
  update(e: Entity): void {
    const p = e.player;
    if (!p) return;
    const key = `${this.draft.join('+')}|${p.runes.join(',')}|${spellKey(p.prepared)}|${p.maxMana}`;
    if (key === this.key) return;
    this.key = key;
    const draft = this.draft;
    const slots = Array.from({ length: MAX_SPELL_RUNES }, (_, i) => {
      const r = draft[i];
      const d = r ? CONTENT.runes[r] : undefined;
      return d ? `<button class="slot full" data-slot="${i}" title="Remove">${esc(d.glyph)}<small>${esc(d.name)}</small></button>` : `<div class="slot"><small>empty</small></div>`;
    }).join('');
    let preview = '<div class="dim">Pick runes below. A spell needs an essence; add a shape to change how it travels and a power to bend it.</div>';
    let canPrepare = false;
    if (draft.length) {
      const made = composeSpell(CONTENT, draft);
      if (made.ok) {
        const sp = made.spell;
        canPrepare = true;
        const casts = Math.floor(p.maxMana / sp.cost);
        preview = `<div class="spellname">${esc(sp.name)}</div><div class="words">“${esc(sp.words)}”</div>
          <div>${sp.cost} aether a cast · about ${casts} cast${casts === 1 ? '' : 's'} from full</div>
          ${describeSpell(CONTENT, sp).map((l) => `<div>· ${esc(l)}</div>`).join('')}`;
      } else preview = `<div class="problem">${esc(made.problem)}</div>`;
    }
    const current = spellFor(CONTENT, spellKey(p.prepared));
    const group = (title: string, pick: (id: RuneId) => boolean): string => {
      const btns = CONTENT.runeOrder
        .filter(pick)
        .map((id) => {
          const d = CONTENT.runes[id];
          if (!d) return '';
          if (!p.runes.includes(id)) return `<div class="rune unknown" title="Not found yet. Search ruins and standing stones."><b>?</b><small>unknown</small></div>`;
          const on = draft.includes(id) ? ' on' : '';
          return `<button class="rune${on}" data-rune="${esc(id)}" title="${esc(d.text)}"><b>${esc(d.glyph)}</b><small>${esc(d.name)}</small></button>`;
        })
        .join('');
      return `<h3>${title}</h3><div class="grid">${btns}</div>`;
    };
    const known = p.runes.length;
    const total = CONTENT.runeOrder.length;
    this.el.innerHTML = `<div class="leaf"><h2>Runebook</h2>
      <div class="dim">Prepared: ${current ? esc(current.name) : 'nothing'} · ${known} of ${total} runes found</div>
      <div class="slots">${slots}</div>
      <div class="preview">${preview}</div>
      <div class="row"><button data-act="prepare"${canPrepare ? '' : ' disabled'}>Prepare spell</button><button data-act="clear">Clear</button><button data-act="close">Close <kbd>B</kbd></button></div>
      </div><div class="leaf">${group('Essences — what it is made of', (id) => !!CONTENT.runes[id]?.essence)}
      ${group('Shapes — how it travels', (id) => !!CONTENT.runes[id]?.shape)}
      ${group('Powers — how it bends', (id) => !!CONTENT.runes[id]?.power)}
      <div class="hint">Hover a rune to read it. Hidden runes wait in ruins and at standing stones.</div></div>`;
    this.el.querySelectorAll<HTMLElement>('button[data-rune]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.rune;
        if (!id) return;
        if (this.draft.includes(id)) this.draft = this.draft.filter((x) => x !== id);
        else if (this.draft.length < MAX_SPELL_RUNES) this.draft = [...this.draft, id];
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
        if (act === 'prepare' && composeSpell(CONTENT, this.draft).ok) this.cb.prepare(this.draft);
        else if (act === 'clear') {
          this.draft = [];
          this.update(e);
        } else if (act === 'close') this.cb.close();
      }),
    );
  }

}
