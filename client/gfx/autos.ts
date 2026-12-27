// Everything on wheels, pointing along -z.
import * as THREE from 'three';
import type { Shape } from '../../shared/road.ts';
import { ball, box, cyl, merge, part } from './kit.ts';

type G = THREE.BufferGeometry; const BLACK = 0x07090d, GLASS = 0x0a0e15, CHROME = 0xaab4c0, WARM = 0xffd98a;
const wheels = (x: number, z: number[], r = 0.36) => z.flatMap(q => [-x, x].flatMap(a => [part(cyl(r, r, 0.24, 12), BLACK, a, r, q, 0, 0, Math.PI / 2), part(cyl(r * 0.47, r * 0.47, 0.26, 8), CHROME, a, r, q, 0, 0, Math.PI / 2)]));
const lights = (x: number, y: number, L: number) => [-x, x].flatMap(a => [part(ball(0.15, 8), 0xffe9b0, a, y, -L / 2 - 0.02), part(box(0.16, 0.12, 0.06), 0xc02020, a, y - 0.05, L / 2 + 0.03)]);
const bumpers = (w: number, L: number) => [-1, 1].map(s => part(box(w, 0.1, 0.16), CHROME, 0, 0.42, s * (L / 2 + 0.06)));
export function sedan(tint: THREE.ColorRepresentation, long = 1): G { const L = 4.2 * long, g: G[] = [part(box(1.75, 0.55, L), tint, 0, 0.62, 0), part(box(1.5, 0.5, L * 0.5), tint, 0, 1.12, L * 0.08), part(box(1.52, 0.3, L * 0.46), GLASS, 0, 1.13, L * 0.08), part(box(1.4, 0.06, L * 0.5), tint, 0, 1.4, L * 0.08), part(box(1.1, 0.34, 0.12), 0xc9d2dc, 0, 0.62, -L / 2 - 0.02), ...bumpers(1.8, L), ...wheels(0.8, [-L * 0.31, L * 0.31]), ...lights(0.68, 0.8, L)]; for (const x of [-0.82, 0.82]) for (const z of [-1, 1]) g.push(part(box(0.3, 0.2, 1.1), tint, x, 0.76, z * L * 0.31)); return merge(...g); }
const taxi = () => merge(sedan(0xe9b01e, 1.05), part(box(0.7, 0.2, 0.3), 0xfff0c0, 0, 1.55, 0.2), ...[-0.89, 0.89].flatMap(x => Array.from({ length: 9 }, (_, i) => part(box(0.02, 0.1, 0.16), i % 2 ? 0xf4efe2 : 0x111111, x, 0.78, -1.3 + i * 0.33))));
const police = () => merge(sedan(0x0d1119), part(box(1.8, 0.42, 1.5), 0xe8e4d8, 0, 0.66, 0.15), part(box(1, 0.1, 0.3), 0x8a95a3, 0, 1.48, 0.2), part(cyl(0.16, 0.2, 0.24, 10), 0xff2a1c, 0, 1.6, 0.2));
const roadster = (t: string) => merge(part(box(1.6, 0.45, 3.8), t, 0, 0.56, 0), part(box(1.1, 0.12, 1.5), t, 0, 0.83, -1), part(box(1.3, 0.05, 1.1), 0x3b2416, 0, 0.8, 0.5), part(box(1.3, 0.4, 0.16), 0x5a3322, 0, 0.95, 1), part(box(1.4, 0.34, 0.05), 0x9fb4c4, 0, 0.98, -0.2, 0.3), ...bumpers(1.6, 3.8), ...wheels(0.74, [-1.2, 1.2]), ...lights(0.6, 0.72, 3.8));
export const van = (t: string) => merge(part(box(1.95, 1.75, 3.5), t, 0, 1.4, 0.72), part(box(1.85, 0.8, 1.5), t, 0, 0.85, -1.7), part(box(1.8, 0.7, 0.9), t, 0, 1.6, -1.3), part(box(1.82, 0.5, 0.5), GLASS, 0, 1.62, -1.52), part(box(1.97, 0.5, 2.4), 0xe8e0c8, 0, 1.55, 0.9), part(box(1.98, 0.08, 3), 0x2a2d36, 0, 1.2, 0.8), ...bumpers(1.9, 5), ...wheels(0.86, [-1.55, 1.5]), ...lights(0.72, 0.9, 5));
const truck = (t: string) => merge(part(box(2.2, 2.1, 4.5), 0x8f8a7c, 0, 1.9, 1.1), part(box(2.24, 0.12, 4.52), t, 0, 2.92, 1.1), part(box(2.24, 0.5, 3.4), t, 0, 1.9, 1.1), part(box(1.9, 0.6, 6.4), 0x1a1e27, 0, 0.62, 0.1), part(box(2, 1.4, 1.4), t, 0, 1.4, -1.95), part(box(1.8, 0.6, 1.2), t, 0, 1, -2.9), part(box(2.02, 0.5, 0.6), GLASS, 0, 1.75, -2.4), ...bumpers(2.1, 6.8), ...wheels(0.98, [-2.5, 1.1, 2.4], 0.44), ...lights(0.75, 1, 6.9));
/** two decks, lit from inside */
function bus(t: string) {
  const g: G[] = [part(box(2.5, 1.35, 10), t, 0, 1.05, 0), part(box(2.44, 0.75, 9.9), WARM, 0, 2.05, 0), part(box(2.5, 0.5, 10), 0xe8dcc0, 0, 2.62, 0), part(box(2.44, 0.7, 9.6), WARM, 0, 3.2, 0.1), part(box(2.5, 0.75, 9.8), t, 0, 3.9, 0.05), part(box(2.2, 0.16, 9.4), 0x9c988c, 0, 4.32, 0.05), part(box(1.6, 0.34, 0.06), 0x0a0a0a, 0, 2.62, -5.02), part(box(1.3, 0.18, 0.08), WARM, 0, 2.62, -5.03), ...bumpers(2.4, 10), ...wheels(1.14, [-3.3, 3], 0.48), ...lights(0.95, 0.95, 10)];
  for (const x of [-1.24, 1.24]) { for (let i = 0; i <= 8; i++) for (const y of [2.05, 3.2]) g.push(part(box(0.05, 0.78, 0.16), t, x, y, -4.85 + i * 1.21)); g.push(part(box(0.04, 0.5, 5), 0xf0b429, x * 1.01, 2.62, 0.6), part(box(0.05, 0.28, 4.4), 0x7a1712, x * 1.02, 2.62, 0.6)); for (let i = 0; i < 6; i++) g.push(part(ball(0.13, 6), 0x2a1c18, x * 0.9, i % 2 ? 2 : 3.12, -4 + i * 1.45)); } // heads at the windows
  return merge(...g);
}
export const autoShape = (s: Shape, tint: string): G => (s === 'boss' ? sedan(0xf3efe4, 1.35) : s === 'police' ? police() : s === 'taxi' ? taxi() : s === 'roadster' ? roadster(tint) : s === 'van' ? van(tint) : s === 'truck' ? truck(tint) : s === 'bus' ? bus('#b3261e') : sedan(tint));
/** which ones come in different colors */
export const TINTED = new Set<Shape>(['sedan', 'roadster', 'van', 'truck']);
