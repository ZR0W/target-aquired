// The boss: a slow white car with men around it, the stops it makes, and what he does when it cannot go on.
import { HALF_X, corner, type Door } from '../shared/city.ts';
import { TICK, yawOf } from '../shared/defs.ts';
import { dress } from '../shared/looks.ts';
import type { Car } from './cars.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import type { Npc } from './people.ts';
import type { Player } from './players.ts';

/** how close is too close, how close starts a fight at once, and how far guards leave him for it */
export const GUARD = { warn: 6, strike: 2.6, leash: 17, patience: 1.7 };
export class Boss {
  car: Car | null = null; npc: Npc | null = null; guards: Npc[] = []; stopped = false; /** the car is finished, and he walks */ foot = false; private g: Game; private stops: number[] = []; private outUntil = 0; private hurry = 0; private jam = false; private calm = 0; private door: Door | null = null; private near = new Map<number, number>(); private paid = new Map<number, number>(); private shooAt = 0; private pathAt = 0; /** how often he still turns round at the end of the city */ private laps = 0; private stall = 0; private stallAgain = 0;
  constructor(g: Game) { this.g = g; }
  look = dress({ chance: () => false, pick: (a: readonly unknown[]) => a[0], int: () => 0, range: (a: number) => a } as never, 'boss');
  get active() { return !!this.car || this.foot; }
  start() {
    const g = this.g, a = g.rng.int(3), dir = (g.rng.chance(0.5) ? 1 : -1) as 1 | -1; this.end(); this.car = g.cars.add(a, dir, 1); this.stops = [-0.42, 0.05, 0.5].map(k => dir * (k * HALF_X + g.rng.range(-8, 8))); Object.assign(this, { stopped: false, foot: false, laps: 1, hurry: 0, calm: 0, door: null, stall: 0, stallAgain: 0 }); this.near.clear(); this.paid.clear();
    this.guards = [0, 1, 2, 3].map(i => { const [x, z] = this.post(i), n = g.people.make('guard', x, z, 'brave'); n.act = 'guard'; n.hp = 160; return n; }); this.look = dress(g.rng, 'boss');
  }
  end() {
    const g = this.g; if (this.npc && this.npc.act !== 'dead') g.people.remove(this.npc); this.npc = null; for (const n of this.guards) if (n.act !== 'dead') { n.kind = 'thug'; n.errands = 0; n.foe = 0; if (n.act !== 'down') { n.act = 'walk'; g.people.errand(n); } }
    this.guards = []; const c = this.car; if (c) { c.kind = 0; c.top = 8; c.gone = g.t + 60; } this.car = null; this.stopped = this.foot = false;
  }
  /** where a guard belongs beside the car */
  private post(i: number): [number, number] { const c = this.car!, [f, s] = [[3.1, 1.9], [3.1, -1.9], [-3, 1.9], [-3, -1.9]][i % 4], hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw); return [c.x + hx * f - hz * s, c.z + hz * f + hx * s]; }
  /** the middle of what they guard */
  center(): { x: number; z: number } | null { return this.npc && this.npc.act !== 'dead' ? this.npc : this.car; }
  /** how the car is doing, for the card: 100 to 0 */
  get health() { const c = this.car; return c && !this.foot ? Math.round((c.hp / c.full) * 100) : -1; }

  // ---------- what others tell him ----------
  rerouted(street: string, ave: string, why: string) { this.stops = this.stops.filter(x => (x - this.car!.x) * this.car!.want > 0); this.g.contracts.tell(`${why} The car is turning up ${street} to ${ave}.`); }
  struck(by: Player | null) { const g = this.g; this.hurry = g.t + 9; if (this.npc && !this.foot) this.outUntil = Math.min(this.outUntil, g.t + 0.4); if (by && by.c.roof < 0) this.send(by, 3); }
  /** the car is on fire: everybody out, and on by foot */
  wrecked() {
    const g = this.g, c = this.car!; this.foot = true; this.stopped = true; if (!this.npc) this.step_out(); g.contracts.target = this.npc!.id; g.contracts.left = Math.max(g.contracts.left, 150); this.hurry = g.t + 6;
    const ds = g.city.doors.map(d => [d, Math.hypot(d.x - c.x, d.z - c.z)] as const).filter(([, d]) => d > 90 && d < 170); this.door = g.rng.pick(ds.length ? ds : g.city.doors.map(d => [d, 0] as const))[0]; this.pathAt = 0; g.contracts.tell(`The car is finished. The boss is on foot, heading for a house near ${corner(this.door.x, this.door.z)}.`); g.noteAll('The boss has lost his car. He is on foot!');
  }
  private step_out() { const g = this.g, c = this.car!, x = c.x - Math.cos(c.yaw) * 1.5, z = c.z + Math.sin(c.yaw) * 1.5; this.npc = g.people.make('boss', x, z, 'hot', this.look); this.npc.act = 'guard'; this.npc.hp = 200; g.contracts.target = this.npc.id; }
  /** something near draws the guards; a shot sends him back inside, or running */
  notice(x: number, z: number, kind: string, by: number) {
    const c = this.center(); if (!c || !this.active) return; const d = Math.hypot(x - c.x, z - c.z); if (kind === 'shot' && d < 60) { this.hurry = this.g.t + 14; if (this.npc && !this.foot) this.outUntil = Math.min(this.outUntil, this.g.t + 0.4); }
    const p = this.g.players.get(by); if ((kind === 'scene' || kind === 'fight' || kind === 'mess') && d < 24 && p) this.send(p, 2, 0.75);
  }
  /** guards leave him to deal with somebody; one always stays */
  private send(p: Player, most: number, chance = 1) { let out = this.guards.filter(n => n.act === 'fight').length; for (const n of this.guards) if (n.act === 'guard' && !this.off(n) && out < Math.min(most, Math.max(1, this.guards.length - 1)) && this.g.rng.chance(chance)) { out++; n.talkAt = 0; this.g.people.say(n, SAY.guard); this.g.people.fight(n, p.id, 9); } }
  private off(n: Npc) { return (this.paid.get(n.id) ?? 0) > this.g.t; }
  /** a noise turns one head: for a few seconds that guard is no use */
  hear(x: number, z: number, r: number) { const g = this.g, n = this.guards.filter(q => q.act === 'guard' && !this.off(q) && Math.hypot(q.x - x, q.z - z) < r).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (!n || g.t < this.fooled) return; this.fooled = g.t + 10; this.paid.set(n.id, g.t + 6); n.face = yawOf(x - n.x, z - n.z); g.people.say(n, SAY.heard); }
  private fooled = 0;
  /** a guard with money in his pocket looks the other way */
  payOff(n: Npc) { this.paid.set(n.id, this.g.t + 20); n.foe = 0; n.act = 'guard'; this.g.people.say(n, SAY.guardPaid); }
  /** talk stops him for a moment, once in a while */
  chat(p: Player) { const g = this.g, b = this.npc; if (!b) return; if (g.t < this.stallAgain) { g.people.say(b, SAY.bossBusy); return this.send(p, 1); } this.stall = g.t + 7; this.stallAgain = g.t + 30; b.talkAt = 0; g.people.say(b, SAY.bossTalk); if (!this.foot) this.outUntil = Math.max(this.outUntil, g.t + 8); }
  /** a scare sends him to the car, or down the street away from whoever it was */
  scare(p: Player) { const g = this.g, b = this.npc; if (!b) return; b.talkAt = 0; g.people.say(b, SAY.bossScared); this.stall = 0; if (this.foot) { this.hurry = g.t + 7; const away = g.city.nodes.filter(q => { const d = Math.hypot(q[0] - b.x, q[1] - b.z); return d > 25 && d < 55; }).sort((q, r) => (r[0] - q[0]) * (b.x - p.c.x) + (r[1] - q[1]) * (b.z - p.c.z))[0]; if (away) { b.path = g.city.route(b.x, b.z, ...away); this.pathAt = g.t + 8; } } else this.outUntil = Math.min(this.outUntil, g.t + 0.3); this.send(p, 3); }

  // ---------- every tick ----------
  step() {
    const g = this.g, c = this.car; if (!c) return; if (!this.foot && !g.cars.list.includes(c)) { this.car = null; g.contracts.escaped('The boss got through and left the city.'); return; }
    if (this.laps > 0 && !c.path && !this.foot && c.dir === c.want && c.x * c.dir > 70 && c.x * c.dir < 105) { c.want = -c.dir as 1 | -1; if (g.cars.divert(c, 60, 'He goes round again.')) { this.laps--; this.stops = [-0.35, 0.1, 0.5].map(k => c.want * (k * HALF_X + g.rng.range(-8, 8))); } else c.want = c.dir; }
    if (!this.foot) c.top = (g.t < this.hurry ? 8 : 2.6) * (c.hp < c.full / 2 ? 0.6 : 1); const b = this.npc; if (b?.act === 'dead') return;
    if (b && b.act !== 'guard') { if (b.act !== 'down') b.act = 'guard'; } else if (this.foot && b) { if (this.walk(b)) return; } else if (b) this.outside(b, c); else this.inside(c);
    this.keepOff(); this.escort();
  }
  /** on foot from door to door. True when he is gone */
  private walk(b: Npc) {
    const g = this.g, d = this.door!; if (g.t < this.stall) { b.pose = 'talk'; return false; } if (g.t > this.pathAt || !b.path.length) { this.pathAt = g.t + 6; b.path = g.city.route(b.x, b.z, d.x + d.nx, d.z + d.nz, (ax, az, bx, bz) => { let k = 0; for (const s of g.stirs) if (s.kind !== 'panic' && s.kind !== 'chase' && Math.abs(s.x - (ax + bx) / 2) < Math.abs(ax - bx) / 2 + 8 && Math.abs(s.z - (az + bz) / 2) < Math.abs(az - bz) / 2 + 8) k += 60; return k; }, 1.3); }
    b.goal = 'none'; g.people.along(b, g.t < this.hurry ? 3.9 : 1.75); if (Math.hypot(d.x + d.nx - b.x, d.z + d.nz - b.z) > 1) return false; g.people.remove(b); this.npc = null; g.contracts.escaped('The boss slipped into a house and is gone.'); return true;
  }
  private outside(b: Npc, c: Car) {
    const g = this.g, out = g.t < this.outUntil, hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), [tx, tz] = !out ? [c.x + hz * 1.4, c.z - hx * 1.4] : this.jam ? [c.x + hx * 4.2 - hz * 0.9, c.z + hz * 4.2 + hx * 0.9] : [c.x - hz * 2.6, c.z + hx * 2.6], d = Math.hypot(tx - b.x, tz - b.z);
    if (g.t < this.stall && out) { b.pose = 'talk'; return; } if (d > 0.35) { g.people.go(b, (tx - b.x) / d, (tz - b.z) / d, Math.min(d, (out ? 1.3 : 2.8) * TICK), true); g.cars.push(b, 0.2); b.pose = 'walk'; } else if (out) { b.pose = this.jam ? 'argue' : 'smoke'; b.face = this.jam ? yawOf(hx, hz) : yawOf(-hz, hx); if (this.jam) g.people.say(b, SAY.boss, TICK * 0.4); }
    if (!out && Math.hypot(b.x - c.x, b.z - c.z) < 2.9) { g.people.remove(b); this.npc = null; this.stopped = false; g.contracts.target = 0; this.calm = g.t + 8; if (this.jam && !g.cars.turn(c)) c.patient = g.t + 5; } // a blocked road: he has the car turned round
  }
  private inside(c: Car) {
    const g = this.g, due = !c.path && this.stops.length > 0 && (c.x - this.stops[0]) * c.want > 0; if (due) this.stops.shift(); const jam = c.held > 4 && g.t > this.calm;
    if ((due || jam) && (g.t > this.hurry || jam)) { this.jam = jam; this.stopped = true; c.held = 0; this.outUntil = g.t + (jam ? 15 : 11); this.step_out(); g.contracts.tell(`The boss is out of the car at ${corner(c.x, c.z)}.`); }
  }
  /** nobody walks up to him: a word first, then fists. Passers-by are waved on */
  private keepOff() {
    const g = this.g, m = this.center(); if (!m) return; const gap = (x: number, z: number) => Math.min(Math.hypot(x - m.x, z - m.z), this.car && !this.foot ? Math.hypot(x - this.car.x, z - this.car.z) - 1 : 1e9);
    for (const p of g.players.values()) {
      const d = p.c.roof < 0 && p.mode === 'walk' ? gap(p.c.x, p.c.z) : 1e9; if (d > GUARD.warn) { if (d > GUARD.warn + 3) this.near.delete(p.id); continue; } const free = this.guards.filter(n => n.act === 'guard' && !this.off(n)); if (!free.length) continue;
      const since = this.near.get(p.id); if (since === undefined) { this.near.set(p.id, g.t); const n = free.reduce((a, q) => (Math.hypot(q.x - p.c.x, q.z - p.c.z) < Math.hypot(a.x - p.c.x, a.z - p.c.z) ? q : a)); n.talkAt = 0; g.people.say(n, SAY.guard); g.note(p.id, 'The bodyguards want you to back off.', true); } else if (d < GUARD.strike || g.t - since > GUARD.patience) this.send(p, 2);
    }
    for (const n of this.guards) if (n.act === 'fight') { const p = g.players.get(n.foe); if (Math.hypot(n.x - m.x, n.z - m.z) > GUARD.leash || (p && Math.hypot(p.c.x - m.x, p.c.z - m.z) > GUARD.leash + 4)) { n.foe = 0; n.act = 'guard'; n.path = []; g.people.say(n, SAY.guardBack); } }
    if (this.npc && g.t > this.shooAt) { this.shooAt = g.t + 0.8; g.people.near(m.x, m.z, 3, n => { if (n.kind === 'civ' && (n.act === 'walk' || n.act === 'stand') && g.t > this.shooAt - 0.8) { const q = this.guards.find(o => o.act === 'guard' && !this.off(o)); if (q) { g.people.say(q, SAY.guard); g.people.flee(n, m.x, m.z, 16); } } }); }
  }
  private escort() {
    const g = this.g, c = this.car, q = this.npc; this.guards = this.guards.filter(n => n.act !== 'dead' && g.people.byId.has(n.id));
    this.guards.forEach((n, i) => {
      if (n.act !== 'guard') { if (n.act === 'stand' || n.act === 'walk' || n.act === 'flee') n.act = 'guard'; return; } if (this.off(n)) { n.pose = 'smoke'; return; }
      const k = (i / this.guards.length) * Math.PI * 2 + 0.6, [x, z] = q ? [q.x + Math.cos(k) * 1.7, q.z + Math.sin(k) * 1.7] : this.post(i), d = Math.hypot(x - n.x, z - n.z);
      if (d > 7) g.people.chase(n, x, z, 5.6); else if (d > 0.45) { const v = d > 2.5 ? 5.5 : Math.max(1.9, (c?.v ?? 0) * 1.05); g.people.go(n, (x - n.x) / d, (z - n.z) / d, Math.min(d, v * TICK), !this.foot); if (this.stopped) g.cars.push(n, 0.25); n.pose = v > 2.6 ? 'run' : 'walk'; } else { n.pose = 'idle'; n.face = q ? yawOf(n.x - q.x, n.z - q.z) : c ? c.yaw : n.face; }
    });
  }
}
