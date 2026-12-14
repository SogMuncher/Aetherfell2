// What a place gets once laid out: mounds under raised buildings, its workplaces (staffed), shop signs and a village signpost.
import type { CompassSide, PlannedStructure } from '../../types';
import { turnCell } from '../../types';
import { CONTENT } from '../../content';
import { houseFor } from './cityParts';
import { hash2 } from './noise';
import type { House, Mound, SiteLayout, Signpost } from './sites';
import { featureRoll } from './siteKinds';
import { indexPlan, structuresIn } from './siteIndex';
import { gathersOf } from './siteGathers';

const SIDE_NAMES: Record<CompassSide, string> = { n: 'north', e: 'east', s: 'south', w: 'west' };

/** The word for a compass side. */
export function sideName(s: CompassSide): string {
  return SIDE_NAMES[s];
}

/** Which compass side a direction points to (y grows south). */
export function sideOf(dx: number, dy: number): CompassSide {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : dy > 0 ? 's' : 'n';
}

/**
 * Fills in what follows from the plan, all from recipe data: a mound under each building whose recipe stands on one
 * (and rolls it), the workplaces (recipes with `staff`, nearest the middle first, at most the site's `staffed`), a sign
 * beside each workplace's door (its trade's `sign`), and in a village a signpost by the square pointing the way to each of them.
 */
export function finish(seed: number, laid: SiteLayout, wet: (x: number, y: number) => boolean): SiteLayout {
  const site = withPassages(seed, laid, wet);
  const mounds: Mound[] = [];
  const work: House[] = [];
  for (const s of site.plan) {
    const def = CONTENT.structures[s.id];
    if (!def) continue;
    if (def.mound && hash2(s.seed % 1000003, 41, 7) < def.mound.chance) {
      const h = def.mound.height;
      mounds.push({ x0: s.x - 1, y0: s.y - 1, x1: s.x + s.fx, y1: s.y + s.fy, h, skirt: h * 3 + 2 });
    }
    if (def.staff) work.push(houseFor(s));
  }
  const mid = site.square;
  const far = (h: House): number => Math.hypot(h.doorX - mid.x, h.doorY - mid.y);
  work.sort((a, b) => far(a) - far(b));
  const workplaces = work.slice(0, CONTENT.sites[site.kind]?.staffed ?? work.length);
  const signs: Signpost[] = [...site.signs];
  const ways = new Map<CompassSide, string[]>();
  for (const h of workplaces) {
    // The sign is the trade of whoever works there first (worldPopulate picks staff the same way).
    const def = CONTENT.structures[h.building];
    const staff = def?.staff;
    const sign = staff ? CONTENT.roles[staff.roles[h.structure.seed % staff.roles.length] ?? '']?.sign : undefined;
    if (!def || !sign) continue;
    // Beside the door, against the wall, a step to the door's right.
    const g = h.geometry;
    const dx = g.in.x - g.out.x;
    const dy = g.in.y - g.out.y;
    signs.push({ thing: 'shopSign', x: g.out.x + 0.5 - dy * 1.5 - dx * 0.1, y: g.out.y + 0.5 + dx * 1.5 - dy * 0.1, text: sign });
    const side = sideOf(h.doorX - mid.x, h.doorY - mid.y);
    const list = ways.get(side) ?? [];
    if (!list.includes(def.name)) list.push(def.name);
    ways.set(side, list);
  }
  if (site.layout.shape === 'village' && (CONTENT.sites[site.kind]?.villagers?.length ?? 0) > 0 && site.houses.length >= 3) {
    const text = [...ways].map(([sd, names]) => `${sideName(sd).replace(/^./, (c) => c.toUpperCase())}: ${names.join(', ')}.`).join(' ');
    signs.push({ thing: 'signpost', x: mid.x + 3.5, y: mid.y + 3.5, text: `Welcome to {place}.${text ? ` ${text}` : ''}` });
  }
  return { ...site, mounds, workplaces, signs, gathers: gathersOf(site) };
}

/**
 * A population entry with `build` (a stair down raised as a barrow) joins the plan with its mouth at the entry's spot, turned
 * whichever way first keeps it clear of the other buildings and within the place; with no room it stands bare.
 */
function withPassages(seed: number, site: SiteLayout, wet: (x: number, y: number) => boolean): SiteLayout {
  const extra: PlannedStructure[] = [];
  const pop = CONTENT.sites[site.kind]?.population ?? [];
  pop.forEach((e, k) => {
    const def = e.build ? CONTENT.structures[e.build] : undefined;
    if (!e.build || !def || e.place.at !== 'centre') return;
    for (let n = 0; n < e.count; n++) {
      if (!featureRoll(seed, site.rx, site.ry, k, n, e.chance)) continue;
      const W = def.width[0];
      const D = def.depth[0];
      const mx = site.cx + (e.place.offset?.[0] ?? 0);
      const my = site.cy + (e.place.offset?.[1] ?? 0);
      const r0 = Math.floor(hash2(seed % 1000003, site.rx * 7 + k, site.ry * 13 + n) * 4);
      for (let t = 0; t < 4; t++) {
        const rot = (r0 + t) & 3;
        const [ox, oy] = turnCell(1, -1, W, D, rot);
        const turned = rot & 1;
        const fx = turned ? D : W;
        const fy = turned ? W : D;
        // The lowest corner: the mouth's cell less its turned offset, then the box's own corner.
        const ax = mx - ox;
        const ay = my - oy;
        const s: PlannedStructure = { id: e.build, x: ax, y: ay, rot, w: W, d: D, seed: Math.floor(hash2(seed % 1000003, ax, ay) * 1e9), fx, fy };
        const far = Math.max(Math.hypot(ax - site.cx, ay - site.cy), Math.hypot(ax + fx - site.cx, ay - site.cy), Math.hypot(ax - site.cx, ay + fy - site.cy), Math.hypot(ax + fx - site.cx, ay + fy - site.cy));
        if (far > site.radius + 2 || inWater(wet, ax - 1, ay - 1, ax + fx, ay + fy) || structuresIn(site, ax - 1, ay - 1, ax + fx, ay + fy).length > 0 || extra.some((o) => o.x <= ax + fx && o.x + o.fx >= ax && o.y <= ay + fy && o.y + o.fy >= ay)) continue;
        extra.push(s);
        break;
      }
    }
  });
  if (extra.length === 0) return site;
  const plan = [...site.plan, ...extra];
  return { ...site, plan, index: indexPlan(plan) };
}

/** Any cell of the box (x0, y0)..(x1, y1) in a river or lake: a barrow sunk there would be drawn under its water. */
function inWater(wet: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number): boolean {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wet(x + 0.5, y + 0.5)) return true;
  return false;
}
