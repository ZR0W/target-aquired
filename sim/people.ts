// Everybody on the street: where they are going, who they stop for, and how each kind of person answers trouble.
import { AVES, AVE, STREETS, districtOf, type Door, type Pt } from '../shared/city.ts';
import { angleTo, clamp, POSE, STANDS, TICK, yawOf, type Pose, type Temper } from '../shared/defs.ts';
import { describe, dress, type Kind, type Outfit } from '../shared/looks.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';

export type Act = 'walk' | 'stand' | 'flee' | 'fight' | 'follow' | 'down' | 'dead' | 'vendor' | 'guard';
export type StirKind = 'shot' | 'body' | 'fight' | 'mess' | 'scene' | 'water' | 'loot' | 'chase' | 'panic' | 'noise';
export interface Stir { x: number; z: number; r: number; kind: StirKind; until: number; /** who caused it */ by: number }
export interface Npc {
  id: number; kind: Kind; temper: Temper; look: Outfit; x: number; z: number; yaw: number; face: number; hp: number; pace: number;
  act: Act; until: number; pose: Pose; path: Pt[]; /** what happens on arrival */ goal: 'errand' | 'home' | 'gawk' | 'loot' | 'rob' | 'search' | 'grab' | 'board' | 'none'; aim: Pt | null; errands: number; door: number; shop: number;
  foe: number; hitAt: number; seenAt: number; lost: Pt; post: Pt; mate: number; stuck: number; busy: number; stand: number; /** cops: when they next pick on somebody */ mean: number;
  /** the last places it was, for shots at what the shooter saw */ hist: number[]; bag: boolean; talkAt: number; jumpy: number; /** police with a corner of their own */ beat: Pt | null; /** flat on their face until then */ trip: number; /** police: when they next look another way, and until when a sound has their attention */ scan: number; heard: number; /** the closest it has been to the next corner, and when: sliding along a wall is not getting anywhere */ best: number; bestAt: number;
}
export const speedOf: Record<Kind, number> = { civ: 1.35, cop: 1.45, guard: 1.6, thug: 1.4, vendor: 1.2, boss: 1.1, player: 0 };
const RUN: Record<Kind, number> = { civ: 4.4, cop: 5.35, guard: 5, thug: 5, vendor: 4.8, boss: 3.6, player: 0 };
export const OPEN = new Set<Act>(['walk', 'stand']); // can be spoken to and distracted

export class People {
  list: Npc[] = []; byId = new Map<number, Npc>(); private g: Game; private grid = new Map<number, Npc[]>(); private next = 100; private spawnAt = 0; private panicAt = 0; private panics = 0;
  constructor(g: Game) { this.g = g; }

  // ---------- coming and going ----------
  make(kind: Kind, x: number, z: number, temper?: Temper, look?: Outfit): Npc {
    const g = this.g, r = g.rng; let o = look ?? dress(r, kind); if (!look && kind === 'civ') for (let i = 0; i < 20 && g.reads.has(describe(o)); i++) o = dress(r); // nobody else may fit the description by chance
    this.next = this.next >= 65000 ? 100 : this.next + 1; while (this.byId.has(this.next)) this.next++;
    const n: Npc = { id: this.next, kind, temper: temper ?? r.weighted<Temper>([['timid', 3], ['curious', 3], ['hot', 1.6], ['greedy', 2], ['brave', 1.4]]), look: o, x, z, yaw: r.range(0, 6), face: 0, hp: 100, pace: r.range(0.85, 1.2), act: 'walk', until: 0, pose: 'walk', path: [], goal: 'none', aim: null, errands: r.int(4) + 1, door: -1, shop: -1, foe: 0, hitAt: 0, seenAt: 0, lost: [x, z], post: [x, z], mate: 0, stuck: 0, busy: 0, stand: -1, mean: g.t + r.range(30, 110), hist: [], bag: false, talkAt: 0, jumpy: 0, beat: null, trip: 0, scan: 0, heard: 0, best: 1e9, bestAt: 0 };
    if (kind === 'cop') { const free = g.city.posts.filter(p => districtOf(p[0]) === districtOf(x) && !this.list.some(q => q.beat === p)); if (free.length > 0) n.beat = r.pick(free); }
    this.list.push(n); this.byId.set(n.id, n); return n;
  }
  /** somebody steps out of a house: they start behind the door */
  emerge(d: Door, kind: Kind, temper?: Temper, look?: Outfit) { const n = this.make(kind, d.x - d.nx * 0.9, d.z - d.nz * 0.9, temper, look); n.yaw = n.face = yawOf(d.nx, d.nz); n.path = [[d.x + d.nx * 1.2, d.z + d.nz * 1.2]]; n.goal = 'errand'; if (n.errands < 1) n.errands = 1; return n; }
  remove(n: Npc) { const i = this.list.indexOf(n); if (i >= 0) this.list.splice(i, 1); this.byId.delete(n.id); }
  doors(district: number) { return this.g.city.doors.filter(d => districtOf(d.x) === district); }
  wanted(d: number): Record<'civ' | 'thug' | 'cop', number> { const c = this.g.crime[d]; return { civ: Math.round(140 * (1 - (c / 100) * 0.45)), thug: c < 25 ? 0 : Math.round((c - 20) / 12), cop: 6 + Math.floor(c / 20) }; }
  /** before anybody is watching: the streets start full */
  fill() {
    const g = this.g, r = g.rng; for (const i of g.city.items) if (STANDS.includes(i.kind)) { const s = g.city.spot(i.x, i.z, true), dx = s.x - i.x, dz = s.z - i.z, l = Math.hypot(dx, dz) || 1, n = this.make('vendor', i.x + (dz / l) * 1.25, i.z - (dx / l) * 1.25); n.stand = i.id; n.act = 'vendor'; n.pose = 'idle'; n.yaw = n.face = yawOf(dx, dz); n.post = [n.x, n.z]; }
    for (let d = 0; d < 4; d++) { const w = this.wanted(d); for (const k of ['civ', 'thug', 'cop'] as const) for (let i = 0; i < w[k]; i++) { const door = r.pick(this.doors(d)), at = g.city.spot(door.x + r.range(-25, 25), door.z + r.range(-25, 25), true), n = this.make(k, at.x, at.z); if (n.beat) [n.x, n.z] = n.beat; this.errand(n); } }
  }
  private populate() {
    const g = this.g; if (g.t < this.spawnAt) return; this.spawnAt = g.t + 0.35; const d = g.rng.int(4), w = this.wanted(d), have = { civ: 0, thug: 0, cop: 0 };
    for (const n of this.list) if (n.act !== 'dead' && districtOf(n.x) === d && n.kind in have) have[n.kind as 'civ']++;
    const k = (['cop', 'thug', 'civ'] as const).find(q => have[q] < w[q]); if (k) this.emerge(g.rng.pick(this.doors(d)), k);
    if (have.cop > w.cop + 2) { const n = this.list.find(q => q.kind === 'cop' && q.act === 'walk' && !q.beat && districtOf(q.x) === d && !q.foe && q.goal !== 'home' && q.goal !== 'search'); if (n) this.goHome(n); }
  }

  // ---------- small tools ----------
  near(x: number, z: number, r: number, f: (n: Npc, d: number) => void) { const a = Math.floor((x - r) / 5), b = Math.floor((x + r) / 5), c = Math.floor((z - r) / 5), d = Math.floor((z + r) / 5); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const n of this.grid.get(i * 1000 + j) ?? []) { const q = Math.hypot(n.x - x, n.z - z); if (q <= r) f(n, q); } }
  index() { this.grid.clear(); for (const n of this.list) { const k = Math.floor(n.x / 5) * 1000 + Math.floor(n.z / 5), c = this.grid.get(k); if (c) c.push(n); else this.grid.set(k, [n]); } }
  say(n: Npc, lines: readonly string[], p = 1) { if (this.g.t < n.talkAt || !this.g.rng.chance(p)) return; n.talkAt = this.g.t + 2.5; this.g.emit({ k: 'say', id: n.id, s: this.g.rng.pick(lines) }, n.x, n.z); }
  private isTarget(n: Npc) { return n.id === this.g.contracts.target; }
  /** how much longer a stretch of sidewalk feels to this person because of what is going on there */
  private dread(n: Npc) { const list = this.g.stirs, k = n.temper === 'timid' ? 3 : n.temper === 'brave' || n.kind !== 'civ' ? 0.3 : n.temper === 'curious' ? 0.8 : 1.4; return (ax: number, az: number, bx: number, bz: number) => { let c = 0; for (const s of list) { if (s.kind !== 'noise' && segDist(s.x, s.z, ax, az, bx, bz) < s.r * 0.6) c += (s.kind === 'water' || s.kind === 'mess' ? 55 : 80) * k; } return c; }; }
  walkTo(n: Npc, x: number, z: number, goal: Npc['goal']) { n.act = 'walk'; n.pose = 'walk'; n.goal = goal; n.mate = 0; n.aim = [x, z]; n.path = this.g.city.route(n.x, n.z, x, z, this.dread(n)); for (const p of n.path) if (n.path.length > 1 && p !== n.path[n.path.length - 1]) { p[0] += this.g.rng.range(-0.35, 0.35); p[1] += this.g.rng.range(-0.35, 0.35); } }
  stand(n: Npc, secs: number, pose: Pose, at?: Pt) { n.act = 'stand'; n.pose = pose; n.until = this.g.t + secs; if (at) n.face = yawOf(at[0] - n.x, at[1] - n.z); }
  goHome(n: Npc, close = false) { const g = this.g, ds = this.doors(districtOf(n.x)), d = close ? ds.reduce((a, b) => (Math.hypot(b.x - n.x, b.z - n.z) < Math.hypot(a.x - n.x, a.z - n.z) ? b : a)) : g.rng.pick(ds); this.toDoor(n, d); }
  toDoor(n: Npc, d: Door) { this.walkTo(n, d.x + d.nx * 1.2, d.z + d.nz * 1.2, 'home'); n.door = d.id; n.path.push([d.x - d.nx * 1.1, d.z - d.nz * 1.1]); }
  /** the next thing on somebody's evening */
  errand(n: Npc) {
    const g = this.g, r = g.rng, c = g.city; n.foe = 0; n.mate = 0;
    if (n.kind === 'vendor') { this.walkTo(n, ...n.post, 'none'); return; }
    if (n.kind === 'boss' || n.kind === 'guard') { n.act = 'guard'; return; }
    if (n.beat) { this.walkTo(n, ...n.beat, 'errand'); n.stand = -1; return; }
    if (n.kind !== 'cop' && !this.isTarget(n) && --n.errands < 0) return this.goHome(n);
    if (n.kind === 'thug' && r.chance(0.5)) { // trouble looks for a victim, or a shop
      if (g.crime[districtOf(n.x)] > 45 && r.chance(0.6)) { const s = c.shops.filter(q => !g.looted.has(q.id) && Math.hypot(q.x - n.x, q.z - n.z) < 45); if (s.length) { const q = r.pick(s); n.shop = q.id; return this.walkTo(n, q.x + q.nx * 0.7, q.z + q.nz * 0.7, 'loot'); } }
      let v: Npc | null = null; this.near(n.x, n.z, 22, q => { if (q.kind === 'civ' && q.act === 'walk' && !this.isTarget(q) && r.chance(0.4)) v = q; }); if (v) { n.mate = (v as Npc).id; n.goal = 'rob'; n.act = 'walk'; n.pose = 'walk'; n.until = g.t + 20; n.path = []; return; }
    }
    const far = this.isTarget(n) ? 80 : n.kind === 'cop' ? 60 : 100, spots = c.items.filter(i => Math.abs(i.x - n.x) < far && !c.flipped.has(i.id) && (i.kind === 'bench' || i.kind === 'cafe' || i.kind === 'shelter' || i.kind === 'phone' || i.kind === 'poster' || STANDS.includes(i.kind)));
    if (n.kind !== 'cop' && r.chance(0.55) && spots.length) { const i = r.pick(spots), s = c.spot(i.x, i.z, true); n.shop = i.id; if (Math.hypot(s.x - i.x, s.z - i.z) < 4) { const seat = i.kind === 'bench' || i.kind === 'cafe', l = Math.hypot(s.x - i.x, s.z - i.z) || 1, k = 1.15 / l; this.walkTo(n, seat ? i.x + (s.x - i.x) * k : s.x, seat ? i.z + (s.z - i.z) * k : s.z, 'errand'); n.stand = i.id; return; } }
    const s = c.shops.filter(q => Math.abs(q.x - n.x) < far && districtOf(q.x) === (this.isTarget(n) ? g.contracts.district : districtOf(q.x))); const q = r.pick(s.length ? s : c.shops); n.stand = -1; this.walkTo(n, q.x + q.nx * 1.3 + r.range(-2, 2) * Math.abs(q.nz), q.z + q.nz * 1.3 + r.range(-2, 2) * Math.abs(q.nx), 'errand');
  }
  private arrive(n: Npc) {
    const g = this.g, r = g.rng;
    if (n.goal === 'home') { if (this.isTarget(n)) g.contracts.indoors(n); this.remove(n); return; }
    if (n.goal === 'gawk' || n.goal === 'search') { this.stand(n, n.goal === 'gawk' ? r.range(6, 13) : 6.5, n.goal === 'gawk' ? 'gawk' : 'idle', n.lost); n.scan = g.t + 1.6; n.goal = 'none'; if (n.kind === 'civ') this.say(n, SAY.gawk, 0.4); return; }
    if (n.goal === 'board') { const c = g.cars.list.find(q => q.id === n.shop); if (c && c.halt > g.t && !g.cars.dead(c) && Math.hypot(c.x - n.x, c.z - n.z) < 5) this.remove(n); else this.errand(n); return; }
    if (n.goal === 'grab') { this.stand(n, 3, 'loot'); n.goal = 'none'; return; }
    if (n.goal === 'loot') { if (g.looted.has(n.shop)) return this.errand(n); const s = g.city.shops[n.shop]; n.goal = 'none'; this.stand(n, 5, 'loot', [s.x, s.z]); this.say(n, SAY.loot); g.looted.add(n.shop); g.emit({ k: 'glass', x: s.x, z: s.z }, s.x, s.z); g.addCrime(s.x, 2.5); g.stir(s.x, s.z, 12, 'loot', 10, n.id); n.bag = true; n.errands = 0; return; }
    if (n.kind === 'vendor') { if (n.stand >= 0 && g.city.flipped.has(n.stand)) { this.goHome(n); return; } n.act = 'vendor'; n.pose = 'idle'; return; }
    const i = n.stand >= 0 ? g.city.items[n.stand] : null; n.goal = 'none';
    if (i && !g.city.flipped.has(i.id)) { this.stand(n, r.range(6, 16), i.kind === 'bench' || i.kind === 'cafe' ? 'sit' : i.kind === 'shelter' ? 'idle' : i.kind === 'news' ? 'read' : 'talk', [i.x, i.z]); if (i.kind === 'bench') { n.face += Math.PI; } return; }
    if (n.beat) { this.stand(n, r.range(5, 12), 'idle'); n.face = r.range(0, Math.PI * 2); return; } // looks up and down the street
    this.stand(n, n.kind === 'cop' ? r.range(3, 9) : r.range(3, 12), n.look.item === 3 ? 'read' : r.pick<Pose>(['idle', 'idle', 'smoke', 'gawk']));
  }

  /** turns towards something for a moment, and then goes on as before */
  glance(n: Npc, x: number, z: number, secs: number) { const g = this.g, { act, pose, until, goal, path, aim, face } = n; if (!OPEN.has(act) || n.heard > g.t) return; n.heard = g.t + secs + 1.5; this.stand(n, secs, 'idle', [x, z]); n.scan = n.until + 1; const mark = n.until; g.later(secs - 0.1, () => { if (n.act === 'stand' && n.until === mark) Object.assign(n, { act, pose, until: Math.max(until, g.t + 0.5), goal, path, aim, face }); }); }
  /** a noise: the two nearest policemen come to see what it was, the others turn their heads, and so do some passers-by */
  hear(x: number, z: number, r: number) {
    const g = this.g, cops: [number, Npc][] = []; this.near(x, z, r, (n, d) => { if (!OPEN.has(n.act) || n.trip > g.t) return; if (n.kind === 'cop' && !n.foe) cops.push([d, n]); else if (n.kind === 'civ' && d < r * 0.4 && g.rng.chance(0.4)) this.glance(n, x, z, 1.2); });
    cops.sort((a, b) => a[0] - b[0]).forEach(([, n], k) => { if (k < 2) { n.heard = g.t + 8; this.say(n, SAY.heard); this.stand(n, 0.9, 'idle', [x, z]); n.scan = n.until + 1; const mark = n.until; g.later(0.8, () => { if (n.act === 'stand' && n.until === mark) this.look(n, x, z, 'search'); }); } else this.glance(n, x, z, 2.5); }); g.boss.hear(x, z, r); return cops.length;
  }

  // ---------- trouble ----------
  /** something happens that people nearby notice */
  notice(s: Stir) {
    const g = this.g, r = g.rng; this.near(s.x, s.z, s.r, (n, d) => {
      if (s.kind !== 'shot' && n.jumpy > g.t) return;
      if (n.id === s.by || !OPEN.has(n.act) && !(n.act === 'follow' && s.kind === 'shot') || n.goal === 'loot' || n.goal === 'rob') return; if (n.act === 'walk' && n.path.length === 1 && n.goal === 'errand' && n.errands === 0 && d > 6) return;
      if (d > 7 && !g.city.sees(n.x, 1.6, n.z, s.x, 1.2, s.z) && s.kind !== 'shot') return;
      if (s.kind !== 'shot') n.jumpy = g.t + (s.kind === 'chase' ? 3 : s.kind === 'panic' ? 8 : 11);
      if (n.kind === 'cop') { if (s.kind !== 'water' && s.kind !== 'panic' && s.kind !== 'chase' && !n.foe) this.look(n, s.x, s.z, 'search'); return; }
      if (n.kind === 'thug') { if (s.kind === 'shot') this.flee(n, s.x, s.z); return; }
      if (d < 12 && s.kind !== 'shot' && s.kind !== 'water') { // heads turn first, the nearest first of all, and then everybody does what they do
        const { act, pose, until, face } = n, mark = g.t + 6 + d / 20 + r.next() * 0.01; n.act = 'stand'; n.pose = 'gawk'; n.until = mark; n.face = yawOf(s.x - n.x, s.z - n.z); if (d < 7) this.say(n, SAY.gasp, 0.35);
        g.later(0.25 + d / 18 + r.next() * 0.35, () => { if (n.act !== 'stand' || n.until !== mark) return; n.act = act; n.pose = pose; n.until = Math.max(until, g.t + 0.5); n.face = face; this.react(n, s, d); }); return;
      }
      this.react(n, s, d);
    });
  }
  /** fear jumps from one to the next, a few times over */
  private spread(n: Npc) { const g = this.g; if (g.t < this.panicAt || this.panics <= 0) return; this.panics--; this.panicAt = g.t + 0.5; this.say(n, SAY.panic, 0.8); g.stir(n.x, n.z, 9, 'panic', 1, n.id); }
  /** how many more times it may jump */
  alarm(k: number) { this.panics = Math.max(this.panics, k); }
  private react(n: Npc, s: Stir, d: number) {
    const g = this.g, r = g.rng; {
      const t = n.temper, spook = this.isTarget(n), roll = r.next();
      if (s.kind === 'shot') { if (spook) g.contracts.bother(n, 40); if (t === 'curious' && roll < 0.2 && d > 25) this.look(n, s.x, s.z, 'gawk'); else if (t === 'brave' && roll < 0.3 && d > 15) this.stand(n, 3, 'crouch', [s.x, s.z]); else { this.say(n, SAY.shot, 0.4); this.flee(n, s.x, s.z); this.spread(n); } }
      else if (s.kind === 'body') { if (t === 'timid' || (t === 'greedy' && roll < 0.4)) this.flee(n, s.x, s.z); else if (roll < (t === 'curious' ? 0.9 : 0.45)) this.look(n, s.x, s.z, 'gawk'); else this.around(n, s); }
      else if (s.kind === 'chase') { if (d < 6 && t !== 'brave') { this.say(n, SAY.chase, 0.3); this.flee(n, s.x, s.z, 18); } else if (d < 5 && !spook && roll < 0.3) { this.say(n, SAY.chase); this.fight(n, s.by, 5); } else if (n.act === 'walk') { this.say(n, SAY.chase, 0.3); const { goal, path, aim } = n; this.stand(n, 1.8, 'gawk', [s.x, s.z]); const mark = n.until; g.later(1.6, () => { if (n.act === 'stand' && n.until === mark) Object.assign(n, { act: 'walk', pose: 'walk', goal, path, aim }); }); } }
      else if (s.kind === 'panic') { if (roll < { timid: 0.9, curious: 0.35, greedy: 0.5, hot: 0.2, brave: 0.1 }[t]) { this.flee(n, s.x, s.z, 45); this.spread(n); } else if (t === 'curious') this.look(n, s.x, s.z, 'gawk'); }
      else if (s.kind === 'fight') { if (t === 'timid' || (t === 'greedy' && roll < 0.35)) { if (d < 13) { this.flee(n, s.x, s.z, 35); this.spread(n); } else this.around(n, s); } else if (t === 'curious' && roll < 0.75) this.look(n, s.x, s.z, 'gawk'); else if (t === 'brave' && roll < 0.25) { this.say(n, SAY.police); g.police.call(s.x, s.z, 0); } else if (t === 'hot' && roll < 0.12 && !spook) { const f = this.byId.get(s.by); if (f && f.kind !== 'cop') this.fight(n, f.id, 10); } else this.around(n, s); }
      else if (s.kind === 'scene') { if (t === 'curious' ? roll < 0.85 : t === 'timid' ? false : roll < 0.3) this.look(n, s.x, s.z, 'gawk'); else this.around(n, s); }
      else if (s.kind === 'mess') { if (d < 10 && (t === 'timid' || (t !== 'brave' && roll > 0.8))) { this.flee(n, s.x, s.z, 40); this.spread(n); } else if (t === 'brave' && roll < 0.35) { this.say(n, SAY.police); g.police.call(s.x, s.z, s.by); this.stand(n, 3, 'argue', [s.x, s.z]); } else if (t === 'hot' && roll < 0.3 && !spook && s.by < 100) { this.say(n, SAY.annoyed); this.fight(n, s.by, 9); } else if (t === 'greedy' && roll < 0.6) { this.walkTo(n, s.x + r.range(-1.6, 1.6), s.z + r.range(-1.6, 1.6), 'grab'); } else if (t === 'curious' && roll < 0.5) this.look(n, s.x, s.z, 'gawk'); else this.around(n, s); }
      else if (s.kind === 'loot') { if ((t === 'greedy' || t === 'hot') && roll < 0.25 && !spook && g.crime[districtOf(n.x)] > 55) { n.temper = 'greedy'; n.kind = 'civ'; this.walkTo(n, s.x + r.range(-1, 1), s.z + r.range(-1, 1), 'grab'); } else if (t === 'timid') this.flee(n, s.x, s.z, 30); else this.around(n, s); }
      else this.around(n, s);
    }
  }
  /** goes to watch, from a few steps away */
  look(n: Npc, x: number, z: number, goal: 'gawk' | 'search') { const d = Math.hypot(n.x - x, n.z - z), ring = goal === 'gawk' ? this.g.rng.range(2.6, 4.6) : 2; n.lost = [x, z]; if (d < ring + 0.5) { n.goal = goal; this.arrive(n); return; } n.act = 'walk'; n.goal = goal; n.mate = 0; const k = ring / d, tx = x + (n.x - x) * k, tz = z + (n.z - z) * k; n.path = d < 25 && this.g.city.sees(n.x, 1, n.z, tx, 1, tz) ? [[tx, tz]] : this.g.city.route(n.x, n.z, tx, tz); n.aim = [tx, tz]; }
  /** finds another way if this is on the way */
  around(n: Npc, s: { x: number; z: number; r: number }) {
    if (n.act !== 'walk' || !n.path.length || !n.aim || n.goal === 'gawk') { if (n.act === 'stand' && Math.hypot(n.x - s.x, n.z - s.z) < 5) this.errand(n); return; }
    let px = n.x, pz = n.z, on = false; for (const [x, z] of n.path) { if (segDist(s.x, s.z, px, pz, x, z) < s.r * 0.6) { on = true; break; } px = x; pz = z; } if (!on) return;
    this.say(n, SAY.reroute, 0.35); if (Math.hypot(n.aim[0] - s.x, n.aim[1] - s.z) < s.r * 0.8 && n.goal !== 'home') { n.errands++; this.errand(n); return; }
    if (n.goal === 'home' && n.door >= 0) this.toDoor(n, this.g.city.doors[n.door]); else this.walkTo(n, n.aim[0], n.aim[1], n.goal);
  }
  flee(n: Npc, x: number, z: number, far = 70) {
    const g = this.g, r = g.rng; if (n.kind === 'guard' || n.kind === 'boss' || n.act === 'dead') return; n.foe = 0; n.mate = 0;
    if (n.kind === 'civ' && !this.isTarget(n) && r.chance(n.temper === 'timid' ? 0.45 : 0.2)) { const ds = this.doors(districtOf(n.x)).filter(d => (d.x - n.x) * (n.x - x) + (d.z - n.z) * (n.z - z) > 0 && Math.hypot(d.x - n.x, d.z - n.z) < 60); if (ds.length) { this.toDoor(n, r.pick(ds)); n.act = 'flee'; n.pose = 'run'; n.until = g.t + 30; return; } } // some run indoors
    let best: Pt | null = null, s = -Infinity; const ax = n.x - x, az = n.z - z, l = Math.hypot(ax, az) || 1;
    for (const p of g.city.nodes) { const dx = p[0] - n.x, dz = p[1] - n.z, d = Math.hypot(dx, dz); if (d < 14 || d > far + 40) continue; const v = ((dx * ax + dz * az) / (d * l)) * 60 - Math.abs(d - far) * 0.7 + r.range(0, 22) + Math.min(0, Math.hypot(p[0] - x, p[1] - z) - 30); if (v > s) { s = v; best = p; } }
    if (!best) return; this.walkTo(n, best[0], best[1], 'none'); n.act = 'flee'; n.pose = 'run'; n.until = g.t + 25;
  }
  fight(n: Npc, foe: number, secs: number) { const at = this.g.who(foe); if (at) n.face = yawOf(at.x - n.x, at.z - n.z); if (n.act === 'dead' || n.act === 'down') return; n.act = 'fight'; n.pose = 'run'; n.foe = foe; n.until = this.g.t + secs; n.seenAt = this.g.t; n.path = []; n.mate = 0; }
  knock(n: Npc, dmg: number, by: number) {
    const g = this.g; if (n.act === 'dead' || n.act === 'down') return; n.hp -= dmg; g.emit({ k: 'hit', x: n.x, z: n.z }, n.x, n.z);
    if (n.hp <= 0) { n.act = 'down'; n.pose = 'down'; n.until = g.t + g.rng.range(9, 16); n.foe = 0; g.stir(n.x, n.z, 14, 'body', 8, by); return; }
    if (n.act !== 'fight' && n.kind === 'civ') { const p = g.who(by); if (p && (n.temper === 'hot' || (n.temper === 'brave' && g.rng.chance(0.6)))) this.fight(n, by, 12); else if (p) { this.say(n, SAY.flee, 0.6); this.flee(n, p.x, p.z); } }
  }
  kill(n: Npc) { n.act = 'dead'; n.pose = 'dead'; n.hp = 0; n.until = this.g.t + 75; n.foe = 0; n.path = []; }

  // ---------- every tick ----------
  step() {
    const g = this.g; this.populate(); this.index();
    for (const n of [...this.list]) { this.one(n); if (n.hist.length >= 36) n.hist.splice(0, 2); n.hist.push(n.x, n.z); const turn = n.kind === 'cop' && n.act === 'stand' && n.heard < g.t ? 2.6 : 9; n.yaw += clamp(angleTo(n.yaw, n.face), -TICK * turn, TICK * turn); }
    if (g.tick % 15 === 0) this.meet();
  }
  /** strangers stop for a word, quarrel, or walk on */
  private meet() {
    const g = this.g, r = g.rng; for (let k = 0; k < 5 && this.list.length; k++) {
      const a = r.pick(this.list); if (a.kind !== 'civ' || a.act !== 'walk' || a.goal !== 'errand' || a.busy > g.t) continue; let b: Npc | null = null; this.near(a.x, a.z, 4, q => { if (q !== a && q.kind === 'civ' && q.act === 'walk' && q.goal === 'errand' && q.busy < g.t) b = q; }); if (!b) continue; const o = b as Npc;
      const secs = r.range(6, 15), row = (a.temper === 'hot' || o.temper === 'hot') && r.chance(0.12 + g.crime[districtOf(a.x)] / 200) && !this.isTarget(a) && !this.isTarget(o); a.busy = o.busy = g.t + secs + 25;
      for (const [p, q] of [[a, o], [o, a]]) { this.stand(p, secs, row ? 'argue' : 'talk', [q.x, q.z]); p.mate = q.id; } this.say(a, row ? SAY.brawl : SAY.chat); g.later(2.2, () => { if (o.act === 'stand') this.say(o, row ? SAY.annoyed : SAY.reply); });
      if (row) g.later(3.5, () => { if (a.act !== 'stand' || o.act !== 'stand') return; this.fight(a, o.id, 14); this.fight(o, a.id, 14); g.stir(a.x, a.z, 16, 'fight', 10, a.id); g.addCrime(a.x, 1); });
    }
  }
  private one(n: Npc) {
    const g = this.g, t = g.t, r = g.rng;
    switch (n.act) {
      case 'dead': if (t > n.until) this.remove(n); return;
      case 'down': if (t > n.until) { n.hp = 55; const p = g.nearestPlayer(n.x, n.z); if (p) this.flee(n, p.c.x, p.c.z, 40); if (n.act === 'down') this.errand(n); } return;
      case 'vendor': if (r.chance(TICK / 25)) this.say(n, SAY.sell); return;
      case 'stand': { if (n.kind === 'cop' && n.pose === 'idle' && t > n.scan) { n.scan = t + r.range(2.2, 4.2); n.face = r.int(4) * (Math.PI / 2) + r.range(-0.3, 0.3); } const m = n.mate ? this.byId.get(n.mate) : null; if (m && OPEN.has(m.act)) n.face = yawOf(m.x - n.x, m.z - n.z); if (t > n.until) { n.mate = 0; if (n.goal === 'rob') n.goal = 'none'; this.errand(n); } return; }
      case 'follow': { const p = g.players.get(n.foe); if (!p || t > n.until || p.mode !== 'walk') { n.foe = 0; return this.errand(n); } const d = Math.hypot(p.c.x - n.x, p.c.z - n.z); if (d < 1.8) { n.pose = 'idle'; n.face = yawOf(p.c.x - n.x, p.c.z - n.z); return; } this.chase(n, p.c.x, p.c.z, d > 6 ? 3.6 : 2.2); return; }
      case 'fight': return this.brawl(n);
      case 'guard': return;
      case 'flee': if (t > n.until || this.along(n, RUN[n.kind] * n.pace)) { if (n.goal === 'home' && !n.path.length) return this.arrive(n); n.errands++; if (r.chance(0.5)) this.stand(n, r.range(2, 5), 'cower'); else this.errand(n); } return;
      case 'walk':
        if (n.goal === 'rob') { const v = this.byId.get(n.mate); if (!v || t > n.until || !OPEN.has(v.act) || v.kind !== 'civ') { n.goal = 'none'; n.mate = 0; return this.errand(n); }
          if (Math.hypot(v.x - n.x, v.z - n.z) < 1.4) { this.stand(n, 3.5, 'argue', [v.x, v.z]); this.stand(v, 3.5, 'cower', [n.x, n.z]); n.goal = 'none'; n.errands = 0; this.say(n, SAY.thug); g.addCrime(n.x, 1.5); g.later(3, () => { if (v.act !== 'stand') return; this.say(v, SAY.mug); this.flee(n, v.x, v.z); this.flee(v, n.x, n.z, 35); g.stir(v.x, v.z, 14, 'fight', 5, n.id); }); return; }
          this.chase(n, v.x, v.z, 2.3); return; }
        if (this.along(n, speedOf[n.kind] * n.pace * (n.goal === 'gawk' ? 1.5 : n.goal === 'search' ? 1.9 : 1))) this.arrive(n); return;
    }
  }
  /** follows the path; true when there */
  along(n: Npc, v: number) {
    if (!n.path.length) return true; const [x, z] = n.path[0], dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz), last = n.path.length === 1; if (d < (last ? 0.25 : 0.7)) { n.path.shift(); n.stuck = 0; return !n.path.length; }
    if (!last && this.waits(n, x, z)) { n.pose = 'idle'; n.face = yawOf(dx, dz); n.bestAt = this.g.t; return false; }
    if (d < n.best - 0.4 || d > n.best + 3) { n.best = d; n.bestAt = this.g.t; } else if (this.g.t - n.bestAt > 3.5) { n.bestAt = this.g.t; n.best = 1e9; n.stuck = 2; }
    n.pose = v > 2.6 ? 'run' : 'walk'; const indoors = last && n.goal === 'home', got = this.go(n, dx / d, dz / d, Math.min(v * TICK, d), indoors); if (got < v * TICK * 0.3 || n.stuck >= 2) { n.stuck += TICK; if (n.stuck > 1.2) { n.stuck = 0; if (last && !indoors) { n.path.shift(); return !n.path.length; } if (this.g.rng.chance(0.6)) { const k = this.g.rng.chance(0.5) ? 3.2 : -3.2, ax = n.x - (dz / d) * k, az = n.z + (dx / d) * k; n.path.unshift([ax, az], [ax + (dx / d) * 3, az + (dz / d) * 3]); return false; } // round whatever it is
      const s = this.g.city.spot(n.x, n.z); n.path.unshift([s.x + this.g.rng.range(-0.6, 0.6), s.z + this.g.rng.range(-0.6, 0.6)]); if (n.path.length > 25) { n.path = []; if (n.goal !== 'home') return true; this.goHome(n, true); return false; } } } else n.stuck = Math.max(0, n.stuck - TICK);
    return false;
  }
  /** at the curb while a car is coming */
  private waits(n: Npc, x: number, z: number) { if (n.act === 'flee' || Math.abs(x - n.x) > 2 || Math.abs(z - n.z) < 4) return false; const a = AVES.find(q => Math.abs(Math.abs(n.z - q.z) - AVE.lane) < 1.3 && Math.sign(z - n.z) === Math.sign(q.z - n.z)); if (!a) return false; return this.g.cars.list.some(c => !c.path && Math.abs(c.z - a.z) < 5 && c.v > 1 && (n.x - c.x) * c.dir > -2 && (n.x - c.x) * c.dir < c.v * 2.2 + 3); }
  /** straight at somebody, or round the houses when they are out of sight */
  chase(n: Npc, x: number, z: number, v: number) {
    const d = Math.hypot(x - n.x, z - n.z); if (d < 0.05) return; if (d < 30 && this.g.city.sees(n.x, 1, n.z, x, 1, z)) { n.path = []; n.pose = v > 2.6 ? 'run' : 'walk'; this.go(n, (x - n.x) / d, (z - n.z) / d, v * TICK); return; }
    if (!n.path.length || (this.g.tick + n.id) % 30 === 0) n.path = this.g.city.route(n.x, n.z, x, z, undefined, 1); this.along(n, v);
  }
  go(n: Npc, dx: number, dz: number, step: number, indoors = false) {
    const x = n.x, z = n.z; let sx = 0, sz = 0; if ((this.g.tick + n.id) % 2 === 0 || step > 0.08) this.near(n.x, n.z, 0.85, q => { if (q === n || q.act === 'dead' || q.act === 'down') return; const ex = n.x - q.x, ez = n.z - q.z, d = Math.hypot(ex, ez) || 0.01; const w = (0.85 - d) * 0.55; sx += (ex / d) * w - (ez / d) * w * 0.7; sz += (ez / d) * w + (ex / d) * w * 0.7; }); // a little to the side, so that two people pass each other
    const l = Math.hypot(sx, sz), cap = step * 0.9; if (l > cap) { sx *= cap / l; sz *= cap / l; } n.x += dx * step + sx; n.z += dz * step + sz; if (!indoors) this.keepOut(n); n.face = yawOf(dx, dz); return Math.hypot(n.x - x, n.z - z);
  }
  /** walls do not count while stepping out of, or into, a door */
  private keepOut(n: Npc) { if (n.goal === 'errand' && n.path.length === 1 && !n.aim) return; this.g.city.push(n, 0.28); if (n.kind !== 'guard') this.g.cars.push(n, 0.25); }
  private brawl(n: Npc) {
    const g = this.g, f = g.who(n.foe), stop = () => { n.foe = 0; if (n.kind === 'guard') n.act = 'guard'; else this.errand(n); };
    if (g.t < n.trip) { n.pose = 'down'; return; } if (!f || !f.up || g.t > n.until) return stop();
    if (f.id < 100) { for (const w of g.trips) if (w.until > g.t && !w.hit.has(n.id) && Math.hypot(w.x - n.x, w.z - n.z) < w.r) { w.hit.add(n.id); n.trip = g.t + w.secs; n.pose = 'down'; n.path = []; this.say(n, SAY.trip); g.emit({ k: 'hit', x: n.x, z: n.z }, n.x, n.z); return; } }
    const d = Math.hypot(f.x - n.x, f.z - n.z); if (g.police.eyes(n, f.id, f.x, f.z)) { n.seenAt = g.t; n.lost = [f.x, f.z]; } else if (g.t - n.seenAt > 3) { const at = n.lost; stop(); if (n.kind === 'cop') this.look(n, at[0], at[1], 'search'); return; } if (n.hp < 35 && f.id >= 100 && n.kind === 'civ') return this.flee(n, f.x, f.z, 40);
    if (d > 1.25) { this.chase(n, f.x, f.z, RUN[n.kind] * 0.98); return; } n.pose = n.kind === 'cop' ? 'beat' : 'fight'; n.face = yawOf(f.x - n.x, f.z - n.z); if (g.t > n.hitAt) { n.hitAt = g.t + (n.kind === 'cop' ? 0.95 : 1.05); if (g.rng.chance(0.75)) g.hurt(f.id, n.kind === 'cop' ? 13 : n.kind === 'guard' ? 15 : 8, n); if (g.tick % 3 === 0) g.stir(n.x, n.z, 14, 'fight', 5, n.id); }
  }
}
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0; return Math.hypot(ax + dx * t - px, az + dz * t - pz); }
export const poseId = (n: Npc) => POSE[n.pose];
export const roadAt = (x: number, z: number) => AVES.some(a => Math.abs(z - a.z) < AVE.road) || STREETS.some(s => Math.abs(x - s.x) < 4);
