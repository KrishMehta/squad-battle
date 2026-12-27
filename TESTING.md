# Testing Squad Battle

Use Node.js 24. Run the tests in this checkout. The browser checks use disposable profiles, the local assets and the installed Playwright library. They leave the player's saves alone.

```bash
npm ci
npm test
npm run build
```

The build runs the type checker and unpacks all 151 art inputs to check the lossless packages. The simulation tests cover 120 Hz flight and recovery, complete bouts, collisions, scorekeeping, cutoffs, commands, pathfinding, interruption and restoration. The heist journeys cover all nine entrance and exit combinations, a quiet run, a pursuit, reassignment, an extra patrol, different submissions, an interrupted Time Trial and the three-hour limit.

## Campaigns

Run a local server in another terminal.

```bash
npm run dev -- --port 5173 --strictPort
```

Use installed Google Chrome or select a Playwright engine with `BROWSER=chromium`, `BROWSER=webkit` or `BROWSER=firefox`. Install the optional test browsers with `npx playwright install chromium firefox webkit` if needed.

```bash
url=http://127.0.0.1:5173/
RECON=1 LINE=ivory WPM=150 LAMPS=1 node scripts/play-campaign.mjs "$url" first
RECON=1 LINE=ivory WPM=150 LAMPS=1 node scripts/play-campaign.mjs "$url" third
RECON=1 LINE=ivory WPM=150 LAMPS=1 PHONE=1 node scripts/play-campaign.mjs "$url" switch
ENTRY=east node scripts/play-campaign.mjs "$url" first
ENTRY=steel LINE=ivory node scripts/play-campaign.mjs "$url" third
```

The pilot supplies directional inputs and actions and selects enabled choices. The game runs its own simulation, saves and scoring. This test advances the steps between sampled renders. The switching run checks the saved simulation on either side of each change. It uses the camera button on a landscape touch viewport. The fourth command takes the seven red lines and uses ice at the valve for a quiet service stair route. The last command brings back a flight clasp and checks a loss. Set `CAPTURES=.work/first` on one command to save gameplay JPEGs, including the HUD.

Use the same controls to watch both releases at the valve. The first command turns the wheel by hand. The second brings Ridoc and escapes by the grand stair. The captain opens the office door toward Violet and the pilot backs out of its path.

```bash
ENTRY=east READ=1 WATCH_VALVE=1 node scripts/play-campaign.mjs "$url" first
ENTRY=east EXIT=centre WATCH_VALVE=1 node scripts/play-campaign.mjs "$url" third
```

## Patrols And Wards

Replay the night assignment across the full cycle of seeded patrol starts and puzzles.

```bash
node --import tsx scripts/patrol-check.mjs trial
node --import tsx scripts/patrol-check.mjs challenge
node --import tsx scripts/patrol-check.mjs challenge 8 27 114
```

The last command selects three seeds for a short run. The first two commands each play 420 missions. The guards' positions and directions repeat every 210 seeds on Standard and every 420 on Expert. Combining those periods with the ward rings and the classroom chart gives 420 scenarios per mode.

The controller takes the service stair in Time Trial and the grand stair in Squad Challenge. It uses recorded times to leave cover and skips powers that are still recovering. Each replay has to pass four checkpoints, survive six save and reload cycles, return the classified map on time and win all 60 points. These runs establish a viable approach for each start. Other choices can lead to capture. The campaign timing below excludes these separate patrol tests.

## Timing

The measured Standard route starts at takeoff and ends at judgement. It excludes menus, loading screens, the award flight, pauses and attempts after a loss. The pilot chooses the wider flight gates, contests all four bouts and reads at 150 words per minute. Different reading speeds, stealth routes and combat tactics give different totals. These are automated playthroughs. No first-time human timing study was conducted.

| Event | Elapsed | Share |
| --- | ---: | ---: |
| Sky race including the launch | 9:24.42 | 20.05% |
| Four mat bouts | 9:21.48 | 19.94% |
| Night assignment | 28:09.36 | 60.01% |
| Total | 46:55.26 | 100% |

Chrome, Edge, Firefox and Playwright WebKit returned the same ticks, scores and standings in first person, third person and a landscape touch run with 271 camera switches (63 in flight, 64 on the mat and 144 during the night assignment).

The flight judges start the race clock at the end of the launch. Their time was 9:13.73. The mat player won all four bouts and Liam finished by leg lock. The heist used 19 commands, all nine cadets' abilities, two coordinated releases, three patrol observations and a concealed exchange. Two detections were recoverable. The hearing awarded 60 points and put Second Squad first.

The heist included 4:56 planning, 5:30 scouting, 8:10 infiltration, 6:23 in the study, 1:49 escape and 1:23 presenting (rounded individually). Reconnaissance is optional. A practiced undetected route took 6:37. The three-hour deadline applies until the player reports to the lectern.

## Frame Times

Use the real-time controller to leave the browser clock, animation, persistence and frame scheduling in place. It drives the same Standard route. Allow about 47 minutes for each command. Keep the tab active.

```bash
node scripts/play-live.mjs http://127.0.0.1:5173/ first
node scripts/play-live.mjs http://127.0.0.1:5173/ third
```

The report includes elapsed wall time, simulation steps, frame count, median, 95th and 99th percentiles, worst frame, frames over 34 ms, GPU, resolution and graphics quality. It checks the final standings and result history. For shorter samples set `PROFILE=sample` on a campaign run. Exclude screenshots from frame measurements.

## Cameras And Input

```bash
url=http://127.0.0.1:5173/
node scripts/input-check.mjs "$url"
node scripts/plan-check.mjs "$url"
node --import tsx scripts/signal-check.mjs "$url"
node --import tsx scripts/valve-check.mjs "$url"
node --import tsx scripts/checkpoint-check.mjs "$url"
node --import tsx scripts/inspection-check.mjs "$url"
node --import tsx scripts/brief-check.mjs "$url"
node --import tsx scripts/results-check.mjs "$url"
HAND_MATRIX=1 HAND_UI=1 node scripts/hands-check.mjs "$url"
CAST_RECON=1 node scripts/cast-check.mjs "$url"
INTERIOR_BENCH=1 node scripts/interior-check.mjs "$url"
node scripts/cinema-check.mjs "$url"
node scripts/audio-check.mjs
```

The signal check confirms the initially selected plan and contextual order. The valve check compares a silent release to a noisy one and checks the guard’s memory and the state after reloading. The checkpoint check loses a raid to the watch, retries from the study, infiltration or scouting, then reloads and checks the clock, patrols and earlier event results. Inspection checks exercise physical and typeset documents. The hearing check reloads during an objection and tests the witness choice. The hand checks include the limits of the field of view, either shoulder at the hearing, mask visibility, grips, a crouched reach over the desk, paper corners, selecting points on the held plan and leaving a frozen valve behind before returning to it. The cast test samples the chart transfer in both views. For a touch layout use `HAND_BROWSER=webkit HAND_TOUCH=1`, `CAST_BROWSER=webkit CAST_TOUCH=1` or `INTERIOR_BROWSER=webkit INTERIOR_TOUCH=1` with the matching script.

The input check includes a simulated standard Gamepad API device and simultaneous touch contacts. Touch emulation uses the host computer's GPU. WebKit exercises the rendering engine used by Safari. Chrome, Edge, Firefox and Playwright WebKit ran on macOS. Native Safari automation was disabled. No physical phone or gamepad was tested.

## Release

Run the following after building. The first three commands serve the production files on a temporary loopback port.

```bash
node scripts/recovery-check.mjs
node scripts/gallery-check.mjs
node scripts/load-check.mjs
node scripts/release-check.mjs https://krishvmehta.com/squad-battle
node scripts/input-check.mjs https://krishvmehta.com/squad-battle
```

Recovery checks include a partial pack, missing fonts, a missing stylesheet or entry script, repeated network errors, a failed event import, a lost graphics context and blocked storage. The gallery checks every portrait, mount and pairing. The load check measures fresh and cached starts and each event's first use. Supply a public game URL to the gallery or load checker to exercise a deployed version. See [deployment](DEPLOYMENT.md) for the domain checks.
