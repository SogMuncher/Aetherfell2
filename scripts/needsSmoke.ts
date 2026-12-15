// Traveller needs: off until the world's switch is on; then hunger, tiredness and cold slow stamina and healing, never kill.
import { arena, check, failures, run, world } from './smokeKit';
import type { Effect } from '../src/types';

const { sim, me } = world();
const s = sim.state;
arena(sim, me);
const a = me.actor!;
const give = (effects: Effect[]): void => {
  s.queues.effects.push({ target: { kind: 'entity', id: me.id }, effects, source: null, from: null });
};
/** Runs to just after the next look (rules.travel.every). */
const look = (): void => run(sim, 20 - (s.tick % 20) + 1);

run(sim, 200);
check('off by default: a traveller has no needs', !a.sheet.needs && a.sheet.rested === undefined && !s.cheats?.needs, JSON.stringify(a.sheet.needs));

sim.enqueue({ type: 'cheat', playerId: 'local', cheat: 'travelNeeds', value: null });
look();
check('the switch turns needs on', !!s.cheats?.needs && !!a.sheet.needs);
const start = a.sheet.needs?.hunger ?? 0;
run(sim, 800);
const grew = (a.sheet.needs?.hunger ?? 0) - start;
check("hunger grows as townsfolk's does (perDay over an hour)", grew > 0.03 && grew < 0.045, grew.toFixed(4));
check('only hunger, rest and cold: no townsfolk needs', Object.keys(a.sheet.needs ?? {}).every((k) => ['hunger', 'rest', 'cold'].includes(k)), Object.keys(a.sheet.needs ?? {}).join());

a.sheet.needs!.hunger = 0.95;
look();
check('very hungry is starving, not also hungry', (me.status.starving ?? 0) > 0 && !me.status.hungry, JSON.stringify(me.status));
check('starving slows stamina coming back', Math.abs((a.sheet.rested ?? 1) - 0.4) < 1e-6, String(a.sheet.rested));

a.sheet.stamina = 0;
run(sim, 20);
const back = a.sheet.stamina;
check('stamina comes back slower while starving', back > 4 && back < 7, back.toFixed(2));

me.hp = 40;
give([{ type: 'heal', amount: 10 }]);
run(sim, 1);
check('healing does less while starving', Math.abs(me.hp - 43) < 0.01, me.hp.toFixed(2));

give([{ type: 'sate', need: 'hunger', amount: 0.45 }]);
look();
check('eating eases hunger and the status with it', !me.status.hungry && !me.status.starving && Math.abs((a.sheet.needs?.hunger ?? 0) - 0.5) < 0.01, JSON.stringify(me.status));

a.sheet.needs!.rest = 0.95;
look();
check('very tired is exhausted', (me.status.exhausted ?? 0) > 0);
give([{ type: 'sate', need: 'rest', amount: 1 }]);
look();
check('a night in a bed takes tiredness away', !me.status.exhausted && !me.status.tired && (a.sheet.needs?.rest ?? 1) < 0.05);

me.status.chilled = 2000;
run(sim, 420);
check('cold creeps in while chilled', (me.status.shivering ?? 0) > 0, (a.sheet.needs?.cold ?? 0).toFixed(3));
delete me.status.chilled;
me.status.warmed = 2000;
run(sim, 320);
check('a hot drink warms you back', !me.status.shivering && (a.sheet.needs?.cold ?? 1) === 0, (a.sheet.needs?.cold ?? 0).toFixed(3));
delete me.status.warmed;

a.sheet.needs = { hunger: 1, rest: 1, cold: 0 };
me.hp = 30;
run(sim, 3000);
check('needs never hurt or kill', !me.dead && me.hp >= 30 && (me.player?.downed ?? 0) === 0, `${me.hp}`);

sim.enqueue({ type: 'cheat', playerId: 'local', cheat: 'travelNeeds', value: null });
look();
check('switched off, needs and their statuses are gone', !a.sheet.needs && a.sheet.rested === undefined && a.sheet.mends === undefined && !me.status.starving && !me.status.exhausted);

if (failures()) throw new Error(`${failures()} needs check(s) failed`);
console.log('all needs checks passed');
