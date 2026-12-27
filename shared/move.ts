// How a player walks. The server and the page run the same steps, so your own movement feels instant and still agrees.
import { roofY, type City } from './city.ts';
import { pushCar, type Solid } from './road.ts';
import { PLAYER, TICK, type Role } from './defs.ts';

export const KEY = { up: 1, down: 2, left: 4, right: 8, run: 16, crouch: 32 };
export interface Cmd { s: number; k: number; yaw: number; pitch: number }
export interface Body { x: number; y: number; z: number; yaw: number; pitch: number; stam: number; /** -1: at street level */ roof: number; tired: boolean; moving: boolean; running: boolean; crouch: boolean }
export interface Pace { run: number; tire: number }
export const newBody = (x: number, y: number, z: number, roof = -1): Body => ({ x, y, z, yaw: 0, pitch: 0, stam: PLAYER.stam, roof, tired: false, moving: false, running: false, crouch: false });

export function stepBody(b: Body, c: Cmd, city: City, role: Role, pace: Pace, held: boolean, cars: readonly Solid[] = []) {
  b.yaw = c.yaw; b.pitch = c.pitch; let f = +!!(c.k & KEY.up) - +!!(c.k & KEY.down), s = +!!(c.k & KEY.right) - +!!(c.k & KEY.left); if (held) f = s = 0;
  const l = Math.hypot(f, s); b.crouch = !!(c.k & KEY.crouch); b.moving = l > 0; b.running = b.moving && !!(c.k & KEY.run) && !b.tired && !b.crouch && f >= 0;
  if (b.running && b.roof < 0) { b.stam -= PLAYER.stamUse * (role === 'sniper' ? PLAYER.sniperTire : pace.tire) * TICK; if (b.stam <= 0) { b.stam = 0; b.tired = true; } } else b.stam = Math.min(PLAYER.stam, b.stam + PLAYER.stamBack * TICK); if (b.stam > 25) b.tired = false;
  if (l) {
    const up = role === 'sniper', v = (b.crouch ? PLAYER.crouch : b.running ? (up ? PLAYER.sniperRun : PLAYER.run * pace.run) : up ? PLAYER.sniperWalk : PLAYER.walk) * TICK / l, sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
    b.x += (-sn * f + cs * s) * v; b.z += (-cs * f - sn * s) * v;
  }
  if (b.roof >= 0) { const r = city.roofs[b.roof]; city.pushRoof(b, r, 0.35); b.y = roofY(r, b.x, b.z); } else { city.push(b, 0.35); let hit = false; for (const q of cars) if (pushCar(b, q, 0.35)) hit = true; if (hit) city.push(b, 0.35); b.y = 0; }
}
