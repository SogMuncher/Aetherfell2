// The drawn figure of a person: turned limbs, a waist, sloping shoulders, an egg of a face, clothes that hang and flare (looks.ts gives it colours)
import { beards, hair } from './hairStyles';
import type { ArtPart, Vec3 } from '../types';

/**
 * A person as a paperdoll has them: thighs, calves and forearms that swell and narrow to the joint, a chest wider than it
 * is deep over a waist, deltoids, boots with a turned cuff, a tunic that flares from the belt. Joints, roles and gear
 * slots are those every two-legged body has, so moves, armour, wounds and wrappings work on it as they are.
 * The chest stays much wider than deep: at this size that is what shows which way someone faces.
 */
export function figure(height = 1.75): ArtPart[] {
  const k = height / 1.75;
  const p = (f: number, u: number, s: number): Vec3 => [f * k, u * k, s * k];
  // Elbows stand a little out from the waist and bend a little forward, as arms at rest do.
  const arm = (side: number, id: string, fore: string, role: string, foreRole: string, phase: number): ArtPart[] => [
    { id, parent: 'torso', shape: 'drum', at: p(-0.006, 1.275, side * 0.226), size: p(0.056, 0.135, 0.054), curve: [0.8, 1, 0.9], roll: side * -4, pivot: p(0, 1.42, side * 0.21), color: 'sleeve', surface: 'cloth', stride: { swing: 22, phase }, act: role, wear: 'arms' },
    { parent: id, shape: 'ball', at: p(0, 1.365, side * 0.205), size: p(0.074, 0.068, 0.068), color: 'sleeve', surface: 'cloth' },
    { id: fore, parent: id, shape: 'drum', at: p(0.012, 1.045, side * 0.233), size: p(0.05, 0.128, 0.05), curve: [0.62, 0.98, 0.9], tilt: -9, roll: side * 2, pivot: p(-0.006, 1.16, side * 0.236), color: 'sleeve', surface: 'cloth', stride: { swing: -24, phase, fold: true }, act: foreRole, wear: 'arms' },
    { parent: fore, shape: 'ball', at: p(0.036, 0.885, side * 0.229), size: p(0.036, 0.056, 0.03), color: 'skin', surface: 'skin', ...(side < 0 ? { wear: 'hand' } : {}) },
  ];
  return [
    // Legs: the thigh narrows to the knee, the calf swells behind the shin; boots to mid-calf with a turned cuff.
    { id: 'leg', shape: 'drum', at: p(0.004, 0.7, 0.081), size: p(0.088, 0.225, 0.075), curve: [0.62, 0.88, 1], pivot: p(0, 0.92, 0.084), color: 'legs', surface: 'cloth', mirror: true, wear: 'legs', stride: { swing: 26, phase: 0, lift: 0.04 }, act: 'leg' },
    { id: 'shin', parent: 'leg', shape: 'drum', at: p(-0.012, 0.32, 0.09), size: p(0.064, 0.2, 0.06), curve: [0.6, 1, 0.8], pivot: p(0, 0.5, 0.086), color: 'legs', surface: 'cloth', mirror: true, wear: 'legs', stride: { swing: 42, phase: 0.12, fold: true }, act: 'shin' },
    { parent: 'shin', shape: 'drum', at: p(-0.01, 0.15, 0.092), size: p(0.066, 0.11, 0.06), curve: [0.68, 0.76, 1.12], color: 'boots', surface: 'leather', mirror: true },
    { parent: 'shin', shape: 'ball', at: p(0.044, 0.038, 0.102), size: p(0.108, 0.046, 0.05), yaw: 14, color: 'boots', surface: 'leather', mirror: true },
    { shape: 'ball', at: p(-0.012, 0.865, 0), size: p(0.098, 0.1, 0.148), color: 'legs', surface: 'cloth', feature: '!robe' },
    // Trunk: one long curve from the waist to the shoulders, which slope up into the neck; it twists from the hips.
    { id: 'torso', shape: 'drum', at: p(0.004, 1.225, 0), size: p(0.12, 0.245, 0.184), curve: [0.68, 0.96, 0.84], pivot: p(0, 0.98, 0), color: 'tunic', surface: 'cloth', idle: 1, breath: 0.018, act: 'torso', wear: 'torso' },
    { parent: 'torso', shape: 'drum', at: p(-0.008, 1.482, 0), size: p(0.088, 0.032, 0.138), curve: [1, 0.66, 0.42], color: 'tunic', surface: 'cloth' },
    { parent: 'torso', shape: 'drum', at: p(-0.004, 0.875, 0), size: p(0.13, 0.115, 0.182), curve: [1, 0.92, 0.76], color: 'tunic', surface: 'cloth', feature: '!robe' },
    { parent: 'torso', shape: 'drum', at: p(0, 0.992, 0), size: p(0.1, 0.024, 0.134), color: 'belt', surface: 'leather' },
    { parent: 'torso', shape: 'ball', at: p(0.095, 0.99, 0), size: p(0.014, 0.024, 0.026), color: '#b8a058', surface: 'metal' },
    { parent: 'torso', shape: 'ball', at: p(0.078, 1.42, 0), size: p(0.034, 0.068, 0.036), color: 'skin', surface: 'skin' },
    { parent: 'torso', shape: 'drum', at: p(0, 0.55, 0), size: p(0.175, 0.45, 0.235), curve: [1, 0.8, 0.7], pivot: p(0, 0.98, 0), color: 'tunic', surface: 'cloth', feature: 'robe', plumb: true },
    { parent: 'torso', shape: 'drum', at: p(0.03, 0.8, 0), size: p(0.112, 0.22, 0.13), curve: [1, 0.88, 0.7], color: 'apron', surface: 'leather', feature: 'apron' },
    { parent: 'torso', shape: 'drum', at: p(0.03, 1.17, 0), size: p(0.092, 0.17, 0.09), color: 'apron', surface: 'leather', feature: 'apron' },
    { parent: 'torso', shape: 'drum', at: p(-0.1, 0.99, 0), size: p(0.066, 0.43, 0.225), curve: [1, 0.86, 0.72], pivot: p(-0.09, 1.42, 0), color: 'cape', surface: 'cloth', feature: 'cape', stride: { swing: 7, phase: 0.25 }, idle: 2, flow: { drag: 9, flutter: 2.5, most: 70 } },
    { parent: 'torso', shape: 'drum', at: p(-0.012, 1.42, 0), size: p(0.118, 0.055, 0.215), curve: [1, 0.86, 0.5], color: 'cape', surface: 'cloth', feature: 'cape' },
    // A guild's sash from the shoulder; an old hurt's wrapping, one body part each.
    { parent: 'torso', shape: 'drum', at: p(0, 1.21, 0), size: p(0.126, 0.03, 0.25), roll: -50, color: 'sash', surface: 'cloth', feature: 'sash' },
    { parent: 'torso', shape: 'drum', at: p(0, 1.2, 0), size: p(0.123, 0.075, 0.192), curve: [0.92, 0.97, 1], roll: -7, color: 'wrap', surface: 'cloth', feature: 'wrapTorso' },
    { parent: 'armL', shape: 'drum', at: p(0, 1.28, 0.227), size: p(0.064, 0.06, 0.061), color: 'wrap', surface: 'cloth', feature: 'wrapArms' },
    { parent: 'foreL', shape: 'drum', at: p(0.012, 1.03, 0.233), size: p(0.057, 0.08, 0.053), curve: [0.8, 1, 1], color: 'wrap', surface: 'cloth', feature: 'wrapArms' },
    { parent: 'leg', shape: 'drum', at: p(0, 0.63, 0.084), size: p(0.083, 0.08, 0.075), color: 'wrap', surface: 'cloth', feature: 'wrapLegs' },
    { parent: 'head', shape: 'drum', at: p(0, 1.69, 0), size: p(0.111, 0.024, 0.1), roll: 14, color: 'wrap', surface: 'cloth', feature: 'wrapHead' },
    // Arms: the right one (negative side) strikes and throws.
    ...arm(1, 'armL', 'foreL', 'off', 'offFore', 0.5),
    ...arm(-1, 'armR', 'foreR', 'arm', 'fore', 0),
    // A walking stick in the left hand, its foot on the ground.
    { id: 'stick', parent: 'foreL', shape: 'drum', at: p(0.054, 0.46, 0.24), size: p(0.016, 0.46, 0.016), pivot: p(0.036, 0.875, 0.24), color: '#5a4028', surface: 'wood', feature: 'stick', plumb: true },
    { parent: 'stick', shape: 'ball', at: p(0.054, 0.93, 0.24), size: p(0.028, 0.024, 0.024), color: '#6e5234', surface: 'wood', feature: 'stick' },
    // Head: a skull over a jaw that narrows to the chin, nose, brows, ears; hair and beard by style.
    { parent: 'torso', shape: 'drum', at: p(0, 1.505, 0), size: p(0.05, 0.05, 0.048), curve: [1.15, 0.95, 0.95], color: 'skin', surface: 'skin' },
    { id: 'head', parent: 'torso', shape: 'ball', at: p(0, 1.64, 0), size: p(0.104, 0.116, 0.094), pivot: p(0, 1.52, 0), color: 'skin', surface: 'skin', act: 'head', wear: 'head' },
    { parent: 'head', shape: 'ball', at: p(0.028, 1.572, 0), size: p(0.068, 0.06, 0.056), color: 'skin', surface: 'skin' },
    { parent: 'head', shape: 'ball', at: p(0.102, 1.618, 0), size: p(0.02, 0.028, 0.014), color: 'skin', surface: 'skin' },
    { parent: 'head', shape: 'ball', at: p(0.066, 1.642, 0.056), size: p(0.019, 0.024, 0.024), color: 'eye', surface: 'smooth', mirror: true },
    { parent: 'head', shape: 'ball', at: p(0.072, 1.682, 0.042), size: p(0.016, 0.01, 0.03), color: 'hair', surface: 'hair', mirror: true },
    { parent: 'head', shape: 'ball', at: p(-0.005, 1.63, 0.09), size: p(0.016, 0.028, 0.012), color: 'skin', surface: 'skin', mirror: true },
    ...hair(k),
    ...beards(k),
    { parent: 'head', shape: 'drum', at: p(0, 1.715, 0), size: p(0.175, 0.014, 0.17), color: 'hat', surface: 'cloth', feature: 'hat' },
    { parent: 'head', shape: 'drum', at: p(-0.005, 1.785, 0), size: p(0.102, 0.065, 0.096), curve: [1, 0.94, 0.66], color: 'hat', surface: 'cloth', feature: 'hat' },
  ];
}
