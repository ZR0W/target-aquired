import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AVES, AVE } from '../shared/city.ts';
import { STANDS, TICK, yawOf, type Temper } from '../shared/defs.ts';
import { describe } from '../shared/looks.ts';
import { Game } from '../sim/game.ts';
import type { Npc } from '../sim/people.ts';
import type { Player } from '../sim/players.ts';

const run = (g: Game, secs: number, each?: () => void) => { for (let i = 0; i < secs / TICK; i++) { g.step(); each?.(); g.sent(); } };
/** an empty street: only what a test puts there */
function bare(seed = 1) { const g = new Game(seed); for (const n of [...g.people.list]) g.people.remove(n); g.cars.list = []; g.people.wanted = () => ({ civ: 0, thug: 0, cop: 0 }); g.contracts.left = 1e9; g.cars.step = () => {}; g.city.light = () => 1; return g; }
function duo(g: Game, x = -10, z = -7.8) { const p = g.addPlayer(1, 'Ann', 'ground', 0); Object.assign(p.c, { x, z }); return p; }
const beside = (g: Game, p: Player, t: Temper, kind: 'civ' | 'cop' = 'civ', d = 1.5) => { const n = g.people.make(kind, p.c.x + d, p.c.z, t); g.people.stand(n, 60, 'idle', [p.c.x, p.c.z]); n.yaw = n.face; n.scan = 1e9; g.people.index(); return n; };
const dist = (a: Npc, p: Player) => Math.hypot(a.x - p.c.x, a.z - p.c.z);
function shoot(g: Game, s: Player, x: number, y: number, z: number) { const o = [s.c.x, s.c.y + 1.62, s.c.z], dx = x - o[0], dy = y - o[1], dz = z - o[2]; g.hands.fire(s, yawOf(dx, dz), Math.atan2(dy, Math.hypot(dx, dz)), g.t); }
/** a sniper with a clear line to a place on the street */
function perch(g: Game) { const s = g.addPlayer(9, 'Sid', 'sniper', 1); for (const r of g.city.roofs) for (const [x, z] of g.city.nodes) for (const [px, pz] of [[r.x0 + 0.7, r.z0 + 0.7], [r.x1 - 0.7, r.z0 + 0.7], [r.x0 + 0.7, r.z1 - 0.7], [r.x1 - 0.7, r.z1 - 0.7]]) if (Math.hypot(x - px, z - pz) < 60 && g.city.sees(px, r.y + 1.62, pz, x, 1.2, z)) { Object.assign(s.c, { x: px, z: pz, y: r.y, roof: r.id }); return { s, x, z }; } throw new Error('no view'); }

test('people come and go only through doors and on buses', () => {
  const g = new Game(3); let seen = new Map(g.people.list.map(n => [n.id, n])), born = 0, gone = 0; const bus = (n: Npc) => g.cars.list.some(c => c.shape === 'bus' && Math.hypot(c.x - n.x, c.z - n.z) < 5);
  run(g, 90, () => { const now = new Map(g.people.list.map(n => [n.id, n])); for (const [id, n] of now) if (!seen.has(id) && n.kind !== 'boss' && n.kind !== 'guard') { born++; assert.ok(bus(n) || g.city.doors.some(d => Math.hypot(d.x - n.x, d.z - n.z) < 1.1), `${n.kind} appeared at ${n.x}, ${n.z}`); } for (const [id, n] of seen) if (!now.has(id) && n.act !== 'dead') { gone++; assert.ok(bus(n) || g.city.doors.some(d => Math.hypot(d.x - n.x, d.z - n.z) < 1.6), `${n.kind} ${n.act} ${n.goal} vanished at ${n.x}, ${n.z}`); } seen = now; });
  assert.ok(born > 5 && gone > 5, `${born} came, ${gone} went`);
});
test('the street is alive: people stand, talk, sit, read and move on', () => { const g = new Game(3), poses = new Set<string>(); let talk = 0; run(g, 60, () => { for (const n of g.people.list) { poses.add(n.pose); if (n.pose === 'talk' && n.mate) talk++; } }); for (const p of ['idle', 'walk', 'talk', 'sit', 'read', 'smoke']) assert.ok(poses.has(p), p); assert.ok(talk > 100); });

test('every temperament answers in its own way', () => {
  const after = (t: Temper, k: 'intimidate' | 'bribe' | 'talk', secs = 3) => { const g = bare(), p = duo(g), n = beside(g, p, t); g.step(); g.hands.act(p, k, n.id); const act = n.act; run(g, secs); return { g, p, n, act }; };
  const a = after('timid', 'intimidate'); assert.ok(dist(a.n, a.p) > 8, `timid ran ${dist(a.n, a.p)} m`);
  const b = after('hot', 'intimidate'); assert.ok(b.p.hp < 100, 'the hot-headed hit back');
  const c = after('greedy', 'bribe', 0.1); assert.equal(c.n.act, 'follow'); assert.equal(c.p.cash, 80); c.p.c.x -= 14; run(c.g, 7); assert.ok(dist(c.n, c.p) < 3, 'the bribed follow');
  const d = after('timid', 'bribe', 0.1); assert.equal(d.p.cash, 100); assert.notEqual(d.n.act, 'follow');
  const e = after('curious', 'talk', 6); assert.equal(e.n.act, 'stand'); assert.ok(dist(e.n, e.p) < 2);
});
test('a scene draws the curious and not the timid', () => { const g = bare(), p = duo(g), near = ['curious', 'curious', 'curious', 'curious', 'timid', 'timid'].map((t, i) => { const n = g.people.make('civ', p.c.x + 14 + i, p.c.z, t as Temper); g.people.stand(n, 60, 'idle'); return n; }); g.step(); g.hands.act(p, 'scene', -1); run(g, 9); assert.ok(near.slice(0, 4).filter(n => dist(n, p) < 7).length >= 2); assert.ok(near.slice(4).every(n => dist(n, p) > 7)); });
test('a flipped stand lands in the road, angers the vendor and turns people around', () => {
  const g = bare(), i = g.city.items.find(q => STANDS.includes(q.kind) && AVES.some(a => Math.abs(Math.abs(q.z - a.z) - AVE.road) < 1.5) && Math.abs(q.x) < 300)!, s = g.city.spot(i.x, i.z, true), p = duo(g, s.x, s.z), v = g.people.make('vendor', i.x + 1.3, i.z); v.stand = i.id; v.act = 'vendor';
  const n = g.people.make('civ', s.x - 16, s.z, 'brave'); g.people.walkTo(n, s.x + 40, s.z, 'errand'); g.people.index(); const before = JSON.stringify(n.path); g.step(); g.hands.act(p, 'use', i.id); assert.ok(g.city.flipped.has(i.id)); const [, z] = g.thrown.get(i.id)!, lane = Math.min(...AVES.flatMap(a => [Math.abs(z - a.z - AVE.drive), Math.abs(z - a.z + AVE.drive)])); assert.ok(lane < 1.6, `${lane} m from the lane`); assert.equal(v.act, 'fight'); assert.notEqual(JSON.stringify(n.path), before); assert.equal(g.state().flipped.length, 1, 'a page that loads later is told');
});
test('police give chase, and lose you out of sight', () => {
  const g = bare(), p = duo(g), cop = beside(g, p, 'brave', 'cop', 8), n = beside(g, p, 'brave'); g.step(); g.hands.act(p, 'shove', n.id); g.step(); assert.equal(cop.act, 'fight'); assert.ok(p.wanted > 0); g.people.remove(n);
  run(g, 5); assert.ok(p.hp < 100, 'a beating'); Object.assign(p.c, { x: 110, z: AVES[2].z + 8 }); run(g, 16); assert.equal(p.wanted, 0); assert.notEqual(cop.act, 'fight');
});
test('a beating ends in getting up again elsewhere, and nobody still hunting you', () => { const g = bare(), p = duo(g), cop = beside(g, p, 'brave', 'cop', 3); p.hp = 5; p.wanted = 9; g.people.fight(cop, p.id, 30); run(g, 3); assert.equal(p.mode, 'down'); run(g, 14); assert.equal(p.mode, 'walk'); assert.equal(p.hp, 100); assert.equal(p.beaten, 1); assert.equal(p.wanted, 0); });

test('contract: found, shot, voted, next', () => {
  const g = bare(), { s, x, z } = perch(g); g.contracts.left = 0; run(g, 0.1); assert.equal(g.contracts.phase, 'hunt'); const id = g.contracts.target, n = g.people.byId.get(id)!; assert.ok(n); assert.equal(g.people.list.filter(q => describe(q.look) === describe(n.look)).length, 1, 'only one person fits');
  assert.ok(!JSON.stringify([g.state(), g.view(s).head, g.looks(g.view(s).ents, new Map())]).includes('target'), 'the page is not told who it is');
  Object.assign(n, { x, z }); g.people.stand(n, 60, 'idle'); g.step(); shoot(g, s, n.x, 1.2, n.z); assert.equal(n.act, 'dead'); assert.equal(g.contracts.kills, 1); assert.equal(g.contracts.phase, 'vote'); assert.equal(g.contracts.choices.length, 3); g.contracts.cast(9, 1); const u = g.contracts.choices[1]; run(g, 3.2); assert.ok(g.has(u)); assert.equal(g.contracts.fails, 0); assert.ok(s.raid > 0);
});
test('civilians and lost time are failures, and the third ends the run', () => {
  const g = bare(), { s, x, z } = perch(g); for (let k = 1; k <= 2; k++) { const n = g.people.make('civ', x, z, 'brave'); g.people.stand(n, 60, 'idle'); run(g, 0.8); s.ready = 0; shoot(g, s, n.x, 1.2, n.z); assert.equal(n.act, 'dead'); assert.equal(g.contracts.fails, k); }
  g.contracts.left = 0; run(g, 0.1); assert.equal(g.contracts.phase, 'hunt'); g.contracts.left = 0; run(g, 0.1); assert.equal(g.contracts.fails, 3); assert.ok(g.over);
});
test('a target who is bothered too much hides, and comes out again', () => { const g = bare(); g.contracts.left = 0; run(g, 2); const n = g.people.byId.get(g.contracts.target)!; g.contracts.bother(n, 120); assert.equal(n.goal, 'home'); run(g, 60, () => { if (!g.contracts.target) return; }); assert.ok(g.contracts.target && g.contracts.target !== n.id, 'back on the street'); });
test('walls stop shots, and police come for a sniper who stays', () => { const g = bare(), { s } = perch(g); const n = g.people.make('civ', -s.c.x, -7.8, 'brave'); g.people.stand(n, 99, 'idle'); let hid = false; for (const [x, z] of g.city.nodes) if (!g.city.sees(s.c.x, s.c.y + 1.62, s.c.z, x, 1.2, z)) { n.x = x; n.z = z; hid = true; break; } assert.ok(hid); run(g, 0.7); shoot(g, s, n.x, 1.2, n.z); assert.notEqual(n.act, 'dead'); const roof = s.c.roof; s.raid = g.t + 2; run(g, 3); assert.equal(s.mode, 'down'); run(g, 14); assert.equal(s.mode, 'walk'); assert.notEqual(s.c.roof, roof); });
test('stairs lead down and up again', () => { const g = bare(), s = g.addPlayer(9, 'Sid', 'sniper', 1), r = g.city.roofs[3]; s.c.roof = r.id; s.c.y = r.y; Object.assign(s.c, { x: r.stair.x, z: r.stair.z }); g.hands.climb(s); run(g, 3.2); assert.equal(s.c.roof, -1); assert.equal(s.c.y, 0); g.hands.climb(s); run(g, 3.2); assert.equal(s.c.roof, r.id); });
test('the boss gets out when his road is blocked, with his guards around him', () => {
  const g = bare(); const step = Object.getPrototypeOf(g.cars).step as () => void; g.cars.step = step; g.contracts.n = 3; g.contracts.left = 0; run(g, 14); const c = g.boss.car!; assert.ok(c && g.contracts.boss); assert.equal(g.contracts.target, 0); g.wrecks.push({ x: c.x + c.dir * 9, z: c.z, until: g.t + 60 }); run(g, 9); assert.ok(g.boss.npc, 'he is out'); assert.equal(g.contracts.target, g.boss.npc!.id); assert.ok(g.boss.guards.filter(n => Math.hypot(n.x - g.boss.npc!.x, n.z - g.boss.npc!.z) < 3).length >= 3);
  const p = duo(g, c.x, c.z + 5); let away = 0; for (let k = 0; k < 3; k++) { p.coolScene = p.coolAct = 0; g.hands.act(p, 'scene', -1); away = Math.max(away, g.boss.guards.filter(n => n.act === 'fight').length); } assert.ok(away > 0, 'guards can be drawn off');
  run(g, 25); assert.ok(!g.boss.npc, 'back in the car'); assert.ok(c.v > 0);
});
test('if the only sniper is gone, anybody may take the rifle', () => { const g = bare(), s = g.addPlayer(9, 'Sid', 'sniper', 1), p = duo(g); g.contracts.left = 0; run(g, 0.1); g.takeRifle(p); assert.equal(p.role, 'ground'); s.connected = false; assert.ok(g.noSniper); g.takeRifle(p); assert.equal(p.role, 'sniper'); assert.ok(p.c.roof >= 0); });


test('every corner post has a policeman to begin with, and they come back after a disturbance', () => {
  const g = new Game(5), posted = g.people.list.filter(n => n.beat); assert.ok(posted.length >= 10, `${posted.length} posted`); const n = posted[0], [x, z] = n.beat!; g.people.look(n, x + 25, z, 'search'); run(g, 5); assert.ok(Math.hypot(n.x - x, n.z - z) > 4, 'left the corner'); let back = 99; run(g, 60, () => { if (g.t > 12) back = Math.min(back, Math.hypot(n.x - x, n.z - z)); }); assert.ok(back < 3, `came no closer than ${back} m`);
});
test('police warn once about something small, then give chase; four at most', () => {
  const g = bare(), p = duo(g), cops = [6, 8, 10, 12, 14, 16].map(d => beside(g, p, 'brave', 'cop', d)); run(g, 0.3); assert.ok(p.watched, 'the player is told they are seen');
  g.hands.act(p, 'scene', -1); assert.equal(p.wanted, 0); assert.ok(p.warned > 0); p.coolScene = p.coolAct = 0; g.hands.act(p, 'scene', -1); assert.ok(p.wanted > 0); run(g, 0.5); assert.equal(cops.filter(c => c.act === 'fight').length, 4);
});
test('trouble startles the people around, and fear spreads', () => {
  const g = bare(), p = duo(g), around = Array.from({ length: 24 }, (_, i) => { const n = g.people.make('civ', p.c.x + 3 + (i % 8) * 1.6, p.c.z - 1 + (i % 3)); g.people.stand(n, 90, 'talk'); return n; }), v = beside(g, p, 'timid', 'civ', 1.4); g.step(); g.hands.act(p, 'punch', v.id); const did = new Set<number>(); run(g, 4, () => { for (const n of around) if (n.pose !== 'talk') did.add(n.id); }); assert.ok(did.size >= 16, `${did.size} of 24 reacted`); assert.ok(around.some(n => n.act === 'flee' || dist(n, p) > 14), 'somebody ran');
});
test('a scaffold pulled down in an alley floors whoever is chasing', () => {
  const g = bare(2), i = g.city.items.find(q => q.kind === 'scaffold')!, s = g.city.spot(i.x, i.z), p = duo(g, s.x, s.z); g.step(); const cop = g.people.make('cop', s.x, s.z); p.wanted = 9; g.hands.act(p, 'use', i.id); assert.ok(g.city.flipped.has(i.id)); g.people.fight(cop, p.id, 30); let down = 0; run(g, 3, () => { if (cop.pose === 'down') down++; }); assert.ok(down > 60, `down for ${down} ticks`); assert.equal(p.hp, 100);
});
test('ducking behind a dumpster hides, and so does climbing in, unless they are looking', () => {
  const g = bare(2), i = g.city.items.find(q => q.kind === 'dumpster')!, s = g.city.spot(i.x, i.z), ux = (i.x - s.x) / Math.hypot(i.x - s.x, i.z - s.z), uz = (i.z - s.z) / Math.hypot(i.x - s.x, i.z - s.z), ax = -uz, az = ux; // along the alley
  const me: [number, number] = [i.x + ax * 1.6, i.z + az * 1.6], from: [number, number] = [i.x - ax * 3, i.z - az * 3]; assert.ok(g.city.cover(...me, ...from, true)); assert.ok(!g.city.cover(...me, ...from, false), 'only while crouching'); assert.ok(!g.city.cover(...me, me[0] + ax * 5, me[1] + az * 5, true), 'only from the far side');
  const p = duo(g, s.x, s.z); g.step(); const cop = g.people.make('cop', s.x + ax * 3, s.z + az * 3); g.people.fight(cop, p.id, 30); p.wanted = 9; g.people.index(); g.hands.act(p, 'use', i.id); assert.equal(p.mode, 'walk', 'not under their eyes'); g.people.remove(cop); p.coolAct = 0; g.hands.act(p, 'use', i.id); assert.equal(p.mode, 'hide'); run(g, 4); assert.equal(p.wanted, 0); g.hands.act(p, 'use', -1); run(g, 0.1); assert.equal(p.mode, 'walk');
});
test('hitting the wrong person costs the sniper time, calm and the roof, and the next roof too', () => {
  const g = bare(), { s, x, z } = perch(g); g.contracts.left = 0; run(g, 0.1); const n = g.people.make('civ', x, z, 'brave'); g.people.stand(n, 60, 'idle'); run(g, 0.8); const left = g.contracts.left; shoot(g, s, n.x, 1.2, n.z); assert.equal(n.act, 'dead'); assert.equal(g.contracts.fails, 1); assert.ok(left - g.contracts.left >= 39); assert.ok(s.raid - g.t < 15); assert.ok(s.ready - g.t > 6); assert.ok(g.view(s).head.me.sway > 2);
  const w = g.city.roofs.find(q => q.id !== s.c.roof)!, d = g.city.doors[w.door]; Object.assign(s.c, { x: d.x + d.nx, z: d.z + d.nz, y: 0, roof: -1 }); g.hands.climb(s); assert.equal(s.raid, 0); run(g, 3); assert.equal(s.c.roof, w.id); assert.ok(s.raid > 0, 'they follow');
});
