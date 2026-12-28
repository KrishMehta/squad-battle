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
RECON=1 LINE=ivory WPM=150 LAMPS=1 SHORT_SCREEN=1 node scripts/play-campaign.mjs "$url" switch
ENTRY=east node scripts/play-campaign.mjs "$url" first
ENTRY=steel LINE=ivory node scripts/play-campaign.mjs "$url" third
```

The pilot supplies directional inputs and actions and selects enabled choices. The game runs its own simulation, saves and scoring. This test advances the steps between sampled renders. The switching runs check the saved simulation on either side of each change. They use the camera button and tap all 139 heist choices through the touchscreen. Only the long lists of collected reports and comparison sources may need to scroll. The last two commands take the seven red lines and use ice at the valve for a quiet service stair route, then bring back a flight clasp in a separate losing run. Set `CAPTURES=.work/first` on one command to save gameplay JPEGs, including the HUD.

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

Chrome, Edge, Firefox and Playwright WebKit each completed four runs. First person, third person and two landscape touch runs (844 × 390 and 874 × 292 with safe margins) returned the same ticks, scores and standings. Each touch run switched cameras 271 times (63 in flight, 64 on the mat and 144 during the night assignment).

The flight judges start the race clock at the end of the launch. Their time was 9:13.73. The mat player won all four bouts and Liam finished by leg lock. The heist used 19 commands, all nine cadets' abilities, two coordinated releases, three patrol observations and a concealed exchange. Two detections were recoverable. The hearing awarded 60 points and put Second Squad first.

The heist included 4:56 planning, 5:30 scouting, 8:10 infiltration, 6:23 in the study, 1:49 escape and 1:23 presenting (rounded individually). Reconnaissance is optional. A practiced undetected route took 6:37. The three-hour deadline applies until the player reports to the lectern.

## Frame Times

Use the real-time controller to leave the browser clock, animation, persistence and frame scheduling in place. It drives the same Standard route. Allow about 47 minutes for each command. Keep the tab active.

```bash
node scripts/play-live.mjs http://127.0.0.1:5173/ first
node scripts/play-live.mjs http://127.0.0.1:5173/ third
node scripts/play-live.mjs http://127.0.0.1:5173/ switch
BROWSER=webkit PHONE=1 node scripts/play-live.mjs http://127.0.0.1:5173/ first
SLOWDOWN=4 PHONE=1 node scripts/play-live.mjs http://127.0.0.1:5173/ third
```

`PHONE=1` selects touch menus, 844 × 390 CSS pixels and a pixel ratio of 3. The browser clock still drives the campaign. The script supplies movement at each simulation step and activates enabled dialogue choices. In a live phone run, switching uses the touch control’s action directly. Use the stepped touch campaigns above for actual taps and hit testing. `SLOWDOWN` affects Chromium CPU work.

The report includes elapsed wall time, simulation steps, frame count, median, 95th and 99th percentiles, worst frame, frames over 34 ms, GPU, resolution and graphics quality. It checks the final standings and result history. For shorter samples set `PROFILE=sample` on a campaign run. Exclude screenshots from frame measurements.

### Full Runs In Chrome

On revision `4737066`, Chrome 159 used the Apple M5 Pro through Metal. The tests ran separately in fresh browser profiles against a local Vite build. High graphics and adaptive resolution were enabled. The drawing buffer stayed at 1440 × 900. Timings cover active play and include drawing, audio and normal saves. The figures describe browser animation intervals. GPU execution time and input latency were not measured.

| View | Race | Mats | Heist | Total | Intervals | FPS in each event | 95th percentile | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First | 9:24.404 | 9:21.471 | 28:09.390 | 46:55.265 | 168,920 | 60.00 | 16.7 ms | 16.8 ms |
| Third | 9:24.420 | 9:21.486 | 28:09.394 | 46:55.300 | 168,922 | 60.00 | 16.7 ms | 16.8 ms |
| Switching | 9:24.421 | 9:21.489 | 28:09.389 | 46:55.299 | 168,922 | 60.00 | 16.7 ms | 16.8 ms |

The wall times include frame boundaries. The live controller sampled one additional 120 Hz step at the end of the night assignment. Event times on the judges' clocks, scores and final standings matched the stepped campaigns.

During the live switching run the script pressed `V` at the same actions as the touch tests. It compared the simulation state immediately before and after each press. It timed up to 15 animation intervals after the first draw in each new view. Overlapping intervals counted once. The 63 changes in flight, 64 in combat and 144 on the night assignment matched the controlled runs. On Chrome 159, the longest of the 4,056 intervals following a change was 16.8 ms.

## Landscape Touch

Use an 844 × 390 viewport and a pixel ratio of 3. The game caps the drawing buffer for the selected graphics level. Repeat with `third` in place of `first`.

```bash
url=http://127.0.0.1:5173/
DPR=3 PHONE=1 PROFILE=sample RECON=1 LAMPS=1 WPM=150 LINE=ivory node scripts/play-campaign.mjs "$url" first
BROWSER=webkit DPR=3 PHONE=1 PROFILE=sample RECON=1 LAMPS=1 WPM=150 LINE=ivory node scripts/play-campaign.mjs "$url" first
SLOWDOWN=4 DPR=3 PHONE=1 PROFILE=sample RECON=1 LAMPS=1 WPM=150 LINE=ivory node scripts/play-campaign.mjs "$url" first
```

Each sample uses the browser clock for five seconds at selected gates, bouts and locations during the heist. The Chromium slowdown applies to the test page's CPU work. The desktop GPU still draws each scene. These runs check layout, responsiveness and the effect of reduced CPU time. They cannot measure a phone's sustained performance or thermal limits.

On the test Mac, each run sampled three flight gates, three bouts and eight parts of the night assignment (70 seconds in total). The drawing buffer stayed at 1240 × 572. The game produced the same times, choices and scores as the desktop runs. No sampled interval exceeded 34 ms.

| Browser | Camera | CPU slowdown | Flight FPS | Mat FPS | Heist FPS |
| --- | --- | ---: | ---: | ---: | ---: |
| Chrome 159 | First | 1× | 59.94 | 60.00 | 60.00 |
| Chrome 159 | Third | 1× | 60.00 | 60.00 | 60.00 |
| WebKit 26.5 | First | 1× | 60.03 | 60.09 | 60.11 |
| WebKit 26.5 | Third | 1× | 60.27 | 60.02 | 60.06 |
| Chrome 159 | First | 4× | 60.00 | 60.00 | 59.93 |
| Chrome 159 | Third | 4× | 59.94 | 60.00 | 59.95 |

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

The camera tests cover standing and crouching near the map frame, a shelf on the left, a blocked shoulder view and returning to walking at 30, 60 and 90 Hz. During inspection the renderer can shift the rider's upper body to give the paper room. The simulation keeps the same player position, lean and detection state.

Use `HAND_PRACTICE=1` for the larger gloves or `HAND_VIEW=1024x768` for a tablet. The hand test checks the skinned thumb and fingertips against the curved sheet, verifies that the braid leaves the page clear and checks that the transcript fits beside it. It also projects map samples back to the printed room locations and checks for thumbs covering the labels. With `HAND_MATRIX=1` the full check covered 212 views in Chrome and another 212 in touch WebKit. Eight focused checks of 76 poses each covered the two uniform sizes and layouts from 740 × 540 to 1992 × 560, including 874 × 292 with the browser controls open.

The input check includes a simulated standard Gamepad API device and simultaneous touch contacts. Input and plan checks also test button centres with a 62 px safe area on each side and a visible height of 292 px. Chrome, Edge, Firefox and Playwright WebKit ran on macOS.

### Mobile Safari

XCTest drove Mobile Safari in Xcode Simulator on an iPhone 16 Pro with iOS 26.5 and an iPhone 17 Pro with iOS 27.0. With two tabs open, Safari left 874 × 292 CSS pixels for the game. The test selected Story, mat practice and Time Trial, changed views during each event, used the pause controls, exited and resumed a saved flight. It also changed a squad assignment, studied the map and queued and released Farsight.

An isolated preview loaded checkpoints from a winning campaign. The tests swiped through the evidence list, compared the public brief with the field return, proved the missing infantry count, traced the supply road and fitted the teaching copy. They also changed the office light, opened earlier checkpoints, rotated a letter and confirmed that its readable text stayed open across a camera change and reload. The iOS 27 tests called Liam during an objection, stood by a disputed answer, heard the other two witnesses offer evidence and reached both decisions.

The simulator and touch emulation use the Mac's hardware. Physical phones, physical controllers and desktop Safari remain unverified.

## Release

Run the following after building. Commands without a URL serve the production files on a temporary loopback port. The takeoff check times the first 12 seconds of flight and verifies that steering begins with a visible place and airspeed. The disk cache check uses a temporary browser profile.

```bash
node scripts/recovery-check.mjs
node scripts/gallery-check.mjs
node scripts/load-check.mjs
TAKEOFF=first PHONE=1 BROWSER=webkit node scripts/load-check.mjs
TAKEOFF=third node scripts/load-check.mjs
DISK_CACHE=1 PHONE=1 BROWSER=webkit node scripts/load-check.mjs https://krishvmehta.com/squad-battle
node scripts/release-check.mjs https://krishvmehta.com/squad-battle
node scripts/input-check.mjs https://krishvmehta.com/squad-battle
```

In six runs of the local production build, Chrome and Edge recorded a longest frame of 16.8 ms. Firefox measured 17.5 ms and WebKit measured 26 ms on desktop and 28 ms in phone emulation. Each run averaged 60 FPS.

Recovery checks include a partial pack, missing fonts, a missing stylesheet or entry script, repeated network errors, a failed event import, a lost graphics context and blocked storage. The gallery checks every portrait, mount and pairing. The load check measures fresh and cached starts and each event's first use. Supply a public game URL to the gallery or load checker to exercise a deployed version. See [deployment](DEPLOYMENT.md) for the domain checks.

### Public Load Times

These samples come from release `7853e1a`, before the takeoff and phone menu changes. A clean browser profile opened [the game](https://krishvmehta.com/squad-battle), then opened the trailing slash URL. Each measurement ends two animation frames after the title menu or event HUD becomes available. Event times start when the pilot selects the event. These individual samples depend on the connection, device and browser cache.

| Browser | CSS viewport | First title | Return | Race | Mat | Heist |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Chrome 159 | 1440 × 900 | 2.39 s | 1.28 s | 1.35 s | 1.35 s | 1.93 s |
| Edge 159 | 1440 × 900 | 2.33 s | 1.38 s | 1.27 s | 1.06 s | 2.20 s |
| Firefox 153 | 1440 × 900 | 2.46 s | 1.48 s | 1.17 s | 1.91 s | 2.78 s |
| Chrome 159 | 844 × 390 | 1.64 s | 0.95 s | 1.02 s | 1.08 s | 1.78 s |
| WebKit 26.5 (private) | 844 × 390 | 2.73 s | 1.83 s | 0.95 s | 2.05 s | 1.72 s |
| WebKit 26.5 (disk cache) | 844 × 390 | 3.36 s | 1.24 s | 0.94 s | 1.45 s | 1.66 s |

By the time the title was usable, the browsers had recorded about 17 MB of completed resource transfers on desktop and 11.4 MB with phone emulation. More art streams in the background. Playwright WebKit requested art again in a private browsing context. With a disk cache, it reused the art even after closing and reopening the browser. The public return visit reported zero transferred asset bytes in that profile. The game waited for a user gesture before loading sound. The complete release contained 86 versioned assets and one HTML page (57,061,384 bytes before HTTP compression).
