#!/bin/bash
# in CI: tapes from the tree(s) named repo:tag, then played in a real browser
set -e; export HOME_LAB=$(cd $(dirname $0) && pwd); mkdir -p /tmp/b; NAMES=""
for rt in $TREES; do R=${rt%%:*}; T=${rt##*:}; R=$(cd $R && pwd)
 sed "s|REPO|$R|" $HOME_LAB/run.ts > $HOME_LAB/run_$T.ts; (cd $R && npx esbuild $HOME_LAB/run_$T.ts --bundle --platform=node --format=esm --keep-names --outfile=/tmp/b/snd_$T.mjs --log-level=error)
 for k in $JOBS; do K=${k%%:*}; P=${k##*:}; (KIND=$K PART=$P TAPE=/tmp/b/${T}_${K}_$P.json node /tmp/b/snd_$T.mjs > /tmp/b/${T}_${K}_$P.txt 2>&1 || true) & NAMES="$NAMES ${T}_${K}_$P"; done; wait
done
for n in $NAMES; do echo "OUT == $n"; grep -E " music |buffers|rror" /tmp/b/$n.txt | cut -c1-500 | sed 's/^/OUT /'; done
cd $HOME_LAB && node replay.mjs /tmp/b $NAMES
