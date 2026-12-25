// One run of the game: ties the crowd, police, cars, contracts and players together, and decides what each player is sent.
import { City, districtOf } from '../shared/city.ts';
import { PLAYER, POSE, TICK, clamp, type Role, type Upgrade, UPGRADES } from '../shared/defs.ts';
import { KINDS, packLook } from '../shared/looks.ts';
import type { Pace } from '../shared/move.ts';
import type { EntView, Ev, Me, RunState, SnapHead } from '../shared/protocol.ts';
import { Rng } from '../shared/rng.ts';
import { Boss } from './boss.ts';
import { Cars } from './cars.ts';
import { Contracts } from './contracts.ts';
import { People, type Npc, type Stir, type StirKind } from './people.ts';
import { Players, type Player } from './players.ts';
import { Police } from './police.ts';

export interface Seen { ids: Set<number> }
export class Game {
  readonly city: City; readonly rng: Rng; t = 0; tick = 0; players = new Map<number, Player>(); crime: number[]; floor: number[]; stirs: Stir[] = []; upgrades: Upgrade[] = []; over = ''; dirty = true;
  looted = new Set<number>(); water = new Set<number>(); thrown = new Map<number, [number, number]>(); wrecks: { x: number; z: number; until: number }[] = []; /** descriptions nobody else may have */ reads = new Set<string>();
  people = new People(this); police = new Police(this); cars = new Cars(this); boss = new Boss(this); contracts = new Contracts(this); hands = new Players(this);
  /** things on the ground that whoever is chasing a player falls over */ trips: { x: number; z: number; r: number; secs: number; until: number; hit: Set<number> }[] = [];
  private evs: { e: Ev; x: number; z: number; all: boolean }[] = []; private todo: { at: number; f: () => void }[] = []; notes: { to: number; text: string; bad: boolean }[] = [];

  constructor(seed: number, luck = seed) { this.city = new City(seed); this.rng = new Rng(luck); this.crime = [0, 1, 2, 3].map(d => this.rng.range(4, 14) + (d === 0 || d === 3 ? 12 : 0)); this.floor = this.crime.map(c => c * 0.8); this.people.fill(); this.cars.fill(); this.people.index(); }
  addPlayer(id: number, name: string, role: Role, color: number) { const p = this.hands.make(id, name, role, color); this.players.set(id, p); this.dirty = true; return p; }
  removePlayer(id: number) { const p = this.players.get(id); if (p) this.police.forget(p); this.players.delete(id); this.dirty = true; }
  get noSniper() { return ![...this.players.values()].some(p => p.role === 'sniper' && p.connected); }
  /** taking the rifle when nobody holds it, or changing places between contracts */
  takeRifle(p: Player) { if (p.role === 'sniper') { if (this.contracts.phase === 'hunt') return this.note(p.id, 'Change places between contracts.'); if (![...this.players.values()].some(q => q !== p && q.role === 'sniper' && q.connected)) return this.note(p.id, 'Somebody else has to take a rifle first.'); this.hands.setRole(p, 'ground'); } else if (this.noSniper || this.contracts.phase !== 'hunt') this.hands.setRole(p, 'sniper'); else return this.note(p.id, 'Change places between contracts.'); this.noteAll(`${p.name} is now ${p.role === 'sniper' ? 'a sniper' : 'on the street'}.`); }

  has(u: Upgrade) { return this.upgrades.includes(u); }
  count(u: Upgrade) { let n = 0; for (const q of this.upgrades) if (q === u) n++; return n; }
  get pace(): Pace { return this.has('shoes') ? { run: 1.08, tire: 0.6 } : { run: 1, tire: 1 }; }
  grant(u: Upgrade) { this.upgrades.push(u); if (u === 'fixer') this.contracts.fails = Math.max(0, this.contracts.fails - 1); if (u === 'cash') for (const p of this.players.values()) if (p.role === 'ground') p.cash += 120; this.noteAll(`${UPGRADES[u][0]}: ${UPGRADES[u][1]}`); this.dirty = true; }

  note(to: number, text: string, bad = false) { this.notes.push({ to, text, bad }); }
  noteAll(text: string, bad = false) { this.note(0, text, bad); }
  emit(e: Ev, x: number, z: number, all = false) { this.evs.push({ e, x, z, all }); }
  later(secs: number, f: () => void) { this.todo.push({ at: this.t + secs, f }); }
  addCrime(x: number, v: number) { const d = clamp(districtOf(x), 0, 3); this.crime[d] = clamp(this.crime[d] + v, 0, 100); }
  stir(x: number, z: number, r: number, kind: StirKind, secs: number, by: number) { const s: Stir = { x, z, r, kind, until: this.t + secs, by }; if (this.stirs.length > 60) this.stirs.splice(this.stirs.findIndex(q => q.kind !== 'water'), 1); this.stirs.push(s); if (kind === 'shot') this.people.alarm(8); this.people.notice(s); this.boss.notice(x, z, kind, by); if (kind === 'shot') this.emit({ k: 'scream', x, z }, x, z); }
  who(id: number): { id: number; x: number; z: number; up: boolean } | null { if (id < 100) { const p = this.players.get(id); return p ? { id, x: p.c.x, z: p.c.z, up: p.mode === 'walk' && p.c.roof < 0 } : null; } const n = this.people.byId.get(id); return n ? { id, x: n.x, z: n.z, up: n.act !== 'down' && n.act !== 'dead' } : null; }
  hurt(id: number, dmg: number, by: Npc) { const p = this.players.get(id); if (p) this.hands.hurt(p, dmg); else { const n = this.people.byId.get(id); if (n) this.people.knock(n, dmg, by.id); } }
  nearestPlayer(x: number, z: number): Player | null { let b: Player | null = null, d = 15; for (const p of this.players.values()) { const q = Math.hypot(p.c.x - x, p.c.z - z); if (p.c.roof < 0 && q < d) { d = q; b = p; } } return b; }

  step() {
    this.t += TICK; this.tick++; if (this.todo.length) { const now = this.todo.filter(q => q.at <= this.t); if (now.length) { this.todo = this.todo.filter(q => q.at > this.t); for (const q of now) q.f(); } }
    for (const p of this.players.values()) this.hands.step(p); this.people.step(); this.police.step(); this.cars.step(); this.boss.step(); this.contracts.step();
    if (this.tick % 30 === 0) { for (let d = 0; d < 4; d++) this.crime[d] += clamp(this.floor[d] - this.crime[d], -0.07, 0.07); this.stirs = this.stirs.filter(s => s.until > this.t); this.wrecks = this.wrecks.filter(w => w.until > this.t); this.trips = this.trips.filter(w => w.until > this.t); }
    if (this.tick % 90 === 0) for (const s of this.stirs) if (s.kind !== 'shot' && s.kind !== 'panic' && s.kind !== 'chase') this.people.notice(s); // for those who come by later
  }

  // ---------- what a player gets to see ----------
  view(p: Player): { head: SnapHead; ents: EntView[] } {
    const c = p.c, up = p.role === 'sniper', far = up ? 1e9 : 150, ents: EntView[] = [], r2 = (v: number) => Math.round(v * 1000) / 1000;
    for (const n of this.people.list) if (Math.hypot(n.x - c.x, n.z - c.z) < far) ents.push({ id: n.id, x: n.x, y: 0, z: n.z, yaw: n.yaw, pose: POSE[n.pose] });
    for (const q of this.players.values()) if (q !== p && q.mode !== 'stairs' && q.mode !== 'hide' && Math.hypot(q.c.x - c.x, q.c.z - c.z) < far) ents.push({ id: q.id, x: q.c.x, y: q.c.y, z: q.c.z, yaw: q.c.yaw, pose: POSE[q.pose] });
    const me: Me = { x: r2(c.x), y: r2(c.y), z: r2(c.z), ack: p.ack, hp: Math.max(0, Math.round(p.hp)), stam: r2(c.stam), tired: c.tired, cash: p.cash, wanted: r2(Math.max(0, p.wanted / 9)), chased: p.wanted > 0, hidden: this.police.hidden(p), watched: p.watched, cover: p.cover, heat: Math.ceil(Math.max(0, p.heat - this.t)), mode: p.mode, modeLeft: p.mode === 'walk' ? 0 : r2(p.until - this.t), roof: c.roof, raid: p.raid ? Math.ceil(p.raid - this.t) : 0, raids: p.raid > 0, reload: r2(Math.max(0, p.ready - this.t)), held: false, run: this.pace.run, tire: this.pace.tire, sway: (this.has('steady') ? 0.5 : 1) * (p.heat > this.t ? 2.2 : 1) };
    const ev = this.evs.filter(q => q.all || Math.hypot(q.x - c.x, q.z - c.z) < (q.e.k === 'say' ? (up ? 0 : 34) : 130)).map(q => q.e);
    return { head: { t: r2(this.t), me, ev, cars: this.cars.view(), n: 0 }, ents };
  }
  /** call once every player has been sent their view */
  sent() { this.evs.length = 0; }
  /** the clothes of people a player sees for the first time. Never who is the target */
  looks(ents: EntView[], known: Map<number, unknown>): [number, number, number[]][] { const out: [number, number, number[]][] = []; for (const e of ents) { const n = this.people.byId.get(e.id), o: unknown = n?.look ?? this.players.get(e.id)?.look; if (!o || known.get(e.id) === o) continue; known.set(e.id, o); out.push([e.id, KINDS.indexOf(n ? n.kind : 'player'), packLook(o as Npc['look'])]); } return out; }
  state(): RunState { const c = this.contracts; return { t: 'run', phase: c.phase, left: Math.ceil(c.left), kills: c.kills, fails: c.fails, contract: c.view(), crime: this.crime.map(Math.round), upgrades: this.upgrades, choices: c.choices, votes: Object.fromEntries(c.votes), noSniper: this.noSniper, flipped: [...this.thrown].map(([i, [x, z]]) => [i, Math.round(x * 10) / 10, Math.round(z * 10) / 10]), water: [...this.water], looted: [...this.looted] }; }
}
export { PLAYER };
