# Squad Battle

The working tree is an independent Node 24, Three.js and Vite project. Reference checkouts are read-only. Use the bundled Node 24 runtime on this Mac. Keep local tests, captures and work files in ignored directories.

## Development

- Set up a separate repository and isolated asset build for the unlisted game. Reference revisions are The Gauntlet 56a6a2d and War Games 7e24fa1.
- Allocate roughly 20% to the flight, 20% to the mats and 60% to the heist. Track active durations, stage checks and unfinished work here.
- Start with the heist simulation, eye and shoulder views. In parallel adapt the supplied flight and rigging systems for the two opening events.

## Release

Test the private game origin before changing the router. Capture the live homepage and legacy routes first. Verify the public paths, headers and homepage again after deployment.

## Current State

- Verified private GitHub remote `KrishMehta/squad-game`. Push, Vercel project, baseline and router release are still pending. Production will use `krishvmehta-squad-battle`. No existing game or router files changed.
- Use `export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"` on this Mac. Shared contracts live in `src/contracts.ts`. A local Vite test instance listens on 5201. `.work/views/show.mjs` captures Chrome studies.
- Heist first. All 26 rooms, three ascents, doors, physical camera sweep and grid pathfinding are in `src/heist/`. Nine sightline, path, motion and camera tests pass. Both parchment maps were checked in Chrome. Furnished interiors and the first-person hands, fire, dispatches and chart have been inspected in Chrome. Sixteen space, camera and guard tests plus six squad tests pass. Implement the interactions, missions, planning pages and presentation next.
- Flight, mats and sound have playable modules and isolated browser checks. The three-perspective seeded mat run took 561.48 s. Original music and effects stream on demand. Support work is under way on title, gallery, departure and heist crowds. Integration, UI, checkpoints, cross-browser journeys and measured durations remain open. Inspect current commits and the original brief before continuing.
