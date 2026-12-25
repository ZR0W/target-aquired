// Cars as solid things: the same sums on the server and on the page, so that nobody walks through one or jitters against it.
export interface Solid { x: number; z: number; yaw: number; long: number }
export const CAR_LONG = 4.2, BOSS_LONG = 1.35;
/** pushes a walker out of a car: a row of circles along it. True if they touched */
export function pushCar(p: { x: number; z: number }, c: Solid, r: number) {
  const reach = CAR_LONG * c.long * 0.5 + r; if (Math.abs(p.x - c.x) > reach || Math.abs(p.z - c.z) > reach) return false; const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), end = CAR_LONG * c.long * 0.5 - 0.9;
  const dx = p.x - c.x, dz = p.z - c.z, along = Math.max(-end, Math.min(end, dx * hx + dz * hz)), qx = c.x + hx * along, qz = c.z + hz * along, ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez), R = 0.95 + r; if (d >= R) return false;
  if (d < 1e-3) { p.x = qx - hz * R; p.z = qz + hx * R; } else { p.x = qx + (ex / d) * R; p.z = qz + (ez / d) * R; } return true;
}
/** how far somebody is from the bodywork */
export function carGap(x: number, z: number, c: Solid) { const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), end = CAR_LONG * c.long * 0.5 - 0.9, dx = x - c.x, dz = z - c.z, a = Math.max(-end, Math.min(end, dx * hx + dz * hz)); return Math.hypot(dx - hx * a, dz - hz * a) - 0.95; }
