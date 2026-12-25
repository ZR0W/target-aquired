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
- **Every fourth contract is a boss** in a long white car with bodyguards on foot. He cannot be hit in the car. Block the road, by flipping a stand into it or standing in it, and he gets out to shout about it. The guards stand in the way until something draws them off.
- **Crime** is counted for each of the four districts. It rises with every contract, shot and fight, and brings fewer civilians, more thugs, looters and police.
- **After a shot** the street runs, and police are on that roof half a minute later. Take a zipline (yellow) or the stairs.

| Temperament | Talk | Shove or intimidate | Bribe | Trouble nearby |
|---|---|---|---|---|
| Timid | stops briefly | runs far away from you | refuses | runs or goes round |
| Curious | stops longest | walks off, or runs a little | often follows | comes to watch |
| Hot-headed | stops, may get angry | comes after you | may take offence | may join in |
| Greedy | stops | calls the police, or pays you and runs | follows you | picks through the mess |
| Brave | stops | hits back or calls the police | refuses | calls the police |

Bother a target too often and they bolt indoors, then come out somewhere else.

**Police** are corrupt. They chase whoever they see making trouble and beat people for nothing. Get out of sight, then *walk* in a crowd. Or pay them.

## Keys

| | |
|---|---|
| Everyone | WASD, Shift run, C crouch, M map, Enter chat, H keys, Esc menu |
| Associate | E talk, F shove, R intimidate, G bribe, click punch, X make a scene, Q flip or use, V camera |
| Sniper | right mouse or Q scope, wheel zoom, click shoot, Shift hold breath, E zipline or stairs |

## What stays on your network

The server listens on one private address, refuses anybody outside that network, and loads nothing from the internet. Traffic is plain HTTP, so do not type real passwords into the chat, and do not set up port forwarding.

## Develop

`shared/` is the city, clothes, movement and messages; `sim/` the rules; `server/` the room; `client/` the page. The server decides everything 30 times a second. The page only predicts its own walking, with the same code (`shared/move.ts`).

`npm run typecheck`, `npm test`, `npm run test:browser` (two real browsers, pictures in `tests/shots/`). The [design](docs/superpowers/specs/2026-12-25-target-acquired-design.md) says why things are as they are.
