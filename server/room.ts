// The one room this server hosts: who is in it, who is a sniper and who is on the street, the clock, and what happens when somebody drops out.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { WebSocket } from 'ws';
import { MAX_PLAYERS, PLAYER_COLORS, ROLE_NAME, SNAP_EVERY, TICK, type Role } from '../shared/defs.ts';
import { CLOSE, packSnap, parseClient, PROTOCOL, type ClientMsg, type Phase, type Results, type RoomState, type ServerMsg } from '../shared/protocol.ts';
import { Game } from '../sim/game.ts';
import type { Player } from '../sim/players.ts';

export interface RoomOptions { holdMs?: number; loadMs?: number; countdownMs?: number; log?: (s: string) => void; seed?: number }
interface Member { id: number; token: string; name: string; role: Role; color: number; ready: boolean; host: boolean; loaded: boolean; conn: Conn | null; goneAt: number; known: Map<number, unknown> }
interface Conn { ws: WebSocket; ip: string; member: Member | null; budget: number; budgetAt: number; dropped: number; alive: boolean; openedAt: number }
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const ACTIVE: Phase[] = ['loading', 'countdown', 'playing'];

export class Room {
  private opt: Required<Omit<RoomOptions, 'seed'>>; private members: Member[] = []; private conns = new Set<Conn>(); private nextId = 1; private seed: number;
  phase: Phase = 'lobby'; game: Game | null = null; private locked = false; private userPaused = false; private phaseAt = 0; private results: Results | null = null;
  private last = 0; private acc = 0; private snapAcc = 0; private stateAt = 0; private timers: NodeJS.Timeout[] = [];

  constructor(o: RoomOptions = {}) { this.opt = { holdMs: o.holdMs ?? 120_000, loadMs: o.loadMs ?? 45_000, countdownMs: o.countdownMs ?? 5000, log: o.log ?? (() => {}) }; this.seed = o.seed ?? randomInt(1, 999999); }
  start() { this.last = performance.now(); this.timers.push(setInterval(() => this.tick(), 8), setInterval(() => this.heartbeat(), 2500)); }
  stop() { this.timers.forEach(clearInterval); this.timers = []; }

  // ---------- connections ----------
  connect(ws: WebSocket, ip: string) {
    const c: Conn = { ws, ip, member: null, budget: 240, budgetAt: performance.now(), dropped: 0, alive: true, openedAt: performance.now() }; this.conns.add(c);
    ws.on('pong', () => { c.alive = true; }); ws.on('close', () => this.disconnected(c));
    ws.on('message', (data, binary) => {
      c.alive = true; if (!this.conns.has(c)) return; const now = performance.now(); c.budget = Math.min(240, c.budget + (now - c.budgetAt) * 0.12) - 1; c.budgetAt = now; // 120 messages a second with room for bursts
      if (c.budget < 0) { if (++c.dropped > 200) ws.close(CLOSE.BAD, 'Too many messages'); return; }
      const m = binary ? null : parseClient(String(data)); if (!m) { if (++c.dropped > 20) ws.close(CLOSE.BAD, 'Bad messages'); return; }
      try { if (m.t === 'hello') this.hello(c, m); else if (c.member?.conn === c) this.handle(c, c.member, m); } catch (e) { this.opt.log(`error handling "${m.t}": ${(e as Error).stack}`); }
    });
  }
  private send(c: Conn | null, m: ServerMsg) { if (c && c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); }
  private heartbeat() { const now = performance.now(); for (const c of this.conns) { if (!c.alive || (!c.member && now - c.openedAt > 60_000)) { c.ws.terminate(); continue; } c.alive = false; if (c.ws.readyState === 1) c.ws.ping(); } }

  private hello(c: Conn, m: Extract<ClientMsg, { t: 'hello' }>) {
    if (c.member) return; const deny = (why: string, form = true) => this.send(c, { t: 'denied', why, form }); if (m.v !== PROTOCOL) return deny('The game was updated. Refresh this page.', false);
    const back = m.token ? this.members.find(p => same(p.token, m.token)) : undefined;
    if (back) { if (back.conn && !m.takeover) return deny(''); const old = back.conn; this.attach(c, back); if (old) { old.member = null; old.ws.close(CLOSE.REPLACED, 'Opened in another tab'); } this.opt.log(`${back.name} reconnected`); return; }
    if (!m.name) return deny(''); if (this.locked) return deny('The host has locked the room.'); if (this.members.length >= MAX_PLAYERS) return deny(`The room is full (${MAX_PLAYERS} players).`);
    let name = m.name; for (let i = 2; this.members.some(p => p.name.toLowerCase() === name.toLowerCase()); i++) name = `${[...m.name].slice(0, 12).join('')} (${i})`;
    const p: Member = { id: this.freeId(), token: randomBytes(16).toString('hex'), name, role: this.members.some(q => q.role === 'sniper') ? 'ground' : 'sniper', color: PLAYER_COLORS.findIndex((_, i) => !this.members.some(x => x.color === i)), ready: false, host: !this.members.length, loaded: false, conn: null, goneAt: 0, known: new Map() };
    this.members.push(p); if (this.phase === 'playing' && this.game) { p.role = 'ground'; this.game.addPlayer(p.id, p.name, p.role, p.color); } // latecomers join on the street
    this.attach(c, p); this.opt.log(`${p.name} joined from ${c.ip}${p.host ? ' (host)' : ''}`);
  }
  /** below 100: higher numbers are the people of the city */
  private freeId() { do this.nextId = (this.nextId % 98) + 1; while (this.members.some(m => m.id === this.nextId)); return this.nextId; }
  private attach(c: Conn, p: Member) { c.member = p; p.conn = c; p.goneAt = 0; p.loaded = false; p.known.clear(); const g = this.player(p); if (g) { g.connected = true; g.cmds.length = 0; g.ack = 0; } this.send(c, { t: 'welcome', token: p.token, you: p.id }); this.broadcast(); if (this.game) this.send(c, this.game.state()); }
  private disconnected(c: Conn) { this.conns.delete(c); const p = c.member; if (!p || p.conn !== c) return; p.conn = null; p.goneAt = performance.now(); this.opt.log(`${p.name} lost connection`); const g = this.player(p); if (g) { g.connected = false; this.game!.dirty = true; } this.broadcast(); }
  private remove(p: Member, why: string) {
    this.members = this.members.filter(x => x !== p); this.game?.removePlayer(p.id); if (p.conn) { const c = p.conn; p.conn = null; c.member = null; c.ws.close(CLOSE.KICKED, why); } this.opt.log(`${p.name} left (${why})`);
    if (!this.members.length) { this.locked = false; this.game = null; this.phase = 'lobby'; } else if (p.host) this.makeHost(this.members.find(x => x.conn) ?? this.members[0]); this.broadcast();
  }
  private makeHost(p: Member) { for (const x of this.members) { x.host = x === p; this.note(x, x === p ? 'You are now the host' : `${p.name} is now the host`); } this.broadcast(); }
  private player(p: Member): Player | undefined { return this.game?.players.get(p.id); }
  private note(p: Member, text: string, bad = false) { this.send(p.conn, { t: 'note', text, bad }); }

  // ---------- lobby ----------
  private state(you: Member): RoomState { return { t: 'room', phase: this.phase, you: you.id, seed: this.seed, locked: this.locked, paused: this.pauseReason(), count: this.phase === 'countdown' ? Math.max(0, (this.phaseAt + this.opt.countdownMs - performance.now()) / 1000) : 0, results: this.results, players: this.members.map(p => ({ id: p.id, name: p.name, role: this.player(p)?.role ?? p.role, color: p.color, ready: p.ready, loaded: p.loaded, connected: !!p.conn, host: p.host })) }; }
  private broadcast() { for (const p of this.members) this.send(p.conn, this.state(p)); }
  private setPhase(ph: Phase) { this.phase = ph; this.phaseAt = performance.now(); this.broadcast(); }
  private pauseReason() { if (this.phase !== 'playing') return ''; return this.userPaused ? 'Paused by the host' : this.members.some(p => p.conn) ? '' : 'Nobody is here'; }

  private handle(c: Conn, p: Member, m: ClientMsg) {
    switch (m.t) {
      case 'ping': this.send(c, { t: 'pong', n: m.n }); return;
      case 'chat': for (const q of this.members) this.send(q.conn, { t: 'chat', from: p.name, color: p.color, text: m.text }); return;
      case 'leave': this.remove(p, 'Left the room'); return;
      case 'loaded': p.loaded = true; if (this.game) this.send(c, this.game.state()); this.broadcast(); return;
      case 'set': return this.assign(p, m);
      case 'cfg': case 'start': case 'kick': case 'host': case 'pause': case 'end': case 'lobby': if (p.host) this.hostCommand(p, m); else this.note(p, 'Only the host can do that'); return;
      default: this.play(p, m);
    }
  }
  /** roles can be mixed freely, until the countdown. The host may switch anybody */
  private assign(p: Member, m: Extract<ClientMsg, { t: 'set' }>) {
    const who = m.id === undefined || m.id === p.id ? p : p.host ? this.members.find(x => x.id === m.id) : undefined; if (!who) return this.note(p, 'Only the host can switch other players');
    if (m.ready !== undefined && who === p && this.phase === 'lobby') p.ready = m.ready;
    if (m.role && m.role !== who.role) { if (this.phase !== 'lobby' && this.phase !== 'loading') return this.note(p, 'Roles are fixed now. In a run, change places from the menu.'); if (this.phase === 'loading' && who.role === 'sniper' && this.members.filter(x => x.role === 'sniper' && x.conn).length < 2) return this.note(p, 'Somebody has to hold a rifle.'); who.role = m.role; if (who !== p) this.note(who, `The host made you ${m.role === 'sniper' ? 'a sniper' : 'an associate'}`); }
    this.broadcast();
  }
  private hostCommand(p: Member, m: ClientMsg) {
    if (m.t === 'cfg') { if (m.locked !== undefined) this.locked = m.locked; if (m.seed && this.phase === 'lobby') this.seed = m.seed; this.broadcast(); }
    else if (m.t === 'kick') { const k = this.members.find(x => x.id === m.id); if (k && k !== p) this.remove(k, 'Removed by the host'); }
    else if (m.t === 'host') { const x = this.members.find(q => q.id === m.id); if (x && x !== p && x.conn) this.makeHost(x); }
    else if (m.t === 'pause') { if (this.phase === 'playing') { this.userPaused = m.on; this.broadcast(); } }
    else if (m.t === 'end') { if (this.phase === 'playing') this.finish('The host called it a night.'); else if (ACTIVE.includes(this.phase)) this.toLobby(); }
    else if (m.t === 'lobby') { if (this.phase === 'results') this.toLobby(); }
    else if (m.t === 'start' && this.phase === 'lobby') {
      const here = this.members.filter(x => x.conn), waiting = here.filter(x => x !== p && !x.ready); if (waiting.length) return this.note(p, `Waiting for ${waiting.map(x => x.name).join(', ')} to be ready`);
      if (!here.some(x => x.role === 'sniper')) return this.note(p, 'Somebody has to be the sniper'); for (const x of this.members) x.loaded = false; this.results = null; this.userPaused = false; this.setPhase('loading');
    }
  }
  private begin() { for (const p of this.members.filter(x => !x.conn)) this.remove(p, 'Not there at the start'); if (!this.members.some(p => p.role === 'sniper')) { for (const p of this.members) this.note(p, 'There is no sniper any more.'); return this.toLobby(); } this.game = new Game(this.seed, randomInt(2 ** 31)); for (const p of this.members) { p.known.clear(); this.game.addPlayer(p.id, p.name, p.role, p.color); } this.acc = this.snapAcc = 0; this.opt.log(`run started: ${this.members.map(p => `${p.name} (${ROLE_NAME[p.role]})`).join(', ')}`); this.setPhase('playing'); }
  private toLobby() { this.game = null; this.results = null; for (const p of this.members) p.ready = false; this.setPhase('lobby'); }
  private finish(why: string) { const g = this.game!; this.results = { kills: g.contracts.kills, time: g.t, why, rows: [...g.players.values()].map(p => ({ name: p.name, role: p.role, color: p.color, kills: p.kills, stalls: p.stalls, ruckus: p.ruckus, beaten: p.beaten })) }; for (const p of this.members) { const q = g.players.get(p.id); if (q) p.role = q.role; } this.opt.log(`run over after ${Math.round(g.t)} s and ${g.contracts.kills} contracts`); this.seed = randomInt(1, 999999); this.game = null; this.setPhase('results'); }

  // ---------- during a run ----------
  private play(p: Member, m: ClientMsg) {
    const g = this.game, me = this.player(p); if (!g || !me || this.phase !== 'playing' || this.pauseReason()) return;
    if (m.t === 'in') { for (const c of m.c) if (c.s > (me.cmds.at(-1)?.s ?? me.ack) && me.cmds.length < 60) me.cmds.push(c); } else if (m.t === 'act') g.hands.act(me, m.k, m.id); else if (m.t === 'fire') g.hands.fire(me, m.yaw, m.pitch, m.rt); else if (m.t === 'vote') g.contracts.cast(p.id, m.n);
    else if (m.t === 'rifle') { const was = me.role; g.takeRifle(me); if (me.role !== was) { p.role = me.role; this.broadcast(); } }
  }
  private tick() {
    const now = performance.now(), dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    for (const p of [...this.members]) if (!p.conn && p.goneAt && now - p.goneAt > this.opt.holdMs) this.remove(p, 'Did not come back');
    if (this.phase === 'loading' && this.members.length && (this.members.every(p => p.loaded || !p.conn) || now - this.phaseAt > this.opt.loadMs)) this.setPhase('countdown'); else if (this.phase === 'countdown' && now - this.phaseAt > this.opt.countdownMs) this.begin();
    const g = this.game; if (!g || this.phase !== 'playing' || this.pauseReason()) return; this.acc += dt; this.snapAcc += dt; while (this.acc >= TICK) { this.acc -= TICK; g.step(); if (g.over) break; }
    for (const n of g.notes.splice(0)) for (const p of this.members) if (!n.to || n.to === p.id) this.note(p, n.text, n.bad);
    if (this.snapAcc >= SNAP_EVERY) { this.snapAcc %= SNAP_EVERY; this.snapshots(g); } if (g.dirty || now - this.stateAt > 1000) { g.dirty = false; this.stateAt = now; const s = g.state(); for (const p of this.members) this.send(p.conn, s); }
    if (g.over) this.finish(g.over);
  }
  private snapshots(g: Game) { for (const p of this.members) { const me = this.player(p), ws = p.conn?.ws; if (!me || !ws || ws.readyState !== 1 || ws.bufferedAmount > 400_000) continue; const v = g.view(me), l = g.looks(v.ents, p.known); if (l.length) this.send(p.conn, { t: 'looks', l }); ws.send(packSnap(v.head, v.ents)); } g.sent(); }
}
