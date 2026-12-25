// Corrupt police: they chase whoever they catch making trouble, lose sight of them, take money, and beat people for nothing.
import { districtOf } from '../shared/city.ts';
import { TICK } from '../shared/defs.ts';
import type { Game } from './game.ts';
import { SAY } from './lines.ts';
import { OPEN, type Npc } from './people.ts';
import type { Player } from './players.ts';

const CHASE = 9;
export class Police {
  private g: Game; constructor(g: Game) { this.g = g; }
  private cops(f: (n: Npc) => void) { for (const n of this.g.people.list) if (n.kind === 'cop' && n.act !== 'dead' && n.act !== 'down') f(n); }
  /** how far somebody can follow this person with their eyes: walking in a crowd hides a player */
  range(n: Npc, foe: number) { const p = this.g.players.get(foe); return !p ? 28 : this.hidden(p) ? 6 : n.kind === 'cop' ? 32 : 24; }
  /** at least four people around, and not running */
  hidden(p: Player) { return p.crowd >= 4 && !p.c.running; }
  private sees(n: Npc, p: Player) { const d = Math.hypot(n.x - p.c.x, n.z - p.c.z); return p.mode === 'walk' && p.c.roof < 0 && d < this.range(n, p.id) && this.g.city.sees(n.x, 1.6, n.z, p.c.x, 1.4, p.c.z); }
  private after(n: Npc, p: Player) { p.wanted = CHASE; if (n.act === 'fight' && n.foe === p.id) { n.until = this.g.t + 30; return; } this.g.people.say(n, SAY.cop); this.g.people.fight(n, p.id, 30); this.g.emit({ k: 'whistle', x: n.x, z: n.z }, n.x, n.z); }

  /** a player did something. Police who saw it give chase, others nearby come to look */
  offence(p: Player, x: number, z: number, bad: number) {
    const g = this.g; g.addCrime(x, bad); p.known = g.t + 25; let seen = false;
    this.cops(n => { const d = Math.hypot(n.x - x, n.z - z); if (d < 34 && this.sees(n, p)) { this.after(n, p); seen = true; } else if (d < 60 && OPEN.has(n.act) && g.rng.chance(0.4)) g.people.look(n, x, z, 'search'); }); return seen;
  }
  /** somebody asks for the police: the nearest go there */
  call(x: number, z: number, by: number, many = 1) { const p = this.g.players.get(by); if (p) p.known = this.g.t + 35; const c: [number, Npc][] = []; this.cops(n => { if (OPEN.has(n.act)) c.push([Math.hypot(n.x - x, n.z - z), n]); }); c.sort((a, b) => a[0] - b[0]); for (const [d, n] of c.slice(0, many)) if (d < 180) this.g.people.look(n, x, z, 'search'); }
  forget(p: Player) { p.wanted = 0; p.known = 0; for (const n of this.g.people.list) if (n.foe === p.id) { n.foe = 0; if (n.act === 'fight') { if (n.kind === 'guard') n.act = 'guard'; else this.g.people.errand(n); } } }

  step() {
    const g = this.g; if (g.tick % 6) return; const dt = TICK * 6;
    for (const p of g.players.values()) {
      p.crowd = 0; if (p.c.roof < 0) g.people.near(p.c.x, p.c.z, 5.5, n => { if (n.kind !== 'cop' && n.act !== 'dead' && n.act !== 'down' && n.act !== 'fight') p.crowd++; });
      if (p.mode !== 'walk' || (p.wanted <= 0 && p.known < g.t)) continue; let seen = false;
      this.cops(n => { if ((p.wanted > 0 || (OPEN.has(n.act) && Math.hypot(n.x - p.c.x, n.z - p.c.z) < 16)) && (OPEN.has(n.act) || n.foe === p.id) && this.sees(n, p)) { seen = true; this.after(n, p); } });
      if (!seen && p.wanted > 0) { p.wanted -= dt * (this.hidden(p) ? 2.5 : 1) * (g.has('badge') ? 2 : 1); if (p.wanted <= 0) { let told = false; for (const n of g.people.list) if (n.kind === 'cop' && n.foe === p.id && !told) { told = true; g.people.say(n, SAY.copLost); } this.forget(p); g.note(p.id, 'You lost them.'); } }
    }
    this.cops(n => { // nothing has to happen for them to pick on somebody
      if (n.mean > g.t || n.act !== 'walk' || n.goal !== 'errand') return; const c = g.crime[districtOf(n.x)]; n.mean = g.t + g.rng.range(35, 100) * (1.2 - c / 130); let v: Npc | null = null, d0 = 9; g.people.near(n.x, n.z, 9, (q, d) => { if (q.kind === 'civ' && OPEN.has(q.act) && d < d0 && q.id !== g.contracts.target) { d0 = d; v = q; } });
      const prey = [...g.players.values()].find(p => p.role === 'ground' && p.mode === 'walk' && Math.hypot(p.c.x - n.x, p.c.z - n.z) < 5); if (prey && g.rng.chance(0.25)) { this.after(n, prey); return; }
      if (v) { const q = v as Npc; g.people.say(n, SAY.copBeat); g.people.say(q, SAY.victim); g.people.stand(q, 5, 'cower', [n.x, n.z]); g.people.fight(n, q.id, 6); g.stir(n.x, n.z, 15, 'fight', 7, n.id); }
    });
  }
}
