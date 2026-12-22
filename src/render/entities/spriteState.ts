// which picture shows a thing's state (open, gauge, spin frame) and where a tether's tie is drawn between ticks
import type { Entity, SimState, ThingDef } from '../../types';
import { CONTENT, thingDef } from '../../content';
import { poseBetween } from '../lighting';

/** A tether's tie in the world between two ticks, turned and moved with the craft it is made fast to. */
export function tieBetween(state: SimState, t: NonNullable<Entity['tether']>, alphaOf: (e: Entity) => number): { x: number; y: number; z: number } | undefined {
  const c = t.craft === undefined ? undefined : state.entities.get(t.craft);
  const cd = c ? thingDef(CONTENT, c.def).craft : undefined;
  if (!c || !cd) return t.top;
  const at = poseBetween(c, alphaOf(c));
  const dx = t.x - cd.pivot[0];
  const dy = t.y - cd.pivot[1];
  return { x: at.x + dx * Math.cos(at.yaw) - dy * Math.sin(at.yaw), y: at.y + dx * Math.sin(at.yaw) + dy * Math.cos(at.yaw), z: at.z + t.z };
}

/** The picture that shows a thing's state: an opened container's `…Open`, a station's gauge frame `<sprite>N`, a spinning fitting's or an oar's frame. */
export function stateArt(def: ThingDef, e: Entity, sprite: string, spun: number): string {
  const frames = def.spin?.frames ?? def.station?.strokes;
  if (frames) {
    const id = `${sprite}${spun % frames}`;
    if (CONTENT.art[id]) return id;
  }
  const st = def.station;
  if (st?.gauge && e.control) {
    const f = st.feed ? e.control.v / st.feed.max : (e.control.v + 1) / 2;
    const id = `${sprite}${Math.round(Math.max(0, Math.min(1, f)) * (st.gauge - 1))}`;
    if (CONTENT.art[id]) return id;
  }
  if (e.on && CONTENT.art[`${sprite}On`]) return `${sprite}On`;
  return e.container?.opened && CONTENT.art[`${sprite}Open`] ? `${sprite}Open` : sprite;
}
