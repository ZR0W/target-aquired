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
export type Prop = 'hydrant' | 'hotdog' | 'fruit' | 'news' | 'flowers' | 'mailbox' | 'phone' | 'bench' | 'lamp' | 'trash' | 'car' | 'barrel' | 'crates' | 'poster' | 'planter' | 'clock' | 'statue' | 'tree' | 'vent';
/** radius a walker has to keep clear of */
export const PROP_R: Record<Prop, number> = { hydrant: 0.3, hotdog: 0.85, fruit: 0.9, news: 0.85, flowers: 0.8, mailbox: 0.35, phone: 0.55, bench: 0.75, lamp: 0.16, trash: 0.35, car: 1.6, barrel: 0.4, crates: 0.7, poster: 0.5, planter: 0.55, clock: 0.25, statue: 1.6, tree: 0.3, vent: 0 };
export const STANDS: Prop[] = ['hotdog', 'fruit', 'news', 'flowers'];
export const FLIPS: Prop[] = [...STANDS, 'trash', 'crates', 'barrel'];
/** used by every prop with E: what it says, or nothing */
export const PROP_USE: Partial<Record<Prop, string>> = { hotdog: 'Flip the hot dog stand', fruit: 'Flip the fruit stand', news: 'Wreck the newsstand', flowers: 'Flip the flower cart', trash: 'Kick over the trash can', crates: 'Knock over the crates', barrel: 'Tip over the fire barrel', hydrant: 'Open the hydrant', phone: 'Call the police to this corner' };
export type ActKind = 'talk' | 'shove' | 'intimidate' | 'bribe' | 'punch' | 'scene' | 'use' | 'roof';
export const PLAYER = { walk: 2.7, run: 6.1, crouch: 1.4, roofWalk: 3.1, roofRun: 5.4, hp: 100, stam: 100, stamUse: 13, stamBack: 11, bribe: 20, copBribe: 50, eye: 1.62, reach: 2.8 };
export const RIFLE = { reload: 2.4, zoomMin: 3, zoomMax: 14, raid: 32, scare: 62 };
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
export const POSE = { idle: 0, walk: 1, run: 2, talk: 3, argue: 4, fight: 5, cower: 6, down: 7, dead: 8, sit: 9, read: 10, smoke: 11, gawk: 12, loot: 13, aim: 14, beat: 15, wave: 16, zip: 17, crouch: 18 } as const;
export type Pose = keyof typeof POSE;
export const POSES = Object.keys(POSE) as Pose[];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const angleTo = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
/** yaw 0 looks along -z, as three.js cameras do */
export const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);
