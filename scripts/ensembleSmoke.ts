// Rendered sustained voices (no WebAudio): every voice renders clean, normalised and quickly, the loop joins without a click, loud is brighter than soft, and sections are wider than soloists.
import { check, failures } from './smokeKit';
import { renderEnsemble } from '../src/audio/music/ensemble';
import { ENSEMBLES, RENDER } from '../src/audio/music/ensembleData';
import type { EnsembleId } from '../src/audio/music/ensembleData';
import { MODEL_RATE } from '../src/audio/music/models';

const ids = Object.keys(ENSEMBLES) as EnsembleId[];
const pitches = [65, 131, 262, 523, 1047];
/** Mean size of a sample-to-sample step against mean size: a rough measure of brightness. */
const edge = (x: Float32Array) => {
  let d = 0, a = 0;
  for (let i = 1; i < x.length; i++) { d += Math.abs((x[i] as number) - (x[i - 1] as number)); a += Math.abs(x[i] as number); }
  return d / Math.max(1e-9, a);
};

let clean = true, normal = true, seams = true, brighter = 0;
for (const id of ids) {
  for (const f of pitches) {
    const r = renderEnsemble(id, f, 0.3);
    let peak = 0;
    for (const ch of r.data) for (const v of ch) { if (!Number.isFinite(v)) clean = false; peak = Math.max(peak, Math.abs(v)); }
    if (Math.abs(peak - 1) > 1e-3) normal = false;
    const s = Math.round(r.loopStart * MODEL_RATE), e = Math.round(r.loopEnd * MODEL_RATE);
    for (const ch of r.data) {
      // Playing past the loop's end continues at its start: that step must look like any other step near it.
      let typical = 0;
      for (let i = s + 1; i < s + 400; i++) typical = Math.max(typical, Math.abs((ch[i] as number) - (ch[i - 1] as number)));
      const jump = Math.abs((ch[s] as number) - (ch[e - 1] as number));
      if (jump > typical * 1.6 + 0.01) { seams = false; console.log('  seam', id, f, jump.toFixed(3), typical.toFixed(3)); }
    }
    if (edge(renderEnsemble(id, f, 0.85).data[0] as Float32Array) > edge(r.data[0] as Float32Array)) brighter++;
  }
}
check('every voice renders with no NaN or infinity', clean);
check('every render is normalised to a peak of 1', normal);
check('the loop joins its start without a click', seams);
check(`loud renders are brighter than soft ones (${brighter}/${ids.length * pitches.length})`, brighter >= ids.length * pitches.length * 0.9);
{
  // Warm, then time: a new whole tone is rendered while the music plays, so it must stay a few milliseconds.
  const t = performance.now();
  let n = 0;
  for (const id of ids) for (const f of [110, 220, 440]) { renderEnsemble(id, f * 1.01, 0.3); n++; }
  const each = (performance.now() - t) / n;
  check(`a render stays cheap (${each.toFixed(1)} ms each)`, each < 12);
}
check('sections render in stereo, soloists in mono', renderEnsemble('strings', 220, 0.3).data.length === 2 && renderEnsemble('fiddle', 440, 0.3).data.length === 1);
check('the onset leaves room for the vibrato to bloom before the loop', ids.every((id) => {
  const [, , delay] = ENSEMBLES[id].vibrato;
  return delay * 1.15 + 0.2 <= renderEnsemble(id, 220, 0.3).loopStart - RENDER.fade + 1e-6;
}));
check('renders repeat exactly, so a rebuilt note sounds the same', renderEnsemble('horn', 196, 0.3).data[0]?.[5000] === renderEnsemble('horn', 196, 0.3).data[0]?.[5000]);

if (failures()) throw new Error(`${failures()} ensemble check(s) failed`);
