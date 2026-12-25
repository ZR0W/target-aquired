import assert from 'node:assert/strict';
import { test } from 'node:test';
import { City, HALF_X, roofY } from '../shared/city.ts';
import { PROP_R, TICK } from '../shared/defs.ts';
import { describe, dress, lookalike } from '../shared/looks.ts';
import { packSnap, unpackSnap, parseClient, type SnapHead } from '../shared/protocol.ts';
import { KEY, newBody, stepBody } from '../shared/move.ts';
import { Rng } from '../shared/rng.ts';

const seeds = [1, 2, 3, 77, 4242];
test('the same seed makes the same city, another one a different city', () => {
  const s = (n: number) => { const c = new City(n); return JSON.stringify([c.buildings, c.items, c.doors, c.zips]); };
  assert.equal(s(5), s(5)); assert.notEqual(s(5), s(6));
});
for (const s of seeds) test(`seed ${s}: people can get to every door, and nothing stands on the way`, () => {
  const c = new City(s); assert.ok(c.doors.length > 100, `${c.doors.length} doors`);
  for (const d of c.doors) { const p = c.route(-420, 0, d.x + d.nx, d.z + d.nz); assert.ok(p.length && Math.hypot(p.at(-1)![0] - d.x, p.at(-1)![1] - d.z) < 1.1); const q = c.spot(d.x, d.z); assert.ok(Math.hypot(q.x - d.x, q.z - d.z) < 3, `door ${d.id} is ${Math.hypot(q.x - d.x, q.z - d.z)} m from the sidewalk`); }
  for (const i of c.items) { const q = c.spot(i.x, i.z); if (i.kind === 'car') continue; const d = Math.hypot(q.x - i.x, q.z - i.z); assert.ok(PROP_R[i.kind] === 0 || d - PROP_R[i.kind] > 0.35, `${i.kind} ${i.id} leaves ${d - PROP_R[i.kind]} m`); }
  for (const [x, z] of c.nodes) { const p = { x, z }; c.push(p, 0.35); assert.ok(Math.hypot(p.x - x, p.z - z) < 0.01, 'a corner is blocked'); }
});
for (const s of seeds) test(`seed ${s}: roofs`, () => {
  const c = new City(s); assert.ok(c.roofs.length >= 18, `${c.roofs.length} roofs`); assert.ok(c.zips.length >= 14, `${c.zips.length} ziplines`);
  for (let d = 0; d < 4; d++) assert.ok(c.roofs.filter(r => c.buildings[r.b].district === d).length >= 2);
  for (const r of c.roofs) { assert.ok(c.doors[r.door]?.b === r.b); const p = { ...r.stair }; c.pushRoof(p, r, 0.35); assert.ok(Math.hypot(p.x - r.stair.x, p.z - r.stair.z) < 0.1, 'the stairs are blocked'); }
});
test('avoided stretches make people go round', () => {
  const c = new City(1), far = c.route(-100, -7.8, 100, -7.8), len = (p: [number, number][]) => p.reduce((a, q, i) => a + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
  const round = c.route(-100, -7.8, 100, -7.8, (ax, az, bx, bz) => (Math.min(ax, bx) < 0 && Math.max(ax, bx) > 0 && Math.max(Math.abs(az), Math.abs(bz)) < 9 ? 500 : 0)); assert.ok(len(round) > len(far) + 20);
});
test('walls stop walkers and bullets', () => {
  const c = new City(1), b = c.buildings[5], p = { x: (b.x0 + b.x1) / 2, z: b.z0 + 0.2 }; c.push(p, 0.35); assert.ok(p.z <= b.z0 - 0.34); assert.ok(!c.sees(b.x0 - 1, 1.5, (b.z0 + b.z1) / 2, b.x1 + 1, 1.5, (b.z0 + b.z1) / 2));
  const q = { x: HALF_X + 50, z: 0 }; c.push(q, 0.35); assert.ok(q.x < HALF_X);
});
test('a lookalike never reads the same as the target', () => { const r = new Rng(9); for (let i = 0; i < 5000; i++) { const o = dress(r); assert.notEqual(describe(o), describe(lookalike(o, r))); } });
test('snapshots arrive as they were sent', () => {
  const e = [{ id: 100, x: -449.5, y: 0, z: 99, yaw: 1, pose: 3 }, { id: 65000, x: 449, y: 101.25, z: -99, yaw: 6, pose: 8 }], r = unpackSnap(packSnap({ t: 1, me: {}, ev: [], cars: [], n: 0 } as unknown as SnapHead, e).buffer as ArrayBuffer);
  assert.equal(r.ents.length, 2); r.ents.forEach((q, i) => { assert.equal(q.id, e[i].id); assert.ok(Math.abs(q.x - e[i].x) < 0.02 && Math.abs(q.y - e[i].y) < 0.01 && Math.abs(q.yaw - e[i].yaw) < 0.03); });
});
test('nonsense from a page is refused', () => { for (const s of ['', '[]', 'null', '{"t":"in","c":[[1,2]]}', '{"t":"fire","yaw":null,"pitch":0,"rt":1}', '{"t":"act","k":"nuke","id":1}', '{"t":"vote","n":9}']) assert.equal(parseClient(s), null); });

for (const s of seeds) test(`seed ${s}: alleys join up, and heights differ`, () => {
  const c = new City(s), alleys = c.edges.filter(e => e.lane === 1); assert.ok(alleys.length > 80, `${alleys.length} alleys`);
  const to: number[][] = c.nodes.map(() => []); for (const e of c.edges) { to[e.a].push(e.b); to[e.b].push(e.a); } const seen = new Set([0]), todo = [0]; while (todo.length) for (const n of to[todo.pop()!]) if (!seen.has(n)) { seen.add(n); todo.push(n); } assert.equal(seen.size, c.nodes.length, 'every alley can be reached');
  for (const e of c.edges) { const [p, q] = [c.nodes[e.a], c.nodes[e.b]]; assert.ok(c.sees(p[0], 1, p[1], q[0], 1, q[1]), 'a wall stands across a path'); }
  const h = c.buildings.map(b => b.tiers.at(-1)!.y1).sort((a, b) => a - b), at = (k: number) => h[Math.floor(h.length * k)]; assert.ok(at(0.15) < 15 && at(0.9) > 42, `${at(0.15)} to ${at(0.9)} m`); const r = c.roofs.map(q => q.y); assert.ok(Math.min(...r) < 15 && Math.max(...r) > 30);
});
test('from the ledge you look straight down the wall', () => {
  const c = new City(1); for (const r of c.roofs) { const b = newBody((r.x0 + r.x1) / 2, r.y, r.z0 + 3, r.id); for (let i = 0; i < 3 / TICK; i++) stepBody(b, { s: i, k: KEY.up, yaw: 0, pitch: 0 }, c, 'sniper', { run: 1, tire: 1 }, false); if (b.z > r.z0 + 1) continue; assert.ok(b.z - r.z0 < 0.1, 'stands on the edge'); assert.ok(Math.abs(b.y - r.y - 0.4) < 0.01); assert.equal(roofY(r, b.x, b.z), b.y); assert.ok(c.sees(b.x, b.y + 1.62, b.z, b.x, 1, r.z0 - 1), 'sees the sidewalk below'); }
});
