// Everything written over the picture during a run.
import { corner, DISTRICTS, districtOf } from '../shared/city.ts';
import { crimeWord, MAX_FAILS, TEMPER_NAME, UPGRADES, type Role } from '../shared/defs.ts';
import type { Me, RunState } from '../shared/protocol.ts';
import { $, el, show, text } from './ui.ts';
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const bar = (id: string, v: number) => { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; };
let lastCard = '', lastVote = '', lastKeys = '';
export function hudRun(s: RunState, you: number, role: Role, vote: (n: number) => void) {
  const c = s.contract, key = JSON.stringify([c && [c.n, c.lines, c.tip], s.phase]); text('timer', clock(c ? c.left : s.left)); $('timer').classList.toggle('hurry', !!c && c.left < 45);
  text('phase', s.phase === 'hunt' ? 'Time left' : s.phase === 'vote' ? 'Upgrade vote' : 'Next contract in'); text('done', String(s.kills)); $('fails').replaceChildren(...Array.from({ length: MAX_FAILS }, (_, i) => el('i', { class: i < s.fails ? 'on' : '' }))); $('fails').title = `${s.fails} of ${MAX_FAILS} failures`;
  if (key !== lastCard) { lastCard = key; const card = $('card'); card.classList.toggle('boss', !!c?.boss); if (c) { card.replaceChildren(el('h2', {}, c.boss ? 'The Boss' : `Contract ${c.n}`), ...c.lines.map(l => el('p', { class: 'look' }, l[0].toUpperCase() + l.slice(1))), el('p', { class: 'temper' }, el('b', {}, TEMPER_NAME[c.temper][0]), ` ${TEMPER_NAME[c.temper][1]}`), el('p', { class: 'tip' }, c.tip, el('span', { class: 'age' }))); card.classList.remove('fresh'); void card.offsetWidth; card.classList.add('fresh'); } else card.replaceChildren(el('h2', {}, s.phase === 'vote' ? 'Paid in full' : 'Stand by'), el('p', {}, s.phase === 'vote' ? 'Choose something useful, and get into place.' : role === 'sniper' ? 'Find a roof with a long view of the street.' : 'Get to the middle of town and learn the corners.')); }
  const age = document.querySelector('#card .age'); if (age && c) age.textContent = c.tipAge < 8 ? ' (just now)' : ` (${c.tipAge} s ago)`;
  const v = JSON.stringify([s.choices, s.votes]); if (v !== lastVote) { lastVote = v; show('vote', s.phase === 'vote' && s.choices.length > 0); $('choices').replaceChildren(...s.choices.map((u, i) => { const n = Object.values(s.votes).filter(q => q === i).length; return el('button', { class: s.votes[you] === i ? 'mine' : '', on: { click: () => vote(i) } }, el('kbd', {}, String(i + 1)), el('b', {}, UPGRADES[u][0]), el('span', {}, UPGRADES[u][1]), el('em', {}, n ? `${n} ${n === 1 ? 'vote' : 'votes'}` : '')); })); } if (s.phase !== 'vote') show('vote', false);
  $('kit').replaceChildren(...[...new Set(s.upgrades)].map(u => el('span', { title: UPGRADES[u][1] }, UPGRADES[u][0]))); show('norifle', s.noSniper && role !== 'sniper');
}
export function hudMe(m: Me, role: Role, crime: number[], x: number, z: number) {
  const d = Math.max(0, districtOf(x)), c = crime[d] ?? 0; text('where', `${corner(x, z)}`); text('district', DISTRICTS[d].name); text('crime', crimeWord(c)); bar('crimebar', c / 100); show('street', role === 'ground' || m.roof < 0); show('gunrow', role === 'sniper'); bar('hp', m.hp / 100); bar('stam', m.stam / 100); $('stam').classList.toggle('tired', m.tired); text('cash', `$${m.cash}`);
  show('chase', m.chased); if (m.chased) { text('chasetext', m.mode === 'hide' ? 'Hidden. Wait for them to give up.' : m.wanted > 0.97 ? 'They see you. Get out of sight.' : m.cover ? 'Ducked behind cover. Stay down.' : m.hidden ? 'Blending in. Keep walking.' : 'Out of sight. Find a crowd, and walk.'); bar('chasebar', m.wanted); } bar('bolt', 1 - m.reload / 2.4); text('ammo', m.reload > 2.5 ? 'Hands shaking' : m.reload > 0 ? 'Working the bolt' : 'Loaded'); show('raid', m.raids); if (m.raids) text('raid', `Police are coming up to this roof: ${m.raid} s. Move.`); $('raid').classList.toggle('hurry', m.raid < 12);
  const w = role !== 'ground' && m.heat > 0 ? `Hunted. The police follow you from roof to roof: ${m.heat} s` : role === 'ground' && !m.chased ? (m.mode === 'hide' ? 'Hidden in the dumpster' : m.watched ? 'The police can see you' : m.cover ? 'Behind cover' : '') : ''; show('watch', !!w); text('watch', w); $('watch').classList.toggle('bad', m.watched || m.heat > 0);
  show('downed', m.mode === 'down'); text('downtime', String(Math.ceil(m.modeLeft))); show('stairs', m.mode === 'stairs');
}
export function prompts(list: [string, string][]) { const k = JSON.stringify(list); if (k === lastKeys) return; lastKeys = k; $('prompts').replaceChildren(...list.map(([a, b]) => el('span', {}, el('kbd', {}, a), b))); }
export function hudReset() { lastCard = lastVote = lastKeys = ''; }
