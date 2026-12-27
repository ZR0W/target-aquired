// Traffic: cars that keep their lane, stop for whoever stands in front, turn off when there is trouble ahead, take damage and burn.
import { AVE, AVES, HALF_X, STREETS, type Pt } from '../shared/city.ts';
import { TICK, clamp, angleTo, yawOf } from '../shared/defs.ts';
import type { CarView } from '../shared/protocol.ts';
import { CAR_LONG, SHAPE, SHAPES, carGap, carRay, pushCar, type Shape, type Solid } from '../shared/road.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import type { StirKind } from './people.ts';
import type { Player } from './players.ts';

export interface Car extends Solid {
  id: number; /** which way along the avenue, and which way it wants to go in the end */ dir: 1 | -1; want: 1 | -1; ave: number; v: number; top: number; kind: 0 | 1; shape: Shape; /** a bus: pulling in, and where it stopped last */ pull: boolean; last: number; tint: number; /** a patrol car, with two men in it */ cop: boolean; ready: number; halt: number;
  /** seconds spent standing, and until when it pushes past things */ held: number; patient: number; /** corners still to drive round; null on an avenue */ path: Pt[] | null; back: number; hp: number; full: number; /** nobody at the wheel */ empty: boolean; fire: number; burnt: boolean; gone: number; think: number;
}
/** how much a driver minds each kind of trouble in the road ahead */
const FUSS: Record<StirKind, number> = { mess: 1, fight: 0.7, body: 1, loot: 0.7, scene: 0.6, water: 0.5, shot: 1.2, chase: 0.2, panic: 0.3, noise: 0 };
const LANE = 2, R = 3.2;
export class Cars {
  list: Car[] = []; private g: Game; private next = 1; private at = 0; constructor(g: Game) { this.g = g; }
  add(ave: number, dir: 1 | -1, kind: 0 | 1, x = -dir * (HALF_X + 7), as?: Shape): Car {
    const r = this.g.rng, cop = !kind && (as ? as === 'police' : this.list.filter(q => q.cop).length < 3 && r.chance(0.3)), shape: Shape = kind ? 'boss' : cop ? 'police' : as ?? (this.list.filter(q => q.shape === 'bus').length < 3 && r.chance(0.4) ? 'bus' : r.weighted<Shape>([['sedan', 4], ['taxi', 3], ['van', 2.5], ['truck', 2], ['roadster', 1.5]])), [len, wide, , full] = SHAPE[shape], slow = shape === 'bus' ? 0.72 : shape === 'truck' ? 0.8 : shape === 'roadster' ? 1.15 : 1;
    const c: Car = { id: this.next++, x, z: AVES[ave].z + dir * AVE.drive, yaw: yawOf(dir, 0), long: len / CAR_LONG, wide, shape, pull: false, last: -1, dir, want: dir, ave, v: kind ? 3 : 7, top: kind ? 2.6 : r.range(6.5, 9.5) * slow, kind, tint: r.int(6), cop, ready: 0, halt: 0, held: 0, patient: 0, path: null, back: 0, hp: full, full, empty: false, fire: 0, burnt: false, gone: 0, think: r.range(0, 1) }; this.list.push(c); return c;
  }
  fill() { for (let a = 0; a < 3; a++) for (const d of [1, -1] as const) for (let k = 0; k < 2; k++) this.add(a, d, 0, (k - 0.5) * 150 + this.g.rng.range(-35, 35)); }
  /** nobody is going to move it */
  dead(c: Car) { return c.empty || c.burnt || c.fire > 0; }
  private boss(c: Car) { return this.g.boss.car === c; }

  // ---------- what is in the way ----------
  ahead(c: Car): 'car' | 'body' | 'thing' | '' {
    const g = this.g, hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), half = (CAR_LONG * c.long) / 2, reach = half + 2 + Math.max(c.v, 3) * 0.7; let found: 'car' | 'body' | 'thing' | '' = '';
    const on = (x: number, z: number, r: number) => { const dx = x - c.x, dz = z - c.z, d = dx * hx + dz * hz; return d > 1 && d < reach + r && Math.abs(dz * hx - dx * hz) < c.wide + 0.15 + r; };
    for (const p of g.players.values()) if (p.c.roof < 0 && p.mode !== 'stairs' && p.mode !== 'hide' && on(p.c.x, p.c.z, 0.4)) return 'body';
    if (c.patient > g.t) return ''; for (const w of g.wrecks) if (w.until > g.t && on(w.x, w.z, 0.7)) return 'thing';
    for (const o of this.list) if (o !== c && Math.abs(o.x - c.x) < 26 && Math.abs(o.z - c.z) < 26) { const ox = -Math.sin(o.yaw) * o.long * 1.4, oz = -Math.cos(o.yaw) * o.long * 1.4; if (on(o.x, o.z, 0.7) || on(o.x + ox, o.z + oz, 0.7) || on(o.x - ox, o.z - oz, 0.7)) { if (this.dead(o)) return 'thing'; found = 'car'; } }
    if (found) return found; let hit = false; g.people.near(c.x + hx * 4, c.z + hz * 4, reach + 3, n => { if (n.kind !== 'guard' && n.act !== 'dead' && on(n.x, n.z, 0.35)) hit = true; }); return hit ? 'body' : '';
  }
  /** trouble on this stretch of the avenue, from x0 to x1 */
  private trouble(c: Car, x0: number, x1: number) {
    const g = this.g, z = AVES[c.ave].z, a = Math.min(x0, x1), b = Math.max(x0, x1), inside = (x: number, q: number) => x > a && x < b && Math.abs(q - z) < AVE.half; let k = 0;
    for (const s of g.stirs) if (s.until > g.t && inside(s.x, s.z)) k += FUSS[s.kind]; for (const w of g.wrecks) if (w.until > g.t && inside(w.x, w.z)) k += 1; for (const o of this.list) if (o !== c && this.dead(o) && inside(o.x, o.z)) k += o.fire ? 3 : 1.5; return k;
  }

  // ---------- another way ----------
  /** turns into the next street and joins another avenue. False when there is no street close enough in front */
  divert(c: Car, far = 60, why = 'Trouble ahead.'): boolean {
    if (c.path || this.dead(c) || c.shape === 'bus') return false; const d = c.dir, s = STREETS.filter(q => (q.x - c.x) * d > R + 5 && (q.x - c.x) * d < far).sort((p, q) => (p.x - q.x) * d)[0]; if (!s) return false;
    const to = c.ave === 1 ? (this.g.rng.chance(0.5) ? 0 : 2) : 1, sz = to > c.ave ? 1 : -1, lx = s.x - sz * LANE, nd = c.want, z1 = AVES[to].z + nd * AVE.drive;
    c.path = [...bend([lx - d * R, c.z], [lx, c.z], [lx, c.z + sz * R]), ...bend([lx, z1 - sz * R], [lx, z1], [lx + nd * R, z1])]; c.ave = to; c.dir = nd; if (this.boss(c)) this.g.boss.rerouted(s.name, AVES[to].name, why); return true;
  }
  /** turns round on the spot, if the other lane is free, and looks for another street from there */
  turn(c: Car): boolean {
    if (c.path || this.dead(c) || c.shape === 'bus') return false; const d = c.dir, z1 = AVES[c.ave].z - d * AVE.drive; if (this.list.some(o => o !== c && Math.abs(o.z - z1) < 1.5 && Math.abs(o.x - c.x) < 11) || this.g.wrecks.some(w => w.until > this.g.t && Math.abs(w.z - z1) < 1.4 && Math.abs(w.x - c.x) < 6)) return false;
    c.back = 3.5; const x = c.x - d * 3.5, mid = AVES[c.ave].z; c.path = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [x + d * Math.sin(a) * 2.6, mid + d * AVE.drive * Math.cos(a)] as Pt; }); c.path.push([x - d * 4, z1]); c.dir = -d as 1 | -1; c.held = 0; return true;
  }

  // ---------- damage ----------
  hit(c: Car, dmg: number, by: Player | null) {
    const g = this.g; if (c.burnt || c.fire) return; const was = c.hp; c.hp = Math.max(0, c.hp - dmg); g.emit({ k: 'dent', x: c.x, z: c.z }, c.x, c.z); if (by) { by.ruckus++; if (c.kind) g.dirty = true; }
    if (c.hp <= 0) { c.fire = g.t + 4; c.v = 0; c.path = null; c.back = 0; g.stir(c.x, c.z, 20, 'mess', 5, by?.id ?? 0); g.people.alarm(8); if (this.boss(c)) g.boss.wrecked(); else this.bail(c, by); g.dirty = true; return; }
    if (this.boss(c)) return g.boss.struck(by); if (c.empty) return; if (was > c.full / 2 && c.hp <= c.full / 2) { c.top *= 0.6; if (!c.cop) this.bail(c, by); } else if (c.hp > c.full / 2) { c.top = Math.max(c.top, 10); g.emit({ k: 'horn', x: c.x, z: c.z }, c.x, c.z); }
    if (c.cop && by && by.mode === 'walk' && by.c.roof < 0 && c.ready < g.t) { by.wanted = 9; g.cars.respond(c.x, c.z, by); }
  }
  /** the driver gets out and leaves the car where it is */
  private bail(c: Car, by: Player | null) { if (c.empty) return; const g = this.g; c.empty = true; c.gone = g.t + 100; if (c.shape === 'bus') for (const k of [-3, -1.5, 1.5, 3]) { const q = g.people.make('civ', c.x + k, c.z + c.dir * 1.8); g.people.flee(q, c.x, c.z, 50); } c.v = 0; const n = g.people.make(c.cop ? 'cop' : 'civ', c.x + Math.cos(c.yaw) * 1.4, c.z - Math.sin(c.yaw) * 1.4); if (by && by.c.roof < 0 && (n.kind === 'cop' || n.temper === 'hot' || n.temper === 'brave')) { g.people.say(n, SAY.driver); g.people.fight(n, by.id, 12); } else { g.people.say(n, SAY.flee); g.people.flee(n, c.x, c.z, 60); } }
  private explode(c: Car) {
    const g = this.g; c.fire = 0; c.burnt = true; c.gone = g.t + 100; g.emit({ k: 'boom', x: c.x, z: c.z }, c.x, c.z, true); g.addCrime(c.x, 6); g.people.near(c.x, c.z, 6, (n, d) => g.people.knock(n, 130 - d * 14, 0)); for (const p of g.players.values()) { const d = Math.hypot(p.c.x - c.x, p.c.z - c.z); if (p.c.roof < 0 && d < 6.5) g.hands.hurt(p, 75 - d * 8); }
    for (const o of this.list) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 6) this.hit(o, 60, null); g.people.alarm(12); g.stir(c.x, c.z, 50, 'body', 12, 0);
  }
  /** something heavy came down here: a stand, a barrel */
  crush(x: number, z: number, dmg: number, by: Player) { for (const c of this.list) if (carGap(x, z, c) < 1.7) { this.hit(c, dmg, by); c.v = 0; c.halt = Math.max(c.halt, this.g.t + 2); } }
  near(x: number, z: number, r: number): Car | null { let b: Car | null = null, d = r; for (const c of this.list) { const q = carGap(x, z, c); if (q < d && !c.burnt) { d = q; b = c; } } return b; }

  /** the nearest patrol car pulls up and its two men get out */
  respond(x: number, z: number, p: Player | null) {
    const g = this.g; let c: Car | null = null, d = 55; for (const q of this.list) { const e = Math.hypot(q.x - x, q.z - z); if (q.cop && !this.dead(q) && q.ready < g.t && e < d && Math.abs(q.x) < HALF_X - 5) { d = e; c = q; } } if (!c) return false; const car = c as Car; car.ready = g.t + 60; car.halt = g.t + 7; g.emit({ k: 'whistle', x: car.x, z: car.z }, car.x, car.z);
    g.later(1, () => { for (const s of [1.4, -1.4]) { const n = g.people.make('cop', car.x + Math.cos(car.yaw) * s, car.z - Math.sin(car.yaw) * s); if (p && p.mode === 'walk' && p.wanted > 0) g.people.fight(n, p.id, 30); else g.people.look(n, x, z, 'search'); } }); return true;
  }

  // ---------- every tick ----------
  step() {
    const g = this.g, want = 13 - Math.floor((g.crime.reduce((a, b) => a + b, 0) / 400) * 7);
    if (g.t > this.at) { this.at = g.t + 2.5; const a = g.rng.int(3), d = g.rng.chance(0.5) ? 1 : -1; if (this.list.filter(c => !c.kind && !this.dead(c)).length < want && !this.list.some(c => Math.abs(c.z - AVES[a].z - d * AVE.drive) < 2 && Math.abs(c.x + d * HALF_X) < 25)) this.add(a, d, 0); }
    for (const c of [...this.list]) {
      if (c.fire && g.t > c.fire) this.explode(c); if (this.dead(c)) { if (c.gone && g.t > c.gone && !this.boss(c) && ![...g.players.values()].some(p => Math.hypot(p.c.x - c.x, p.c.z - c.z) < 40)) this.list.splice(this.list.indexOf(c), 1); continue; }
      if (c.shape === 'bus') this.stops(c); const boss = this.boss(c), f = (boss && g.boss.stopped) || c.halt > g.t ? 'halt' : c.back > 0 ? '' : this.ahead(c);
      if (f) { c.v = Math.max(0, c.v - 14 * TICK); if (c.v === 0 && f !== 'halt') c.held += TICK; } else { c.held = Math.max(0, c.held - TICK * 3); const p = c.path?.[0], top = c.pull && c.halt < g.t ? Math.min(c.top, 3) : p && Math.hypot(p[0] - c.x, p[1] - c.z) < 7 ? Math.min(c.top, 4.6) : c.top; c.v = c.v > top ? Math.max(top, c.v - 9 * TICK) : Math.min(top, c.v + 3.2 * TICK); }
      if (!c.kind && f && f !== 'halt' && c.held > 3 && g.rng.chance(TICK / 4)) g.emit({ k: 'horn', x: c.x, z: c.z }, c.x, c.z);
      if (!boss && f && f !== 'halt' && c.held > (f === 'car' ? 16 : 9)) { if (!this.turn(c) && c.held > 24) { c.patient = g.t + 3; c.held = 0; } }
      if (!c.path && !f && g.t > c.think) { // looks further down the road once a second
        c.think = g.t + 1; const s = STREETS.filter(q => (q.x - c.x) * c.dir > R + 5).sort((p, q) => (p.x - q.x) * c.dir)[0]; if (s && Math.abs(s.x - c.x) < 45 && this.trouble(c, s.x + c.dir * 4, s.x + c.dir * 56) >= (boss ? 1.6 : 1)) this.divert(c); else if (c.dir !== c.want && s && Math.abs(s.x - c.x) < 45) this.divert(c);
      }
      this.move(c); this.touch(c); if (!c.path && c.x * c.dir > HALF_X + 3 + c.long * 3) this.list.splice(this.list.indexOf(c), 1);
    }
  }
  private move(c: Car) {
    if (c.back > 0) { const d = Math.min(c.back, 2.2 * TICK), hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), x = c.x - hx * d, z = c.z - hz * d, blocked = this.list.some(o => o !== c && carGap(x - hx * 2.4 * c.long, z - hz * 2.4 * c.long, o) < 0.4); c.back = blocked ? 0 : c.back - d; c.v = 0; if (!blocked) { c.x = x; c.z = z; } return; }
    let d = c.v * TICK; if (!c.path) { c.x += d * c.dir; const lane = AVES[c.ave].z + c.dir * (c.pull ? AVE.curb : AVE.drive); c.z += clamp(lane - c.z, -d * 0.4, d * 0.4); c.yaw += clamp(angleTo(c.yaw, yawOf(c.dir, 0)), -TICK * 3, TICK * 3); return; }
    while (d > 0 && c.path.length) { const [x, z] = c.path[0], dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz); if (l > 0.05) { const w = yawOf(dx, dz); c.yaw += clamp(angleTo(c.yaw, w), -TICK * 3.2, TICK * 3.2); } if (l <= d) { c.x = x; c.z = z; d -= l; c.path.shift(); } else { c.x += (dx / l) * d; c.z += (dz / l) * d; d = 0; } } if (!c.path.length) c.path = null;
  }
  /** a bus pulls in at every stop: some get off, whoever waits nearby gets on. They walk round the shelter */
  private stops(c: Car) {
    const g = this.g, s = g.city.stops.find(q => q.ave === c.ave && q.dir === c.dir && q.id !== c.last && (q.x - c.x) * c.dir > -1 && (q.x - c.x) * c.dir < 17); if (c.pull && c.last >= 0 && c.halt < g.t && !s) c.pull = false; if (!s) return; c.pull = true; if ((s.x - c.x) * c.dir > 0.4) return;
    c.last = s.id; c.halt = g.t + g.rng.range(9, 15); const side = c.z + c.dir * (c.wide + 0.5), out = 2 + g.rng.int(3);
    for (let k = 0; k < out; k++) g.later(1 + k * 0.7, () => { if (!this.dead(c) && g.people.list.length < 760) { const n = g.people.make('civ', s.x + g.rng.pick([-2.6, 2.6]), side); g.people.errand(n); } });
    let room = 4; g.people.near(s.x, s.z, 9, n => { if (room > 0 && n.kind === 'civ' && n.act === 'walk' && n.goal === 'errand' && n.id !== g.contracts.target && Math.sign(n.z - c.z) === c.dir) { room--; n.goal = 'board'; n.shop = c.id; const x = s.x + (n.x < s.x ? -2.6 : 2.6); n.path = [[x, s.z + c.dir * 1.45], [x, side]]; } });
  }
  /** whether something tall is in the way of a look */
  hides(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { const d = [bx - ax, by - ay, bz - az]; return this.list.some(c => SHAPE[c.shape][2] > 1.9 && carRay(c, SHAPE[c.shape][2], [ax, ay, az], d) < 1); }
  /** whoever is in the way of a moving car is thrown aside */
  private touch(c: Car) {
    if (c.v < 3) return; const g = this.g, hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), front = (x: number, z: number) => { const dx = x - c.x, dz = z - c.z; return dx * hx + dz * hz > 0.8 && carGap(x, z, c) < 0.42; };
    for (const p of g.players.values()) if (p.mode === 'walk' && p.c.roof < 0 && g.t > p.bumped && front(p.c.x, p.c.z)) { p.bumped = g.t + 1.5; const s = Math.sign((p.c.z - c.z) * hx - (p.c.x - c.x) * hz) || 1; p.c.x += -hz * s * 1.6; p.c.z += hx * s * 1.6; g.city.push(p.c, 0.35); g.hands.hurt(p, c.v * 6); c.v *= 0.2; c.halt = g.t + 1.2; g.emit({ k: 'horn', x: c.x, z: c.z }, c.x, c.z); }
    if (c.v > 3.6) g.people.near(c.x + hx * 2, c.z + hz * 2, 2.6, n => { if (n.kind !== 'guard' && n.kind !== 'boss' && n.act !== 'down' && n.act !== 'dead' && front(n.x, n.z)) { g.people.knock(n, 45, 0); c.v *= 0.4; } });
  }
  /** walkers cannot go through cars */
  push(p: { x: number; z: number }, r: number) { let any = false; for (const c of this.list) if (pushCar(p, c, r)) any = true; return any; }
  view(): CarView[] { return this.list.map(c => ({ id: c.id, x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, yaw: Math.round(c.yaw * 100) / 100, kind: SHAPES.indexOf(c.shape), tint: c.tint, long: Math.round(c.long * 1000) / 1000, wide: c.wide, hurt: c.burnt ? 3 : c.fire ? 2 : c.hp <= c.full / 2 ? 1 : 0 })); }
}
function bend(a: Pt, m: Pt, b: Pt): Pt[] { return Array.from({ length: 7 }, (_, i) => { const t = i / 6, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]] as Pt; }); }
