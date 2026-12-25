// Traffic, and the boss: his car, the stops it makes, and the bodyguards who walk beside it.
import { AVE, AVES, HALF_X, corner } from '../shared/city.ts';
import { TICK, yawOf } from '../shared/defs.ts';
import { dress } from '../shared/looks.ts';
import type { CarView } from '../shared/protocol.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import type { Npc } from './people.ts';
import type { Player } from './players.ts';

export interface Car { id: number; x: number; z: number; dir: 1 | -1; v: number; top: number; kind: 0 | 1; tint: number; /** a patrol car, with two men in it */ cop: boolean; ready: number; halt: number; held: number; patient: number }
const LONG = 4.6;
export class Cars {
  list: Car[] = []; private g: Game; private next = 1; private at = 0; constructor(g: Game) { this.g = g; }
  add(ave: number, dir: 1 | -1, kind: 0 | 1, x = -dir * (HALF_X + 7)): Car { const c: Car = { id: this.next++, x, z: AVES[ave].z + dir * AVE.drive, dir, v: kind ? 3 : 7, top: kind ? 3.1 : this.g.rng.range(6.5, 9.5), kind, tint: this.g.rng.int(6), cop: !kind && this.list.filter(q => q.cop).length < 5 && this.g.rng.chance(0.45), ready: 0, halt: 0, held: 0, patient: 0 }; this.list.push(c); return c; }
  fill() { for (let a = 0; a < 3; a++) for (const d of [1, -1] as const) for (let k = 0; k < 2; k++) this.add(a, d, 0, (k - 0.5) * 420 + this.g.rng.range(-120, 120)); }
  /** what is in front, if anything: a car, a person, or something overturned */
  ahead(c: Car): 'car' | 'body' | 'thing' | '' {
    const g = this.g, reach = LONG / 2 + 2.2 + Math.max(c.v, 3) * 0.7; for (const o of this.list) if (o !== c && o.z === c.z) { const d = (o.x - c.x) * c.dir; if (d > 0 && d < reach + LONG / 2 + 0.6) return 'car'; }
    if (c.patient > g.t) return ''; const on = (x: number, z: number, r: number) => { const d = (x - c.x) * c.dir; return d > 1 && d < reach + r && Math.abs(z - c.z) < 1.15 + r; };
    for (const w of g.wrecks) if (w.until > g.t && on(w.x, w.z, 0.7)) return 'thing'; for (const p of g.players.values()) if (p.c.roof < 0 && p.mode !== 'zip' && on(p.c.x, p.c.z, 0.35)) return 'body';
    let hit = false; g.people.near(c.x + c.dir * 4, c.z, reach + 3, n => { if (n.kind !== 'guard' && on(n.x, n.z, 0.35)) hit = true; }); return hit ? 'body' : '';
  }
  /** the nearest patrol car pulls up and its two men get out */
  respond(x: number, z: number, p: Player | null) {
    const g = this.g; let c: Car | null = null, d = 55; for (const q of this.list) { const e = Math.hypot(q.x - x, q.z - z); if (q.cop && q.ready < g.t && e < d && Math.abs(q.x) < HALF_X - 5) { d = e; c = q; } } if (!c) return false; const car = c as Car; car.ready = g.t + 60; car.halt = g.t + 7; g.emit({ k: 'whistle', x: car.x, z: car.z }, car.x, car.z);
    g.later(1, () => { for (const s of [1, -1]) { const n = g.people.make('cop', car.x, car.z + s * 1.3); if (p && p.mode === 'walk' && p.wanted > 0) g.people.fight(n, p.id, 30); else g.people.look(n, x, z, 'search'); } }); return true;
  }
  step() {
    const g = this.g, want = 12 - Math.floor((g.crime.reduce((a, b) => a + b, 0) / 400) * 8);
    if (g.t > this.at) { this.at = g.t + 2.5; const a = g.rng.int(3), d = g.rng.chance(0.5) ? 1 : -1; if (this.list.filter(c => !c.kind).length < want && !this.list.some(c => c.z === AVES[a].z + d * AVE.drive && Math.abs(c.x + d * HALF_X) < 25)) this.add(a, d, 0); }
    for (const c of [...this.list]) {
      const f = (c.kind && g.boss.stopped) || c.halt > g.t ? 'thing' : this.ahead(c); if (f) { c.v = Math.max(0, c.v - 14 * TICK); if (c.v === 0) c.held += TICK; } else { c.held = 0; c.v = Math.min(c.top, c.v + 3.2 * TICK); }
      if (!c.kind && f && f !== 'car' && c.held > 3 && g.rng.chance(TICK / 4)) g.emit({ k: 'horn', x: c.x, z: c.z }, c.x, c.z); if (!c.kind && c.held > 14 && f !== 'car') { c.patient = g.t + 3; c.held = 0; } // squeezes past
      c.x += c.v * c.dir * TICK; if (c.x * c.dir > HALF_X + 7) this.list.splice(this.list.indexOf(c), 1);
    }
  }
  view(): CarView[] { return this.list.map(c => ({ id: c.id, x: Math.round(c.x * 100) / 100, z: c.z, yaw: yawOf(c.dir, 0), kind: c.cop ? 2 : c.kind, tint: c.tint })); }
}

export class Boss {
  car: Car | null = null; npc: Npc | null = null; guards: Npc[] = []; stopped = false; private g: Game; private stops: number[] = []; private outUntil = 0; private hurry = 0; private jam = false; private calm = 0;
  constructor(g: Game) { this.g = g; }
  start() {
    const g = this.g, a = g.rng.int(3), dir = g.rng.chance(0.5) ? 1 : -1; this.end(); this.car = g.cars.add(a, dir as 1 | -1, 1); this.stops = [-0.42, 0.05, 0.5].map(k => dir * (k * HALF_X + g.rng.range(-30, 30))); this.stopped = false; this.hurry = 0; this.calm = 0;
    this.guards = [0, 1, 2, 3].map(i => { const [ox, oz] = this.post(i), n = g.people.make('guard', this.car!.x + ox, this.car!.z + oz, 'brave'); n.act = 'guard'; n.hp = 160; return n; }); this.look = dress(g.rng, 'boss');
  }
  look = dress({ chance: () => false, pick: (a: readonly unknown[]) => a[0], int: () => 0, range: (a: number) => a } as never, 'boss');
  end() { const g = this.g; if (this.npc && this.npc.act !== 'dead') g.people.remove(this.npc); this.npc = null; for (const n of this.guards) if (n.act !== 'dead') { n.kind = 'thug'; n.act = 'walk'; n.errands = 0; n.foe = 0; g.people.errand(n); } this.guards = []; if (this.car) { this.car.kind = 0; this.car.top = 8; } this.car = null; this.stopped = false; }
  private post(i: number): [number, number] { return [[3.1, 1.8], [3.1, -1.8], [-3, 1.8], [-3, -1.8]][i] as [number, number]; }
  /** something near the car draws the guards; a shot sends the boss back inside */
  notice(x: number, z: number, kind: string, by: number) {
    const c = this.car; if (!c) return; const d = Math.hypot(x - c.x, z - c.z); if (kind === 'shot' && d < 60) { this.hurry = this.g.t + 14; if (this.npc) this.outUntil = Math.min(this.outUntil, this.g.t + 0.4); }
    if ((kind === 'scene' || kind === 'fight') && d < 24 && this.g.players.has(by)) { let n = 0; for (const q of this.guards) if (q.act === 'guard' && n < 2 && this.g.rng.chance(0.75)) { n++; this.g.people.say(q, SAY.guard); this.g.people.fight(q, by, 9); } }
  }
  step() {
    const g = this.g, c = this.car; if (!c) return; if (!g.cars.list.includes(c)) { this.car = null; g.contracts.escaped('The boss got through and left the city.'); return; }
    c.top = g.t < this.hurry ? 8 : 3.1; const b = this.npc;
    if (b) {
      if (b.act === 'dead') return; const out = g.t < this.outUntil, side = Math.sign(c.z - AVES.reduce((p, q) => (Math.abs(q.z - c.z) < Math.abs(p.z - c.z) ? q : p)).z) || 1, [tx, tz] = !out ? [c.x, c.z] : this.jam ? [c.x + c.dir * 3.6, c.z + side * 0.9] : [c.x, c.z + side * 2.6], d = Math.hypot(tx - b.x, tz - b.z);
      if (d > 0.35) { g.people.go(b, (tx - b.x) / d, (tz - b.z) / d, Math.min(d, (out ? 1.3 : 2.6) * TICK), true); b.pose = 'walk'; } else if (out) { b.pose = this.jam ? 'argue' : 'smoke'; b.face = this.jam ? yawOf(c.dir, 0) : yawOf(0, side); if (this.jam) g.people.say(b, SAY.boss, TICK * 0.4); }
      if (!out && d < 0.5) { g.people.remove(b); this.npc = null; this.stopped = false; g.contracts.target = 0; this.calm = g.t + 6; if (this.jam) for (const w of g.wrecks) if (Math.abs(w.x - c.x) < 12) w.until = 0; }
    } else {
      const due = this.stops.length && (c.x - this.stops[0]) * c.dir > 0; if (due) this.stops.shift(); const jam = c.held > 4 && g.t > this.calm;
      if ((due || jam) && g.t > this.hurry) { this.jam = jam; this.stopped = true; this.outUntil = g.t + (jam ? 15 : 11); this.npc = g.people.make('boss', c.x, c.z, 'hot', this.look); this.npc.act = 'guard'; this.npc.hp = 200; g.contracts.target = this.npc.id; g.contracts.tell(`The boss is out of the car at ${corner(c.x, c.z)}.`); }
      else if (c.held > 12) { c.patient = g.t + 4; c.held = 0; }
    }
    this.guards = this.guards.filter(n => n.act !== 'dead' && g.people.byId.has(n.id));
    this.guards.forEach((n, i) => { if (n.act !== 'guard') { if (n.act === 'stand' || n.act === 'walk') n.act = 'guard'; return; } const q = this.npc, k = (i / this.guards.length) * Math.PI * 2 + 0.6, [x, z] = q ? [q.x + Math.cos(k) * 1.5, q.z + Math.sin(k) * 1.5] : [c.x + this.post(i)[0] * c.dir, c.z + this.post(i)[1]], d = Math.hypot(x - n.x, z - n.z); if (d > 0.4) { const v = d > 2.5 ? 5.5 : Math.max(1.6, c.v * 1.05); g.people.go(n, (x - n.x) / d, (z - n.z) / d, Math.min(d, v * TICK), true); n.pose = v > 2.6 ? 'run' : 'walk'; } else { n.pose = 'idle'; n.face = q ? yawOf(n.x - q.x, n.z - q.z) : yawOf(c.dir, 0); } });
  }
}
