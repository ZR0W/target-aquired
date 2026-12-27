# Target Acquired

A co-op game in the browser for 1 to 8 players on one Wi-Fi. Snipers wait on the roofs of a dark city, associates work the street. Everybody gets the same description of one person in the crowd. Nobody can see where the others are, so you have to say it: *"two corners west of 7th, left of the yellow hydrant, not in front of the hot dog stand."*

## Play

You need [Node.js](https://nodejs.org) 22.18 or newer on one PC.

**Windows:** double-click `start.cmd`. **Elsewhere:**

```bash
npm install
```

```bash
npm start
```

Everybody opens the address it prints, in Chrome or Edge. Talk out loud or on a call; the game has typed chat but no voice.

`npm run local` plays on this PC only. `node server/main.ts --ip 192.168.1.20 --port 8000` picks the address or port. If others can't connect: use the same Wi-Fi, not its guest network, and see `scripts/firewall.ps1`.

**Roles:** any mix of snipers and associates, at least one sniper. Everyone picks, the host can switch anyone, also on the loading screen. In a run, change places from the Esc menu between contracts. If the last sniper drops out, anybody can take the rifle at once.

## Rules

- **A contract** names clothes, a temperament and the corner where the target was last seen. Lookalikes differ in one or two details. Shoot the target before time runs out.
- **Three failures end the run:** a dead civilian, or a target who gets away.
- **Between contracts** everybody votes for one of three upgrades.
- **Every fourth contract is a boss** in a long white car with bodyguards on foot. He cannot be hit in the car, so change his evening:
  - *Block the road right in front of it*, with a flipped stand or yourself, and he gets out to shout about it. After that the car turns round.
  - *Make a mess further ahead* and the driver turns into the next street, which is how you steer him past a roof. Everybody hears which way he goes.
  - *Wreck the car*: six bullets, fists, a stand or a burning barrel dropped onto it. The card shows how much is left. It burns, blows up, and he goes on by foot to a house some streets away. If he gets there, he is gone.
  - *The bodyguards* warn whoever comes within a few steps, then chase them off, but never far, and one always stays. A scene or a fight nearby draws two. $60 makes one look away for twenty seconds.
  - *The boss himself* stops for a word now and then, and runs when scared.
- **From the roofs** hardly anybody can be made out. Pitched roofs, awnings, big umbrellas, treetops, canvas over the alleys and passages between houses hide the street, it drizzles, and people outside the light are only shapes. Cloth hides, but does not stop a bullet, so an associate can talk a shot through an awning. Walls, roofs and vehicles do stop it.
- **Vehicles**: sedans, taxis, roadsters, vans, trucks, police and double-decker buses. A bus pulls in at every stop, hides a stretch of sidewalk from one side, and lets people off and on.
- **Cars** are solid. They stop for people, honk, and turn round if you stay. They turn off when there is enough trouble ahead. They can be smashed, shot and blown up, and they hurt if you jump out in front of them.
- **Crime** is counted for each of the four districts. It rises with every contract, shot and fight, and brings fewer civilians, more thugs, looters and police.
- **After a shot** the street runs, and police are on that roof half a minute later. Take the stairs and run: a sniper is faster than anybody on the street and keeps it up for longer.
- **Hitting the wrong person** costs more than the failure: 40 seconds off the clock, 7 seconds without a shot, a scope that shakes, police on your roof in 14 seconds, and for 75 seconds they follow you to every roof you flee to. Shooting a policeman or a teammate costs the same, without the failure.
- **The ledge** around every roof can be stood on. From there you see straight down the wall.

| Temperament | Talk | Shove or intimidate | Bribe | Trouble nearby |
|---|---|---|---|---|
| Timid | stops briefly | runs far away from you | refuses | runs or goes round |
| Curious | stops longest | walks off, or runs a little | often follows | comes to watch |
| Hot-headed | stops, may get angry | comes after you | may take offence | may join in |
| Greedy | stops | calls the police, or pays you and runs | follows you | picks through the mess |
| Brave | stops | hits back or calls the police | refuses | calls the police |

Bother a target too often and they bolt indoors, then come out somewhere else.

**Police** are corrupt. They stand on street corners, walk their beats and drive patrol cars, and beat people for nothing. They see what is in front of them: the fan on the ground shows where each one looks and how far off they would notice *you* right now, and turns red when they do. Under a lamp that is about 28 m, in the dark 8, and crouching takes off almost half. A tall van or a bus blocks it.

**Noise:** Q whistles, F throws a bottle where you look. The nearest two policemen go to see what it was and the others turn their heads, so make a noise, duck behind something and go round. Running feet are heard too. A click behind a policeman or bodyguard who has not seen you puts him out cold for half a minute.

If they do catch you at it: For something small, such as a scene or a kicked bin, they warn you once. For a shove, a punch or a flipped stand they come running, four at a time.

**Trouble** turns heads, and then people run, gawk, shout for the police or join in. Fear spreads from one to the next, which is a way to move a crowd. It also pulls policemen off their corners.

**Getting away:** alleys cut through every block and run behind the outer ones. Crouch behind bins, crates, cars and stands. Pull down a scaffold or flip something, and whoever is after you falls over it. Climb into a dumpster while nobody is looking. Or get out of sight and *walk* in a crowd, or pay them.

## Keys

| | |
|---|---|
| Everyone | WASD, Shift run, C crouch, M map, Enter chat, H keys, Esc menu |
| Associate | hold E (or the right mouse button) for the action wheel, flick the mouse, let go. Tap E to talk or use. Click punch, C duck, Q whistle, F throw, V camera |
| Sniper | right mouse or Q scope, wheel zoom, click shoot, Shift hold breath, Shift sprint, E stairs |

## What stays on your network

The server listens on one private address, refuses anybody outside that network, and loads nothing from the internet. Traffic is plain HTTP, so do not type real passwords into the chat, and do not set up port forwarding.

## Develop

`shared/` is the city, clothes, movement and messages; `sim/` the rules; `server/` the room; `client/` the page. The server decides everything 30 times a second. The page only predicts its own walking, with the same code (`shared/move.ts`).

`npm run typecheck`, `npm test`, `npm run test:browser` (two real browsers, pictures in `tests/shots/`). The [design](docs/superpowers/specs/2026-12-25-target-acquired-design.md) says why things are as they are.
