// The map's miniature as each frame draws it: how far it has opened, the spot it stands on (where you opened it), its marks.
import type { Entity, MiniMapDef, SimState } from '../types';
import { CONTENT } from '../content';

/** A mark on the miniature: a place found (0) or not yet found (1), a friend (2); its world spot and the name over it ('' none). */
export interface MiniMark {
  x: number;
  y: number;
  kind: 0 | 1 | 2;
  name: string;
}

/** A name over a mark, where it lands on the screen (0..1 across and down) and how strongly it shows. */
export interface MiniLabel {
  text: string;
  x: number;
  y: number;
  kind: 0 | 1 | 2;
  alpha: number;
}

export interface MiniMapFrame {
  /** How far the land has grown out from you, in metres of the miniature (0: nothing; radius + band: all of it). */
  front: number;
  /** 0 closed .. 1 fully open, eased. */
  shown: number;
  /** Where it stands (world: where you opened it), the height of its base and of the ground it stands on, the land's height
   * there (the model's level), and which way you face. */
  x: number;
  y: number;
  base: number;
  feet: number;
  ground: number;
  angle: number;
  /** The realm has a sky (clouds, rain and their shadows hang over the model). */
  sky: boolean;
  marks: readonly MiniMark[];
}

/** Opening slows into place; closing speeds up as it sinks. */
export function miniEase(phase: number): number {
  const p = Math.max(0, Math.min(1, phase));
  return 1 - (1 - p) ** 3;
}

/** How far out the land stands at an eased share shown. */
export function miniFront(shown: number, d: MiniMapDef): number {
  return shown * (d.radius + d.open.band);
}

/** The base's height at a share shown, over the ground it stands on: it climbs from the floor to knee height as it opens. */
export function miniBase(feet: number, shown: number, d: MiniMapDef): number {
  return feet + d.height * (1 - d.open.lift * (1 - shown));
}

/** Where it was opened: it stays there while you walk round it. */
interface Anchor {
  x: number;
  y: number;
  feet: number;
  ground: number;
  realm: string;
}

export class MiniMap {
  /** Wanted open (the M key); the miniature grows or sinks toward it. */
  open = false;
  /** Set when it folded away by itself (you walked off or changed realm): the map key's state should follow. */
  folded = false;
  private phase = 0;
  private wasOpen = false;
  private anchor: Anchor | null = null;
  private readonly marks: MiniMark[] = [];
  private readonly out: MiniMapFrame = { front: 0, shown: 0, x: 0, y: 0, base: 0, feet: 0, ground: 0, angle: 0, sky: true, marks: this.marks };

  /** Moves the opening on by `dt` seconds; null while wholly closed (nothing to draw). You stand at x, y on `feet` over
   * land of height `groundHere`; those are taken as its spot when it opens. */
  step(dt: number, state: SimState, me: Entity | undefined, x: number, y: number, feet: number, groundHere: number): MiniMapFrame | null {
    const d = CONTENT.miniMap;
    if (!me) this.open = false;
    const a = this.anchor;
    const away = !!a && (Math.hypot(x - a.x, y - a.y) > d.leave || a.realm !== state.realm);
    if (this.open && away) {
      if (this.wasOpen) {
        this.open = false;
        this.folded = true;
      } else {
        // Opened again somewhere else before the last one had sunk: it starts afresh here.
        this.phase = 0;
        this.anchor = null;
      }
    }
    this.wasOpen = this.open;
    if (this.open && !this.anchor) this.anchor = { x, y, feet, ground: groundHere, realm: state.realm };
    this.phase = Math.max(0, Math.min(1, this.phase + (this.open ? dt / d.open.seconds : -dt / d.close.seconds)));
    const at = this.anchor;
    if (this.phase <= 0 || !me || !at) {
      this.anchor = null;
      return null;
    }
    const shown = miniEase(this.phase);
    const o = this.out;
    o.shown = shown;
    o.front = miniFront(shown, d);
    o.x = at.x;
    o.y = at.y;
    o.base = miniBase(at.feet, shown, d);
    o.feet = at.feet;
    o.ground = at.ground;
    o.angle = me.angle;
    const realm = CONTENT.realms[state.realm];
    o.sky = !realm || realm.sky;
    this.collect(state, me, at.x, at.y, d);
    return o;
  }

  /** Nearest places first (names on the nearest found ones), then friends; a friend past the rim stands on it, toward them. */
  private collect(state: SimState, me: Entity, x: number, y: number, d: MiniMapDef): void {
    const m = this.marks;
    m.length = 0;
    const near = state.locations
      .map((l) => ({ l, k: Math.hypot(l.pos.x - x, l.pos.y - y) }))
      .filter(({ k }) => k <= d.reach)
      .sort((a, b) => a.k - b.k)
      .slice(0, d.marks.places);
    let names = 0;
    for (const { l } of near) {
      const named = l.discovered && names < d.marks.names;
      if (named) names++;
      m.push({ x: l.pos.x, y: l.pos.y, kind: l.discovered ? 0 : 1, name: named ? l.name : '' });
      for (const h of l.heard ?? []) m.push({ x: h.x, y: h.y, kind: 0, name: h.name });
    }
    for (const id of Object.values(state.players)) {
      const o = state.entities.get(id);
      if (!o || o === me || !o.player) continue;
      const dx = o.pos.x - x;
      const dy = o.pos.y - y;
      const k = Math.hypot(dx, dy);
      const s = k > d.reach * 0.96 ? (d.reach * 0.96) / k : 1;
      m.push({ x: x + dx * s, y: y + dy * s, kind: 2, name: o.player.name });
    }
  }
}
