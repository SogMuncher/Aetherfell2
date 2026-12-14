// The helm's readout while you work a ship's station: heading, speed, height, wind on the bow, and each lever and the aether left
import type { Entity, SimState } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { el, esc, setHtml } from './pieces';
import { makeMovable } from './movable';

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** A bar for a lever's value: -1..1 drawn from the middle, 0..1 from the left. */
function bar(v: number, centred: boolean): string {
  const k = Math.max(-1, Math.min(1, v));
  const left = centred ? 50 + Math.min(0, k) * 50 : 0;
  const width = centred ? Math.abs(k) * 50 : Math.max(0, k) * 100;
  return `<span class="fill${centred ? ' mid' : ''}"><i style="left:${left.toFixed(0)}%;width:${width.toFixed(0)}%"></i></span>`;
}

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class HelmPanel {
  private readonly box: HTMLElement;
  private shown = false;

  constructor(host: HTMLElement) {
    this.box = el('div', 'band helm hidden', host);
    this.box.dataset.drag = 'all';
    makeMovable(this.box, 'hud.helm');
  }

  update(state: SimState, me: Entity | null): void {
    const at = me?.player?.station != null ? state.entities.get(me.player.station) : undefined;
    const ship = at?.ride ? state.entities.get(at.ride.craft) : undefined;
    const c = ship?.craft;
    if (!ship || !c) {
      if (this.shown) this.box.classList.add('hidden');
      this.shown = false;
      return;
    }
    if (!this.shown) this.box.classList.remove('hidden');
    this.shown = true;
    // World +x is east, +y is south: a bearing counts clockwise from north.
    const bearing = (((ship.angle * 180) / Math.PI + 90) % 360 + 360) % 360;
    const point = POINTS[Math.round(bearing / 45) % 8] ?? 'N';
    const speed = Math.hypot(c.vel.x, c.vel.y);
    const w = state.weather.wind;
    const head = -(w.x * Math.cos(ship.angle) + w.y * Math.sin(ship.angle));
    const rows: string[] = [];
    let fuel = 0;
    for (const o of state.entities.values()) {
      if (o.ride?.craft !== ship.id || !o.control) continue;
      const st = thingDef(CONTENT, o.def).station;
      if (!st) continue;
      if (st.feed) fuel += o.control.v;
      else if (st.axis) rows.push(`<div class="lever"><span>${esc(thingDef(CONTENT, o.def).name)}</span>${bar(o.control.v, st.channel !== 'throttle')}</div>`);
    }
    const wind = Math.hypot(w.x, w.y) < 0.5 ? 'calm' : `${Math.abs(head).toFixed(0)} m/s ${head >= 0 ? 'on the bow' : 'astern'}`;
    setHtml(
      this.box,
      `<div class="dial"><b>${point}</b> ${bearing.toFixed(0)}°  ·  ${speed.toFixed(1)} m/s  ·  ${(c.vz >= 0 ? '▲' : '▼')} ${Math.abs(c.vz).toFixed(1)}  ·  altitude ${ship.z.toFixed(0)} m</div>` +
        `<div class="dial">wind ${wind}  ·  aether <b class="${fuel < 60 ? 'low' : ''}">${fuel > 0 ? clock(fuel) : 'empty'}</b></div>${rows.join('')}`,
    );
  }
}
