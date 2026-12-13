// Speech bubbles over speakers: glide after them and type their words as the voice says them
import type { SimState } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { toScreen } from '../raycaster/camera';
import type { Projection } from '../raycaster/camera';
import { el, esc } from './pieces';

/** When each part of a voiced line is heard: ms on the page clock, and seconds/characters marks. */
export type SpokenLine = { start: number; marks: readonly { at: number; chars: number }[] };

/** Typing pace for a line nobody voiced (out of earshot, sound off, a creature's murmur). */
const SILENT_CPS = 16;
/** How long a bubble stays after its last word. */
const LINGER_MS = 2600;
/** Seconds for the bubble to close most of the gap to its speaker (the sim moves them in 20 Hz steps). */
const GLIDE = 0.07;

interface Bubble {
  speaker: number;
  text: string;
  start: number;
  marks: readonly { at: number; chars: number }[];
  until: number;
  shown: number;
  el: HTMLElement;
  /** Smoothed anchor in the world; NaN until first placed. */
  x: number;
  y: number;
  z: number;
}

/** Writes a style only when it changes (an unchanged write still dirties the page's styles). */
function setStyle(el: HTMLElement, k: 'display' | 'transform' | 'opacity' | 'zIndex', v: string): void {
  if (el.style[k] !== v) el.style[k] = v;
}

export class SpeechBubbles {
  private list: Bubble[] = [];
  private last = performance.now();
  private readonly at = { sx: 0, sy: 0, depth: 0 };

  // The screen's place on the page, measured again only when it may have moved: measuring every frame forced a layout.
  private rect: DOMRect | undefined;
  private rectOf: HTMLElement | null = null;

  constructor(private readonly layer: HTMLElement) {
    addEventListener('resize', () => (this.rect = undefined));
  }

  private screenRect(): DOMRect | undefined {
    const canvas = document.getElementById('screen');
    if (canvas !== this.rectOf) {
      this.rectOf = canvas;
      this.rect = undefined;
      if (canvas) new ResizeObserver(() => (this.rect = undefined)).observe(canvas);
    }
    return (this.rect ??= canvas?.getBoundingClientRect());
  }

  add(speaker: number, said: string, voiced: SpokenLine | null): void {
    const text = said.length > 64 ? `${said.slice(0, 61)}…` : said;
    const now = performance.now();
    const marks = voiced?.marks.length ? voiced.marks : [{ at: said.length / SILENT_CPS, chars: said.length }];
    const start = voiced?.start ?? now;
    const end = start + (marks[marks.length - 1]?.at ?? 0) * 1000;
    for (const b of this.list) if (b.speaker === speaker) b.until = Math.min(b.until, now);
    this.list.push({ speaker, text, start, marks, until: Math.max(end + LINGER_MS, now + 3000), shown: -1, el: el('div', 'say note', this.layer), x: NaN, y: NaN, z: NaN });
  }

  update(state: SimState, proj: Projection | null): void {
    const now = performance.now();
    const k = 1 - Math.exp(-Math.min(0.1, (now - this.last) / 1000) / GLIDE);
    this.last = now;
    const rect = this.list.length ? this.screenRect() : undefined;
    this.list = this.list.filter((b) => {
      const sp = state.entities.get(b.speaker);
      if (now > b.until || !sp) {
        b.el.remove();
        return false;
      }
      this.type(b, now);
      const tz = sp.z + thingDef(CONTENT, sp.def).body.height + 0.3;
      // A first sight, or a jump (teleport, respawn), places it at once; otherwise it glides after.
      const far = Number.isNaN(b.x) || Math.hypot(sp.pos.x - b.x, sp.pos.y - b.y, tz - b.z) > 4;
      b.x = far ? sp.pos.x : b.x + (sp.pos.x - b.x) * k;
      b.y = far ? sp.pos.y : b.y + (sp.pos.y - b.y) * k;
      b.z = far ? tz : b.z + (tz - b.z) * k;
      if (!proj || !rect || !toScreen(proj, b.x, b.y, b.z, this.at) || this.at.depth > 30) {
        setStyle(b.el, 'display', 'none');
        return true;
      }
      setStyle(b.el, 'display', '');
      // Moved by transform, not left/top, so a talking crowd never re-lays out the page.
      const x = Math.round(rect.left + (this.at.sx / proj.W) * rect.width);
      const y = Math.round(rect.top + (this.at.sy / proj.H) * rect.height);
      setStyle(b.el, 'transform', `translate(${x}px, ${y}px) translate(-50%, -100%)`);
      // Nearer speakers stand in front, farther ones fade back, so a crowd's bubbles stay readable.
      const d = this.at.depth;
      setStyle(b.el, 'opacity', String(Math.round(20 * Math.max(0.35, Math.min(1, 1 - (d - 10) / 30))) / 20));
      setStyle(b.el, 'zIndex', String(Math.max(1, 40 - Math.round(d))));
      return true;
    });
  }

  /** Shows the characters said so far; the unsaid rest keeps its room so the bubble does not grow as it types. */
  private type(b: Bubble, now: number): void {
    const t = (now - b.start) / 1000;
    let prevAt = 0;
    let prevChars = 0;
    let chars = b.text.length;
    for (const m of b.marks) {
      if (t < m.at) {
        chars = prevChars + (m.chars - prevChars) * Math.max(0, (t - prevAt) / Math.max(1e-3, m.at - prevAt));
        break;
      }
      prevAt = m.at;
      prevChars = m.chars;
    }
    const n = Math.min(b.text.length, Math.floor(chars));
    if (n === b.shown) return;
    b.shown = n;
    b.el.innerHTML = `${esc(b.text.slice(0, n))}<span class="unsaid">${esc(b.text.slice(n))}</span>`;
  }
}
