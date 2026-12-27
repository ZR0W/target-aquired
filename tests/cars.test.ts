import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AVE, AVES, HALF_X, STREETS } from '../shared/city.ts';
import { TICK } from '../shared/defs.ts';
import { KEY } from '../shared/move.ts';
import { carGap } from '../shared/road.ts';
import type { Car } from '../sim/cars.ts';
import { Game } from '../sim/game.ts';

const run = (g: Game, secs: number, each?: () => void) => { for (let i = 0; i < secs / TICK; i++) { g.step(); each?.(); g.sent(); } };
/** an empty city: no people, and only the cars a test adds */
function bare(seed = 1) { const g = new Game(seed); for (const n of [...g.people.list]) g.people.remove(n); g.cars.list = []; g.people.wanted = () => ({ civ: 0, thug: 0, cop: 0 }); g.contracts.left = 1e9; (g.cars as unknown as { at: number }).at = 1e9; return g; }
const at = (g: Game, x: number, z: number, id = 1) => { const p = g.addPlayer(id, 'Ann', 'ground', 0); Object.assign(p.c, { x, z }); return p; };
/** a boss contract with the car in the middle of town */
function boss(seed = 1, x = -30) { const g = bare(seed); g.contracts.n = 3; g.contracts.left = 0; run(g, 0.1); const c = g.boss.car!; const d = c.dir; c.x = x * d; (g.boss as unknown as { stops: number[] }).stops = []; (g.boss as unknown as { laps: number }).laps = 0; g.boss.guards.forEach((n, i) => { n.x = c.x + (i < 2 ? 3 : -3); n.z = c.z + (i % 2 ? 2 : -2); }); return { g, c, d }; }
const next = (c: Car, from = 12) => STREETS.filter(s => (s.x - c.x) * c.dir > from).sort((a, b) => (a.x - b.x) * c.dir)[0];

test('a car stops for somebody in the road, waits, and then turns round', () => {
  const g = bare(), c = g.cars.add(1, 1, 0, -40, 'sedan'), p = at(g, -15, AVE.drive); c.cop = false; run(g, 5); assert.equal(c.v, 0); const gap = carGap(p.c.x, p.c.z, c); assert.ok(gap > 0.3 && gap < 5, `${gap} m`); assert.equal(p.hp, 100); let west = false; run(g, 14, () => { west ||= Math.sin(c.yaw) > 0.95 && c.v > 2 && Math.abs(c.z + AVE.drive) < 0.5; }); assert.ok(west, 'went back in the other lane'); assert.ok(c.x < -25);
});
test('cars are solid, and stepping out in front of one hurts', () => {
  const g = bare(), c = g.cars.add(1, 1, 0, 20, 'sedan'), p = at(g, 20, 6); c.halt = 1e9; c.v = 0; let k = 0; run(g, 3, () => { p.cmds.push({ s: ++k, k: KEY.up, yaw: 0, pitch: 0 }); }); assert.ok(p.c.z > c.z + 1.2, `stopped at ${p.c.z}`);
  const d = g.cars.add(0, 1, 0, 20, 'sedan'), q = at(g, 100, 0, 2); d.v = 8; run(g, 0.3); q.c.x = d.x + 2.4; q.c.z = d.z + 0.2; run(g, 0.3); assert.ok(q.hp < 80, `hp ${q.hp}`);
});
test('enough trouble ahead sends traffic down a side street to another avenue', () => {
  const g = bare(), c = g.cars.add(1, 1, 0, -120, 'sedan'), s = next(c); g.stir(s.x + 30, 2, 20, 'body', 60, 0); const seen: number[] = []; run(g, 25, () => { if (Math.abs(Math.cos(c.yaw)) > 0.95) seen.push(c.x); }); assert.ok(seen.length > 20 && Math.abs(seen[10] - s.x) < 4, 'took that street'); assert.notEqual(c.ave, 1); assert.ok(Math.abs(c.z - AVES[c.ave].z - c.dir * AVE.drive) < 0.3, 'in its lane again');
});
test('a car can be beaten to pieces: the driver leaves, it burns, and it blows up', () => {
  const g = bare(), c = g.cars.add(1, 1, 0, 20, 'sedan'); c.cop = false; c.hp = c.full = 100; c.halt = 1e9; c.v = 0; const p = at(g, 20, c.z + 1.6); let n = 0; while (c.hp > 50) { p.coolAct = 0; g.hands.act(p, 'car', -1); n++; } assert.equal(n, 6); assert.ok(c.empty); assert.equal(g.people.list.filter(q => q.kind === 'civ').length, 1, 'the driver'); while (c.hp > 0) { p.coolAct = 0; g.hands.act(p, 'car', -1); } assert.ok(c.fire > 0); p.c.x = 26; p.mode = 'walk'; p.hp = 100; run(g, 4.2); assert.ok(c.burnt); assert.ok(p.hp < 100, 'too close');
});
test('the boss’s driver turns off when the road ahead is a mess, and keeps his direction', () => {
  const { g, c, d } = boss(); const ave = c.ave, s = next(c); g.stir(s.x + 25 * d, AVES[ave].z, 20, 'mess', 90, 0); g.wrecks.push({ x: s.x + 25 * d, z: c.z, until: g.t + 90 }); run(g, 50); assert.notEqual(c.ave, ave); assert.match(g.contracts.view()!.tip, /turning up/); if (!c.path) assert.equal(c.dir, d);
});
test('blocked at close range the boss gets out, and then has the car turned round', () => {
  const { g, c, d } = boss(); g.wrecks.push({ x: c.x + 9 * d, z: c.z, until: g.t + 500 }); let out = false; run(g, 9, () => { out ||= !!g.boss.npc; }); assert.ok(out); const x = c.x; run(g, 45); assert.ok(Math.abs(c.x - x) > 8 || c.path, `still at ${c.x - x}`);
});
test('without a car the boss goes on by foot with his guards, and can get away', () => {
  const { g, c } = boss(2); g.cars.hit(c, 1000, null); assert.ok(g.boss.foot); const b = g.boss.npc!; assert.equal(g.contracts.target, b.id); assert.equal(g.contracts.view()!.car, -1); let x = b.x, z = b.z, far = 0; run(g, 25, () => { far += Math.hypot(b.x - x, b.z - z); x = b.x; z = b.z; }); assert.ok(far > 30, `walked ${far} m`); assert.ok(g.boss.guards.filter(n => Math.hypot(n.x - b.x, n.z - b.z) < 6).length >= 2, 'guards keep up'); assert.equal(g.contracts.fails, 0); run(g, 240, () => { if (g.contracts.phase !== 'hunt') g.contracts.left = 99; }); assert.equal(g.contracts.fails, 1, 'he got away');
});
test('five bullets finish the boss’s car, wherever he is', () => { const { g, c } = boss(); const n = Math.ceil(c.full / 45); assert.ok(n >= 5 && n <= 6); for (let i = 0; i < n; i++) g.cars.hit(c, 45, null); assert.ok(g.boss.foot); });
test('guards warn, then chase off whoever stays too close, and go back', () => {
  const { g, c } = boss(); c.halt = 1e9; run(g, 1); const p = at(g, c.x, c.z + 5.2); run(g, 1); assert.equal(g.boss.guards.filter(n => n.act === 'fight').length, 0, 'a word first'); assert.ok(g.notes.some(n => /back off/.test(n.text))); run(g, 1.5); const out = g.boss.guards.filter(n => n.act === 'fight').length; assert.ok(out > 0 && out < 4, `${out} came`); run(g, 1.5); assert.ok(p.hp < 100);
  p.c.x += 60; run(g, 8); assert.ok(g.boss.guards.every(n => n.act === 'guard' && Math.hypot(n.x - c.x, n.z - c.z) < 7), 'back at the car');
});
test('the boss can be talked to, scared, and his guards bought', () => {
  const { g, c } = boss(2); g.cars.hit(c, 1000, null); run(g, 5); const b = g.boss.npc!, p = at(g, b.x + 1.5, b.z); p.cash = 500; for (const n of [...g.boss.guards]) { p.coolAct = 0; p.c.x = n.x + 1; p.c.z = n.z; p.mode = 'walk'; p.hp = 100; g.hands.act(p, 'bribe', n.id); } assert.equal(p.cash, 500 - 60 * g.boss.guards.length);
  p.c.x = b.x + 1.4; p.c.z = b.z; p.coolAct = 0; g.hands.act(p, 'talk', b.id); const x = b.x, z = b.z; run(g, 5); assert.ok(Math.hypot(b.x - x, b.z - z) < 0.6, 'stands and talks'); assert.equal(p.hp, 100, 'nobody hits you'); p.coolAct = 0; p.c.x = b.x + 1.4; p.c.z = b.z; g.hands.act(p, 'intimidate', b.id); run(g, 3); assert.ok(Math.hypot(b.x - p.c.x, b.z - p.c.z) > 5, 'he runs');
});
test('five minutes of traffic with trouble about: nothing jams for good, nothing leaves the road', () => {
  const g = new Game(4), stood = new Map<number, number>(); let worst = 0, turned = 0; const was = new Map<number, number>();
  run(g, 300, () => { if (g.tick % 600 === 0) g.stir(g.rng.range(-140, 140), g.rng.pick([-66, 0, 66]), 25, 'mess', 40, 0); if (g.tick % 900 === 0) g.wrecks.push({ x: g.rng.range(-140, 140), z: g.rng.pick([-66, 0, 66]) + 2.1, until: g.t + 50 }); for (const c of g.cars.list) { assert.ok(Number.isFinite(c.x + c.z + c.yaw)); const onAve = AVES.some(a => Math.abs(c.z - a.z) < AVE.road), onSt = STREETS.some(s => Math.abs(c.x - s.x) < 4); assert.ok(onAve || onSt, `car at ${c.x}, ${c.z}`); assert.ok(Math.abs(c.x) < HALF_X + 13); if (was.has(c.id) && was.get(c.id) !== c.ave) turned++; was.set(c.id, c.ave); const s = c.v < 0.2 && !g.cars.dead(c) ? (stood.get(c.id) ?? 0) + TICK : 0; stood.set(c.id, s); worst = Math.max(worst, s); } });
  console.log(`# ${turned} turned off, longest wait ${worst.toFixed(0)} s, ${g.cars.list.length} cars`); assert.ok(turned > 3); assert.ok(worst < 60, `${worst} s`);
});
test('the boss drives the length of the city and comes back once', () => { const { g, c, d } = boss(3, 40); (g.boss as unknown as { laps: number }).laps = 1; run(g, 45); assert.equal(c.want, -d); run(g, 20); assert.equal(c.dir, -d); assert.notEqual(g.boss.car, null); });
test('buses pull in to the curb, people get off and on, and a bus hides what is behind it', () => {
  const g = bare(), s = g.city.stops.find(q => q.ave === 1 && q.dir === 1)!, c = g.cars.add(1, 1, 0, s.x - 45, 'bus'), n = g.people.make('civ', s.x + 3, s.z + 1.5, 'brave'); g.people.walkTo(n, s.x - 60, s.z + 1.5, 'errand'); let still = 0, curb = 0, off = false; run(g, 45, () => { if (Math.abs(c.x - s.x) < 1 && c.v === 0) { still += TICK; curb = c.z; if (still > 0.5 && still < 0.6) { n.x = s.x + 3; n.z = s.z + 1.5; } } off ||= g.people.list.length > 1; });
  assert.ok(still > 8 && still < 17, `${still} s`); assert.ok(curb > AVE.drive + 1.5); assert.ok(off, 'somebody got off'); assert.ok(c.x > s.x + 20, 'drives on');
  c.halt = 1e9; c.v = 0; c.x = 30; c.z = AVE.drive; assert.ok(g.cars.hides(30, 1.6, -7, 30, 1.4, 7)); assert.ok(!g.cars.hides(30, 1.6, -7, 45, 1.4, -7)); const e = g.addPlayer(9, 'Sid', 'sniper', 1), v = g.people.make('civ', 30, 7); g.people.stand(v, 60, 'idle'); run(g, 0.7); Object.assign(e.c, { x: 30, z: -9.9, y: 6, roof: 0 }); e.mode = 'walk'; const hp = c.hp; g.hands.fire(e, Math.PI, Math.atan2(1.2 - 7.62, 16.9), g.t); assert.notEqual(v.act, 'dead'); assert.ok(c.hp < hp, 'the bus took it');
});
