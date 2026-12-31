// What the profiler measures: methods of the running game wrapped only while it records, and put back as they were after
import type { Renderer } from '../render';
import type { Simulation } from '../sim';
import type { Meter } from './meter';

/** `of.path.method`, by the names in the code; the report calls each part so. Private ones too, so only the running game can say if a name is still right: the report lists those that are not. */
const PARTS = [
  'play.tick', 'play.frame', 'play.ahead', 'input.poll', 'input.turn', 'autosave.save',
  'audio.update', 'audio.onEvent', 'audio.music.update', 'ui.update', 'ui.onEvent',
  'jobs.pump', 'jobs.now',
  'sim.step', 'sim.query.rebuild', 'sim.predict',
  'view.render', 'view.onEvent', 'view.lod.beginFrame', 'view.lightmap.build', 'view.dust.emit', 'view.sprites.collect', 'view.sea.step',
  'view.particles.emit', 'view.particles.update', 'view.wakes.collect', 'view.fogStirs.collect', 'view.tracks.step', 'view.miniMap.step',
  'view.bookMap.step', 'view.paintView', 'view.runeSheet.draw', 'view.bagSheet.draw', 'view.gpu.hiz.collect',
] as const;

/** The same for passes on the graphics card (under `view.gpu`), timed there as well. The first holds all the others. */
const PASSES = [
  'draw', 'year.update', 'terrain.update', 'terrain.carve', 'terrain.tracks.upload', 'terrain.draw', 'sheets.step', 'light.upload', 'light.draw',
  'solid.update', 'clouds.prepare', 'clouds.draw', 'surfaceFog.pass.step', 'surfaceFog.pass.draw', 'waterField.pass.step', 'give.pass.step',
  'sky.paint', 'sky.draw', 'blocks.draw', 'sprites.drawSolid', 'sprites.draw', 'blades.pass.draw', 'structures.draw', 'hullWater.pass.draw',
  'farBuildings.draw', 'hiz.capture', 'motes.drawLit', 'motes.drawShine', 'casters.update', 'reflect.draw', 'runeCircle.pass.draw', 'farLights.draw',
  'rays.pass.draw', 'air.draw', 'speedLines.pass.draw', 'miniMap.pass.draw', 'miniMap.pass.stream', 'fx.drawRain', 'eyes.pass.look', 'overlay.draw',
  'bloom.pass.run', 'post.finish',
] as const;

/** The early part of a world step (simLoop.ts hands these to `Ahead` in this order). */
const EARLY = ['weather', 'world'];

export interface Watched {
  play: object;
  input: object;
  autosave: object;
  audio: object;
  ui: object;
  jobs: object;
  sim: Simulation;
  view: Renderer;
}

type Fn = (this: unknown, ...a: unknown[]) => unknown;

const isObject = (v: unknown): v is object => typeof v === 'object' && v !== null;

export class Probes {
  private undo: (() => void)[] = [];
  /** Names that no longer lead anywhere. */
  readonly missing = new Set<string>();

  /** `seen`: called with the arguments of a part each time it runs. */
  constructor(private readonly meter: Meter, private readonly seen: Partial<Record<(typeof PARTS)[number], (a: readonly unknown[]) => void>>) {
    for (const p of PARTS) meter.section(p);
    for (const p of PASSES) meter.section(`gpu.${p}`);
    for (const p of EARLY) meter.section(`sim.${p}`);
  }

  attach(w: Watched): void {
    this.detach();
    this.missing.clear();
    for (const p of PARTS) this.wrap(w, p, p, false, this.seen[p]);
    const gpu = w.view['gpu'];
    if (gpu) for (const p of PASSES) this.wrap(gpu, p, `gpu.${p}`, true);
    this.wrapSystems(w.sim);
  }

  detach(): void {
    for (const u of this.undo.reverse()) u();
    this.undo = [];
  }

  private wrap(root: object, path: string, name: string, draws: boolean, seen?: (a: readonly unknown[]) => void): void {
    const keys = path.split('.');
    const last = keys.pop() ?? '';
    let o: unknown = root;
    for (const k of keys) {
      o = isObject(o) ? Reflect.get(o, k) : undefined;
      // Not there now (no sound yet, a pass the card cannot do): nothing to measure.
      if (o === null) return;
    }
    const f: unknown = isObject(o) ? Reflect.get(o, last) : undefined;
    if (!isObject(o) || typeof f !== 'function') return void this.missing.add(name);
    const at = o;
    const own = Object.getOwnPropertyDescriptor(at, last);
    Reflect.set(at, last, this.timed(f as Fn, name, draws, seen));
    this.undo.push(() => (own ? Object.defineProperty(at, last, own) : Reflect.deleteProperty(at, last)));
  }

  private timed(f: Fn, name: string, draws: boolean, seen?: (a: readonly unknown[]) => void): Fn {
    const { meter } = this;
    const i = meter.section(name);
    if (draws) {
      return function (...a) {
        meter.beginDraw(i);
        try {
          return f.apply(this, a);
        } finally {
          meter.endDraw();
        }
      };
    }
    return function (...a) {
      seen?.(a);
      meter.begin(i);
      try {
        return f.apply(this, a);
      } finally {
        meter.end();
      }
    };
  }

  /** The systems of a world step, each by itself. */
  private wrapSystems(sim: Simulation): void {
    const { meter } = this;
    const systems = sim['systems'];
    const were = { ...systems };
    for (const [name, sys] of Object.entries(systems)) {
      const i = meter.section(`sim.${name.replace(/System$/, '')}`);
      systems[name] = (ctx) => {
        meter.begin(i);
        try {
          sys(ctx);
        } finally {
          meter.end();
        }
      };
    }
    this.undo.push(() => void Object.assign(systems, were));
    const ahead = sim['early'];
    const early = ahead['early'];
    ahead['early'] = early.map((sys, k) => {
      const i = meter.section(`sim.${EARLY[k] ?? `early${k}`}`);
      const piece = <T>(run: () => T): T => {
        meter.begin(i);
        try {
          return run();
        } finally {
          meter.end();
        }
      };
      return (ctx) => {
        const pieces = piece(() => sys(ctx));
        if (!pieces) return;
        return (function* (): Generator<void> {
          while (!piece(() => pieces.next()).done) yield;
        })();
      };
    });
    this.undo.push(() => void (ahead['early'] = early));
  }
}
