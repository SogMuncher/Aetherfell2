import { GpuGodRays as V0 } from './r_old';
import { GpuGodRays as V1 } from './r_base';
import { GpuGodRays as V2 } from './r_n512';
import { GpuGodRays as V3 } from './r_n512w';
import { GpuGodRays as V4 } from './r_n768';
import { GpuGodRays as V5 } from './r_n768w';
import { GpuGodRays as V6 } from './r_n1024w';
(globalThis as any).VAR = {'old': V0, 'base': V1, 'n512': V2, 'n512w': V3, 'n768': V4, 'n768w': V5, 'n1024w': V6};
