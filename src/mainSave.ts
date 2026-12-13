// The game's save slot as the front end uses it: is there one, open it, save now and then and on closing the tab
import { Simulation, loadFromBrowser, saveToBrowser, serializeSoon, storeSave } from './sim';
import type { SettingsStore } from './settings';
import type { SimState } from './types';

export function hasSave(): boolean {
  try {
    return localStorage.getItem('aetherfell2.save') !== null;
  } catch {
    return false;
  }
}

/** Opens the browser save and hands it to `start`; says why through `tell` when it cannot (and starts nothing). */
export function openSave(start: (state: SimState) => void, tell: (line: string) => void): boolean {
  const loaded = loadFromBrowser((seed, cx, cy, realm) => Simulation.regenChunk(seed, cx, cy, realm), () => Simulation.newVolume());
  if (!loaded.state) {
    tell(loaded.failure);
    return false;
  }
  start(loaded.state);
  return true;
}

/**
 * Saves now and then, as the settings ask, and when the tab is closed or hidden. `world` is the world to save, or
 * null when this game may not save (not playing, or a guest: the world is the host's).
 */
export class Autosave {
  private at = performance.now();
  /** Saves begun; a save squeezed off the main thread is only kept if no later one was begun meanwhile. */
  private begun = 0;
  private squeezing = false;

  constructor(
    private readonly settings: SettingsStore,
    private readonly world: () => SimState | null,
    private readonly tell: (line: string) => void,
  ) {
    window.addEventListener('pagehide', () => {
      const w = this.world();
      if (w && this.minutes() > 0) {
        this.begun++;
        saveToBrowser(w);
      }
    });
  }

  /** The clock starts again (a new game was just begun). */
  restart(): void {
    this.at = performance.now();
  }

  tick(now: number): void {
    const w = this.world();
    const minutes = this.minutes();
    if (!w || minutes <= 0 || now - this.at < minutes * 60_000) return;
    this.at = now;
    this.save(w);
  }

  /** Saves `w` now (F5 or the clock), squeezing it off the main thread so the game does not freeze for it. */
  save(w: SimState): void {
    if (this.squeezing) return;
    const n = ++this.begun;
    this.squeezing = true;
    const said = (ok: boolean): void => this.tell(ok ? 'World saved.' : 'Could not save the world (browser storage may be full).');
    try {
      serializeSoon(w, (bytes) => {
        this.squeezing = false;
        if (n !== this.begun) return;
        said(bytes ? storeSave(bytes) : saveToBrowser(w));
      });
    } catch {
      // No worker to squeeze in: save the plain way.
      this.squeezing = false;
      said(saveToBrowser(w));
    }
  }

  private minutes(): number {
    return Number(this.settings.str('autosave')) || 0;
  }
}
