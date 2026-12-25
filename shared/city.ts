// The city, made from a seed: streets, buildings, roofs, doors, things on the sidewalk, and the network people walk on.
// The server and every page build the same one. Long side is x (west to east), avenues run along it, numbered streets cross it.
import { COVER, LEDGE, PROP_R, STANDS, clamp, type Prop } from './defs.ts';
import { Rng } from './rng.ts';

export const HALF_X = 450, HALF_Z = 100;
export const AVES = [{ z: -66, name: 'Gallows Ave' }, { z: 0, name: 'Meridian Ave' }, { z: 66, name: 'Orpheum Ave' }];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th', '13th'];
export const STREETS = ORD.map((n, i) => ({ x: -420 + i * 70, name: `${n} St` }));
/** half widths: up to the wall, and of the roadway */
export const AVE = { half: 10, road: 5.5, lane: 7.8, drive: 2.1 }, ST = { half: 8, road: 4, lane: 6 };
export const DISTRICTS = [{ name: 'The Wharves', x: -245 }, { name: 'Lantern Market', x: -35 }, { name: 'Gilt Hill', x: 175 }, { name: 'The Foundry', x: 1e9 }];
export const districtOf = (x: number) => DISTRICTS.findIndex(d => x < d.x);
export const SHOPS = ["Delmonte's Diner", 'Pawn & Loan', 'Hotel Verity', 'Blue Parrot', 'Tailor', 'Cigars', 'Night Pharmacy', "Moretti's", 'Bookshop', 'Barber', 'Savoy Theatre', 'Gin Room', 'Butcher', 'Hat Shop', 'Radio Repair', 'Bakery', 'Loan Office', 'Laundry', 'Jazz Cellar', 'Fishmonger', 'Billiards', 'Camera Shop', 'Shoe Shine', 'Funeral Home'];
export const TINTS: Record<string, string> = { red: '#d8392f', yellow: '#f0b429', blue: '#3b7dd8', green: '#3f9b55', white: '#e8e4d8', orange: '#e8752a', purple: '#8a55c4', black: '#2a2d36' };
const T = (...a: string[]) => a;
const TINT_OF: Partial<Record<Prop, string[]>> = { hydrant: T('red', 'red', 'yellow', 'blue'), hotdog: T('red', 'yellow', 'blue', 'green'), fruit: T('green', 'orange', 'purple'), news: T('green', 'black', 'red'), flowers: T('purple', 'white', 'yellow'), mailbox: T('blue', 'blue', 'green', 'red'), phone: T('red', 'black', 'blue'), car: T('black', 'red', 'green', 'white', 'yellow', 'blue'), bench: T('green', 'black'), poster: T('red', 'yellow', 'blue', 'white'), trash: T('black', 'green'), clock: T('black'), dumpster: T('green', 'blue', 'black'), scaffold: T('yellow'), laundry: T('white', 'white', 'red', 'blue', 'yellow') };
/** alleys are this wide from the middle to the wall */
export const ALLEY = 2.3;

export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
export interface Building extends Box { id: number; tiers: Box[]; seed: number; district: number; roof: number }
export interface Door { id: number; x: number; z: number; nx: number; nz: number; b: number }
export interface Shop { id: number; x: number; z: number; nx: number; nz: number; w: number; name: number; tint: string }
export interface Item { id: number; kind: Prop; x: number; z: number; yaw: number; tint: string }
export interface Roof { id: number; b: number; x0: number; x1: number; z0: number; z1: number; y: number; stair: { x: number; z: number }; door: number; solids: Box[] }
export interface Zip { id: number; a: number; b: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number }
interface Edge { a: number; b: number; len: number; cross: boolean; /** 1: an alley, 2: the dead end of a street. Not a sidewalk */ lane: 0 | 1 | 2 }
export type Pt = [number, number];
export interface Spot { x: number; z: number; e: number; /** how far along the edge, 0 to 1 */ t: number }

/** the low wall around a roof: it stops bullets that would skim it, just as it hides the street */
export const rim = (q: Roof): Box[] => { const y0 = q.y, y1 = q.y + LEDGE.h, w = LEDGE.w; return [{ x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z0 + w, y0, y1 }, { x0: q.x0, x1: q.x1, z0: q.z1 - w, z1: q.z1, y0, y1 }, { x0: q.x0, x1: q.x0 + w, z0: q.z0, z1: q.z1, y0, y1 }, { x0: q.x1 - w, x1: q.x1, z0: q.z0, z1: q.z1, y0, y1 }]; };
/** how high the ground is on a roof: it rises onto the ledge, which can be walked right to the drop */
export const roofY = (q: Roof, x: number, z: number) => q.y + LEDGE.h * clamp((LEDGE.w + 0.32 - Math.min(x - q.x0, q.x1 - x, z - q.z0, q.z1 - z)) / 0.32, 0, 1);
const CELL = 10, rectHit = (b: Box, x: number, z: number, r: number) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
export const corner = (x: number, z: number) => { const s = STREETS.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)), v = AVES.reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a)); return `${v.name} & ${s.name}`; };

const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz), yawAlong = (ux: number) => (Math.abs(ux) > 0.5 ? Math.PI / 2 : 0);

export class City {
  readonly seed: number; buildings: Building[] = []; doors: Door[] = []; shops: Shop[] = []; items: Item[] = []; roofs: Roof[] = []; zips: Zip[] = []; boxes: Box[] = []; parks: Box[] = [];
  nodes: Pt[] = []; edges: Edge[] = []; /** corners where a policeman stands */ posts: Pt[] = []; private ways: [Pt, Pt, 1 | 2][] = []; private covers: Item[] = []; private links: number[][] = []; private cells = new Map<number, { b: Box[]; i: Item[] }>();
  /** things turned over: they no longer stand in the way where they stood */
  flipped = new Set<number>();

  constructor(seed: number) {
    this.seed = seed; const r = new Rng(seed * 7919 + 13);
    this.blocks(r); this.walks(); this.furnish(r); this.wires();
    for (const b of this.boxes) this.each(b.x0, b.x1, b.z0, b.z1, c => c.b.push(b));
    for (const i of this.items) { const q = PROP_R[i.kind] + 0.5; if (PROP_R[i.kind]) this.each(i.x - q - 1, i.x + q + 1, i.z - q, i.z + q, c => c.i.push(i)); }
    this.covers = this.items.filter(i => COVER[i.kind]);
  }

  // ---------- the walking network: four corners at every crossing, joined by sidewalks and crosswalks, with alleys between ----------
  private walks() {
    const at = (i: number, j: number, e: number, s: number) => (i * AVES.length + j) * 4 + e * 2 + s;
    for (const s of STREETS) for (const a of AVES) for (const e of [-1, 1]) for (const n of [-1, 1]) this.nodes.push([s.x + e * ST.lane, a.z + n * AVE.lane]);
    const near = (p: Pt) => { const i = this.nodes.findIndex(q => Math.abs(q[0] - p[0]) < 0.05 && Math.abs(q[1] - p[1]) < 0.05); return i < 0 ? this.nodes.push([...p]) - 1 : i; };
    const edge = (a: number, b: number, cross: boolean, lane: 0 | 1 | 2) => { const [p, q] = [this.nodes[a], this.nodes[b]]; this.edges.push({ a, b, len: Math.hypot(p[0] - q[0], p[1] - q[1]), cross, lane }); };
    const corners = this.nodes.length; const back = HALF_Z - ALLEY; // the lanes behind the outermost houses run the length of the city
    STREETS.forEach((s, i) => { for (const e of [0, 1]) { const x = s.x + (e ? 1 : -1) * ST.lane; this.ways.push([[x, -back], this.nodes[at(i, 0, e, 0)], 2], [this.nodes[at(i, AVES.length - 1, e, 1)], [x, back], 2]); } });
    for (const z of [-back, back]) { const on = this.ways.flatMap(w => [w[0], w[1]]).filter(p => Math.abs(p[1] - z) < 0.05).sort((p, q) => p[0] - q[0]); for (let k = 0; k + 1 < on.length; k++) if (on[k + 1][0] - on[k][0] > 0.1) this.ways.push([on[k], on[k + 1], on[k + 1][0] - on[k][0] < ST.half * 2 && STREETS.some(s => Math.abs(s.x - (on[k][0] + on[k + 1][0]) / 2) < 1) ? 2 : 1]); }
    for (const [p, q, l] of this.ways) edge(near(p), near(q), false, l);
    /** a sidewalk is cut where an alley opens onto it */
    const join = (a: number, b: number, cross: boolean) => { const [p, q] = [this.nodes[a], this.nodes[b]], cut = cross ? [] : this.nodes.map((_, i) => i).filter(i => { if (i < corners) return false; const [x, z] = this.nodes[i]; return p[1] === q[1] ? Math.abs(z - p[1]) < 0.05 && x > p[0] && x < q[0] : Math.abs(x - p[0]) < 0.05 && z > p[1] && z < q[1]; }).sort((i, k) => this.nodes[i][0] + this.nodes[i][1] - this.nodes[k][0] - this.nodes[k][1]); [a, ...cut, b].forEach((n, i, l) => { if (i) edge(l[i - 1], n, cross, 0); }); };
    STREETS.forEach((s, i) => AVES.forEach((a, j) => { const e = (i + j) % 2 ? 1 : -1, n = j === 0 ? 1 : j === 2 ? -1 : i % 2 ? 1 : -1; this.posts.push([s.x + e * (ST.half - 0.7), a.z + n * (AVE.half - 0.9)]); }));
    STREETS.forEach((_, i) => AVES.forEach((_, j) => {
      join(at(i, j, 0, 0), at(i, j, 1, 0), true); join(at(i, j, 0, 1), at(i, j, 1, 1), true); join(at(i, j, 0, 0), at(i, j, 0, 1), true); join(at(i, j, 1, 0), at(i, j, 1, 1), true);
      if (i + 1 < STREETS.length) for (const s of [0, 1]) join(at(i, j, 1, s), at(i + 1, j, 0, s), false);
      if (j + 1 < AVES.length) for (const e of [0, 1]) join(at(i, j, e, 1), at(i, j + 1, e, 0), false);
    }));
    this.links = this.nodes.map(() => []); this.edges.forEach((e, k) => { this.links[e.a].push(k); this.links[e.b].push(k); });
  }
  /** the closest place on the walking network; `walk`: on a sidewalk, not in the middle of a crosswalk or up an alley */
  spot(x: number, z: number, walk = false): Spot {
    let best: Spot = { x: 0, z: 0, e: 0, t: 0 }, d = Infinity;
    for (let k = 0; k < this.edges.length; k++) {
      const e = this.edges[k]; if (walk && (e.cross || e.lane)) continue; const [ax, az] = this.nodes[e.a], [bx, bz] = this.nodes[e.b], t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (e.len * e.len)));
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, q = (px - x) ** 2 + (pz - z) ** 2; if (q < d) { d = q; best = { x: px, z: pz, e: k, t }; }
    }
    return best;
  }
  /** corners to pass on the way, ending at the goal. `extra` makes a stretch longer than it is, to be avoided; `alley` is how much longer an alley feels than a sidewalk */
  route(x: number, z: number, gx: number, gz: number, extra?: (ax: number, az: number, bx: number, bz: number) => number, alley = 2.5): Pt[] {
    const s = this.spot(x, z), g = this.spot(gx, gz), end: Pt = [gx, gz]; if (s.e === g.e) return Math.hypot(gx - g.x, gz - g.z) > 0.8 ? [[g.x, g.z], end] : [end];
    const n = this.nodes.length, dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n), es = this.edges[s.e], eg = this.edges[g.e];
    const cost = (ax: number, az: number, bx: number, bz: number, l: number) => l + (extra ? extra(ax, az, bx, bz) : 0), P = this.nodes;
    const heap: [number, number][] = [], put = (u: number, d: number) => { dist[u] = d; let i = heap.push([d, u]) - 1; while (i) { const k = (i - 1) >> 1; if (heap[k][0] <= heap[i][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } }, take = () => { const top = heap[0], end = heap.pop()!; if (heap.length) { heap[0] = end; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
    put(es.a, cost(s.x, s.z, ...P[es.a], es.len * s.t)); put(es.b, cost(s.x, s.z, ...P[es.b], es.len * (1 - s.t)));
    const la = cost(...P[eg.a], g.x, g.z, eg.len * g.t), lb = cost(...P[eg.b], g.x, g.z, eg.len * (1 - g.t));
    while (heap.length && !(done[eg.a] && done[eg.b])) {
      const [d, u] = take(); if (done[u]) continue; done[u] = 1;
      for (const k of this.links[u]) { const e = this.edges[k], v = e.a === u ? e.b : e.a; if (done[v]) continue; const c = d + cost(...P[u], ...P[v], e.len * (e.lane ? alley : 1) + (e.cross ? 3 : 0)); if (c < dist[v]) { put(v, c); from[v] = u; } }
    }
    let u = dist[eg.a] + la < dist[eg.b] + lb ? eg.a : eg.b; const out: Pt[] = []; for (; u >= 0; u = from[u]) out.push([...P[u]]); out.reverse(); out.push([g.x, g.z]); if (Math.hypot(gx - g.x, gz - g.z) > 0.8) out.push(end); return out;
  }

  // ---------- buildings ----------
  private blocks(r: Rng) {
    const xs: Pt[] = [[-HALF_X, STREETS[0].x - ST.half]]; STREETS.forEach((s, i) => xs.push([s.x + ST.half, i + 1 < STREETS.length ? STREETS[i + 1].x - ST.half : HALF_X]));
    const zs: Pt[] = [[-HALF_Z + ALLEY * 2, AVES[0].z - AVE.half]]; AVES.forEach((a, j) => zs.push([a.z + AVE.half, j + 1 < AVES.length ? AVES[j + 1].z - AVE.half : HALF_Z - ALLEY * 2]));
    const parks = new Set([3 + r.int(2), 9 + r.int(2)]);
    xs.forEach(([x0, x1], i) => zs.forEach(([z0, z1], j) => {
      const inner = j === 1 || j === 2, end = i === 0 || i === xs.length - 1;
      if (inner && parks.has(i) && j === 1 + (i % 2)) { this.parks.push({ x0, x1, z0, z1, y0: 0, y1: 0 }); return; }
      if (end) { this.build(r, x0, x1, z0, z1, i, j, false); return; }
      const cut = r.range(0.4, 0.6) * (x1 - x0) + x0, low = r.int(2), climb = inner ? true : r.chance(0.45), joints: number[] = [], sx = ST.half - ST.lane, sz = AVE.half - AVE.lane; // an alley between them
      for (const side of [0, 1]) {
        const a = side ? cut + ALLEY : x0, b = side ? x1 : cut - ALLEY;
        if (inner && r.chance(0.7)) { const zc = r.range(0.42, 0.58) * (z1 - z0) + z0, k = r.int(2); joints.push(zc); this.ways.push(side ? [[cut, zc], [x1 + sx, zc], 1] : [[x0 - sx, zc], [cut, zc], 1]); this.build(r, a, b, z0, zc - ALLEY, i, j, climb && side === low && k === 0); this.build(r, a, b, zc + ALLEY, z1, i, j, climb && side === low && k === 1); }
        else this.build(r, a, b, z0, z1, i, j, climb && side === low);
      }
      const stops = [j === 0 ? -HALF_Z + ALLEY : z0 - sz, ...joints.sort((p, q) => p - q), j === zs.length - 1 ? HALF_Z - ALLEY : z1 + sz]; for (let k = 0; k + 1 < stops.length; k++) if (stops[k + 1] - stops[k] > 0.05) this.ways.push([[cut, stops[k]], [cut, stops[k + 1]], 1]);
    }));
  }
  private build(r: Rng, x0: number, x1: number, z0: number, z1: number, i: number, j: number, climb: boolean) {
    const id = this.buildings.length, district = Math.max(0, districtOf((x0 + x1) / 2)), rich = district === 2 ? 1.35 : district === 1 ? 1.1 : 0.85, [lo, hi] = r.weighted<Pt>(climb ? [[[9, 14], 3], [[16, 27], 4], [[31, 50], 3]] : [[[7.5, 12], 3], [[14, 26], 3], [[28, 48], 2.5], [[56, 92], 1.2]]), h = r.range(lo, hi) * (climb || hi < 20 ? 1 : rich), tiers: Box[] = [{ x0, x1, z0, z1, y0: 0, y1: h }];
    if (!climb && h > 13) { let t = tiers[0]; const n = r.int(4); for (let k = 0; k < n; k++) { const ix = Math.min(6, (t.x1 - t.x0) * r.range(0.1, 0.2)), iz = Math.min(8, (t.z1 - t.z0) * r.range(0.1, 0.2)); if (t.x1 - t.x0 - ix * 2 < 7 || t.z1 - t.z0 - iz * 2 < 7) break; t = { x0: t.x0 + ix, x1: t.x1 - ix, z0: t.z0 + iz, z1: t.z1 - iz, y0: t.y1, y1: t.y1 + r.range(8, 26) * rich }; tiers.push(t); } }
    const b: Building = { id, x0, x1, z0, z1, y0: 0, y1: h, tiers, seed: r.int(1e6), district, roof: -1 }; this.buildings.push(b); this.boxes.push(...tiers);
    // doors and shops only where people can walk: along avenues, and along streets between two avenues
    const last = STREETS.length, first = this.doors.length, face = (nx: number, nz: number) => {
      const along = nx ? z1 - z0 : x1 - x0, wall = nx > 0 ? x1 : nx < 0 ? x0 : nz > 0 ? z1 : z0, c0 = nx ? z0 : x0, dn = along > 34 ? 2 : 1, step = along / dn;
      for (let k = 0; k < dn; k++) {
        const at = c0 + step * (k + r.range(0.22, 0.32)), sw = Math.min(9, step * 0.46), sc = c0 + step * (k + 1) - sw / 2 - step * 0.08, P = (c: number): Pt => (nx ? [wall, c] : [c, wall]);
        const [dx, dz] = P(at); this.doors.push({ id: this.doors.length, x: dx, z: dz, nx, nz, b: id });
        if (sw > 4) { const [sx, sz] = P(sc); this.shops.push({ id: this.shops.length, x: sx, z: sz, nx, nz, w: sw, name: r.int(SHOPS.length), tint: r.pick(['red', 'green', 'blue', 'yellow', 'purple', 'white', 'orange']) }); }
      }
    }, edgeX = (x: number, s: number) => STREETS.some(q => Math.abs(q.x + s * ST.half - x) < 0.1), edgeZ = (z: number, s: number) => AVES.some(q => Math.abs(q.z + s * AVE.half - z) < 0.1);
    if (i > 0 && i < last) { if (edgeZ(z0, 1)) face(0, -1); if (edgeZ(z1, -1)) face(0, 1); }
    if (j === 1 || j === 2) { if (edgeX(x0, 1)) face(-1, 0); if (edgeX(x1, -1)) face(1, 0); }
    if (climb && this.doors.length > first) {
      const sx = r.chance(0.5) ? x0 + 4 : x1 - 4, sz = (z0 + z1) / 2, solids: Box[] = [{ x0: sx - 1.6, x1: sx + 1.6, z0: sz - 1.6, z1: sz + 1.6, y0: h, y1: h + 2.8 }];
      const tx = sx < (x0 + x1) / 2 ? x1 - 5 : x0 + 5, tz = r.chance(0.5) ? z0 + 5 : z1 - 5; if (z1 - z0 > 16) solids.push({ x0: tx - 1.7, x1: tx + 1.7, z0: tz - 1.7, z1: tz + 1.7, y0: h, y1: h + 6 });
      b.roof = this.roofs.length; this.roofs.push({ id: b.roof, b: id, x0, x1, z0, z1, y: h, stair: { x: sx, z: sz + 2.3 }, door: first, solids }); this.boxes.push(...solids, ...rim(this.roofs[b.roof]));
    }
  }
  /** ziplines between roofs that can see each other across a street or two */
  private wires() {
    const n = this.roofs.map(() => 0), pairs: [number, Zip][] = [];
    for (const a of this.roofs) for (const b of this.roofs) if (a.id < b.id) {
      const cx = (a.x0 + a.x1 + b.x0 + b.x1) / 4, cz = (a.z0 + a.z1 + b.z0 + b.z1) / 4, on = (q: Roof): Pt => [Math.max(q.x0 + 1.2, Math.min(q.x1 - 1.2, cx)), Math.max(q.z0 + 1.2, Math.min(q.z1 - 1.2, cz))], [ax, az] = on(a), [bx, bz] = on(b), d = Math.hypot(ax - bx, az - bz); if (d > 105 || d < 9 || Math.abs(a.y - b.y) > d * 0.9) continue;
      const ay = a.y + 2.6, by = b.y + 2.6, l = Math.hypot(d, by - ay), hit = this.ray(ax, ay, az, (bx - ax) / l, (by - ay) / l, (bz - az) / l, l, [...a.solids, ...b.solids]); if (hit < l - 0.1) continue;
      pairs.push([d, { id: 0, a: a.id, b: b.id, ax, ay: a.y, az, bx, by: b.y, bz }]);
    }
    pairs.sort((p, q) => p[0] - q[0]); for (const [, z] of pairs) if (n[z.a] < 3 && n[z.b] < 3) { n[z.a]++; n[z.b]++; z.id = this.zips.length; this.zips.push(z); }
  }

  // ---------- things on the sidewalk ----------
  private furnish(r: Rng) {
    const put = (kind: Prop, x: number, z: number, yaw: number, tint = r.pick(TINT_OF[kind] ?? ['black'])) => { this.items.push({ id: this.items.length, kind, x, z, yaw, tint }); };
    const taste: [Prop, number][][] = [
      [['crates', 5], ['barrel', 4], ['hydrant', 3], ['trash', 4], ['fruit', 1], ['hotdog', 1], ['mailbox', 2], ['phone', 1], ['poster', 2], ['vent', 2]],
      [['hotdog', 4], ['fruit', 4], ['news', 3], ['flowers', 3], ['hydrant', 3], ['trash', 2], ['mailbox', 2], ['phone', 2], ['poster', 2], ['bench', 2], ['vent', 1]],
      [['planter', 5], ['clock', 2], ['flowers', 2], ['news', 2], ['bench', 4], ['hydrant', 3], ['mailbox', 2], ['phone', 2], ['poster', 1], ['hotdog', 1]],
      [['trash', 4], ['barrel', 3], ['crates', 3], ['hydrant', 3], ['poster', 3], ['phone', 2], ['mailbox', 2], ['hotdog', 2], ['news', 1], ['vent', 3], ['bench', 1]],
    ];
    for (const e of this.edges) {
      if (e.lane === 1) { // bins and scaffolds, first on one side and then on the other, so that there is always a way through and something to get behind
        const [p, q] = [this.nodes[e.a], this.nodes[e.b]], ux = (q[0] - p[0]) / e.len, uz = (q[1] - p[1]) / e.len; let s = r.chance(0.5) ? 1 : -1, last: Prop | '' = '';
        for (let d = r.range(4.6, 6); d < e.len - 4.2; d += r.range(3.6, 6)) { let k = r.weighted<Prop>([['dumpster', 4], ['crates', 3], ['scaffold', 2.2], ['trash', 2], ['barrel', 1.5], ['laundry', 1.6]]); if (k === last) k = k === 'dumpster' ? 'crates' : 'dumpster'; last = k; const off = k === 'laundry' ? 0 : (ALLEY - PROP_R[k] - 0.05) * s; put(k, p[0] + ux * d - uz * off, p[1] + uz * d + ux * off, k === 'laundry' ? yawAlong(ux) : yawTo(uz * s, -ux * s)); s = -s; }
        continue;
      }
      if (e.cross || e.lane) continue; const [ax, az] = this.nodes[e.a], [bx, bz] = this.nodes[e.b], ave = az === bz, ux = Math.sign(bx - ax), uz = Math.sign(bz - az);
      const road = ave ? AVES.reduce((p, q) => (Math.abs(q.z - az) < Math.abs(p.z - az) ? q : p)).z : STREETS.reduce((p, q) => (Math.abs(q.x - ax) < Math.abs(p.x - ax) ? q : p)).x, out = Math.sign((ave ? az : ax) - road); // away from the road
      const curb = ave ? AVE.road + 0.8 : ST.road + 0.7, wall = (ave ? AVE.half : ST.half) - 0.55, face = ave ? (out > 0 ? 0 : Math.PI) : out > 0 ? Math.PI / 2 : -Math.PI / 2;
      const at = (d: number, off: number): Pt => (ave ? [ax + ux * d, road + out * off] : [road + out * off, az + uz * d]);
      let lamp = r.range(0, 8), prev: Prop | '' = '';
      for (let d = 3.5; d < e.len - 3; d += r.range(4.6, 7.5)) {
        const [x, z] = at(d, curb), D = taste[Math.max(0, districtOf(x))]; if (d > lamp) { lamp = d + 21; put('lamp', x, z, face); prev = 'lamp'; continue; }
        const edge = d < 9 || d > e.len - 9; if (!r.chance(edge ? 0.92 : 0.6)) continue; let k = r.weighted(D); if (k === prev || (STANDS.includes(k) && STANDS.includes(prev as Prop))) k = 'hydrant'; if (k === 'bench' || k === 'poster') k = 'mailbox'; prev = k; put(k, x, z, face);
      }
      for (let d = 6; d < e.len - 6; d += r.range(9, 18)) { const [x, z] = at(d, wall); if (this.doors.some(q => Math.hypot(q.x - x, q.z - z) < 2.6) || !this.boxes.some(b => rectHit(b, x, z, 0.9))) continue; const k = r.pick<Prop>(['bench', 'bench', 'poster', 'trash', 'planter']); put(k, x, z, face + Math.PI); }
      if (ave) { for (let d = 8; d < e.len - 8; d += r.range(6, 11)) { const [x, z] = at(d, AVE.road - 1.1); if (r.chance(0.6)) put('car', x, z, out > 0 ? -Math.PI / 2 : Math.PI / 2); } }
    }
    for (const p of this.parks) { const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2; put('statue', cx, cz, r.range(0, 6)); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; put(k % 2 ? 'tree' : 'bench', cx + Math.cos(a) * (k % 2 ? 18 : 9), cz + Math.sin(a) * (k % 2 ? 15 : 8), -a + Math.PI / 2); } }
  }

  // ---------- what is in the way ----------
  private each(x0: number, x1: number, z0: number, z1: number, f: (c: { b: Box[]; i: Item[] }) => void) { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = (i + 500) * 1000 + j + 500; let c = this.cells.get(k); if (!c) this.cells.set(k, (c = { b: [], i: [] })); f(c); } }
  /** pushes a walker at street level out of walls and things */
  push(p: { x: number; z: number }, r: number) {
    p.x = Math.max(-HALF_X + r, Math.min(HALF_X - r, p.x)); p.z = Math.max(-HALF_Z + r, Math.min(HALF_Z - r, p.z));
    const c = this.cells.get((Math.floor(p.x / CELL) + 500) * 1000 + Math.floor(p.z / CELL) + 500), all = c ? [c] : []; // walls may reach in from the next cell
    for (const [ox, oz] of [[r + 0.1, 0], [-r - 0.1, 0], [0, r + 0.1], [0, -r - 0.1]]) { const q = this.cells.get((Math.floor((p.x + ox) / CELL) + 500) * 1000 + Math.floor((p.z + oz) / CELL) + 500); if (q && !all.includes(q)) all.push(q); }
    for (const q of all) {
      for (const i of q.i) { if (this.flipped.has(i.id)) continue; if (i.kind === 'car') { box(p, i.x - 2.1, i.x + 2.1, i.z - 0.9, i.z + 0.9, r); continue; } const R = PROP_R[i.kind] + r, dx = p.x - i.x, dz = p.z - i.z, d = Math.hypot(dx, dz); if (d < R) { if (d < 1e-4) p.x += R; else { p.x = i.x + (dx / d) * R; p.z = i.z + (dz / d) * R; } } }
      for (const b of q.b) if (b.y0 < 1) box(p, b.x0, b.x1, b.z0, b.z1, r);
    }
  }
  /** how far a ray gets before it hits a wall, at most `max` */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, but?: Box[]) {
    let best = max; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const b of this.boxes) { const a = (b.x0 - ox) * ix, c = (b.x1 - ox) * ix, e = (b.z0 - oz) * iz, f = (b.z1 - oz) * iz, g = (b.y0 - oy) * iy, h = (b.y1 - oy) * iy, n = Math.max(Math.min(a, c), Math.min(e, f), Math.min(g, h)), m = Math.min(Math.max(a, c), Math.max(e, f), Math.max(g, h)); if (m >= Math.max(0, n) && n < best && n > -1e-6 && !but?.includes(b)) best = Math.max(0, n); }
    if (dy < 0) best = Math.min(best, oy / -dy); return best;
  }
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); return d < 0.01 || this.ray(ax, ay, az, dx / d, dy / d, dz / d, d) > d - 0.05; }
  /** whether something near this person hides them from there */
  cover(x: number, z: number, ox: number, oz: number, low: boolean) {
    const dx = ox - x, dz = oz - z, l = Math.hypot(dx, dz); if (l < 0.5) return false;
    return this.covers.some(i => { const ax = i.x - x, az = i.z - z; if (Math.abs(ax) > 4 || Math.abs(az) > 4 || this.flipped.has(i.id)) return false; const [r, h] = COVER[i.kind]!; if (h < 1.9 && !low) return false; const t = (ax * dx + az * dz) / l; return t > 0 && t < r + 2 && t < l - r - 0.2 && Math.abs(ax * dz - az * dx) / l < r * 0.9; });
  }
  /** keeps somebody on a roof on it, toes over the very edge, and out of what stands there */
  pushRoof(p: { x: number; z: number }, q: Roof, r: number) { p.x = Math.max(q.x0 - 0.08, Math.min(q.x1 + 0.08, p.x)); p.z = Math.max(q.z0 - 0.08, Math.min(q.z1 + 0.08, p.z)); for (const b of q.solids) box(p, b.x0, b.x1, b.z0, b.z1, r); }
}
function box(p: { x: number; z: number }, x0: number, x1: number, z0: number, z1: number, r: number) {
  const a = p.x - (x0 - r), b = x1 + r - p.x, c = p.z - (z0 - r), d = z1 + r - p.z; if (a <= 0 || b <= 0 || c <= 0 || d <= 0) return;
  const m = Math.min(a, b, c, d); if (m === a) p.x = x0 - r; else if (m === b) p.x = x1 + r; else if (m === c) p.z = z0 - r; else p.z = z1 + r;
}
