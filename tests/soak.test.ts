import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HALF_X } from '../shared/city.ts';
import { TICK } from '../shared/defs.ts';
import { Game } from '../sim/game.ts';

const run = (g: Game, secs: number, each?: () => void) => { for (let i = 0; i < secs / TICK; i++) { g.step(); each?.(); g.sent(); } };
test('ten minutes of trouble: nobody gets stuck, in a wall or lost, and it stays fast', () => {
  const g = new Game(7), p = g.addPlayer(1, 'Ann', 'ground', 0), s = g.addPlayer(2, 'Sid', 'sniper', 1), r = g.rng; const moved = new Map<number, [number, number, number]>(); let longest = 0, worst = 0, most = 0; g.contracts.fail = () => {}; const t0 = performance.now(); let seq = 0, yaw = 0;
  run(g, 600, () => { const a = performance.now(); if (g.tick % 40 === 0) yaw = r.range(0, 6); p.cmds.push({ s: ++seq, k: 1 + (g.tick % 200 < 60 ? 16 : 0), yaw, pitch: 0 }); if (g.tick % 60 === 0) { let id = -1; g.people.near(p.c.x, p.c.z, 2.8, n => { id = n.id; }); const it = g.city.items.find(i => Math.hypot(i.x - p.c.x, i.z - p.c.z) < 2.8); g.hands.act(p, it && r.chance(0.5) ? 'use' : r.pick(['talk', 'shove', 'intimidate', 'bribe', 'punch', 'scene']), it && r.chance(0.5) ? it.id : id); } if (g.tick % 700 === 0) g.hands.fire(s, r.range(0, 6), -0.4, g.t); if (g.contracts.phase === 'vote') g.contracts.left = 0;
    if (g.tick % 30 === 0) { most = Math.max(most, g.people.list.length); g.view(p); g.view(s); for (const n of g.people.list) { assert.ok(Number.isFinite(n.x + n.z)); assert.ok(Math.abs(n.x) < HALF_X + 12 && Math.abs(n.z) < 101, `${n.kind} is outside`); if (n.act !== 'walk' && n.act !== 'flee') { moved.delete(n.id); continue; } const m = moved.get(n.id); if (!m || Math.hypot(m[0] - n.x, m[1] - n.z) > 0.6) moved.set(n.id, [n.x, n.z, g.t]); else if (g.t - m[2] > longest) longest = g.t - m[2]; } } worst = Math.max(worst, performance.now() - a); });
  const ms = (performance.now() - t0) / (600 / TICK); console.log(`# ${ms.toFixed(2)} ms a tick, up to ${most} people, longest without moving ${longest} s, crime ${g.crime.map(Math.round)}, ${g.looted.size} shops looted, beaten ${p.beaten} times, ${g.contracts.n} contracts`);
  assert.ok(longest < 25, `somebody stood on the spot for ${longest} s while walking`); assert.ok(ms < 8, `${ms} ms a tick`); const q = { x: p.c.x, z: p.c.z }; g.city.push(q, 0.3); assert.ok(p.mode !== 'walk' || Math.hypot(q.x - p.c.x, q.z - p.c.z) < 0.2);
});
