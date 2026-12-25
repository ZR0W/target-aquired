// The run: who the target is, what the players are told, failures, and the vote for an upgrade.
import { corner, DISTRICTS, districtOf } from '../shared/city.ts';
import { MAX_FAILS, STACKS, TEMPERS, TICK, type Temper, type Upgrade } from '../shared/defs.ts';
import { describe, dress, lines, lookalike, type Outfit } from '../shared/looks.ts';
import { upgradeList, type Contract } from '../shared/protocol.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import type { Npc } from './people.ts';

export class Contracts {
  phase: 'brief' | 'hunt' | 'vote' = 'brief'; left = 9; n = 0; kills = 0; fails = 0; /** 0 while the target is indoors, or the boss in the car */ target = 0; district = 1; boss = false;
  choices: Upgrade[] = []; votes = new Map<number, number>(); private g: Game; private look: Outfit | null = null; private temper: Temper = 'timid'; private nerve = 0; private back = 0; private tip = ''; private tipAt = 0; private nextTip = 0;
  constructor(g: Game) { this.g = g; }
  tell(s: string) { this.tip = s; this.tipAt = this.g.t; this.g.dirty = true; }
  view(): Contract | null { return this.phase !== 'hunt' || !this.look ? null : { n: this.n, boss: this.boss, lines: this.boss ? [...lines(this.look), this.g.boss.foot ? 'on foot, with bodyguards' : 'in a long white car with four bodyguards'] : lines(this.look), temper: this.temper, left: Math.ceil(this.left), tip: this.tip, tipAge: Math.round(this.g.t - this.tipAt), car: this.boss ? this.g.boss.health : -1 }; }

  private begin() {
    const g = this.g, r = g.rng; this.n++; g.floor = g.floor.map(f => Math.min(65, f + 2)); this.phase = 'hunt'; this.boss = this.n % 4 === 0; this.left = (this.boss ? 420 : Math.max(150, 260 - this.n * 8)) + 45 * g.count('time'); this.nerve = 0; this.back = 0; this.nextTip = g.t + this.gap(); g.dirty = true;
    if (this.boss) { g.boss.start(); this.look = g.boss.look; this.temper = 'hot'; this.target = 0; const c = g.boss.car!; this.tell(`The boss is coming in from the ${c.dir > 0 ? 'west' : 'east'} end of ${corner(c.x, c.z).split(' & ')[0]}.`); return; }
    this.district = r.int(4); this.temper = r.pick(TEMPERS); do this.look = dress(r); while (this.g.people.list.some(q => describe(q.look) === describe(this.look!))); g.reads = new Set([describe(this.look)]);
    this.appear(); for (let k = 0; k < 2 + Math.min(4, Math.floor(this.n / 2)); k++) { const d = Math.max(0, Math.min(3, this.district + (k < 2 ? 0 : r.int(3) - 1))), q = g.people.emerge(r.pick(g.people.doors(d)), 'civ', undefined, lookalike(this.look, r)); q.errands = 7; }
  }
  private gap() { return this.g.has('informant') ? 35 : 70; }
  private appear() { const g = this.g, d = g.rng.pick(g.people.doors(this.district)), n = g.people.emerge(d, 'civ', this.temper, this.look!); n.hp = 160; this.target = n.id; this.nerve = 0; this.tell(`Just left a building near ${corner(d.x, d.z)}, ${DISTRICTS[this.district].name}.`); }
  /** the target has had enough attention: at 100 they get off the street */
  bother(n: Npc, by: number) { if (n.id !== this.target || this.boss) return; this.nerve += by; if (this.nerve < 100 || n.goal === 'home') return; const g = this.g; g.people.say(n, SAY.spook); const ds = g.people.doors(districtOf(n.x)).filter(d => { const q = Math.hypot(d.x - n.x, d.z - n.z); return q > 35 && q < 110; }); g.people.toDoor(n, g.rng.pick(ds.length ? ds : g.people.doors(this.district))); n.act = 'flee'; n.pose = 'run'; n.until = g.t + 60; g.noteAll('The target is spooked and running for cover!', true); }
  /** the target went through a door */
  indoors(_n: Npc) { this.target = 0; this.back = this.g.t + 14; this.district = Math.max(0, Math.min(3, this.district + (this.g.rng.chance(0.5) ? 1 : -1))); this.tell('Gone to ground. We will hear when they come out.'); }

  /** a shot killed somebody */
  shot(n: Npc, by: number) {
    const g = this.g, p = g.players.get(by); if (n.id === this.target) { this.kills++; if (p) p.kills++; const pay = 50 + (g.count('cash') ? 40 : 0); for (const q of g.players.values()) q.cash += pay; g.floor = g.floor.map(f => Math.min(65, f + 5)); g.crime = g.crime.map(c => Math.min(100, c + 5)); g.addCrime(n.x, 9); g.noteAll(`Target down. That makes ${this.kills}.`); this.finish(); this.vote(); return; }
    if (n.kind === 'civ' || n.kind === 'vendor') { g.addCrime(n.x, 14); this.fail(`That was a civilian: ${describe(n.look)}.`); } else { g.addCrime(n.x, n.kind === 'cop' ? 20 : 5); g.noteAll(n.kind === 'cop' ? 'A policeman is down. They will not like that.' : n.kind === 'guard' ? 'A bodyguard is down.' : 'One thug fewer. Not the target.'); }
  }
  private finish() { this.target = 0; this.look = null; this.g.reads = new Set(); if (this.boss) this.g.boss.end(); this.g.dirty = true; }
  fail(why: string) { this.fails++; this.g.dirty = true; this.g.noteAll(`${why} Failure ${this.fails} of ${MAX_FAILS}.`, true); if (this.fails >= MAX_FAILS) this.g.over = why; }
  escaped(why: string) { if (this.phase !== 'hunt') return; this.finish(); this.fail(why); this.phase = 'brief'; this.left = 10; }
  private vote() { const g = this.g; this.phase = 'vote'; this.left = 22; this.votes.clear(); this.choices = g.rng.shuffle(upgradeList.filter(u => (u !== 'fixer' || this.fails > 0) && (!g.has(u) || STACKS.includes(u)))).slice(0, 3); }
  cast(id: number, n: number) { if (this.phase !== 'vote' || !this.choices[n]) return; this.votes.set(id, n); this.g.dirty = true; if ([...this.g.players.values()].every(p => !p.connected || this.votes.has(p.id))) this.left = Math.min(this.left, 3); }
  private grant() { const c = [0, 0, 0]; for (const v of this.votes.values()) c[v]++; const top = Math.max(...c), u = this.g.rng.pick(this.choices.filter((_, i) => c[i] === top)); if (u) this.g.grant(u); this.choices = []; }

  step() {
    const g = this.g; if ((this.left -= TICK) <= 0) { if (this.phase === 'vote') { this.grant(); this.phase = 'brief'; this.left = 8; g.dirty = true; } else if (this.phase === 'brief') this.begin(); else { const n = g.people.byId.get(this.target); if (n && !this.boss) { n.errands = 0; } return this.escaped('Time ran out and the target is gone.'); } }
    if (this.phase !== 'hunt' || this.boss) return; this.nerve = Math.max(0, this.nerve - TICK * 1.2);
    if (!this.target) { if (g.t > this.back) this.appear(); return; } const n = g.people.byId.get(this.target); if (!n) { this.target = 0; this.back = g.t + 5; return; }
    if (g.t > this.nextTip) { this.nextTip = g.t + this.gap(); this.tell(`Seen a moment ago near ${corner(n.x, n.z)}.`); }
  }
}
