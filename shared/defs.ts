// Names and numbers of the rules that both the server and the page need.
export const TICK = 1 / 30, SNAP_EVERY = 1.5 / 30, MAX_PLAYERS = 8;
export type Role = 'sniper' | 'ground';
export const ROLE_NAME: Record<Role, string> = { sniper: 'Sniper', ground: 'Associate' };
export type Temper = 'timid' | 'curious' | 'hot' | 'greedy' | 'brave';
export const TEMPERS: Temper[] = ['timid', 'curious', 'hot', 'greedy', 'brave'];
/** what the contract says about how the target behaves */
export const TEMPER_NAME: Record<Temper, [string, string]> = {
  timid: ['Timid', 'Runs from trouble, and away from whoever scares them.'],
  curious: ['Curious', 'Will stop for a scene and likes to talk.'],
  hot: ['Hot-headed', 'Push them and they will come after you.'],
  greedy: ['Greedy', 'Follows money. Can be bribed.'],
  brave: ['Brave', 'Does not scare, will talk, and calls the police.'],
};
export const PLAYER_COLORS = ['#f2c14e', '#4fc3c9', '#ef6f6c', '#9bd770', '#c38df2', '#ff9f45', '#7aa7ff', '#f49ac1'];
export type Prop = 'hydrant' | 'hotdog' | 'fruit' | 'news' | 'flowers' | 'mailbox' | 'phone' | 'bench' | 'lamp' | 'trash' | 'car' | 'barrel' | 'crates' | 'poster' | 'planter' | 'clock' | 'statue' | 'tree' | 'vent' | 'dumpster' | 'scaffold' | 'laundry' | 'cafe' | 'noodles' | 'rugs' | 'shelter' | 'van';
/** radius a walker has to keep clear of */
export const PROP_R: Record<Prop, number> = { hydrant: 0.3, hotdog: 0.85, fruit: 0.9, news: 0.85, flowers: 0.8, mailbox: 0.35, phone: 0.55, bench: 0.75, lamp: 0.16, trash: 0.35, car: 1.6, barrel: 0.4, crates: 0.7, poster: 0.5, planter: 0.55, clock: 0.25, statue: 1.6, tree: 0.3, vent: 0, dumpster: 0.8, scaffold: 0.5, laundry: 0, cafe: 0.65, noodles: 0.9, rugs: 0.85, shelter: 0.8, van: 1.7 };
/** what a person can be out of sight behind: how wide, and how tall. Under 1.9 m only somebody crouching is covered */
export const COVER: Partial<Record<Prop, [number, number]>> = { car: [1.5, 1.4], dumpster: [1, 1.5], crates: [0.75, 1.3], news: [0.9, 2.1], hotdog: [0.85, 1.2], fruit: [0.9, 1.2], flowers: [0.8, 1.1], phone: [0.55, 2.3], poster: [0.55, 2.5], statue: [1.6, 3], planter: [0.55, 1.5], mailbox: [0.4, 1.2], barrel: [0.4, 1], scaffold: [0.8, 2.6], laundry: [2, 2.4], cafe: [0.55, 0.95], noodles: [0.95, 1.3], rugs: [1, 2.3], van: [1.8, 2.3], shelter: [1.4, 1.3] };
/** things with corners, as half their length and half their width. They all stand along an avenue */
export const BOXED: Partial<Record<Prop, [number, number]>> = { car: [2.1, 0.9], van: [2.5, 1], shelter: [1.5, 0.5] };
/** big umbrellas, roofs and treetops: how far out they reach, and how high. They hide whoever is under them from above; bullets go through */
export const CANOPY: Partial<Record<Prop, [number, number]>> = { hotdog: [1.75, 2.5], fruit: [1.5, 2.4], news: [1.3, 2.4], flowers: [1.7, 2.5], cafe: [2, 2.5], noodles: [1.7, 2.6], rugs: [1.5, 2.6], shelter: [1.7, 2.6], tree: [1.8, 3.4] };
export const STANDS: Prop[] = ['hotdog', 'fruit', 'news', 'flowers', 'noodles', 'rugs'];
export const FLIPS: Prop[] = [...STANDS, 'trash', 'crates', 'barrel', 'scaffold', 'cafe'];
/** what can be done with a thing, or nothing */
export const PROP_USE: Partial<Record<Prop, string>> = { hotdog: 'Flip the hot dog stand', fruit: 'Flip the fruit stand', news: 'Wreck the newsstand', flowers: 'Flip the flower cart', trash: 'Kick over the trash can', crates: 'Knock over the crates', barrel: 'Tip over the fire barrel', hydrant: 'Open the hydrant', phone: 'Call the police to this corner', dumpster: 'Hide in the dumpster', scaffold: 'Pull down the scaffold', cafe: 'Flip the café table', noodles: 'Wreck the noodle stall', rugs: 'Pull down the rug stall' };
export type ActKind = 'talk' | 'shove' | 'intimidate' | 'bribe' | 'punch' | 'scene' | 'use' | 'roof' | 'car' | 'whistle' | 'throw';
export const PLAYER = { walk: 2.7, run: 6.1, crouch: 1.4, sniperWalk: 3.6, sniperRun: 8.4, sniperTire: 0.35, hp: 100, stam: 100, stamUse: 13, stamBack: 11, bribe: 20, copBribe: 50, guardBribe: 60, eye: 1.62, reach: 2.8 };
export const RIFLE = { reload: 2.4, zoomMin: 3, zoomMax: 14, raid: 32, scare: 48, /** what a bullet does to a car */ car: 45, /** after hitting the wrong person: how soon they come up, how long they keep looking, seconds off the clock */ badRaid: 14, heat: 75, fine: 40 };
/** the low wall around a roof. It can be stood on */
export const LEDGE = { h: 0.4, w: 0.28 };
export type Upgrade = 'suppressor' | 'bolt' | 'steady' | 'fixer' | 'cash' | 'shoes' | 'coat' | 'tongue' | 'informant' | 'badge' | 'time' | 'lookout';
export const UPGRADES: Record<Upgrade, [string, string]> = {
  suppressor: ['Suppressor', 'Shots scare a smaller crowd, and the police find the roof later.'],
  bolt: ['Smooth bolt', 'The next round is ready a third sooner.'],
  steady: ['Steady hands', 'The scope sways half as much.'],
  fixer: ['The fixer', 'Forgets one failure.'],
  cash: ['Deep pockets', 'Every associate gets $120, and contracts pay more.'],
  shoes: ['Running shoes', 'Associates run a little faster and tire slower.'],
  coat: ['Padded coat', 'Associates take a third less from beatings.'],
  tongue: ['Silver tongue', 'People stop and talk for much longer.'],
  informant: ['Informant', 'Tips about the target come twice as often.'],
  badge: ['Borrowed badge', 'The police lose interest in you twice as fast.'],
  time: ['Slow watch', 'Contracts last 45 seconds longer.'],
  lookout: ['Lookout', 'The roof gets another 20 seconds before a raid.'],
};
export const STACKS: Upgrade[] = ['fixer', 'cash', 'time', 'suppressor'];
export const MAX_FAILS = 3;
export const crimeWord = (c: number) => (c < 20 ? 'Calm' : c < 40 ? 'Uneasy' : c < 60 ? 'Tense' : c < 80 ? 'Lawless' : 'Anarchy');
/** how somebody is standing or moving, as sent to the page */
export const POSE = { idle: 0, walk: 1, run: 2, talk: 3, argue: 4, fight: 5, cower: 6, down: 7, dead: 8, sit: 9, read: 10, smoke: 11, gawk: 12, loot: 13, aim: 14, beat: 15, wave: 16, crouch: 17 } as const;
export type Pose = keyof typeof POSE;
export const POSES = Object.keys(POSE) as Pose[];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const angleTo = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
/** yaw 0 looks along -z, as three.js cameras do */
export const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);

// ---------- eyes and ears: the same sums decide what the police see and what the page shows you ----------
/** half the angle in front that somebody sees well, and out of the corner of an eye */
export const FOV = { front: 0.95, side: 1.6, chase: 2 };
/** how far off somebody is noticed: light gives you away, crouching helps */
export const sight = (light: number, crouch: boolean) => (8 + 20 * light) * (crouch ? 0.6 : 1);
/** whether somebody looking along `yaw` notices what is dx, dz away */
export function notices(yaw: number, dx: number, dz: number, far: number, crouch: boolean, front = FOV.front) { const d = Math.hypot(dx, dz), a = Math.abs(angleTo(yaw, yawOf(dx, dz))); return d < far && (a < front || (d < far * 0.35 && a < FOV.side) || d < (crouch ? 0.7 : 1.5)); }
/** how far a noise carries: a whistle, something thrown, feet that run */
export const NOISE = { whistle: 24, throw: 20, run: 8, cool: 2.5, reach: 20 };
/** where something thrown comes down */
export const throwFar = (pitch: number) => clamp(12 + pitch * 22, 4, NOISE.reach);
