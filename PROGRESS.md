# Squad Battle

Independent Node 24, Three.js and Vite game in `/Users/krishmehta/Documents/squad-game`. Use `export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"` on this Mac. Original brief is in the Codex attachment `f9f8f5d2-3746-4d64-8626-a132ecdb32ea/Pasted text.txt`. Read it before release. The Gauntlet (`56a6a2d`) and War Games (`7e24fa1`) stay read-only.

## Playable Build

- Use `npm run dev`, `npm run check`, `npm test` and `npm run build`. The first integrated release built 86 hashed assets. The running local Vite instance on port 5201 disables HMR for browser journeys. Set `PLAYWRIGHT_BROWSERS_PATH="$HOME/Documents/war-games/.work/browsers"` for local WebKit and Firefox tests.
- Campaign and saves, title flight, gallery, separate modes, settings, controls, music, effects, both perspectives and the Montserrat sequence are integrated. Early Chrome tests via `node scripts/play-campaign.mjs http://127.0.0.1:5201/ first` also pass with `third` (west, reading) and `switch` (165 live changes). Captures are under ignored `.work/`.
- Sky Race and Mat Challenges target 20% each. The clean red shortcut run took 535.01 s (545.69 including takeoff). Four won bouts and Liam’s leg lock took 561.48 s. Event tests cover falls, catches, stamina, counters and holds. These measurements use fixed-step game time and skip rendering between sampled frames.
- The heist targets 60% of stage work and first-play time. It has 26 chambers, three ascents, four officers’ areas, patrols, noise, nine companions, lesser magic, the physical chart and five possible submissions. Every pairing of three entry and three escape routes has a winning test. Fast east play took 396.63 s undetected. West with document reading took 573.73 s. Both times are considerably below the first-play goal. Expand meaningful investigation and reconnaissance and measure the extended route. Keep the quick routes available.

## Next Checks

- Finish the current hand, architecture and door passes. Check mobile controls and readability, camera continuity, interrupted saves, losses, environment coverage, controller input and actual frame pacing with the UI. Rerun on all three browser engines, separate real-time performance from accelerated tests and report any unsupported hardware honestly.
- The private GitHub remote is configured. Push, create the separate Vercel project `krishvmehta-squad-battle`, verify anonymous access, capture live baseline before any scoped router change, test and publish through the existing router, compare the homepage and all game routes again. No router changes yet. Preserve other working trees. Finish player and release documentation and keep final captures outside Git.
