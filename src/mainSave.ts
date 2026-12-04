// The game's save slot as the front end uses it: is there one, open it, save now and then and on closing the tab
import { Simulation, loadFromBrowser, saveToBrowser } from './sim';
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

  constructor(
    private readonly settings: SettingsStore,
    private readonly world: () => SimState | null,
    private readonly tell: (line: string) => void,
  ) {
    window.addEventListener('pagehide', () => {
      const w = this.world();
      if (w && this.minutes() > 0) saveToBrowser(w);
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
    this.tell(saveToBrowser(w) ? 'World saved.' : 'Could not save the world (browser storage may be full).');
  }

  private minutes(): number {
    return Number(this.settings.str('autosave')) || 0;
  }
}
