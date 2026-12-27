// Corrupt police: they chase whoever they catch making trouble, lose sight of them, take money, and beat people for nothing.
import { districtOf } from '../shared/city.ts';
import { COVER, FOV, NOISE, TICK, notices, sight } from '../shared/defs.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import { OPEN, type Npc } from './people.ts';
import type { Player } from './players.ts';

const CHASE = 9, PACK = 4;
export class Police {
  private g: Game; constructor(g: Game) { this.g = g; }
  private cops(f: (n: Npc) => void) { for (const n of this.g.people.list) if (n.kind === 'cop' && n.act !== 'dead' && n.act !== 'down') f(n); }
  /** how far somebody can follow this person with their eyes: a crowd, the dark and crouching all help */
  range(foe: number) { const p = this.g.players.get(foe); return !p ? 28 : Math.min(this.hidden(p) ? 6 : 99, sight(this.g.city.light(p.c.x, p.c.z), p.c.crouch)); }
  /** at least four people around, and not running */
  hidden(p: Player) { return p.crowd >= 4 && !p.c.running; }
  /** whether this person can see somebody: which way they look, walls, buses, light, crowds, and what is ducked behind */
  eyes(n: Npc, foe: number, x: number, z: number) { const p = this.g.players.get(foe), d = Math.hypot(n.x - x, n.z - z), on = n.act === 'fight' && n.foe === foe; return notices(n.yaw, x - n.x, z - n.z, this.range(foe) * (on ? 1.25 : 1), !!p?.c.crouch, on ? FOV.chase : FOV.front) && this.g.city.sees(n.x, 1.6, n.z, x, 1.4, z) && !this.g.cars.hides(n.x, 1.6, n.z, x, 1.4, z) && !(p && d > 2.5 && this.g.city.cover(x, z, n.x, n.z, p.c.crouch)); }
  sees(n: Npc, p: Player) { return p.mode === 'walk' && p.c.roof < 0 && this.eyes(n, p.id, p.c.x, p.c.z); }
  /** whoever is after this player and would see them slip out of sight */
  onto(p: Player) { return this.g.people.list.some(n => n.foe === p.id && n.act === 'fight' && n.trip < this.g.t && this.eyes(n, p.id, p.c.x, p.c.z)); }
  private after(n: Npc, p: Player) {
    if (n.act === 'fight' && n.foe === p.id) { p.wanted = CHASE; n.until = this.g.t + 30; return; } let k = 0; for (const q of this.g.people.list) if (q.kind === 'cop' && q.act === 'fight' && q.foe === p.id) k++; if (k >= PACK) return; // the rest keep their corners
    p.wanted = CHASE; this.g.people.say(n, SAY.cop); this.g.people.fight(n, p.id, 30); this.g.emit({ k: 'whistle', x: n.x, z: n.z }, n.x, n.z);
  }

  /** a player did something. For something small the police who see it give one warning; otherwise they give chase, and others nearby come to look */
  offence(p: Player, x: number, z: number, bad: number) {
    const g = this.g, saw: [number, Npc][] = []; g.addCrime(x, bad); if (bad >= 1) p.known = g.t + 25;
    this.cops(n => { const d = Math.hypot(n.x - x, n.z - z); if (d < 34 && n.trip < g.t && this.sees(n, p)) saw.push([d, n]); else if (OPEN.has(n.act) && n.trip < g.t && (d < (bad >= 1 ? 22 : 11) || (d < 45 && g.rng.chance(bad >= 1 ? 0.35 : 0.1)))) g.people.look(n, x, z, 'search'); }); saw.sort((a, b) => a[0] - b[0]);
    if (bad < 1 && p.wanted <= 0 && p.warned < g.t) { const n = saw.find(q => OPEN.has(q[1].act))?.[1]; if (n) { p.warned = g.t + 30; n.talkAt = 0; g.people.say(n, SAY.copWarn); g.people.stand(n, 7, 'argue', [p.c.x, p.c.z]); g.note(p.id, 'The police saw that. Once more and they come after you.', true); } return false; }
    for (const [, n] of saw) this.after(n, p); if (saw.length || bad >= 2) g.cars.respond(x, z, saw.length ? p : null); return saw.length > 0;
  }
  /** somebody asks for the police: the nearest go there */
  call(x: number, z: number, by: number, many = 1) { const p = this.g.players.get(by); if (p) p.known = this.g.t + 35; const c: [number, Npc][] = []; this.cops(n => { if (OPEN.has(n.act)) c.push([Math.hypot(n.x - x, n.z - z), n]); }); c.sort((a, b) => a[0] - b[0]); for (const [d, n] of c.slice(0, many)) if (d < 90) this.g.people.look(n, x, z, 'search'); }
  forget(p: Player) { p.wanted = 0; p.known = 0; for (const n of this.g.people.list) if (n.foe === p.id) { n.foe = 0; if (n.act === 'fight') { if (n.kind === 'guard') n.act = 'guard'; else this.g.people.errand(n); } } }

  step() {
    const g = this.g; if (g.tick % 6) return; const dt = TICK * 6;
    for (const p of g.players.values()) {
      p.crowd = 0; if (p.c.roof < 0) g.people.near(p.c.x, p.c.z, 5.5, n => { if (n.kind !== 'cop' && n.act !== 'dead' && n.act !== 'down' && n.act !== 'fight') p.crowd++; });
      p.cover = p.c.crouch && p.c.roof < 0 && g.city.items.some(i => { const c = COVER[i.kind]; return !!c && Math.abs(i.x - p.c.x) < 3 && Math.hypot(i.x - p.c.x, i.z - p.c.z) < c[0] + 0.9 && !g.city.flipped.has(i.id); });
      p.watched = false; if (p.role === 'ground' && p.mode === 'walk') this.cops(n => { if (!p.watched && n.trip < g.t && this.sees(n, p)) p.watched = true; });
      if (p.mode === 'walk' && p.c.roof < 0 && p.c.running) g.people.near(p.c.x, p.c.z, NOISE.run, n => { if (n.kind === 'cop' && !n.foe && !this.sees(n, p)) g.people.glance(n, p.c.x, p.c.z, 1.6); }); // running feet
      if (p.mode === 'hide' && p.wanted > 0) { p.wanted -= dt * 3; if (p.wanted <= 0) { this.forget(p); g.note(p.id, 'You lost them.'); } }
      if (p.wanted > 0 && p.mode === 'walk' && p.c.running && g.t > p.fuss) { p.fuss = g.t + 1.3; g.stir(p.c.x, p.c.z, 14, 'chase', 1.3, p.id); }
      if (p.mode !== 'walk' || (p.wanted <= 0 && p.known < g.t)) continue; let seen = false;
      this.cops(n => { if (n.trip < g.t && (p.wanted > 0 || (OPEN.has(n.act) && Math.hypot(n.x - p.c.x, n.z - p.c.z) < 16)) && (OPEN.has(n.act) || n.foe === p.id) && this.sees(n, p)) { seen = true; this.after(n, p); } });
      if (!seen && p.wanted > 0) { p.wanted -= dt * (this.hidden(p) || p.cover ? 2.5 : 1) * (g.has('badge') ? 2 : 1); if (p.wanted <= 0) { let told = false; for (const n of g.people.list) if (n.kind === 'cop' && n.foe === p.id && !told) { told = true; g.people.say(n, SAY.copLost); } this.forget(p); g.note(p.id, 'You lost them.'); } }
    }
    this.cops(n => { // nothing has to happen for them to pick on somebody
      if (n.mean > g.t || n.act !== 'walk' || n.goal !== 'errand') return; const c = g.crime[districtOf(n.x)]; n.mean = g.t + g.rng.range(80, 220) * (1.2 - c / 130); let v: Npc | null = null, d0 = 9; g.people.near(n.x, n.z, 9, (q, d) => { if (q.kind === 'civ' && OPEN.has(q.act) && d < d0 && q.id !== g.contracts.target) { d0 = d; v = q; } });
      const prey = [...g.players.values()].find(p => p.role === 'ground' && p.mode === 'walk' && Math.hypot(p.c.x - n.x, p.c.z - n.z) < 5 && this.sees(n, p)); if (prey && g.rng.chance(0.15)) { this.after(n, prey); return; }
      if (v) { const q = v as Npc; g.people.say(n, SAY.copBeat); g.people.say(q, SAY.victim); g.people.stand(q, 5, 'cower', [n.x, n.z]); g.people.fight(n, q.id, 6); g.stir(n.x, n.z, 15, 'fight', 7, n.id); }
    });
  }
}
