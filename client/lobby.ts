// The lobby and the loading screen: who does what. Anyone picks for themselves, the host for everybody.
import { PLAYER_COLORS, ROLE_NAME, type Role } from '../shared/defs.ts';
import type { RoomState, Seat } from '../shared/protocol.ts';
import type { Net } from './net.ts';
import { $, el, text } from './ui.ts';
export class Lobby {
  private net: Net;
  constructor(net: Net) { this.net = net; $('seed').addEventListener('change', () => { const v = Math.floor(Number($<HTMLInputElement>('seed').value)); if (v >= 1 && v <= 999999) net.send({ t: 'cfg', seed: v }); }); $('lobbychat').addEventListener('submit', e => { e.preventDefault(); const i = $('lobbychat').querySelector('input')!; if (i.value.trim()) net.send({ t: 'chat', text: i.value }); i.value = ''; }); }
  private seat(r: RoomState, p: Seat, loading: boolean) {
    const me = r.players.find(q => q.id === r.you)!, may = p.id === r.you || me.host, roles: Role[] = ['sniper', 'ground'];
    return el('div', { class: p.connected ? 'seat' : 'seat off' }, el('span', { class: 'chip', css: { background: PLAYER_COLORS[p.color] ?? '#fff' } }), el('span', { class: 'who' }, p.name, el('small', {}, [p.id === r.you && 'you', p.host && 'host', !p.connected && 'reconnecting', !loading && p.ready && !p.host && 'ready', loading && (p.loaded ? 'in place' : 'loading')].filter(Boolean).join(', '))),
      el('span', { class: 'pick' }, ...roles.map(k => el('button', { class: p.role === k ? 'on' : '', disabled: !may, on: { click: () => this.net.send({ t: 'set', id: p.id, role: k }) } }, ROLE_NAME[k]))), el('span', { class: 'tools' }, ...(me.host && p.id !== r.you && !loading ? [el('button', { title: 'Hand over the host role', on: { click: () => this.net.send({ t: 'host', id: p.id }) } }, 'Host'), el('button', { title: 'Remove from the room', on: { click: () => this.net.send({ t: 'kick', id: p.id }) } }, 'Remove')] : [])));
  }
  mix(r: RoomState) { const s = r.players.filter(p => p.role === 'sniper').length, g = r.players.length - s; return `${s} ${s === 1 ? 'sniper' : 'snipers'}, ${g} on the street`; }
  render(r: RoomState) {
    const me = r.players.find(q => q.id === r.you)!, others = r.players.filter(p => !p.host && p.connected), ready = others.every(p => p.ready), rifle = r.players.some(p => p.role === 'sniper'); text('mix', this.mix(r)); $('crew').replaceChildren(...r.players.map(p => this.seat(r, p, false)));
    $('go').replaceChildren(me.host ? el('button', { class: 'big', disabled: !ready || !rifle, on: { click: () => this.net.send({ t: 'start' }) } }, 'Start the run') : el('button', { class: 'big', on: { click: () => this.net.send({ t: 'set', ready: !me.ready }) } }, me.ready ? 'Not ready after all' : 'Ready'), el('span', { class: 'dim' }, !rifle ? 'Somebody has to be the sniper.' : me.host ? (ready ? (r.players.length < 2 ? 'It works alone, but the street needs a second pair of eyes.' : '') : 'Waiting for everyone to be ready.') : 'The host starts the run.'));
    const i = $<HTMLInputElement>('seed'); if (document.activeElement !== i) i.value = String(r.seed); i.disabled = !me.host; $('hostset').replaceChildren(el('p', {}, `Others on this Wi-Fi can join at `, el('b', {}, location.host)), ...(me.host ? [el('button', { on: { click: () => this.net.send({ t: 'cfg', locked: !r.locked }) } }, r.locked ? 'Unlock the room' : 'Lock the room')] : []));
  }
  loading(r: RoomState) { text('loadwho', `${this.mix(r)}. Last chance to swap.`); $('loadcrew').replaceChildren(...r.players.map(p => this.seat(r, p, true))); }
}
