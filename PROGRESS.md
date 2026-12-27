# Squad Battle

Independent Node 24, Three.js and Vite game in `/Users/krishmehta/Documents/squad-game`. The two source games are read-only. The live router has other unlisted games at `/war-games`, `/the-parapet` and `/the-challenges`. Preserve those and all Gauntlet redirects.

## Build And Play

Use `npm ci`, `npm test`, `npm run build` and `npm run dev`. For the local machine use `export PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin:$PATH"` and `export PLAYWRIGHT_BROWSERS_PATH="$HOME/Documents/war-games/.work/browsers"`. The local test server runs Vite without HMR on 5201. Run `RECON=1 LINE=ivory node scripts/play-campaign.mjs http://127.0.0.1:5201/ first`. Use `third` or `switch` and `PHONE=1` for other tests. Capture to an ignored `CAPTURES=.work/run-name` or set `PROFILE=sample` for separate performance measurements.

- The Sky Race and mats target a fifth each. A wide-line run took 9:24 with takeoff, followed by 9:21 for all four bouts. The faster race with seven red shortcuts took 8:55 after takeoff.
- The heist targets three fifths of stage work and first-play time. It has 26 rooms, three ascents, three escape paths, nine teammates, 24 squads, five submissions and the Montserrat sequence. The full reconnaissance pass now covers the consultation, relief order, three investigations, chart switch and witness hearing. At 180 words per minute the first-person run took 24:02 in the heist. A second, 150 wpm run through the private rooms took 25:44 and involved 257 touchscreen camera changes across all events. These are informed controllers, with accelerated rendering outside benchmark windows. The shortest undetected route took 6:37.
- The private GitHub repository and independent production project are connected. Pushing `c54c309` to main produced a Vercel release. Both paths and all 86 asset hashes passed anonymous verification. The domain baseline under `.work/router/.work/` includes 48 site checks, desktop and mobile homepage captures with 42 links and 22 checks of existing games. Three edits to the router are pending publication. Its 24 tests pass.

## Remaining Release Work

Finish the optional lamp controls and verify the longer route. Test the final mobile UI, accessibility, saved progress and camera changes. Recheck full campaigns and frame intervals in all available engines. Push the finished release and reverify its asset hashes. Publish only the scoped rewrites and corresponding tests in the separate router. Repeat the anonymous release, browser, site, game and homepage comparisons. Finish player and technical docs, verify clean builds and save representative screenshots outside Git.
