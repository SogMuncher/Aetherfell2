// The title screen: name, new journey or continue, host or join a friend, and the key list.
import type { Entity, Making } from '../../types';
import type { MenuAction } from './uiTypes';
import { esc } from './pieces';
import { buildMaking } from './making';

/** The key list under the menu, one line each (markup: keys in kbd tags). */
const KEYS: readonly string[] = [
  '<kbd>WASD</kbd> move · <kbd>Shift</kbd> sprint · hold <kbd>X</kbd> to crouch',
  '<kbd>Space</kbd> jump · hold in the air to glide',
  '<kbd>LMB</kbd> swing · <b>hold</b> to wind up a heavy blow (costs stamina)',
  'mouse sideways = sweep that way · still = thrust · pull down = chop. Walls, doors and trees can be struck too',
  '<kbd>RMB</kbd> guard: drag the view toward the side a blow comes from as you raise it (still = straight, for thrusts); just before a hit, the right way, parries',
  '<kbd>Q</kbd>/<kbd>MMB</kbd> cast · <kbd>B</kbd> runebook',
  '<kbd>E</kbd> use / talk / open / revive',
  '<kbd>F</kbd> grab, then throw · <kbd>G</kbd> throw what is in your hands (look down to set it at your feet)',
  '<kbd>R</kbd> sheathe or draw what is in your hands',
  '<kbd>1</kbd>–<kbd>4</kbd> quick use (draught, flask, bread…) · in the bag, click an item then a number to change a key',
  '<kbd>I</kbd>/<kbd>Tab</kbd> bag (drag items onto the world to throw, or things lying nearby into the bag)',
  '<kbd>C</kbd> you: armour on a paperdoll, stats, skills, afflictions (double-click armour in the bag to wear it, drag anything onto the hands to hold it)',
  '<kbd>K</kbd> making · <kbd>P</kbd> make the last thing again · walls, floors, kits and furniture are made as pieces: hold one, look where it goes, <kbd>LMB</kbd> place · <kbd>T</kbd> turn it',
  '<kbd>J</kbd> journal · <kbd>M</kbd> map',
  '<kbd>F5</kbd> save · <kbd>F9</kbd> load · <kbd>F3</kbd> frame rate',
  '<kbd>Esc</kbd>/<kbd>O</kbd> settings and debug cheats · <kbd>Esc</kbd> also closes windows and leaves a conversation',
];

/** Fills the title menu panel and wires its buttons. */
export function buildTitleMenu(menuEl: HTMLElement, hasSave: boolean, openSettings: () => void, onMenu: (a: MenuAction, name: string, code: string, making?: Making) => void, preview: (m: Making) => Entity): void {
  const params = new URLSearchParams(location.search);
  const code = params.get('join') ?? '';
  menuEl.innerHTML = `
    <h1>Aetherfell</h1><div class="sub">— the second journey —</div>
    <div class="row">Name <input id="af-name" maxlength="16" value="${esc(localStorage.getItem('aetherfell2.name') ?? 'Wanderer')}"></div>
    <div class="row"><button data-a="solo">New journey</button>${hasSave ? '<button data-a="continue">Continue</button>' : ''}<button data-a="host">Host co-op</button><button data-settings>Settings</button></div>
    <div class="row">Friend's code <input id="af-code" maxlength="8" value="${esc(code)}" placeholder="ABCD12"> <button data-a="join">Join</button></div>
    <div class="keys">${KEYS.map((k) => `<div>${k}</div>`).join('')}</div>`;
  // Enter in a field does what that row is for.
  const press = (field: string, button: string): void => menuEl.querySelector(field)?.addEventListener('keydown', (ev) => {
    if ((ev as KeyboardEvent).key === 'Enter') menuEl.querySelector<HTMLButtonElement>(button)?.click();
  });
  press('#af-code', 'button[data-a=join]');
  press('#af-name', 'button[data-a=solo]');
  menuEl.querySelector('button[data-settings]')?.addEventListener('click', () => openSettings());
  menuEl.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => {
    b.addEventListener('click', () => {
      const a = b.dataset.a as MenuAction | undefined;
      if (!a) return;
      const name = (menuEl.querySelector('#af-name') as HTMLInputElement | null)?.value.trim() || 'Wanderer';
      const c = (menuEl.querySelector('#af-code') as HTMLInputElement | null)?.value.trim().toUpperCase() ?? '';
      try {
        localStorage.setItem('aetherfell2.name', name);
      } catch {
        /* storage may be blocked */
      }
      // Join with no code yet: point at the empty field rather than do nothing.
      if (a === 'join' && !c) {
        const field = menuEl.querySelector<HTMLInputElement>('#af-code');
        field?.classList.remove('want');
        void field?.offsetWidth;
        field?.classList.add('want');
        field?.focus();
        return;
      }
      // A new traveller is made first; continuing goes straight on.
      if (a === 'continue') onMenu(a, name, c);
      else buildMaking(menuEl, name, preview, (m) => (m ? onMenu(a, name, c, m) : buildTitleMenu(menuEl, hasSave, openSettings, onMenu, preview)));
    });
  });
}
