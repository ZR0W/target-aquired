// What players can do: walk, talk, shove, make noise and trouble, climb, shoot.
import { FLIPS, NOISE, PLAYER, PROP_USE, RIFLE, STANDS, TICK, clamp, throwFar, yawOf, type ActKind, type Pose, type Role } from '../shared/defs.ts';
import { dress, type Outfit } from '../shared/looks.ts';
import { stepBody, newBody, type Body, type Cmd } from '../shared/move.ts';
import type { Mode } from '../shared/protocol.ts';
import type { Game } from './game.ts';
import { SHAPE, carRay } from '../shared/road.ts';
import type { Car } from './cars.ts';
import { SAY } from './lines.ts';
import { OPEN, segDist, type Npc } from './people.ts';

export interface Player {
  id: number; name: string; role: Role; color: number; look: Outfit; c: Body; cmds: Cmd[]; ack: number; hp: number; cash: number; wanted: number; known: number; crowd: number; mode: Mode; until: number; from: number; hurtAt: number;
  slide: { a: [number, number, number]; b: [number, number, number]; roof: number } | null; raid: number; ready: number; coolAct: number; coolScene: number; coolNoise: number; pose: Pose; poseUntil: number; connected: boolean; kills: number; /** seconds of the clock: warned by the police until, next stir while being chased, hunted on the roofs until */ warned: number; bumped: number; fuss: number; heat: number; watched: boolean; cover: boolean; stalls: number; ruckus: number; beaten: number;
}
const STALL = { timid: 4, curious: 10, hot: 3.5, greedy: 5.5, brave: 7.5 };
export class Players {
  private g: Game; constructor(g: Game) { this.g = g; }
  make(id: number, name: string, role: Role, color: number): Player {
    const g = this.g, p: Player = { id, name, role, color, look: dress(g.rng, 'player', [3, 1, 2, 4, 8, 9, 1, 10][color % 8]), c: newBody(0, 0, 0), cmds: [], ack: 0, hp: PLAYER.hp, cash: 100, wanted: 0, known: 0, crowd: 0, mode: 'walk', until: 0, from: 0, hurtAt: -99, slide: null, raid: 0, ready: 0, coolAct: 0, coolScene: 0, coolNoise: 0, pose: 'idle', poseUntil: 0, connected: true, kills: 0, warned: 0, bumped: 0, fuss: 0, heat: 0, watched: false, cover: false, stalls: 0, ruckus: 0, beaten: 0 };
    this.place(p); return p;
  }
  place(p: Player) { const g = this.g, mid = g.rng.range(-90, 90); if (p.role === 'sniper') { const near = [...g.city.roofs].sort((a, b) => Math.abs(a.x0 - mid) - Math.abs(b.x0 - mid)); this.onRoof(p, g.rng.pick(near.slice(0, 4)).id); } else { const s = g.city.spot(mid, 0, true); Object.assign(p.c, { x: s.x + g.rng.range(-1, 1), z: s.z, y: 0, roof: -1 }); g.city.push(p.c, 0.35); } p.raid = 0; }
  private onRoof(p: Player, id: number) { const r = this.g.city.roofs[id]; Object.assign(p.c, { x: r.stair.x, z: r.stair.z, y: r.y, roof: id }); }
  setRole(p: Player, role: Role) { if (p.role === role) return; this.g.police.forget(p); p.role = role; p.mode = 'walk'; p.slide = null; p.hp = PLAYER.hp; this.place(p); this.g.dirty = true; }
  strike(p: Player, pose: Pose, secs: number) { p.pose = pose; p.poseUntil = this.g.t + secs; }

  step(p: Player) {
    const g = this.g, t = g.t; if (p.hp < PLAYER.hp && t - p.hurtAt > 7) p.hp = Math.min(PLAYER.hp, p.hp + 5 * TICK);
    if (p.mode === 'walk') {
      let n = Math.min(p.cmds.length, p.cmds.length > 6 ? 3 : p.cmds.length > 2 ? 2 : 1); while (n--) { const c = p.cmds.shift()!; stepBody(p.c, c, g.city, p.role, g.pace, false, g.cars.list); p.ack = c.s; }
      if (p.poseUntil < t) p.pose = p.role === 'sniper' && !p.c.moving ? 'aim' : p.c.crouch && !p.c.moving ? 'crouch' : !p.c.moving || !p.connected ? 'idle' : p.c.running ? 'run' : 'walk';
      if (!p.connected) p.c.moving = p.c.running = false;
    } else {
      if (p.cmds.length) { const c = p.cmds[p.cmds.length - 1]; p.c.yaw = c.yaw; p.c.pitch = c.pitch; p.ack = c.s; p.cmds.length = 0; }
      if (t >= p.until) { if (p.slide) { p.c.x = p.slide.b[0]; p.c.y = p.slide.b[1]; p.c.z = p.slide.b[2]; p.c.roof = p.slide.roof; p.slide = null; if (p.heat > t) { if (p.c.roof >= 0) { p.raid = t + 24; g.note(p.id, 'They know your face. The police follow you to this roof.', true); } else p.known = p.heat; } } if (p.mode === 'down') { p.hp = PLAYER.hp; p.hurtAt = -99; if (p.role === 'ground') { const s = g.city.spot(p.c.x + (g.rng.chance(0.5) ? 35 : -35), p.c.z, true); p.c.x = s.x; p.c.z = s.z; } else { const old = p.c.roof, far = g.city.roofs.filter(r => r.id !== old); this.onRoof(p, g.rng.pick(far).id); } } p.mode = 'walk'; p.pose = 'idle'; p.poseUntil = 0; }
    }
    if (p.raid && p.mode !== 'down' && t > p.raid) { p.raid = 0; if (p.c.roof >= 0 && p.mode === 'walk') { g.note(p.id, 'The police came up the stairs and got you.', true); this.down(p); } }
  }
  down(p: Player) { const g = this.g; g.police.forget(p); p.mode = 'down'; p.from = g.t; p.until = g.t + 13; p.pose = 'down'; p.hp = 0; p.beaten++; p.slide = null; p.raid = 0; p.poseUntil = 0; g.noteAll(`${p.name} is down for a while.`, true); }
  hurt(p: Player, dmg: number) { if (p.mode !== 'walk') return; p.hp -= dmg * (this.g.has('coat') ? 0.67 : 1); p.hurtAt = this.g.t; this.g.emit({ k: 'hit', x: p.c.x, z: p.c.z }, p.c.x, p.c.z); if (p.hp <= 0) this.down(p); }

  /** what it costs to put a bullet in the wrong person */
  punish(p: Player, x: number, z: number) {
    const g = this.g, c = g.contracts; p.heat = g.t + RIFLE.heat; p.ready = Math.max(p.ready, g.t + 7); if (p.c.roof >= 0) p.raid = Math.min(p.raid || Infinity, g.t + RIFLE.badRaid); if (c.phase === 'hunt') c.left = Math.max(20, c.left - RIFLE.fine);
    g.people.alarm(14); g.police.call(x, z, 0, 6); g.cars.respond(x, z, null); g.note(p.id, `Your hands shake, and the police are already on the stairs. ${RIFLE.fine} seconds lost.`, true); g.dirty = true;
  }

  // ---------- roofs ----------
  climb(p: Player) {
    const g = this.g, c = p.c; if (p.role !== 'sniper' || p.mode !== 'walk') return; const go = (secs: number, b: [number, number, number], roof: number) => { p.slide = { a: [c.x, c.y, c.z], b, roof }; p.mode = 'stairs'; p.from = g.t; p.until = g.t + secs; p.raid = 0; };
    if (c.roof < 0) { const d = g.city.roofs.find(r => { const q = g.city.doors[r.door]; return Math.hypot(q.x + q.nx * 0.8 - c.x, q.z + q.nz * 0.8 - c.z) < 2.4; }); if (d) go(2, [d.stair.x, d.y, d.stair.z], d.id); return; }
    const r = g.city.roofs[c.roof];
    if (Math.hypot(r.stair.x - c.x, r.stair.z - c.z) < 2.6) { const d = g.city.doors[r.door]; go(2, [d.x + d.nx, 0, d.z + d.nz], -1); }
  }

  // ---------- the rifle ----------
  fire(p: Player, yaw: number, pitch: number, rt: number) {
    const g = this.g; if (p.role !== 'sniper' || p.mode !== 'walk' || g.t < p.ready) return; p.ready = g.t + RIFLE.reload * (g.has('bolt') ? 0.66 : 1);
    const o: [number, number, number] = [p.c.x, p.c.y + (p.c.crouch ? 1.1 : PLAYER.eye), p.c.z], cp = Math.cos(pitch), d = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], back = clamp(Math.round((g.t - rt) / TICK), 0, 17); let best = g.city.ray(...o, d[0], d[1], d[2], 1200), hit: Npc | Player | null = null, car: Car | null = null;
    /** an upright cylinder; lying people are low and wide */
    const test = (x: number, z: number, y: number, tall: number, r: number) => { const fx = x - o[0], fz = z - o[2], a = d[0] * d[0] + d[2] * d[2], b = fx * d[0] + fz * d[2], c = fx * fx + fz * fz - r * r, q = b * b - a * c; if (q < 0 || a < 1e-9) return Infinity; const s = Math.sqrt(q), t0 = (b - s) / a, t1 = (b + s) / a, y0 = o[1] + d[1] * t0, y1 = o[1] + d[1] * t1; if (t1 < 0 || Math.min(y0, y1) > y + tall || Math.max(y0, y1) < y) return Infinity; if (y0 > y + tall) return (y + tall - o[1]) / d[1]; return Math.max(0, t0); };
    for (const c of g.cars.list) { const k = carRay(c, SHAPE[c.shape][2], o, d); if (k < best) { best = k; car = c; hit = null; } }
    for (const n of g.people.list) { if (n.act === 'dead') continue; const i = n.hist.length - 2 - back * 2, x = i >= 0 ? n.hist[i] : n.x, z = i >= 0 ? n.hist[i + 1] : n.z, low = n.act === 'down', k = test(x, z, 0, low ? 0.5 : n.pose === 'sit' || n.pose === 'cower' ? 1.3 : (n.look.tall / 100) * 1.86, low ? 0.6 : 0.33); if (k < best) { best = k; hit = n; car = null; } }
    for (const q of g.players.values()) if (q !== p && q.mode !== 'stairs' && q.mode !== 'hide') { const k = test(q.c.x, q.c.z, q.c.y, q.mode === 'down' ? 0.5 : 1.85, 0.33); if (k < best) { best = k; hit = q; car = null; } }
    const e: [number, number, number] = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], quiet = g.count('suppressor'); g.emit({ k: 'shot', a: o, b: e, hit: hit ? 1 : car ? 2 : 0, quiet: quiet > 0 }, 0, 0, true);
    if (p.c.roof >= 0 && !p.raid) p.raid = g.t + RIFLE.raid + 12 * quiet + (g.has('lookout') ? 20 : 0);
    if (e[1] < 6 && best < 1199) { g.addCrime(e[0], 5); g.stir(e[0], e[2], RIFLE.scare * 0.65 ** quiet, 'shot', 14, p.id); }
    if (car) g.cars.hit(car, RIFLE.car, p);
    if (hit && 'temper' in hit) { const n = hit; const was = n.id === g.contracts.target; g.people.kill(n); g.stir(n.x, n.z, 22, 'body', 70, was ? 0 : p.id); g.contracts.shot(n, p.id); if (!was && n.kind !== 'thug' && n.kind !== 'guard' && !g.over) this.punish(p, n.x, n.z); } else if (hit) { g.noteAll(`${p.name} hit ${(hit as Player).name}!`, true); const q = hit as Player; this.down(q); this.punish(p, q.c.x, q.c.z); }
  }

  // ---------- on the street ----------
  act(p: Player, k: ActKind, id: number) {
    const g = this.g, pe = g.people; if (p.mode === 'hide') { if (k === 'use') { p.until = g.t; g.emit({ k: 'crash', x: p.c.x, z: p.c.z }, p.c.x, p.c.z); } return; } if (p.mode !== 'walk' || g.t < p.coolAct) return; if (k === 'roof') { this.climb(p); return; } if (p.c.roof >= 0) return; p.coolAct = g.t + (k === 'punch' ? 0.42 : 0.5);
    if (k === 'whistle' || k === 'throw') return this.noise(p, k);
    if (k === 'scene') { if (g.t < p.coolScene) return g.note(p.id, 'Nobody is listening yet.'); p.coolScene = g.t + 9; this.strike(p, 'wave', 5); g.emit({ k: 'say', id: p.id, s: g.rng.pick(SAY.scene) }, p.c.x, p.c.z); g.stir(p.c.x, p.c.z, 34, 'scene', 9, p.id); p.ruckus++; g.police.offence(p, p.c.x, p.c.z, 0.3); return; }
    if (k === 'use') return this.use(p, id);
    if (k === 'car') return this.bash(p);
    if (k === 'punch') this.strike(p, 'fight', 0.4); const n = pe.byId.get(id); if (!n || Math.hypot(n.x - p.c.x, n.z - p.c.z) > PLAYER.reach + 0.6 || n.act === 'dead') return; if (n.act === 'down') { if (k === 'talk') g.note(p.id, 'Out cold.'); return; }
    p.c.yaw = yawOf(n.x - p.c.x, n.z - p.c.z); const free = OPEN.has(n.act) || n.act === 'vendor', me: [number, number] = [p.c.x, p.c.z], T = n.temper, r = g.rng, unseen = (n.kind === 'cop' || n.kind === 'guard') && k === 'punch' && n.act !== 'fight' && !g.police.sees(n, p), bother = (v: number) => g.contracts.bother(n, v), hostile = k === 'shove' || k === 'intimidate' || k === 'punch';
    if (unseen) { pe.knock(n, 999, p.id); n.until = g.t + 28; p.ruckus++; g.police.offence(p, n.x, n.z, 1); g.note(p.id, 'Out cold. Get away before somebody finds him.'); return; } // from behind
    if (hostile) { p.ruckus++; g.emit({ k: 'hit', x: n.x, z: n.z }, n.x, n.z); g.police.offence(p, n.x, n.z, k === 'punch' ? 1.6 : 1); g.people.alarm(k === 'punch' ? 5 : 2); if (k !== 'punch') g.stir(n.x, n.z, 9, 'fight', 3, p.id); }
    if (n.kind === 'boss') { if (k === 'talk') { this.strike(p, 'talk', 1.5); return g.boss.chat(p); } if (k === 'punch') pe.knock(n, 26, p.id); if (k === 'shove') { const l = Math.hypot(n.x - me[0], n.z - me[1]) || 1; n.x += ((n.x - me[0]) / l) * 1.2; n.z += ((n.z - me[1]) / l) * 1.2; g.city.push(n, 0.28); } if (hostile) g.boss.scare(p); else pe.say(n, SAY.bossBusy); return; }
    if (n.kind === 'guard' && k === 'bribe') { if (p.cash < PLAYER.guardBribe) return g.note(p.id, `A bodyguard wants $${PLAYER.guardBribe}.`); p.cash -= PLAYER.guardBribe; return g.boss.payOff(n); }
    if (n.kind === 'guard') { pe.say(n, SAY.guard); if (hostile) { pe.fight(n, p.id, 11); if (k === 'punch') pe.knock(n, 34, p.id); } return; }
    if (n.kind === 'cop') { if (k === 'bribe') { if (p.cash < PLAYER.copBribe) return g.note(p.id, `The police want $${PLAYER.copBribe}.`); p.cash -= PLAYER.copBribe; g.police.forget(p); pe.say(n, SAY.copPaid); pe.errand(n); } else if (hostile) { g.police.offence(p, n.x, n.z, 1); if (k === 'punch') pe.knock(n, 26, p.id); } else { pe.say(n, SAY.copBeat); } return; }
    if (k === 'punch') { bother(55); pe.knock(n, 34, p.id); g.stir(n.x, n.z, 26, 'fight', 7, p.id); return; }
    if (n.kind === 'vendor' || n.kind === 'thug') { if (hostile) { pe.say(n, SAY.annoyed); pe.fight(n, p.id, 10); } else pe.say(n, n.kind === 'vendor' ? SAY.sell : SAY.stall.hot); return; }
    if (k === 'talk') {
      if (!free) return; this.strike(p, 'talk', 1.5); g.emit({ k: 'say', id: p.id, s: r.pick(SAY.talk) }, p.c.x, p.c.z); bother(14); p.stalls++; if (n.busy > g.t && n.mate === -p.id) { pe.say(n, SAY.refuse); if (T === 'hot') { pe.say(n, SAY.annoyed); pe.fight(n, p.id, 9); } else pe.errand(n); return; } // the same trick does not work twice in a row
      n.busy = g.t + 30; const s = STALL[T] * r.range(0.8, 1.25) * (g.has('tongue') ? 1.7 : 1); pe.stand(n, s, 'talk', me); n.mate = -p.id; pe.say(n, SAY.stall[T]); if (T === 'hot' && r.chance(0.3)) g.later(s * 0.8, () => { if (n.act === 'stand') { pe.say(n, SAY.annoyed); pe.fight(n, p.id, 8); } }); return;
    }
    if (k === 'bribe') { if (p.cash < PLAYER.bribe) return g.note(p.id, `That takes $${PLAYER.bribe}.`); if (!free) return; if (T === 'greedy' || (T === 'curious' && r.chance(0.7))) { p.cash -= PLAYER.bribe; n.act = 'follow'; n.foe = p.id; n.until = g.t + (T === 'greedy' ? 28 : 14); n.path = []; bother(5); pe.say(n, SAY.bribed); } else if (T === 'hot' && r.chance(0.5)) { bother(20); pe.say(n, SAY.annoyed); pe.fight(n, p.id, 9); } else { bother(12); pe.say(n, SAY.refuse); if (T === 'timid') pe.flee(n, ...me, 35); } return; }
    if (k === 'shove') { bother(28); const l = Math.hypot(n.x - me[0], n.z - me[1]) || 1; n.x += ((n.x - me[0]) / l) * 0.7; n.z += ((n.z - me[1]) / l) * 0.7; g.city.push(n, 0.28); if (T === 'hot' || (T === 'brave' && r.chance(0.5))) { pe.say(n, SAY.annoyed); pe.fight(n, p.id, 11); } else if (T === 'timid') { pe.say(n, SAY.flee); pe.flee(n, ...me, 50); } else if (T === 'greedy') { pe.say(n, SAY.police); g.police.call(n.x, n.z, p.id); pe.errand(n); } else pe.stand(n, 3, 'argue', me); return; }
    bother(42); // intimidate
    if (T === 'hot') { pe.say(n, SAY.annoyed); pe.fight(n, p.id, 13); } else if (T === 'brave') { pe.say(n, SAY.police); g.police.call(n.x, n.z, p.id, 2); pe.stand(n, 4, 'argue', me); } else if (T === 'greedy') { pe.say(n, SAY.mug); if (!n.bag) { n.bag = true; p.cash += 15; g.note(p.id, 'They gave you $15.'); } pe.flee(n, ...me, 50); } else { pe.say(n, SAY.flee); pe.flee(n, ...me, T === 'timid' ? 85 : 45); }
  }
  /** a whistle where you stand, or something thrown where you look: heads turn that way, and the nearest policemen go and see */
  private noise(p: Player, k: 'whistle' | 'throw') {
    const g = this.g, c = p.c; if (g.t < p.coolNoise) return; p.coolNoise = g.t + NOISE.cool; if (k === 'whistle') { g.emit({ k: 'call', x: c.x, z: c.z }, c.x, c.z); g.people.hear(c.x, c.z, NOISE.whistle); return; }
    const dx = -Math.sin(c.yaw), dz = -Math.cos(c.yaw), far = Math.max(0.5, Math.min(throwFar(c.pitch), g.city.ray(c.x, 1.7, c.z, dx, 0, dz, NOISE.reach) - 0.4)), x = c.x + dx * far, z = c.z + dz * far; this.strike(p, 'fight', 0.35); g.emit({ k: 'toss', x: c.x, z: c.z, to: [x, z] }, c.x, c.z); g.later(0.6, () => { g.emit({ k: 'glass', x, z }, x, z); g.people.hear(x, z, NOISE.throw); });
  }
  /** fists and boots on a car */
  private bash(p: Player) { const g = this.g, c = g.cars.near(p.c.x, p.c.z, 1.6); if (!c) return; this.strike(p, 'fight', 0.4); p.c.yaw = yawOf(c.x - p.c.x, c.z - p.c.z); g.cars.hit(c, 9, p); g.stir(c.x, c.z, 16, 'fight', 4, p.id); g.police.offence(p, c.x, c.z, 1); }
  private use(p: Player, id: number) {
    const g = this.g, i = g.city.items[id]; if (!i || !PROP_USE[i.kind] || Math.hypot(i.x - p.c.x, i.z - p.c.z) > PLAYER.reach + 0.6 || g.city.flipped.has(id)) return; this.strike(p, 'loot', 0.6);
    if (i.kind === 'hydrant') { if (g.water.has(id)) { g.water.delete(id); g.stirs = g.stirs.filter(s => s.kind !== 'water' || s.x !== i.x || s.z !== i.z); } else { g.water.add(id); g.stir(i.x, i.z, 9, 'water', 1e6, p.id); g.trips.push({ x: i.x, z: i.z, r: 2.4, secs: 2, until: g.t + 60, hit: new Set() }); g.people.alarm(2); g.stir(i.x, i.z, 14, 'mess', 4, p.id); g.police.offence(p, i.x, i.z, 0.8); p.ruckus++; } g.dirty = true; return; }
    if (i.kind === 'phone') { g.police.call(i.x, i.z, 0, 3); g.note(p.id, 'Police are on their way to this corner.'); return; }
    if (i.kind === 'dumpster') { if (g.police.onto(p)) return g.note(p.id, 'They are looking right at you. Get out of sight first.', true); p.mode = 'hide'; p.from = g.t; p.until = g.t + 25; p.c.moving = p.c.running = false; return; }
    if (!FLIPS.includes(i.kind)) return; const tall = i.kind === 'scaffold', big = STANDS.includes(i.kind) || tall, out = this.roadside(i.x, i.z, STANDS.includes(i.kind)), far = STANDS.includes(i.kind) ? out.far : out.lane ? 1.4 : 1.2; g.city.flipped.add(id); const x = i.x + out.dx * far, z = i.z + out.dz * far; g.thrown.set(id, [x, z]); if (big && !tall) g.wrecks.push({ x, z, until: g.t + 60 }); g.trips.push({ x, z, r: tall ? 2.3 : big ? 1.7 : 1.2, secs: tall ? 4.5 : big ? 3 : 2, until: g.t + (tall ? 25 : 40), hit: new Set() }); g.people.alarm(big ? 7 : 2); g.emit({ k: 'crash', x, z }, x, z); g.cars.crush(x, z, i.kind === 'barrel' ? 65 : big ? 50 : 15, p); g.dirty = true; p.ruckus++; g.stir(x, z, big ? 38 : 18, 'mess', big ? 45 : 15, p.id); g.police.offence(p, i.x, i.z, big ? 2.4 : 0.6);
    const v = g.people.list.find(n => n.kind === 'vendor' && n.stand === id && n.act === 'vendor'); if (v) { g.people.say(v, SAY.vendor); g.people.fight(v, p.id, 12); }
  }
  /** which way the road is, and how far to push something so that it lands in the lane */
  private roadside(x: number, z: number, walk: boolean) { const c = this.g.city, s = c.spot(x, z, walk), lane = c.edges[s.e].lane > 0, k = lane ? -1 : 1, dx = (x - s.x) * k, dz = (z - s.z) * k, l = Math.hypot(dx, dz) || 1, ave = Math.abs(dz) > Math.abs(dx); return { dx: dx / l, dz: dz / l, far: ave ? 4 : 2.4, lane }; }
}
export { segDist };
