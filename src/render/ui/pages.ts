// Pages of parchment: the dialogue with whoever you talk to, and the journal (quests, places, entries).
import type { Entity, SimState } from '../../types';
import { esc } from './pieces';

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
export function drawJournal(box: HTMLElement, state: SimState, last: string): string {
  const key = `j|${state.journal.length}|${state.quests.map((q) => q.state + q.progress).join(',')}`;
  if (key === last) return last;
  const quests = state.quests.filter((q) => q.state !== 'offered');
  const qh = quests.length
    ? quests.map((q) => `<div>${q.state === 'done' ? '✓' : '•'} ${esc(q.title)} ${q.state === 'active' ? `(${q.progress}/${q.needed}, see ${esc(q.giverName)})` : ''}</div>`).join('')
    : '<div style="color:var(--dim)">No quests yet. Talk to village elders.</div>';
  const places = state.locations.filter((l) => l.discovered).map((l) => esc(l.name)).join(', ') || 'none yet';
  const entries = state.journal.slice(-30).reverse().map((j) => `<div style="margin:4px 0"><span style="color:var(--dim)">Day ${j.day}</span> ${esc(j.text)}</div>`).join('');
  box.innerHTML = `<div class="title-row grip"><h2>Journal</h2><button data-close>×</button></div><h3>Quests</h3>${qh}<h3>Places</h3><div>${places}</div><h3>Entries</h3>${entries}`;
  return key;
}
