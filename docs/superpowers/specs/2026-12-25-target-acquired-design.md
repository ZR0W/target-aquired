# Target Acquired: design

Approved by the owner on 2026-12-25 ("same wifi only - begin impl").

**Why:** the fun is in talking each other onto a place. One side sees far but not the detail, the other sees detail but not far, and no map pin does the work for them.

**Goals:** a co-op browser game for up to 8 on one Wi-Fi. Snipers on the rooftops, associates on the street, one target at a time, a roguelike run that gets more chaotic. The street feels alive: people interact with each other, not only with players.
**Not now:** internet play, in-game voice (players talk aloud or on their own call), accounts, saved progress.
**Would be a failure:** anything that marks the target or a teammate on a map; people popping into existence; corners that all look the same.

## Approaches
1. **New repo on the fpsrts recipe (picked):** Node server decides everything, plain TypeScript with no bundler, three.js, `ws`. Known to work on the owner's network. The crowd and its drawing are new.
2. Extend fpsrts itself: rejected, squads, fog and terrain all work against a flat city full of civilians.
3. A game engine export (Godot, Unity): nicer tools, but heavy downloads and nothing reused.

## Rules
- **Roles:** any mix. Players pick, and the host can switch anyone, in the lobby and on the loading screen. At least one sniper.
- **City:** 900 x 200 m, 3 named avenues lengthwise, 13 numbered streets across, 4 districts, made from a seed. Corners differ by hydrants, stands, awnings, signs, parked cars and so on; near-duplicates are wanted.
- **Map:** everyone has streets, districts and crime. The only pin is your own.
- **Contract:** everyone gets the same description, temperament and a tip about the nearest corner, repeated now and then. Lookalikes differ in one or two details. There is a time limit.
- **Associates:** stall (talk), shove, intimidate, bribe, punch, make a scene, flip stands, open hydrants, phone the police to a corner.
- **Temperaments:** timid, curious, hot-headed, greedy, brave. Each answers differently to every action and to trouble nearby. A target who is bothered too often bolts indoors and comes out elsewhere.
- **People** come out of doors and leave through doors. They chat, shop, read, sit, argue, fight, mug, loot, gawk and flee.
- **Crime** per district decides who comes out: fewer civilians, more thugs, looters and corrupt police. It has a floor that rises with every contract.
- **Police** chase whoever they see making trouble, and beat people at random. Break line of sight to lose them; walking in a crowd is quicker.
- **Sniper:** roofs joined by ziplines and stairs. A shot scares the street, and police raid that roof soon after, so move.
- **Boss** every 4th contract: slow car, bodyguards on foot. Block the road and he steps out. Guards can be drawn away and stop bullets with their bodies.
- **Run:** pick 1 of 3 upgrades by vote after each kill. Three failures end it: a target who gets away, or a dead civilian.
- **Look:** flat black and blue tower blocks, scattered lit windows, red sky, searchlights, grain. Clothes keep clear, nameable colors.

Left to the builder: all numbers, wording, sounds, camera (street players default to third person).
