// The traveller's letter of passage: every choice stands on it in ink, struck out and written anew as it changes, letter by letter in order
import { ROAD } from '../../../content/makingRoad';

export interface LetterLine {
  /** Class of the line (its size and weight). */
  look: string;
  text: string;
  /** Pictures at its head (image URLs), and the note a click on it shows. */
  icons?: readonly string[];
  tip?: string;
  /** Written at the end of the line, and whether it helps or costs them. */
  val?: string;
  tone?: 'good' | 'bad';
}

interface Row {
  el: HTMLElement;
  key: string;
  chars: HTMLElement[];
  shown: number;
  /** Seconds the old words still take to fade before the new are written. */
  wait: number;
}

export class Letter {
  private readonly rows: Row[] = [];
  private left = 0;

  /** `heard` as the pen starts on a line. */
  constructor(private readonly host: HTMLElement, private readonly heard: () => void) {}

  /** `now`: there at once, without the pen (while a slider moves). */
  write(lines: readonly LetterLine[], now = false): void {
    for (const r of this.rows.splice(lines.length)) r.el.remove();
    lines.forEach((l, i) => {
      let r = this.rows[i];
      if (!r) {
        const el = document.createElement('div');
        this.host.appendChild(el);
        this.rows.push((r = { el, key: '', chars: [], shown: 0, wait: 0 }));
      }
      const key = `${l.look}|${l.text}|${l.val ?? ''}|${l.tone ?? ''}|${l.icons?.length ?? 0}|${l.icons?.map((u) => u.length).join() ?? ''}`;
      if (l.tip) r.el.dataset.tip = l.tip;
      else delete r.el.dataset.tip;
      if (r.key === key) return;
      const fresh = r.key === '';
      Object.assign(r, { key, shown: 0, wait: fresh ? 0 : 0.09, chars: [] });
      r.el.className = `line ${l.look}`;
      r.el.replaceChildren();
      for (const u of l.icons ?? []) {
        const img = document.createElement('img');
        img.src = u;
        img.alt = '';
        r.chars.push(img);
        r.el.appendChild(img);
      }
      // Words are kept whole, so a line breaks where it will when it is full.
      for (const word of l.text.split(/(?<= )/)) {
        const w = document.createElement('span');
        w.className = 'word';
        for (const c of word) {
          const s = document.createElement('i');
          s.textContent = c;
          r.chars.push(s);
          w.appendChild(s);
        }
        r.el.appendChild(w);
      }
      if (l.val !== undefined) {
        const v = document.createElement('i');
        v.className = `val ${l.tone ?? ''}`;
        v.textContent = l.val;
        r.chars.push(v);
        r.el.appendChild(v);
      }
      if (now) {
        for (const c of r.chars) c.classList.add('wet', 'dry');
        r.shown = r.chars.length;
        r.wait = 0;
      }
    });
  }

  /** One pen: lines are written from the top down, one after the other. */
  frame(dt: number): void {
    this.left += dt * ROAD.pen;
    for (const r of this.rows) {
      if (r.shown >= r.chars.length) continue;
      if ((r.wait -= dt) > 0) return void (this.left = 0);
      if (r.shown === 0) this.heard();
      while (this.left >= 1 && r.shown < r.chars.length) {
        this.left--;
        r.chars[r.shown++]?.classList.add('wet');
      }
      if (r.shown < r.chars.length) return;
    }
    this.left = 0;
  }
}
