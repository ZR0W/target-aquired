// What people wear, and how a contract puts that into words.
import type { Rng } from './rng.ts';

export const CLOTH: [string, string][] = [['grey', '#8d949e'], ['blue', '#3f74c9'], ['red', '#c93b34'], ['yellow', '#e3b53a'], ['green', '#4a9156'], ['brown', '#8a5a36'], ['black', '#33363f'], ['white', '#e9e5da'], ['purple', '#7d56ae'], ['orange', '#dd7a30'], ['pink', '#df8fae']];
export const HAIR: [string, string][] = [['black', '#1d1a1c'], ['brown', '#5d3b26'], ['blond', '#d9b25f'], ['red', '#a8462a'], ['grey', '#a9a9a6']];
export const SKIN = ['#f0c8a4', '#e0ac82', '#c68a5e', '#9a6340', '#6f4530'];
export const COATS = ['jacket', 'trenchcoat', 'dress', 'shirt and vest'], HATS = ['', 'fedora', 'bowler hat', 'flat cap', 'beanie', 'sun hat', 'headscarf', 'police cap', 'top hat'];
export const FACES = ['', 'mustache', 'beard', 'glasses'], ITEMS = ['', 'briefcase', 'umbrella', 'newspaper', 'shopping bag', 'baby carriage', 'baby', 'bunch of flowers', 'cane', 'nightstick'];
export type Kind = 'civ' | 'cop' | 'guard' | 'thug' | 'vendor' | 'boss' | 'player';
export const KINDS: Kind[] = ['civ', 'cop', 'guard', 'thug', 'vendor', 'boss', 'player'];
/** numbers into the lists above */
export interface Outfit { woman: number; coat: number; coatC: number; legsC: number; hat: number; hatC: number; face: number; hair: number; item: number; skin: number; tall: number }

const common = [0, 0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 8, 9, 10];
export function dress(r: Rng, kind: Kind = 'civ', tint = 0): Outfit {
  const woman = r.chance(0.45) ? 1 : 0, o: Outfit = { woman, coat: woman ? r.pick([0, 1, 2, 2, 3]) : r.pick([0, 0, 1, 1, 3]), coatC: r.pick(common), legsC: r.pick(common), hat: 0, hatC: r.pick(common), face: 0, hair: r.int(HAIR.length), item: 0, skin: r.int(SKIN.length), tall: Math.round(r.range(woman ? 88 : 94, woman ? 100 : 108)) };
  o.hat = r.chance(0.3) ? 0 : woman ? r.pick([5, 5, 6, 4, 1]) : r.pick([1, 1, 2, 3, 3, 4, 8]); if (woman && o.coat === 2) o.legsC = o.coatC;
  o.face = woman ? (r.chance(0.2) ? 3 : 0) : r.pick([0, 0, 1, 1, 2, 3]); o.item = r.chance(0.5) ? 0 : woman ? r.pick([2, 4, 4, 5, 6, 7]) : r.pick([1, 1, 2, 3, 4, 6, 7, 8]);
  if (r.chance(0.2)) o.item = 2; // it drizzles
  if (kind === 'cop') Object.assign(o, { woman: 0, coat: 0, coatC: 6, legsC: 6, hat: 7, hatC: 6, item: 9, tall: 106 });
  if (kind === 'guard') Object.assign(o, { woman: 0, coat: 0, coatC: 6, legsC: 6, hat: 2, hatC: 6, face: 3, item: 0, tall: 112 });
  if (kind === 'thug') Object.assign(o, { woman: 0, coat: r.pick([0, 3]), coatC: r.pick([5, 4, 6]), hat: r.pick([3, 4]), item: 0 });
  if (kind === 'vendor') Object.assign(o, { coat: 3, coatC: 7, hat: 3, hatC: 7, item: 0 });
  if (kind === 'boss') Object.assign(o, { woman: 0, coat: 0, coatC: 7, legsC: 7, hat: 1, hatC: r.pick([2, 8, 4]), face: r.pick([1, 2]), item: 8, tall: 102 });
  if (kind === 'player') Object.assign(o, { woman: 0, coat: 1, coatC: 6, legsC: 6, hat: 1, hatC: tint, face: 0, item: 0, tall: 102 });
  return o;
}
const c = (i: number) => CLOTH[i][0];
export function lines(o: Outfit): string[] {
  return [
    `${o.woman ? 'Woman' : 'Man'}${o.face ? ` with ${o.face === 1 || o.face === 2 ? 'a ' : ''}${FACES[o.face]}` : ''}`,
    o.coat === 2 ? `${c(o.coatC)} dress` : `${c(o.coatC)} ${COATS[o.coat]}, ${c(o.legsC)} ${o.woman ? 'slacks' : 'trousers'}`,
    o.hat ? `${c(o.hatC)} ${HATS[o.hat]}` : `no hat, ${HAIR[o.hair][0]} hair`,
    o.item === 0 ? 'hands free' : o.item === 5 ? 'pushing a baby carriage' : o.item === 2 ? 'under an open umbrella' : `carrying ${/^[aeiou]/.test(ITEMS[o.item]) ? 'an' : 'a'} ${ITEMS[o.item]}`,
  ];
}
export const describe = (o: Outfit) => lines(o).join(', ');
/** somebody a hasty sniper would take for this person: one or two details are different */
export function lookalike(o: Outfit, r: Rng): Outfit {
  const n = { ...o, skin: r.int(SKIN.length), tall: o.tall + r.int(5) - 2 }, other = (v: number) => { let k = v; while (k === v) k = r.pick(common); return k; };
  const change = r.shuffle([() => { n.coatC = other(o.coatC); if (o.coat === 2) n.legsC = n.coatC; }, () => { if (o.coat === 2) n.coatC = n.legsC = other(o.coatC); else n.legsC = other(o.legsC); }, () => { if (o.hat) n.hatC = other(o.hatC); else n.hat = o.woman ? 5 : 1; }, () => { n.item = o.item ? 0 : 1; }, () => { n.face = o.woman ? (o.face ? 0 : 3) : (o.face + 1) % 4; }]);
  change[0](); if (r.chance(0.35)) change[1](); return n;
}
export const packLook = (o: Outfit) => [o.woman, o.coat, o.coatC, o.legsC, o.hat, o.hatC, o.face, o.hair, o.item, o.skin, o.tall];
export const unpackLook = (a: number[]): Outfit => ({ woman: a[0], coat: a[1], coatC: a[2], legsC: a[3], hat: a[4], hatC: a[5], face: a[6], hair: a[7], item: a[8], skin: a[9], tall: a[10] });
