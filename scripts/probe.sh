#!/bin/bash
# Never merged: builds two commits and compares speed and pictures of one scene.
A=$(sed -n 1p scripts/probe.txt); B=$(sed -n 2p scripts/probe.txt); S=$1
build(){ git worktree add -q /tmp/$2 $1 && ln -s $PWD/node_modules /tmp/$2/node_modules && (cd /tmp/$2 && npx vite build --minify false --outDir /tmp/out$2 --emptyOutDir >/dev/null 2>&1); echo "BUILT $2 $(git rev-parse --short $1)"; }
build $A a; build $B b
if [ $S = walk ] || [ $S = fly ]; then
  if [ $S = walk ]; then ARGS="7 50 0"; export FROM=-160,441; else ARGS="45 45 60"; fi
  for i in a b a b; do echo "RUN $i"; OUT=/tmp/out$i node scripts/flyBench.mjs $ARGS /tmp/$i.prof | sed 's/^/OUT /'; done
  for i in a b; do echo "PROF $i"; node scripts/probeProf.mjs /tmp/$i.prof /tmp/out$i; done
else
  for i in a b c; do o=$i; [ $i = c ] && o=a; echo "RUN $i"; OUT=/tmp/out$o node scripts/passBench.mjs /tmp/pic$i $S | sed 's/^/OUT /'; done
  echo "NOISE"; python3 scripts/probeCmp.py /tmp/pica /tmp/picc; echo "CHANGE"; python3 scripts/probeCmp.py /tmp/pica /tmp/picb
fi
