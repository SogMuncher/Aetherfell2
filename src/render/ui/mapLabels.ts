// The map (M): opens the knee-high miniature (drawn by the renderer) and writes the names over its marks where they stand.
import { CONTENT } from '../../content';
import type { MiniLabel } from '../miniMap';
import { el } from './pieces';

function setStyle(e: HTMLElement, k: 'display' | 'transform' | 'opacity' | 'color', v: string): void {
  if (e.style[k] !== v) e.style[k] = v;
}

export class MapLabels {
  /** Wanted open; the renderer's miniature grows and sinks toward it. */
  open = false;
  private readonly layer: HTMLElement;
  private readonly names: HTMLElement[] = [];
  private rect: DOMRect | undefined;
  private rectOf: HTMLElement | null = null;

  constructor(host: HTMLElement) {
    this.layer = el('div', 'map-names', host);
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
  }

  /** The screen's page rect, measured only on resize, so moving names never forces a page layout. */
  private screenRect(): DOMRect | undefined {
    const canvas = document.getElementById('screen');
    if (canvas !== this.rectOf) {
      this.rectOf = canvas;
      this.rect = undefined;
      if (canvas) new ResizeObserver(() => (this.rect = undefined)).observe(canvas);
    }
    return (this.rect ??= canvas?.getBoundingClientRect());
  }

  update(labels: readonly MiniLabel[]): void {
    const rect = labels.length ? this.screenRect() : undefined;
    const hud = CONTENT.hud;
    let i = 0;
    if (rect) {
      for (const l of labels) {
        const n = this.names[i] ?? (this.names[i] = el('div', 'map-name', this.layer));
        i++;
        if (n.textContent !== l.text) n.textContent = l.text;
        setStyle(n, 'display', '');
        setStyle(n, 'color', l.kind === 2 ? hud.mapFriend : hud.mapFound);
        setStyle(n, 'transform', `translate(${Math.round(rect.left + l.x * rect.width)}px, ${Math.round(rect.top + l.y * rect.height)}px) translate(-50%, -100%)`);
        setStyle(n, 'opacity', String(Math.round(l.alpha * 20) / 20));
      }
    }
    for (; i < this.names.length; i++) {
      const n = this.names[i];
      if (n) setStyle(n, 'display', 'none');
    }
  }
}
