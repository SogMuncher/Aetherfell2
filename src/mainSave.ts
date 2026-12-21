// The game's save slots as the front end uses them: which one is picked, what each holds, open it, save now and then and on closing the tab
import { Simulation, loadFromBrowser, saveKey, saveToBrowser, serializeSoon, storeSave } from './sim';
import type { SettingsStore } from './settings';
import type { SimState } from './types';

/** How many worlds can be kept side by side (each with the save before it as a backup). */
export const SAVE_SLOTS = 3;

/** The slot the title screen picked (it keeps the choice in `aetherfell2.slot`, beside the name). */
function slot(): number {
  try {
    const n = Number(localStorage.getItem('aetherfell2.slot'));
    return n >= 1 && n <= SAVE_SLOTS ? Math.floor(n) : 1;
  } catch {
    return 1;
  }
}

/** Each slot's line for the title screen ("Ada, day 12"), or null where it is empty. */
export function saveSlots(): (string | null)[] {
  const out: (string | null)[] = [];
  for (let n = 1; n <= SAVE_SLOTS; n++) {
    try {
      const k = saveKey(n);
      if (localStorage.getItem(k) === null && localStorage.getItem(`${k}.backup`) === null) out.push(null);
      else out.push(localStorage.getItem(`${k}.about`) ?? 'a saved world');
    } catch {
      out.push(null);
    }
  }
  return out;
}

/** Notes beside the slot who travels in it and how far along, for the title screen. */
function about(w: SimState): void {
  try {
    const names = Object.values(w.players).map((id) => w.entities.get(id)?.player?.name).filter((n): n is string => !!n);
    localStorage.setItem(`${saveKey(slot())}.about`, `${names.join(', ') || 'a traveller'}, day ${w.weather.day}`);
  } catch {
    // Only the title line is lost.
  }
}

function keep(w: SimState, bytes?: Uint8Array | null): boolean {
  const ok = bytes ? storeSave(bytes, saveKey(slot())) : saveToBrowser(w, saveKey(slot()));
  if (ok) about(w);
  return ok;
}

/** Opens the picked slot's save and hands it to `start`; says why through `tell` when it cannot (and starts nothing). */
export function openSave(start: (state: SimState) => void, tell: (line: string) => void): boolean {
  const loaded = loadFromBrowser((seed, cx, cy, realm) => Simulation.regenChunk(seed, cx, cy, realm), () => Simulation.newVolume(), saveKey(slot()));
  if (!loaded.state) {
    tell(loaded.failure);
    return false;
  }
  if (loaded.note) tell(loaded.note);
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
        keep(w);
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
        said(keep(w, bytes));
      });
    } catch {
      // No worker to squeeze in: save the plain way.
      this.squeezing = false;
      said(keep(w));
    }
  }

  private minutes(): number {
    return Number(this.settings.str('autosave')) || 0;
  }
}
