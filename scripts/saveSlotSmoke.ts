// Save slots: each slot keeps its world apart, the save it replaces stays as a backup, and a damaged save opens the one before it
import { storeSave } from '../src/sim/persistence/persistence';
import { Simulation, createState, loadFromBrowser, saveKey, saveToBrowser } from '../src/sim';
import { check, failures } from './matterKit';

const store = new Map<string, string>();
let room = Infinity;
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    let used = v.length;
    for (const [o, w] of store) if (o !== k) used += w.length;
    if (used > room) throw new Error('full');
    store.set(k, v);
  },
  removeItem: (k: string) => void store.delete(k),
};
const regen = (seed: number, cx: number, cy: number, realm: string) => Simulation.regenChunk(seed, cx, cy, realm);
const world = (seed: number): Simulation => {
  const sim = new Simulation(createState(seed));
  sim.enqueue({ type: 'join', playerId: 'local', name: 'Tester' });
  sim.step();
  return sim;
};
const a = world(11);
const b = world(22);
check('two slots keep two worlds', saveToBrowser(a.state, saveKey(1)) && saveToBrowser(b.state, saveKey(2)) && loadFromBrowser(regen, () => Simulation.newVolume(), saveKey(1)).state?.seed === 11 && loadFromBrowser(regen, () => Simulation.newVolume(), saveKey(2)).state?.seed === 22);
a.state.weather.day = 9;
saveToBrowser(a.state, saveKey(1));
check('saving again keeps the save before it as the slot\'s backup', !!store.get(`${saveKey(1)}.backup`) && store.get(`${saveKey(1)}.backup`) !== store.get(saveKey(1)));
store.set(saveKey(1), 'not a save');
const back = loadFromBrowser(regen, () => Simulation.newVolume(), saveKey(1));
check('a damaged save opens the one before it, and says so', back.state?.seed === 11 && 'note' in back && !!back.note, back.failure ?? '');
check('an empty slot says there is nothing to continue', loadFromBrowser(regen, () => Simulation.newVolume(), saveKey(3)).failure === 'There is no save to continue from.');

// A world that has outgrown its older backup is still saved.
store.clear();
room = 5000;
check('a small save goes in, then with its backup', storeSave(new Uint8Array(1200)) && storeSave(new Uint8Array(1200)) && store.size === 2);
check('a big one takes the backup\'s room rather than fail', storeSave(new Uint8Array(3000).fill(7)) && (store.get(saveKey(1))?.length ?? 0) === 4000 && !store.has(`${saveKey(1)}.backup`));
check('and one that fits nowhere leaves the last save be', !storeSave(new Uint8Array(6000)) && (store.get(saveKey(1))?.length ?? 0) === 4000);

console.log(failures() === 0 ? 'saveSlotSmoke: all passed' : `saveSlotSmoke: ${failures()} failed`);
