// The paperdoll's hologram filmed in the judge's page: the real window on a clock moved by hand, over a plain backdrop, building and going home, laid out on one sheet
import type { Entity } from '../../src/types';
import { project } from '../../src/render/raycaster/camera';
import { PaperdollWindow } from '../../src/render/ui/paperdoll';
import { stage } from './stage';

/** The window in a page of its own, `w` x `h`. */
export function standDoll(w: number, h: number): PaperdollWindow {
  document.body.innerHTML = '<div id="game"><canvas id="screen"></canvas></div><div id="ui"></div>';
  document.body.style.margin = '0';
  const under = document.getElementById('screen') as HTMLCanvasElement;
  under.width = w;
  under.height = h;
  under.style.cssText = `width:${w}px;height:${h}px;display:block`;
  return new PaperdollWindow(document.getElementById('ui') as HTMLElement, { remove: () => undefined });
}

/** `own` or a follower's (`who=mate`); `from`..`to` s, one picture each `every` s; shut at `shut`; `w` x `h` of the window, `small`: how much smaller each picture is. */
export function filmDoll(o: Record<string, string>): string {
  const n = (k: string, or: number): number => Number(o[k] ?? or);
  const [w, h, small, every, shut, to] = [n('w', 1920), n('h', 1080), n('small', 3), n('every', 0.1), n('shut', 1.8), n('to', 2.8)];
  let t = 0;
  performance.now = () => t * 1000;
  const { sim, me, who } = stage(o.who === 'mate' ? { who: 'villager' } : {});
  const e: Entity = o.who === 'mate' ? who : me;
  e.worn = { torso: 'gear:cuirass:iron:common', head: 'gear:helm:iron:common', legs: 'gear:greaves:iron:common', arms: 'gear:bracers:leather:common' };
  if (e.actor) e.actor.weapon = o.holds ?? 'gear:sword:iron:common';
  const cam = { x: me.pos.x, y: me.pos.y, z: me.z + 1.6, yaw: Math.atan2(who.pos.y - me.pos.y, who.pos.x - me.pos.x) - 0.25, pitch: n('pitch', 0) };
  const proj = project(cam as Parameters<typeof project>[0], w, h);
  const doll = standDoll(w, h);
  const shots: [number, HTMLCanvasElement][] = [];
  const back = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
  back.canvas.width = w;
  back.canvas.height = h;
  for (const [y0, y1, a, b] of [[0, h / 2, '#6f93b8', '#c9d4cf'], [h / 2, h, '#5d6b3d', '#38431f']] as const) {
    const g = back.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    back.fillStyle = g;
    back.fillRect(0, y0, w, y1 - y0);
  }
  if (e !== me) {
    back.fillStyle = '#4a3324';
    back.fillRect(w / 2 + Math.tan(0.25) * proj.F - 60, h * 0.42, 120, h * 0.5);
  }
  doll.toggle(true);
  let next = n('from', 0);
  for (let i = 0; t < to; i++) {
    t = i / 60;
    if (t >= shut && doll.open) doll.toggle(false);
    doll.update(e, proj, sim.state);
    if (t < next) continue;
    next += every;
    const c = document.createElement('canvas');
    c.width = Math.round(w / small);
    c.height = Math.round(h / small);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(back.canvas, 0, 0, c.width, c.height);
    for (const s of document.querySelectorAll<HTMLCanvasElement>('#game canvas:not(#screen)')) if (s.style.display !== 'none') g.drawImage(s, 0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.font = '14px sans-serif';
    g.fillText(t.toFixed(2), c.width - 40, c.height - 8);
    shots.push([t, c]);
  }
  const cols = Math.min(shots.length, n('cols', 4));
  const [cw, ch] = [shots[0]?.[1].width ?? 1, shots[0]?.[1].height ?? 1];
  const all = document.createElement('canvas');
  all.width = cols * cw;
  all.height = Math.ceil(shots.length / cols) * ch;
  shots.forEach(([, c], i) => all.getContext('2d')?.drawImage(c, (i % cols) * cw, Math.floor(i / cols) * ch));
  return all.toDataURL('image/png').split(',')[1] ?? '';
}
