// Bells to ring, as art: the alarm bell on its post in every settlement's open, and the great bell of a bell tower; each hanging still and swung out (…On)
import type { ArtDef, ArtId, ArtPart } from '../types';

const COLORS: ArtDef['colors'] = { wood: ['@plank'], dark: ['#4a3826', '#3e2e20'], brass: ['@brass'], iron: ['@iron'], rope: ['#a08a5c', '#8c7850'] };

/** The bell itself about its yoke at `top`, mouth `r` across and `h` tall, leaning `lean` degrees. */
function bell(top: number, r: number, h: number, lean: number): ArtPart[] {
  const s = Math.sin((lean * Math.PI) / 180);
  const c = Math.cos((lean * Math.PI) / 180);
  const at = (down: number): [number, number, number] => [0, top - down * c, down * s];
  return [
    { shape: 'cone', at: at(h), roll: -lean, size: [r, h, r], color: 'brass', surface: 'metal' },
    { shape: 'drum', at: at(h), roll: -lean, size: [r * 1.08, h * 0.05, r * 1.08], color: 'brass', surface: 'metal' },
    { shape: 'ball', at: at(h * 1.02), size: [r * 0.22, r * 0.22, r * 0.22], color: 'iron', surface: 'metal' },
    { shape: 'box', at: at(h * 1.4), roll: -lean, size: [0.012, h * 0.4, 0.012], color: 'rope', surface: 'cloth' },
  ];
}

const post = (lean: number): ArtDef => ({
  ppm: 22,
  variants: 2,
  vary: 0.04,
  colors: COLORS,
  parts: [
    ...[-1, 1].map((s): ArtPart => ({ shape: 'box', at: [0, 1.05, s * 0.42], size: [0.06, 1.05, 0.06], color: 'wood', surface: 'wood' })),
    { shape: 'box', at: [0, 2.12, 0], size: [0.07, 0.06, 0.56], color: 'wood', surface: 'wood' },
    { shape: 'box', at: [0, 2.26, 0], size: [0.26, 0.03, 0.62], color: 'dark', surface: 'wood' },
    ...bell(2.02, 0.23, 0.5, lean),
  ],
});

const great = (lean: number): ArtDef => ({
  ppm: 20,
  variants: 1,
  colors: COLORS,
  parts: [
    ...[-1, 1].map((s): ArtPart => ({ shape: 'box', at: [0, 1.05, s * 0.72], size: [0.09, 1.05, 0.09], color: 'dark', surface: 'wood' })),
    { shape: 'box', at: [0, 2.1, 0], size: [0.1, 0.09, 0.82], color: 'dark', surface: 'wood' },
    ...bell(1.98, 0.52, 1.1, lean),
  ],
});

export const BELL_ART: Record<ArtId, ArtDef> = { alarmBell: post(0), alarmBellOn: post(24), towerBell: great(0), towerBellOn: great(16) };
