import { GpuGodRays as V0 } from './r_old';
import { GpuGodRays as V1 } from './r_base';
import { GpuGodRays as V2 } from './r_n256w';
import { GpuGodRays as V3 } from './r_n320w';
import { GpuGodRays as V4 } from './r_n384w';
import { GpuGodRays as V5 } from './r_n512w';
(globalThis as any).VAR = {'old': V0, 'base': V1, 'n256w': V2, 'n320w': V3, 'n384w': V4, 'n512w': V5};
