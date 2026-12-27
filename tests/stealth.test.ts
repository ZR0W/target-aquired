import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK, sight, yawOf } from '../shared/defs.ts';
import { Game } from '../sim/game.ts';
import type { Npc } from '../sim/people.ts';

const run = (g: Game, secs: number, each?: () => void) => { for (let i = 0; i < secs / TICK; i++) { g.step(); each?.(); g.sent(); } };
/** one player under a lamp and one policeman, on an empty avenue */
function scene(d = 8, seed = 1) {
  const g = new Game(seed); for (const n of [...g.people.list]) g.people.remove(n); g.cars.list = []; g.cars.step = () => {}; g.people.wanted = () => ({ civ: 0, thug: 0, cop: 0 }); g.contracts.left = 1e9; const p = g.addPlayer(1, 'Ann', 'ground', 0); Object.assign(p.c, { x: 0, z: 0 }); g.city.light = () => 1; const n = g.people.make('cop', d, 0, 'brave'); n.beat = null; g.people.stand(n, 1e6, 'idle'); n.scan = 1e9; g.step(); return { g, p, n };
}
const face = (n: Npc, x: number, z: number) => { n.face = n.yaw = yawOf(x - n.x, z - n.z); };

test('police see what is in front of them, not behind', () => {
  const { g, p, n } = scene(); face(n, 0, 0); assert.ok(g.police.sees(n, p)); face(n, 16, 0); assert.ok(!g.police.sees(n, p)); run(g, 0.3); assert.equal(p.watched, false); g.hands.act(p, 'scene', -1); assert.equal(p.warned, 0, 'nobody saw who it was'); face(n, 0, 0); run(g, 0.3); assert.equal(p.watched, true);
});
test('the dark and crouching both help', () => {
  const { g, p, n } = scene(14); face(n, 0, 0); assert.ok(g.police.sees(n, p)); g.city.light = () => 0; assert.ok(!g.police.sees(n, p)); n.x = 7; assert.ok(g.police.sees(n, p)); p.c.crouch = true; assert.ok(!g.police.sees(n, p)); assert.ok(sight(0, true) < sight(1, false) / 4);
  const { city } = new Game(1), at = (k: string) => city.items.filter(i => i.kind === k).map(i => city.light(i.x, i.z)); assert.ok(Math.min(...at('lamp')) > 0.9); const alleys = city.edges.filter(e => e.lane === 1).map(e => city.light((city.nodes[e.a][0] + city.nodes[e.b][0]) / 2, (city.nodes[e.a][1] + city.nodes[e.b][1]) / 2)); assert.ok(alleys.filter(l => l < 0.3).length > alleys.length * 0.6, 'alleys are dark');
});
test('a bottle turns heads: the policeman goes to see, and looks away from you', () => {
  const { g, p, n } = scene(9); face(n, 0, 0); p.c.yaw = yawOf(1, 0); p.c.pitch = 0.3; n.x = 9; n.z = 2.5; g.people.index(); g.hands.act(p, 'throw', -1); run(g, 1.4); assert.ok(!g.police.sees(n, p), 'turned round'); run(g, 4); assert.ok(n.x > 13, `went to ${n.x}`); assert.equal(p.wanted, 0);
});
test('a whistle brings the two nearest to where you stood', () => {
  const { g, p, n } = scene(12), more = [14, 16, 18].map(d => { const q = g.people.make('cop', d, 0, 'brave'); q.beat = null; g.people.stand(q, 1e6, 'idle'); q.scan = 1e9; return q; }); g.people.index(); g.hands.act(p, 'whistle', -1); p.c.z = 7; run(g, 9); const came = [n, ...more].filter(q => Math.hypot(q.x, q.z) < 4); assert.equal(came.length, 2);
  p.coolAct = 0; const t = p.coolNoise; p.coolNoise = g.t + 1; g.hands.act(p, 'whistle', -1); assert.equal(p.coolNoise, g.t + 1, 'not all the time'); assert.ok(t > 0);
});
test('running is heard, walking is not', () => {
  for (const loud of [false, true]) { const { g, p, n } = scene(6); face(n, 20, 0); let k = 0; run(g, 0.8, () => { p.c.x = 0; p.cmds.push({ s: ++k, k: 1 + (loud ? 16 : 0), yaw: Math.PI / 2, pitch: 0 }); }); assert.equal(g.police.sees(n, p), loud); }
});
test('from behind a policeman goes down in one; from the front he does not', () => {
  const a = scene(1.6); face(a.n, 20, 0); a.g.hands.act(a.p, 'punch', a.n.id); assert.equal(a.n.act, 'down'); assert.equal(a.p.wanted, 0); run(a.g, 20); assert.equal(a.n.act, 'down');
  const b = scene(1.6); face(b.n, 0, 0); b.g.hands.act(b.p, 'punch', b.n.id); assert.notEqual(b.n.act, 'down'); assert.ok(b.p.wanted > 0);
});
test('a noise fools one bodyguard for a while', () => { const { g, n } = scene(); g.people.remove(n); g.contracts.n = 3; g.contracts.left = 0; run(g, 12); const c = g.boss.car!; g.boss.hear(c.x + 8, c.z, 20); run(g, 0.2); assert.equal(g.boss.guards.filter(q => q.pose === 'smoke').length, 1); });
