// The action wheel: hold the key, flick the mouse, let go. Every action keeps its place, so hands learn it.
import type { ActKind } from '../shared/defs.ts';
import { $, show, text } from './ui.ts';

export interface Slot { k: ActKind; label: string; /** what it is likely to do */ hint: string; on: boolean; /** the police mind this */ bad: boolean }
const NS = 'http://www.w3.org/2000/svg', R0 = 78, R1 = 190, GAP = 0.03, DEAD = 26, REACH = 90;
const pt = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
export class Wheel {
  open = false; sel = -1; /** pictures drawn since it opened */ frames = 0; slots: Slot[] = []; private x = 0; private y = 0; private drawn = ''; private n: number;
  constructor(n: number) { this.n = n; this.stop(); }
  start() { this.open = true; this.sel = -1; this.frames = 0; this.x = this.y = 0; this.drawn = ''; show('wheel', true); }
  stop() { this.open = false; show('wheel', false); }
  /** the mouse pulls a pointer that cannot leave the wheel, so a short flick back changes the choice */
  move(dx: number, dy: number) { this.x += dx; this.y += dy; const l = Math.hypot(this.x, this.y); if (l > REACH) { this.x *= REACH / l; this.y *= REACH / l; } if (l < DEAD) this.sel = -1; else { const t = Math.PI * 2; this.sel = Math.round((((Math.atan2(this.x, -this.y) % t) + t) % t) / (t / this.n)) % this.n; } }
  /** the wheel closes: what was chosen, if it can be done */
  pick(): Slot | null { const s = this.slots[this.sel]; this.stop(); return s?.on ? s : null; }
  draw(slots: Slot[], who: string, watched: boolean) {
    this.frames++; this.slots = slots; const key = JSON.stringify([slots, who, watched, this.sel]); if (key === this.drawn) return; this.drawn = key; const step = (Math.PI * 2) / this.n, out: SVGElement[] = [];
    const add = (tag: string, a: Record<string, string>, t = '') => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; out.push(e); };
    slots.forEach((s, i) => {
      const a = i * step - step / 2 + GAP, b = i * step + step / 2 - GAP, cls = `${s.on ? '' : 'off '}${i === this.sel ? 'sel ' : ''}${s.bad && watched ? 'risk' : ''}`; add('path', { class: cls, d: `M${pt(R0, a)} L${pt(R1, a)} A${R1} ${R1} 0 0 1 ${pt(R1, b)} L${pt(R0, b)} A${R0} ${R0} 0 0 0 ${pt(R0, a)}Z` });
      const words = s.label.split(' '), lines: string[] = ['']; for (const w of words) { const l = lines[lines.length - 1]; if (l && (l + w).length > 11) lines.push(w); else lines[lines.length - 1] = l ? `${l} ${w}` : w; } const [x, y] = pt((R0 + R1) / 2, i * step).split(' ').map(Number); lines.forEach((l, n) => add('text', { class: cls, x: String(x), y: String(y + 6 + (n - (lines.length - 1) / 2) * 20) }, l));
    });
    $('wheelsvg').replaceChildren(...out); const s = slots[this.sel]; text('wheelwho', s ? s.label : who); text('wheelhint', !s ? (who ? '' : 'Nobody in reach') : s.on ? s.hint : 'Not here'); show('wheelrisk', watched && (!s || s.bad)); text('wheelrisk', 'The police can see you');
  }
}
