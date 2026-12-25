# Target Acquired: first playable, plan

**Goal:** the whole loop of the [design](../specs/2026-12-25-target-acquired-design.md), playable on a LAN.
**Architecture:** `shared` (city, clothes, movement, messages) <- `sim` (rules, crowd) <- `server` (lobby, network) and `client` (page, graphics). The server runs 30 ticks a second and sends 20 snapshots; browsers send inputs and predict only their own walking.
**Constraints:** Node >= 22.18, only `three`, `ws` and fonts at run time, nothing loaded from the internet, LAN addresses only, max 8 players.

- [x] 1. `shared/`: seeded city with streets, blocks, doors, props, roofs, ziplines, walking graph. Test: same seed same city; every door reachable; no prop blocks a walking lane; every roof has a way on.
- [x] 2. `shared/looks.ts`: outfits, descriptions, lookalikes. Test: a lookalike never reads the same as the target.
- [x] 3. `sim/`: people, reactions, police, cars, contracts, boss, players. Tests: people enter only at doors; each temperament's answer; a flipped stand reroutes; chase and escape; kill, civilian, timeout, three failures; boss leaves a blocked car.
- [x] 4. `server/`: room with free role mix, host assignment, reconnect. Test over real sockets.
- [x] 5. `client/`: city, crowd, controls, HUD, map, sound. Test in a real browser with screenshots, both roles.

## Review focus
- The only sniper drops out mid-run: somebody else can take the rifle.
- A target gets stuck or indoors for good: the contract must still end.
- A street player is beaten while talking, or gets stuck in a wall: always recovers.
- A page reload mid-run shows overturned stands and the contract again.
- Nothing sent to the page says who the target is.
