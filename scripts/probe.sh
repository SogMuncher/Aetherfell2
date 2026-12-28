#!/bin/bash
# Never merged: whole frames in a town in a real browser (drawing stubbed), for each commit in probe.txt.
FIND='
import { siteInRegion as probeSite } from "./sim/world/sites";
(window as any).findSite = (sim: any, kind: string) => { let best: any = null, bd = Infinity; for (let ry = -14; ry <= 14; ry++) for (let rx = -14; rx <= 14; rx++) { const s = probeSite(sim.state.seed, rx, ry, (x: number, y: number) => sim.terrain.rawGround(x, y, 3)); if (s?.kind !== kind) continue; const d = Math.hypot(s.cx, s.cy); if (d < bd) { best = s; bd = d; } } return best && { name: best.name, cx: best.cx, cy: best.cy }; };'
i=0
for r in $(cat scripts/probe.txt); do i=$((i+1)); git worktree add -q /tmp/w$i $r && ln -s $PWD/node_modules /tmp/w$i/node_modules && echo "$FIND" >> /tmp/w$i/src/main.ts && (cd /tmp/w$i && npx vite build --minify false --outDir /tmp/out$i --emptyOutDir > /tmp/b$i.log 2>&1 || tail -20 /tmp/b$i.log); echo "BUILT $i $(git rev-parse --short $r)"; done
for k in $1; do for j in $(seq $i) $2; do echo "RUN $k $j"; KIND=$k OUT=/tmp/out$j node scripts/cityFrame.mjs 40 /tmp/$k-$j.prof 2>&1 | sed 's/^/OUT /'; done
for j in $(seq $i); do echo "PROF $k $j"; node scripts/probeProf.mjs /tmp/$k-$j.prof /tmp/out$j | cut -c1-2600 | sed 's/^/P /'; done; done
