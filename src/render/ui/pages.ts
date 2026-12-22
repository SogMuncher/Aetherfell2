// Pages of parchment: the dialogue with whoever you talk to, and the journal (quests, places, entries).
import type { Entity, SimState } from '../../types';
import { esc } from './pieces';
import { CONTENT, guildRank, thingDef } from '../../content';

/** Shows what is being said to you and your answers; returns the key it drew, so unchanged talk is not redrawn. */
export function drawDialogue(box: HTMLElement, e: Entity, last: string, choose: (i: number) => void): string {
  const d = e.player?.dialogue ?? null;
  const key = d ? `${d.speaker}|${d.mood}|${d.text}|${d.log.join('|')}|${d.options.map((o) => o.label).join('|')}` : '';
  if (key === last) return last;
  box.classList.toggle('hidden', !d);
  if (!d) return key;
  const line = (l: string, now: boolean): string => {
    const k = l.indexOf(': ');
    const who = k > 0 && k < 32 ? l.slice(0, k) : '';
    const you = who === 'You';
    return `<div class="line${you ? ' you' : ''}${now ? ' now' : ''}">${who ? `<i>${esc(who)}</i>` : ''}${esc(who ? l.slice(k + 2) : l)}</div>`;
  };
  const past = d.log.slice(0, -1).map((l) => line(l, false)).join('');
  const leave = (o: { action: string }): boolean => o.action === 'back' || o.action === 'farewell';
  const btn = (o: { label: string }, i: number): string => `<button data-i="${i}"><kbd>${i + 1}</kbd>${esc(o.label)}</button>`;
  const opts = d.options.map((o, i) => (leave(o) ? '' : btn(o, i))).join('');
  const outs = d.options.map((o, i) => (leave(o) ? btn(o, i) : '')).join('');
  box.innerHTML = `<h2>${esc(d.speakerName)}<small>${esc(d.role)}</small><span class="mood ${esc(d.mood)}">${esc(d.mood)}</span></h2>`
    + `<div class="talk">${past}${line(`${d.speakerName}: ${d.text}`, true)}</div><div class="opts">${opts}</div><div class="outs">${outs}</div>`;
  const log = box.querySelector('.talk');
  if (log) log.scrollTop = log.scrollHeight;
  box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.i))));
  return key;
}

/** The journal page; returns the key it drew. */
export function drawJournal(box: HTMLElement, state: SimState, last: string, me?: Entity): string {
  const found = state.locations.filter((l) => l.discovered);
  const guilds = Object.entries(me?.player?.guilds ?? {});
  const rivals = Object.values(me?.player?.rivals ?? {});
  const kept = (state.hearts ?? []).flatMap((h) => (h.keeper && !h.lost ? [{ guild: h.keeper.guild, text: `keeps the ${thingDef(CONTENT, h.thing).name} in ${state.locations[h.keeper.place]?.name ?? 'town'}` }] : []));
  const key = `j|${kept.map((k) => k.text).join(',')}|${state.journal.length}|${found.length}|${state.quests.map((q) => q.state + q.progress).join(',')}|${guilds.join(',')}|${rivals.map((r) => `${r.name}${r.marks.length}${r.word.at(-1)?.text ?? ''}${r.over ?? ''}`).join(',')}`;
  if (key === last) return last;
  // Work in hand first, then what is done (dimmed).
  const quests = [...state.quests.filter((q) => q.state === 'active'), ...state.quests.filter((q) => q.state === 'done')];
  const qh = quests.length
    ? quests.map((q) => q.state === 'done'
      ? `<div class="q done">✓ ${esc(q.title)}</div>`
      : `<div class="q">• ${esc(q.title)} <span class="dim">${q.progress}/${q.needed} · ${esc(q.giverName)}${q.home ? ` of ${esc(q.home.name)}` : ''}${q.where ? ` · ${esc(q.where)}` : ''}</span></div>`).join('')
    : '<div class="dim">No quests yet.</div>';
  const gh = guilds.map(([id, pts]) => {
    const g = CONTENT.guilds[id];
    return g ? `<div class="q">${esc(g.ranks[guildRank(g, pts)]?.title ?? '')} of ${esc(g.name)} <span class="dim">${[pts, ...kept.filter((k) => k.guild === id).map((k) => k.text)].map((t) => esc(String(t))).join(' · ')}</span></div>` : '';
  }).join('');
  // Whoever is still out there first: what passed between you, then every trace since, newest first.
  const rh = [...rivals.filter((r) => !r.over), ...rivals.filter((r) => r.over)].map((r) => `<div class="q${r.over ? ' done' : ''}">${esc(r.name)}, ${esc(r.look)}</div><div class="entry">${esc(r.marks.join(' '))}</div>`
    + (r.over ? `<div class="entry dim">${esc(r.over)}</div>` : [...r.word].reverse().map((w) => `<div class="entry dim">Day ${w.day}: ${esc(w.text)}</div>`).join(''))).join('');
  const places = found.length ? `<div class="places">${found.map((l) => esc(l.name)).sort((a, b) => a.localeCompare(b)).map((n) => `<span>${n}</span>`).join('')}</div>` : '<div class="dim">None yet.</div>';
  // Newest first, under one heading per day.
  let day = -1;
  const entries = state.journal.slice(-30).reverse().map((j) => {
    const head = j.day !== day ? `<div class="day">Day ${j.day}</div>` : '';
    day = j.day;
    return `${head}<div class="entry">${esc(j.text)}</div>`;
  }).join('') || '<div class="dim">Nothing written yet.</div>';
  box.innerHTML = `<div class="title-row grip"><h2>Journal</h2><button data-close>×</button></div><h3>Quests</h3>${qh}${gh ? `<h3>Guilds</h3>${gh}` : ''}${rh ? `<h3>Old scores</h3>${rh}` : ''}<h3>Places <span class="dim">${found.length || ''}</span></h3>${places}<h3>Entries</h3>${entries}`;
  return key;
}
