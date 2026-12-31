// The performance recorder (F8, or the Game settings): off until asked for, then watches every frame and saves a small report file when stopped
import { BUILD } from '../net/build';
import { SETTINGS, type SettingsStore } from '../settings';
import { Meter, type FrameTimes } from './meter';
import { Probes, type Watched } from './probes';
import { type LongScript, writeReport } from './report';
import { type Scene, Tally } from './tally';

/** The setting that is this switch. */
const SETTING = 'benchmark';
const KEY = 'F8';
/** How often the scene is looked at again (ms). */
const LOOK = 500;
/** The longest browser-reported scripts kept. */
const SCRIPTS = 60;
/** Events older than this (ms) are not told of a slow frame. */
const RECENT = 700;

export interface ProfilerHost {
  watched: () => Watched;
  running: () => boolean;
  /** Who plays: alone, host or guest, and how many friends. */
  party: () => string;
  localId: () => number | null;
  open: () => string;
  say: (line: string) => void;
}

/** What Chromium tells of a long frame (not in the DOM types yet). */
interface LongFrame extends PerformanceEntry {
  scripts?: readonly { startTime: number; duration: number; invoker?: string; sourceFunctionName?: string; sourceCharPosition?: number }[];
}

class Recording {
  readonly meter = new Meter();
  readonly tally = new Tally(this.meter.names);
  readonly from = performance.now();
  private readonly probes: Probes;
  private readonly badge = document.createElement('div');
  private readonly notes = new Map<FrameTimes, { scene: Scene; note: string }>();
  private readonly scripts: LongScript[] = [];
  private readonly happened = new Map<string, number>();
  private readonly lately: { t: number; type: string }[] = [];
  private readonly watch: PerformanceObserver | null;
  private readonly after = new MessageChannel();
  private readonly own: number;
  private held: readonly unknown[] = [];
  private scene: Scene = { place: 'loading', x: 0, y: 0, hour: 0, rain: 0, things: 0, lively: 0, jobs: 0, lines: 0 };
  private lookedAt = -Infinity;
  private last = { x: 0, y: 0, yaw: 0, chunks: 0, lod: 0 };
  private ended = 0;
  private spentAtEnd = 0;
  private secs = -1;

  constructor(private readonly host: ProfilerHost) {
    this.own = this.cost();
    this.probes = new Probes(this.meter, {
      'play.tick': () => this.meter.step(),
      'ui.onEvent': ([e]) => this.event(e),
    });
    // Handed on once the browser has laid out and painted what the frame changed: how long that took.
    this.after.port1.onmessage = () => this.meter.page(Math.max(0, performance.now() - this.ended - (this.meter.spent - this.spentAtEnd)));
    this.watch = PerformanceObserver.supportedEntryTypes.includes('long-animation-frame') ? new PerformanceObserver((l) => this.long(l.getEntries())) : null;
    this.watch?.observe({ type: 'long-animation-frame' });
    this.badge.style.cssText = 'position:fixed;bottom:6px;left:50%;transform:translateX(-50%);z-index:99;font:12px monospace;color:#e8d9b0;background:#0008;padding:2px 7px;pointer-events:none';
    document.body.append(this.badge);
  }

  /** ms one measured part costs, tried out on a stopwatch of its own. */
  private cost(): number {
    const m = new Meter();
    const i = m.section('x');
    m.next(0);
    const t = performance.now();
    for (let k = 0; k < 4000; k++) {
      m.begin(i);
      m.end();
    }
    return (performance.now() - t) / 4000;
  }

  begin(now: number): void {
    if (!this.host.running() || document.hidden) {
      this.meter.skip();
      this.notes.clear();
      return;
    }
    const w = this.host.watched();
    const gpu = w.view['gpu'];
    // A loaded world, a new view or the first sound brings new parts.
    const held = [w.sim, w.view, gpu, Reflect.get(w.audio, 'music')];
    if (held.some((h, i) => h !== this.held[i])) {
      this.held = held;
      this.release();
      this.probes.attach(w);
      this.meter.useCard(gpu ? gpu['gl'] : null);
      if (gpu) {
        // Its own stopwatch and ours cannot both run.
        const timer = gpu['timer'];
        Reflect.set(gpu, 'timer', null);
        this.giveTimer = () => Reflect.set(gpu, 'timer', timer);
      }
    }
    const f = this.meter.next(now);
    if (now - this.lookedAt > LOOK) this.look(now, w);
    if (f) this.notes.set(f, { scene: this.scene, note: this.tally.isSlow(f.ms) ? this.note(f, w) : '' });
    this.moved(w);
    this.meter.settle((x) => this.take(x));
  }

  end(): void {
    this.ended = performance.now();
    this.spentAtEnd = this.meter.spent;
    this.after.port2.postMessage(0);
  }

  private giveTimer: () => void = () => {};

  private release(): void {
    this.probes.detach();
    this.giveTimer();
    this.giveTimer = () => {};
  }

  private take(f: FrameTimes): void {
    const n = this.notes.get(f);
    this.notes.delete(f);
    if (n) this.tally.add(f, Math.max(0, f.t0 - this.from) / 1000, n.scene, n.note);
  }

  private look(now: number, w: Watched): void {
    this.lookedAt = now;
    const { sim, view } = w;
    const { state } = sim;
    const id = this.host.localId();
    const me = id !== null ? state.entities.get(id) : undefined;
    const { x, y } = me?.pos ?? { x: 0, y: 0 };
    let site = '';
    let least = Infinity;
    for (const l of state.locations) {
      const d = Math.hypot(l.pos.x - x, l.pos.y - y);
      if (d > l.radius || l.radius >= least) continue;
      least = l.radius;
      site = l.kind;
    }
    const ward = me?.player?.ward?.name;
    const spot = site ? `${site}${ward ? `/${ward}` : ''}` : `wild ${sim.sampler.sample(x, y, 1).biome}`;
    const roofed = me && !state.volume.openSky(x, y, me.z + 1.8);
    const jobs = Reflect.get(w.jobs, 'waiting') as unknown;
    let lively = 0;
    for (const _ of sim.query.lively()) lively++;
    this.scene = {
      place: `${state.realm === 'overworld' ? '' : `${state.realm}: `}${spot}${roofed ? ' (roofed)' : ''}`,
      x, y, hour: state.weather.time * 24, rain: view.lastEnv?.rain ?? 0, things: state.entities.size, lively,
      jobs: jobs instanceof Map ? jobs.size : 0, lines: view.viewport.height,
    };
    const s = Math.floor((now - this.from) / 1000);
    if (s !== this.secs) this.badge.textContent = `● ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}  ${KEY}`;
    this.secs = s;
  }

  /** What was going on in a slow frame. */
  private note(f: FrameTimes, w: Watched): string {
    const { sim, view } = w;
    const id = this.host.localId();
    const me = id !== null ? sim.state.entities.get(id) : undefined;
    const secs = Math.max(0.001, f.ms / 1000);
    const recent = new Map<string, number>();
    for (const e of this.lately) if (e.t > f.t0 - RECENT) recent.set(e.type, (recent.get(e.type) ?? 0) + 1);
    const yaw = view.lastProjection?.cam.yaw ?? 0;
    const bits = [
      `@${this.scene.x.toFixed(0)},${this.scene.y.toFixed(0)}`,
      me ? `${Math.hypot(me.vel.x, me.vel.y).toFixed(0)}m/s` : '',
      Math.abs(yaw - this.last.yaw) / secs > 0.5 ? 'turning' : '',
      this.host.open(),
      `things ${sim.state.entities.size}`,
      this.scene.jobs ? `jobs ${this.scene.jobs}` : '',
      sim.state.chunks.size !== this.last.chunks ? `chunks ${this.signed(sim.state.chunks.size - this.last.chunks)}` : '',
      view.lod.size !== this.last.lod ? `far land ${this.signed(view.lod.size - this.last.lod)}` : '',
      ...[...recent].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k}x${n}`),
    ];
    return bits.filter(Boolean).join(' ');
  }

  private signed(n: number): string {
    return n > 0 ? `+${n}` : String(n);
  }

  private moved({ sim, view }: Watched): void {
    this.last.yaw = view.lastProjection?.cam.yaw ?? 0;
    this.last.chunks = sim.state.chunks.size;
    this.last.lod = view.lod.size;
  }

  private event(e: unknown): void {
    const type: unknown = typeof e === 'object' && e !== null ? Reflect.get(e, 'type') : undefined;
    if (typeof type !== 'string') return;
    this.happened.set(type, (this.happened.get(type) ?? 0) + 1);
    this.lately.push({ t: performance.now(), type });
    if (this.lately.length > 200) this.lately.splice(0, 100);
  }

  private long(entries: readonly LongFrame[]): void {
    for (const e of entries) for (const s of e.scripts ?? []) {
      const what = `${s.invoker ?? '?'}${s.sourceFunctionName ? ` ${s.sourceFunctionName}` : ''}${(s.sourceCharPosition ?? -1) >= 0 ? ` @${s.sourceCharPosition}` : ''}`;
      // A file's own address holds the player's folder names.
      this.scripts.push({ t: s.startTime, ms: s.duration, what: what.replace(/\b(file|https?|blob):\S+/g, 'page') });
    }
    if (this.scripts.length > SCRIPTS * 2) this.scripts.sort((a, b) => b.ms - a.ms).splice(SCRIPTS);
  }

  stop(settings: SettingsStore): string | null {
    this.meter.settle((f) => this.take(f), true);
    this.release();
    if (this.watch) this.long(this.watch.takeRecords());
    this.watch?.disconnect();
    this.after.port1.close();
    this.badge.remove();
    const w = this.host.watched();
    const lines = this.tally.frame.n ? this.about(w, settings) : [];
    const spans = this.meter.names.length;
    this.meter.dispose();
    if (!this.tally.frame.n) return null;
    return writeReport(this.tally, this.meter.names, {
      build: BUILD, seconds: (performance.now() - this.from) / 1000, lines, own: this.own * spans, scripts: this.scripts,
      events: [...this.happened].sort((a, b) => b[1] - a[1]).slice(0, 12), missing: [...this.probes.missing],
    });
  }

  private about(w: Watched, settings: SettingsStore): string[] {
    const gpu = w.view['gpu'];
    const gl = gpu ? gpu['gl'] : null;
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const card = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    const browser = /(Edg|OPR|Firefox|Chrome|Version)\/[\d]+/.exec(navigator.userAgent.replace(/Chrome\/\S+(?=.*(Edg|OPR))/, ''))?.[0] ?? 'unknown';
    const memory: unknown = Reflect.get(performance, 'memory');
    const heap: unknown = typeof memory === 'object' && memory !== null ? Reflect.get(memory, 'usedJSHeapSize') : undefined;
    const changed = SETTINGS.filter((s) => s.id !== SETTING && ['Video', 'Game'].includes(s.group) && settings.get(s.id) !== s.value).map((s) => `${s.id}=${settings.str(s.id)}`);
    const { state } = w.sim;
    return [
      `machine: ${card} | ${navigator.hardwareConcurrency} threads | ${browser} | window ${innerWidth}x${innerHeight} at x${devicePixelRatio} | drawn ${w.view.viewport.width}x${w.view.viewport.height}${typeof heap === 'number' ? ` | memory ${(heap / 1e6).toFixed(0)} MB` : ''}`,
      `settings changed: ${changed.join(' ') || 'none'}`,
      `world: seed ${state.seed} | ${this.host.party()} | workers ${String(Reflect.get(w.jobs, 'workers'))}`,
    ];
  }
}

export class Profiler {
  private on: Recording | null = null;

  constructor(private readonly host: ProfilerHost, private readonly settings: SettingsStore) {
    // Never left on from the last time.
    settings.set(SETTING, false);
    settings.onChange((id) => {
      if (id === SETTING) this.turn(settings.bool(SETTING));
    });
    window.addEventListener('keydown', (e) => {
      if (e.code !== KEY || e.repeat) return;
      e.preventDefault();
      settings.set(SETTING, !settings.bool(SETTING));
    });
  }

  /** At the very start of a drawn frame, and at its end. */
  begin(now: number): void {
    this.on?.begin(now);
  }
  end(): void {
    this.on?.end();
  }

  private turn(on: boolean): void {
    if (on === !!this.on) return;
    if (on) {
      this.on = new Recording(this.host);
      return;
    }
    const text = this.on?.stop(this.settings);
    this.on = null;
    if (!text) return this.host.say('Nothing was recorded.');
    const name = `aetherfell-performance-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.txt`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    this.host.say(`Performance report saved with your downloads: ${name}`);
  }
}
