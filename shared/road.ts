// Cars as solid things: the same sums on the server and on the page, so that nobody walks through one or jitters against it.
export interface Solid { x: number; z: number; yaw: number; /** times the length of an ordinary car */ long: number; /** half the width */ wide: number }
export const CAR_LONG = 4.2;
export type Shape = 'sedan' | 'boss' | 'police' | 'taxi' | 'roadster' | 'van' | 'truck' | 'bus';
/** length, half the width, height, and how much it takes */
export const SHAPE: Record<Shape, [number, number, number, number]> = { sedan: [4.2, 0.9, 1.45, 100], boss: [5.67, 0.9, 1.45, 260], police: [4.2, 0.9, 1.5, 130], taxi: [4.4, 0.9, 1.5, 100], roadster: [3.9, 0.85, 1.15, 80], van: [5, 1, 2.3, 140], truck: [6.8, 1.1, 3, 190], bus: [10, 1.25, 4.4, 340] };
export const SHAPES = Object.keys(SHAPE) as Shape[];
/** how far a ray gets before it hits a car, or Infinity */
export function carRay(c: Solid, tall: number, o: readonly number[], d: readonly number[]) {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), px = o[0] - c.x, pz = o[2] - c.z, h = (CAR_LONG * c.long) / 2; let a = 0, b = Infinity; // along and across the car
  for (const [p, v, lo, hi] of [[-px * s - pz * k, -d[0] * s - d[2] * k, -h, h], [px * k - pz * s, d[0] * k - d[2] * s, -c.wide, c.wide], [o[1], d[1], 0.15, tall]]) { if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return Infinity; continue; } const t0 = (lo - p) / v, t1 = (hi - p) / v; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } return a <= b ? a : Infinity;
}
/** pushes a walker out of a car: a row of circles along it. True if they touched */
export function pushCar(p: { x: number; z: number }, c: Solid, r: number) {
  const reach = CAR_LONG * c.long * 0.5 + r; if (Math.abs(p.x - c.x) > reach || Math.abs(p.z - c.z) > reach) return false; const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), end = CAR_LONG * c.long * 0.5 - c.wide;
  const dx = p.x - c.x, dz = p.z - c.z, along = Math.max(-end, Math.min(end, dx * hx + dz * hz)), qx = c.x + hx * along, qz = c.z + hz * along, ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez), R = c.wide + 0.05 + r; if (d >= R) return false;
  if (d < 1e-3) { p.x = qx - hz * R; p.z = qz + hx * R; } else { p.x = qx + (ex / d) * R; p.z = qz + (ez / d) * R; } return true;
}
/** how far somebody is from the bodywork */
export function carGap(x: number, z: number, c: Solid) { const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), end = CAR_LONG * c.long * 0.5 - c.wide, dx = x - c.x, dz = z - c.z, a = Math.max(-end, Math.min(end, dx * hx + dz * hz)); return Math.hypot(dx - hx * a, dz - hz * a) - c.wide - 0.05; }
