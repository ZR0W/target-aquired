import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { PROTOCOL, unpackSnap, type RoomState, type RunState, type ServerMsg } from '../shared/protocol.ts';
import { Room } from '../server/room.ts';
import { startWeb } from '../server/web.ts';

const dist = mkdtempSync(join(tmpdir(), 'ta-')); writeFileSync(join(dist, 'index.html'), 'hi');
const room = new Room({ countdownMs: 50, seed: 5 }), web = await startWeb({ ip: '127.0.0.1', bits: 8, port: 0, dist, onSocket: (ws, ip) => room.connect(ws, ip) }); room.start(); after(async () => { room.stop(); await web.close(); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), until = async (f: () => unknown, what: string) => { for (let i = 0; i < 300; i++) { if (f()) return; await sleep(20); } throw new Error(`timed out: ${what}`); };
async function join_(name: string, token = '') {
  const ws = new WebSocket(`ws://127.0.0.1:${web.port}/ws`, { origin: `http://127.0.0.1:${web.port}` }), c = { ws, room: null as RoomState | null, run: null as RunState | null, notes: [] as string[], token: '', looks: 0, snap: null as ReturnType<typeof unpackSnap> | null, send: (m: object) => ws.send(JSON.stringify(m)) };
  ws.binaryType = 'arraybuffer'; ws.on('message', (d, bin) => { if (bin) { c.snap = unpackSnap(d as ArrayBuffer); return; } const m = JSON.parse(String(d)) as ServerMsg; if (m.t === 'room') c.room = m; else if (m.t === 'run') c.run = m; else if (m.t === 'note') c.notes.push(m.text); else if (m.t === 'welcome') c.token = m.token; else if (m.t === 'looks') c.looks += m.l.length; });
  await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); }); c.send({ t: 'hello', v: PROTOCOL, name, token, takeover: true }); await until(() => c.room, 'joining'); return c;
}
test('lobby roles, a run, dropping out and coming back, and the end', async () => {
  const a = await join_('Ann'), b = await join_('Bo'), c = await join_('Cy'), role = (n: string) => a.room!.players.find(p => p.name === n)!.role, id = (n: string) => a.room!.players.find(p => p.name === n)!.id;
  await until(() => a.room!.players.length === 3, 'three players'); assert.equal(role('Ann'), 'sniper'); assert.equal(role('Bo'), 'ground');
  a.send({ t: 'set', id: id('Bo'), role: 'sniper' }); await until(() => role('Bo') === 'sniper', 'the host makes a second sniper'); b.send({ t: 'set', id: id('Cy'), role: 'sniper' }); await until(() => b.notes.some(n => /Only the host/.test(n)), 'only the host may'); assert.equal(role('Cy'), 'ground');
  a.send({ t: 'start' }); await until(() => a.notes.some(n => /Waiting for/.test(n)), 'waiting'); b.send({ t: 'set', ready: true }); c.send({ t: 'set', ready: true }); await until(() => a.room!.players.filter(p => p.ready).length === 2, 'ready'); a.send({ t: 'start' }); await until(() => a.room!.phase === 'loading', 'loading');
  b.send({ t: 'set', role: 'ground' }); await until(() => role('Bo') === 'ground', 'changing on the loading screen'); a.send({ t: 'set', role: 'ground' }); await until(() => a.notes.some(n => /hold a rifle/.test(n)), 'the last sniper stays');
  for (const x of [a, b, c]) x.send({ t: 'loaded' }); await until(() => a.snap && c.snap && c.run, 'playing'); assert.ok(a.snap!.ents.length > c.snap!.ents.length, 'the sniper sees the whole city'); assert.ok(a.looks >= a.snap!.ents.length - 10);
  const x0 = c.snap!.head.me; let s = 0; for (let i = 0; i < 25; i++) { c.send({ t: 'in', c: [[++s, 1, 1, 0]] }); await sleep(33); } await until(() => c.snap!.head.me.ack >= 24, 'moves acknowledged'); assert.ok(Math.hypot(c.snap!.head.me.x - x0.x, c.snap!.head.me.z - x0.z) > 0.8);
  a.ws.close(); await until(() => c.run!.noSniper, 'the sniper is missed'); c.send({ t: 'rifle' }); await until(() => c.snap!.head.me.roof >= 0, 'Cy takes the rifle');
  const back = await join_('', a.token); await until(() => back.snap && back.run && back.looks > 50, 'Ann is back, with everything she needs'); assert.equal(back.room!.players.length, 3); assert.equal(back.room!.players.find(p => p.host)!.name, 'Ann');
  back.send({ t: 'pause', on: true }); await until(() => c.room!.paused, 'paused'); back.send({ t: 'pause', on: false }); back.send({ t: 'end' }); await until(() => c.room!.phase === 'results', 'results'); assert.equal(c.room!.results!.rows.length, 3); back.send({ t: 'lobby' }); await until(() => c.room!.phase === 'lobby', 'lobby');
  for (const x of [back, b, c]) x.ws.close();
});
test('strangers are kept out', async () => { await assert.rejects(new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${web.port}/ws`, { origin: 'http://evil.example' }); w.once('open', ok); w.once('error', no); })); });
