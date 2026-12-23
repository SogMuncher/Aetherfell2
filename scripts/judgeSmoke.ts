// JUDGE: the art and sound judge (scripts/sense) passes good pieces and fails the same pieces deliberately spoiled, one way at a time
import { check, failures } from './smokeKit';
import { type Clip, clipsOf } from './sense/clips';
import { judge, outlineOn, unlike } from './sense/measureArt';
import { type Heard, judgeSound, measure, unlikeSound } from './sense/measureSound';
import { surfaceTexture } from '../src/render/materials';

const fails = (c: Clip, why: string): boolean => judge(c).bad.some((b) => b.startsWith(why));
const wolf = clipsOf({ name: 'wolf', opts: {} }, []);
const walk = wolf.find((c) => c.doing === 'walk') as Clip;
check('a good animal passes in every pose', wolf.every((c) => !judge(c).bad.length), wolf.flatMap((c) => judge(c).bad).join());
const ground = surfaceTexture(outlineOn(walk).ground).px;
check('  ... painted in the ground\'s colours it blends in', fails({ ...walk, frames: walk.frames.map((f) => f.map((c, i) => (c >>> 24 ? ((ground[i % ground.length] as number) | 0xff000000) >>> 0 : 0))) }, 'blends'));
check('  ... with its walk frozen it hardly moves', fails({ ...walk, frames: walk.frames.map(() => walk.frames[0] as Uint32Array) }, 'hardly moves'));
check('  ... with each frame shown twice its frames repeat', fails({ ...walk, frames: walk.frames.flatMap((f) => [f, f]) }, 'frames repeat'));
check('  ... with a strip rubbed out of its middle a piece floats free', fails({ ...walk, frames: walk.frames.map((f) => f.map((c, i) => (Math.abs((i % walk.w) - walk.w / 2) < 1.5 ? 0 : c))) }, 'a piece'));
const [x0, w] = [Math.floor(walk.w / 3), Math.floor(walk.w / 3)];
check('  ... cropped it is cut off', fails({ ...walk, w, frames: walk.frames.map((f) => Uint32Array.from({ length: w * walk.h }, (_, i) => f[Math.floor(i / w) * walk.w + x0 + (i % w)] as number)) }, 'cut off'));
check('  ... rubbed out it draws nothing', fails({ ...walk, frames: walk.frames.map((f) => f.map(() => 0)) }, 'draws nothing'));
const [other, deer] = [clipsOf({ name: 'wolf', opts: { seed: '8' } }, [])[0] as Clip, clipsOf({ name: 'deer', opts: {} }, [])[0] as Clip];
check('two wolves are nearer each other than a wolf and a deer', unlike(wolf[0] as Clip, other) < unlike(wolf[0] as Clip, deer) * 0.6, `${unlike(wolf[0] as Clip, other).toFixed(2)} vs ${unlike(wolf[0] as Clip, deer).toFixed(2)}`);
const burst = clipsOf({ name: 'fire', opts: {} }, []).find((c) => c.doing === 'burst') as Clip;
const back = burst.back as Uint32Array;
check('a good spell burst passes', !judge(burst).bad.length, judge(burst).bad.join());
const near = (a: number, b: number): number => [0, 8, 16].reduce((n, s) => n | (Math.round(((b >>> s) & 255) + (((a >>> s) & 255) - ((b >>> s) & 255)) * 0.1) << s), 0xff000000) >>> 0;
check('  ... at a tenth of its strength it is too faint or small', fails({ ...burst, frames: burst.frames.map((f) => f.map((c, i) => near(c, back[i] as number))) }, 'too') || fails({ ...burst, frames: burst.frames.map((f) => f.map((c, i) => near(c, back[i] as number))) }, 'draws no'));
check('  ... gone after one frame it is gone too soon', fails({ ...burst, frames: burst.frames.map((f, k) => (k === 2 ? f : back)) }, 'gone'));

// A knock: noise through a dying envelope over three partials, in the world's low hiss.
const N = 48000 * 1.5;
let seed = 7;
const noise = (): number => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
const make = (f: (t: number) => number): Heard => { const x = Float32Array.from({ length: N }, (_, i) => f(i / 48000)); return measure(x, x); };
const dying = (t: number, at = 0.02, s = 0.09): number => (t < at ? 0 : Math.min(1, (t - at) / 0.002) * Math.exp(-(t - at) / s));
const knock = (t: number, k = 1): number => 0.2 * dying(t) * (0.5 * noise() + 0.4 * Math.sin(t * 1900 * k) + 0.3 * Math.sin(t * 3300 * k) + 0.2 * Math.sin(t * 5100 * k));
const bed = make(() => noise() * 0.01);
const hears = (h: Heard, why: string): boolean => judgeSound(h, bed).bad.some((b) => b.startsWith(why));
const good = make((t) => knock(t));
check('a good knock passes', !judgeSound(good, bed).bad.length, judgeSound(good, bed).bad.join());
check('  ... turned far down it is drowned by the world', hears(make((t) => knock(t) * 0.015), 'drowned'));
check('  ... and turned off it makes no sound', hears(make(() => 0), 'makes no'));
check('  ... ten times up it hits the limiter', hears(make((t) => Math.max(-1, Math.min(1, knock(t) * 10))), 'hits'));
check('  ... with one sample out of place it clicks', hears(make((t) => (Math.abs(t - 0.3) < 1 / 96000 ? 0.15 : knock(t))), 'clicks'));
check('  ... played 0.3 s late it starts late', hears(make((t) => knock(t - 0.3)), 'starts late'));
check('a held sine is a bare beep', hears(make((t) => 0.1 * Math.min(1, t * 200) * Math.sin(t * 5500)), 'a bare beep'));
check('two knocks are nearer each other than a knock and a beep', unlikeSound(good, make((t) => knock(t))) < unlikeSound(good, make((t) => 0.1 * Math.sin(t * 5500))) * 0.5);
if (failures()) throw new Error(`${failures()} judge check(s) failed`);
