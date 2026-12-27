// Every message between the server and the page. What a page sends is checked here before anything acts on it.
import { MAX_PLAYERS, UPGRADES, type ActKind, type Role, type Temper, type Upgrade } from './defs.ts';
import type { Cmd } from './move.ts';

export const PROTOCOL = 4, MAX_MESSAGE = 4096;
export const CLOSE = { REPLACED: 4001, KICKED: 4002, BAD: 4003 };
export type Phase = 'lobby' | 'loading' | 'countdown' | 'playing' | 'results';
export interface Seat { id: number; name: string; role: Role; color: number; ready: boolean; loaded: boolean; connected: boolean; host: boolean }
export interface Results { kills: number; time: number; why: string; rows: { name: string; role: Role; color: number; kills: number; stalls: number; ruckus: number; beaten: number }[] }
export interface RoomState { t: 'room'; phase: Phase; you: number; seed: number; locked: boolean; paused: string; count: number; players: Seat[]; results: Results | null }
export interface Contract { n: number; boss: boolean; lines: string[]; temper: Temper; left: number; tip: string; tipAge: number; /** how whole the boss's car is, in percent; -1 when there is none */ car: number }
export interface RunState {
  t: 'run'; phase: 'brief' | 'hunt' | 'vote'; left: number; kills: number; fails: number; contract: Contract | null; crime: number[]; upgrades: Upgrade[]; choices: Upgrade[]; votes: Record<number, number>; noSniper: boolean;
  /** what has been turned over and where it lies, open hydrants, smashed shops: everything a page that just loaded has missed */
  flipped: [number, number, number][]; water: number[]; looted: number[];
}
export interface CarView { id: number; x: number; z: number; yaw: number; /** a number into SHAPES */ kind: number; tint: number; long: number; wide: number; /** 0 whole, 1 smoking, 2 on fire, 3 burnt out */ hurt: 0 | 1 | 2 | 3 }
export type Ev =
  | { k: 'say'; id: number; s: string } | { k: 'shot'; a: [number, number, number]; b: [number, number, number]; hit: 0 | 1 | 2; quiet: boolean }
  | { k: 'hit'; x: number; z: number } | { k: 'crash'; x: number; z: number } | { k: 'glass'; x: number; z: number } | { k: 'horn'; x: number; z: number } | { k: 'scream'; x: number; z: number } | { k: 'whistle'; x: number; z: number } | { k: 'dent'; x: number; z: number } | { k: 'boom'; x: number; z: number } | { k: 'call'; x: number; z: number } | { k: 'toss'; x: number; z: number; to: [number, number] };
export type Mode = 'walk' | 'stairs' | 'down' | 'hide';
export interface Me { /** a policeman has them in view */ watched: boolean; /** crouching behind something */ cover: boolean; /** seconds the police keep hunting a sniper who hit the wrong person */ heat: number; x: number; y: number; z: number; ack: number; hp: number; stam: number; tired: boolean; cash: number; wanted: number; chased: boolean; hidden: boolean; mode: Mode; modeLeft: number; roof: number; raid: number; reload: number; held: boolean; run: number; tire: number; sway: number; raids: boolean }
export interface SnapHead { t: number; me: Me; ev: Ev[]; cars: CarView[]; n: number }
export interface EntView { id: number; x: number; y: number; z: number; yaw: number; pose: number }
export type ServerMsg = RoomState | RunState | { t: 'welcome'; token: string; you: number } | { t: 'denied'; why: string; form: boolean } | { t: 'pong'; n: number } | { t: 'note'; text: string; bad?: boolean } | { t: 'chat'; from: string; color: number; text: string }
  | { t: 'looks'; l: [id: number, kind: number, look: number[]][] };
export type ClientMsg =
  | { t: 'hello'; v: number; name: string; token: string; takeover: boolean } | { t: 'ping'; n: number } | { t: 'chat'; text: string } | { t: 'leave' } | { t: 'set'; role?: Role; ready?: boolean; id?: number } | { t: 'loaded' }
  | { t: 'cfg'; seed?: number; locked?: boolean } | { t: 'start' } | { t: 'kick'; id: number } | { t: 'host'; id: number } | { t: 'pause'; on: boolean } | { t: 'end' } | { t: 'lobby' }
  | { t: 'in'; c: Cmd[] } | { t: 'act'; k: ActKind; id: number } | { t: 'fire'; yaw: number; pitch: number; rt: number } | { t: 'vote'; n: number } | { t: 'rifle' };

const num = (v: unknown, a = -1e9, b = 1e9): v is number => typeof v === 'number' && v >= a && v <= b, int = (v: unknown, a = 0, b = 2 ** 31): v is number => num(v, a, b) && Number.isInteger(v), bool = (v: unknown): v is boolean => typeof v === 'boolean', opt = (v: unknown, f: (v: unknown) => boolean) => v === undefined || f(v);
const ROLE = (v: unknown) => v === 'sniper' || v === 'ground', ACTS = ['talk', 'shove', 'intimidate', 'bribe', 'punch', 'scene', 'use', 'roof', 'car', 'whistle', 'throw'];
const clean = (v: unknown, n: number) => (typeof v === 'string' ? [...v.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, n).join('') : '');
export function parseClient(s: string): ClientMsg | null {
  let m: Record<string, unknown>; try { m = JSON.parse(s) as Record<string, unknown>; } catch { return null; } if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  switch (m.t) {
    case 'hello': return int(m.v) && bool(m.takeover) && typeof m.token === 'string' && m.token.length <= 64 ? { t: 'hello', v: m.v, name: clean(m.name, 16), token: m.token, takeover: m.takeover } : null;
    case 'ping': return num(m.n) ? { t: 'ping', n: m.n } : null;
    case 'chat': { const text = clean(m.text, 160); return text ? { t: 'chat', text } : null; }
    case 'set': return opt(m.role, ROLE) && opt(m.ready, bool) && opt(m.id, int) ? { t: 'set', role: m.role as Role | undefined, ready: m.ready as boolean | undefined, id: m.id as number | undefined } : null;
    case 'cfg': return opt(m.seed, v => int(v, 1, 999999)) && opt(m.locked, bool) ? { t: 'cfg', seed: m.seed as number | undefined, locked: m.locked as boolean | undefined } : null;
    case 'kick': case 'host': return int(m.id) ? { t: m.t, id: m.id } : null;
    case 'pause': return bool(m.on) ? { t: 'pause', on: m.on } : null;
    case 'leave': case 'loaded': case 'start': case 'end': case 'lobby': case 'rifle': return { t: m.t };
    case 'in': { if (!Array.isArray(m.c) || m.c.length > 12) return null; const c: Cmd[] = []; for (const a of m.c as unknown[]) { if (!Array.isArray(a) || !int(a[0]) || !int(a[1], 0, 63) || !num(a[2], -1e4, 1e4) || !num(a[3], -1.6, 1.6)) return null; c.push({ s: a[0], k: a[1], yaw: a[2], pitch: a[3] }); } return { t: 'in', c }; }
    case 'act': return ACTS.includes(m.k as string) && int(m.id, -1) ? { t: 'act', k: m.k as ActKind, id: m.id } : null;
    case 'fire': return num(m.yaw, -1e4, 1e4) && num(m.pitch, -1.6, 1.6) && num(m.rt, 0) ? { t: 'fire', yaw: m.yaw, pitch: m.pitch, rt: m.rt } : null;
    case 'vote': return int(m.n, 0, 2) ? { t: 'vote', n: m.n } : null;
    default: return null;
  }
}

// A snapshot: a length, a few facts as JSON, then 10 bytes for every person this player gets to see.
const ENT = 10, enc = new TextEncoder(), dec = new TextDecoder();
export function packSnap(h: SnapHead, e: EntView[]): Uint8Array {
  h.n = e.length; const j = enc.encode(JSON.stringify(h)), out = new Uint8Array(4 + j.length + e.length * ENT), v = new DataView(out.buffer); v.setUint32(0, j.length); out.set(j, 4); let o = 4 + j.length;
  for (const p of e) { v.setUint16(o, p.id); v.setUint16(o + 2, Math.max(0, Math.round((p.x + 512) * 64))); v.setUint16(o + 4, Math.max(0, Math.round((p.z + 512) * 64))); v.setUint16(o + 6, Math.max(0, Math.round(p.y * 256))); v.setUint8(o + 8, Math.round((p.yaw / (Math.PI * 2)) * 256) & 255); v.setUint8(o + 9, p.pose); o += ENT; }
  return out;
}
export function unpackSnap(b: ArrayBuffer): { head: SnapHead; ents: EntView[] } {
  const v = new DataView(b), l = v.getUint32(0), head = JSON.parse(dec.decode(new Uint8Array(b, 4, l))) as SnapHead, ents: EntView[] = [];
  for (let i = 0, o = 4 + l; i < head.n; i++, o += ENT) ents.push({ id: v.getUint16(o), x: v.getUint16(o + 2) / 64 - 512, z: v.getUint16(o + 4) / 64 - 512, y: v.getUint16(o + 6) / 256, yaw: (v.getUint8(o + 8) / 256) * Math.PI * 2, pose: v.getUint8(o + 9) });
  return { head, ents };
}
export const upgradeList = Object.keys(UPGRADES) as Upgrade[], roomSize = MAX_PLAYERS;
