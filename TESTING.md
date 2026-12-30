# Testing Squad Battle

Use Node.js 24. Run the tests in this checkout. The browser checks use disposable profiles, the local assets and the installed Playwright library. They leave the player's saves alone.

```bash
npm ci
npm test
npm run build
```

On revision `860fea8`, all 223 tests passed both here and in a clean export. The resulting release files were identical. The build runs the type checker and unpacks all 151 art inputs to check the lossless packages. The simulation tests cover 120 Hz flight and recovery, complete bouts, collisions, scorekeeping, cutoffs, commands, pathfinding, interruption and restoration. The heist journeys cover all nine entrance and exit combinations, a quiet run, a pursuit, reassignment, an extra patrol, different submissions, an interrupted Time Trial and the three-hour limit.

## Sparring

Run the fighting and save tests without starting a browser.

```bash
node --import tsx --test tests/mats*.test.ts tests/archive.test.ts
```

The [Simple tests](tests/mats-simple.test.ts) follow the visible prompts with a 450 ms delay in Standard Story and Practice. They use only Strike and Guard and check the result of all four bouts. Other cases cover a single tap from the bell, retreating, blocking, escaping, finishing a lock, changing style and resuming an older save. The [Classic tests](tests/mats.test.ts) include a manual replay with movement, counters, grabs and a final leg lock.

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

Use the real-time controller with `npm run dev` still running. The browser drives the animation, simulation, audio and saves. The pilot follows the Standard route. Allow about 47 minutes per command.

```bash
url=http://127.0.0.1:5173/
RELEASE=1 node scripts/play-live.mjs "$url" first
RELEASE=1 node scripts/play-live.mjs "$url" third
RELEASE=1 node scripts/play-live.mjs "$url" switch
RELEASE=1 BROWSER=webkit PHONE=1 node scripts/play-live.mjs "$url" first
RELEASE=1 SLOWDOWN=4 PHONE=1 node scripts/play-live.mjs "$url" switch
```

Run `npm run build` first for `RELEASE=1`. The script serves `dist` on a temporary loopback port and loads the test inputs from Vite. Playwright appends one export to the entry module in this browser session so the pilot can sample the game. The files on disk and the public build stay unchanged. Omit `RELEASE` to test the development server instead.

`PHONE=1` selects touch menus, 844 × 390 CSS pixels and a pixel ratio of 3. The browser clock still drives the campaign. The script supplies movement at each simulation step and activates enabled dialogue choices. In a live phone run, switching uses the touch control’s action directly. Use the stepped touch campaigns above for actual taps and hit testing. `SLOWDOWN` affects Chromium CPU work.

The report includes elapsed wall time, simulation steps, frame count, median, 95th and 99th percentiles, worst frame, frames over 34 ms, GPU, resolution, graphics quality and changes to the target rate. It checks the final standings and result history. For shorter samples set `PROFILE=sample` on a campaign run. Exclude screenshots from frame measurements.

### Full Runs In Chrome

On revision `4737066`, Chrome 159 used the Apple M5 Pro through Metal. The tests ran separately in fresh browser profiles against a local Vite build. High graphics and adaptive resolution were enabled. The drawing buffer stayed at 1440 × 900. Timings cover active play and include drawing, audio and normal saves. The figures describe browser animation intervals. GPU execution time and input latency were not measured.

| View | Race | Mats | Heist | Total | Intervals | FPS in each event | 95th percentile | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First | 9:24.404 | 9:21.471 | 28:09.390 | 46:55.265 | 168,920 | 60.00 | 16.7 ms | 16.8 ms |
| Third | 9:24.420 | 9:21.486 | 28:09.394 | 46:55.300 | 168,922 | 60.00 | 16.7 ms | 16.8 ms |
| Switching | 9:24.421 | 9:21.489 | 28:09.389 | 46:55.299 | 168,922 | 60.00 | 16.7 ms | 16.8 ms |

The wall times include frame boundaries. The live controller sampled one additional 120 Hz step at the end of the night assignment. Event times on the judges' clocks, scores and final standings matched the stepped campaigns.

During the live switching run the script pressed `V` at the same actions as the touch tests. It compared the simulation state immediately before and after each press. It timed up to 15 animation intervals after the first draw in each new view. Overlapping intervals counted once. The 63 changes in flight, 64 in combat and 144 on the night assignment matched the controlled runs. On Chrome 159, the longest of the 4,056 intervals following a change was 16.8 ms.

### Additional Measurements

On `6a5e15b`, first-person Chrome and Edge averaged 60 FPS in each event at 1440 × 900. First-person Firefox averaged 60 FPS and third-person Firefox averaged 120.13 to 120.18 FPS. The display clock differed between sessions. First-person Playwright WebKit averaged 60, 60 and 59.99 FPS. The third-person run exposed the problem described below. Chrome with touch input and camera changes averaged 60, 60 and 59.99 FPS at 1240 × 572.

On `860fea8`, Mobile Safari ran a complete first-person campaign in Xcode Simulator on an iPhone 17 Pro with iOS 27.0. The simulator used Light at 1240 × 414 in an 874 × 292 viewport. XCTest started play and the automated pilot drove a local instrumented build. The campaign finished in 46:55.37 with 168,548 measured intervals and the same standings as the desktop run.

| Event | Mean FPS | 95th percentile | Longest interval |
| --- | ---: | ---: | ---: |
| Race | 59.99 | 17 ms | 49 ms |
| Mats | 59.99 | 17 ms | 62 ms |
| Heist | 59.79 | 17 ms | 285 ms |

These measurements describe the simulator running on the Mac. Physical phone performance may differ.

### Changing Frame Rates

Run this test on a machine that can render the planning table at 60 FPS. The test imposes changes on the game clock and checks the actual drawing buffer. Use the full campaigns above for browser performance measurements.

```bash
BROWSER=webkit node scripts/cadence-check.mjs http://127.0.0.1:5173/
GPU_DELAY=1 node scripts/cadence-check.mjs http://127.0.0.1:5173/
```

Adaptive resolution leaves the graphics preset alone. It samples the browser's frame rate during loading. A slower, steady rate during play also needs evidence that the CPU and GPU have time to spare. The game checks for GPU completion without blocking. It raises the target after five faster frames. Touch controls use a 30 FPS threshold and the display can run faster.

On release `6a5e15b`, Playwright WebKit settled at 30 FPS about 56 seconds into a third-person campaign. The older controller switched graphics presets on every stage, even though that did not raise the frame rate. It reached 868 × 542 on Light. Changing the lighting during play coincided with a 3,358 ms interval in the heist. In a separate test, imposing a 30 Hz clock on the planning scene caused four blank frames in 18 seconds.

Chrome, Edge, Firefox and Playwright WebKit each ran the same sequence with the revised controller. With 18 seconds at a simulated 30 Hz the planning table stayed at 1440 × 900 on High. At 24 Hz for 16 seconds the buffer dropped to 792 × 495. Returning to 60 Hz brought it back to 1440 × 900. Each resize drew a visible image and kept the High lighting.

`GPU_DELAY=1` compares two imposed 30 Hz periods. First the test delays one GPU reply per sample. Next it reports the GPU as busy for ten seconds. Chrome and Edge kept the full buffer through the first period and reduced the pixel count in the second. Each check makes at most two nonblocking queries.

Use the settings check to cycle through the four presets on the title, during flight, on the mat and by the table. A change prepares the final choice behind the loading screen. Returning to the original choice skips that work. The test checks the rendered pixels, shadow maps, lamps, light shafts, uniform detail, mat texture and all six mountain meshes. It compares the paused simulation, mission and camera across changes. Both sets passed in all four browsers, including the 874 × 292 layout with 62 px at each side. The menu now centres between the top and bottom safe areas so the return button fits above the lower edge.

```bash
node scripts/preset-check.mjs http://127.0.0.1:5173/
BROWSER=webkit SHORT_SCREEN=1 node scripts/preset-check.mjs http://127.0.0.1:5173/
```

The heist used to upload stale mountain meshes after a terrain change. Cycling through four presets added five more geometries each time. After linking the indoor views to the current terrain, Chrome completed 24 changes and WebKit completed 16. At the planning table all four presets returned to the same counts of uploaded geometries, textures and shader programs after warmup. Three.js counts uploaded objects. Total GPU memory can vary.

In a separate check, each browser changed between Light and High in both views during a grapple, on the stairs, while fitting the teaching map, with one pin released, after rolling the map, on the assisted escape and during the presentation. Each check started from a played position. The lens position and orientation stayed fixed. All 56 runs matched an independent copy of the simulation for the following 180 steps, checked every 30 steps.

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
node --import tsx scripts/chart-check.mjs "$url"
node --import tsx scripts/brief-check.mjs "$url"
node --import tsx scripts/results-check.mjs "$url"
HAND_MATRIX=1 HAND_UI=1 node scripts/hands-check.mjs "$url"
CAST_RECON=1 node scripts/cast-check.mjs "$url"
INTERIOR_BENCH=1 node scripts/interior-check.mjs "$url"
node scripts/cinema-check.mjs "$url"
node scripts/audio-check.mjs
```

The plan check verifies that the GPU texture stays unchanged at rest, responds to all three approach selections and updates when the squad moves. The signal check confirms the initially selected plan and contextual order. The valve check compares a silent release to a noisy one and checks the guard’s memory and the state after reloading. The checkpoint check loses a raid to the watch, retries from the study, infiltration or scouting, then reloads and checks the clock, patrols and earlier event results. Inspection checks exercise physical and typeset documents. The hearing check reloads during an objection and tests the witness choice. The hand checks include the limits of the field of view, either shoulder at the hearing, mask visibility, grips, a crouched reach over the desk, paper corners, selecting points on the held plan and leaving a frozen valve behind before returning to it. The cast test samples the chart transfer in both views. For a touch layout use `HAND_BROWSER=webkit HAND_TOUCH=1`, `CAST_BROWSER=webkit CAST_TOUCH=1` or `INTERIOR_BROWSER=webkit INTERIOR_TOUCH=1` with the matching script.

The chart check compares a fresh drawing of the classified map with the 3D material, its GPU texture and the flat input surface while tracing. It checks every pixel at 2048 × 1280 after a false start, three correct marks, a reload, changes of view and a return to the map during testimony. All 72 comparisons matched across Chrome, Edge, Firefox and WebKit with mouse and touch. The renderer transfers only the area around each new mark. On this route the three updates transferred 871,196 bytes of RGBA data in place of 31,457,280 bytes for three full sheets.

The heist uploads the audience and both wall maps during loading. To isolate spikes found in the WebKit runs, the same inputs were replayed at normal speed as the player entered the office, exchanged the map and returned to the hearing. Before preloading, the longest intervals in those windows were 48, 42 and 45 ms. After preloading they were 26, 22 and 19 ms in first person and 19, 22 and 21 ms in third person. These are individual samples. The room textures and mesh detail stayed the same. In a separate sample lasting 5.3 seconds at the planning table, the number of 1400 × 920 floor plan uploads fell from 18 to one.

The planning table, watch desk and administrative offices use the General's inkwell and feather. The renderer skips zero-length cylinders. Their end faces previously supplied invalid normals and produced black bars next to the quill. The interior check inspects lit wall and furniture vertices used by the triangles in each room. It excludes unused vertices at sphere poles. The two views at each of 59 positions passed in desktop Chrome and WebKit (1,341,932 normals) and touch WebKit (1,288,364 normals).

The camera tests cover standing and crouching near the map frame, a shelf on the left, a blocked shoulder view and returning to walking at 30, 60 and 90 Hz. During inspection the renderer can shift the rider's upper body to give the paper room. The simulation keeps the same player position, lean and detection state.

Use `HAND_PRACTICE=1` for the larger gloves or `HAND_VIEW=1024x768` for a tablet. The hand test checks the skinned thumb and fingertips against the curved sheet, verifies that the braid leaves the page clear and checks that the transcript fits beside it. It also projects map samples back to the printed room locations and checks for thumbs covering the labels. With `HAND_MATRIX=1` the full check covered 212 views in Chrome and another 212 in touch WebKit. Eight focused checks of 76 poses each covered the two uniform sizes and layouts from 740 × 540 to 1992 × 560, including 874 × 292 with the browser controls open.

The input check includes a simulated standard Gamepad API device and simultaneous touch contacts. Input and plan checks also test button centres with a 62 px safe area on each side and a visible height of 292 px. Chrome, Edge, Firefox and Playwright WebKit ran on macOS.

### Mobile Safari

XCTest drove Mobile Safari in Xcode Simulator on an iPhone SE (3rd generation) and an iPhone 16 Pro with iOS 26.5 and an iPhone 17 Pro with iOS 27.0. With the tab bar open on the Pro models, Safari left 874 × 292 CSS pixels for the game. The SE tests used a 667 × 375 point display in landscape with the Safari toolbar visible. The test selected Story, mat practice and Time Trial, changed views during each event, used the pause controls, exited and resumed a saved flight. It also changed a squad assignment, studied the map and queued and released Farsight.

An isolated preview loaded checkpoints from a winning campaign. The tests swiped through the evidence list, compared the public brief with the field return, proved the missing infantry count, traced the supply road and fitted the teaching copy. They also changed the office light, opened earlier checkpoints, rotated a letter and confirmed that its readable text stayed open across a camera change and reload. The iOS 27 tests set all three lamp circuits, armed the shutters to drop when the map moved, called Liam during an objection, stood by a disputed answer, heard the other two witnesses offer evidence and reached both decisions.

On the public release `860fea8`, the iPhone 17 Pro simulator selected Balanced at the title, moved to High in Time Trial and changed back to Light at the table. Both perspectives remained playable and a reload kept the selected setting. The same simulator started Story, reloaded it, resumed flight, practised guards and strikes, assigned Liam and released Farsight.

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

Recovery checks include a partial pack, missing fonts, a missing stylesheet or entry script, repeated network errors, a failed event import, a lost graphics context followed by a viewport change and blocked storage. The gallery checks every portrait, mount and pairing. The load check measures fresh and cached starts and each event's first use. Supply a public game URL to the gallery or load checker to exercise a deployed version. See [deployment](DEPLOYMENT.md) for the domain checks.

### Public Load Times

These samples come from release `6a5e15b`. A clean browser profile opened [the game](https://krishvmehta.com/squad-battle), then opened the trailing slash URL. Each measurement ends two animation frames after the title menu or event HUD becomes available. Event times start when the pilot selects the event. These individual samples depend on the connection, device and browser cache.

| Browser | CSS viewport | First title | Return | Race | Mat | Heist |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Chrome 159 | 1440 × 900 | 2.52 s | 1.30 s | 1.28 s | 0.95 s | 2.15 s |
| Edge 159 | 1440 × 900 | 2.63 s | 1.45 s | 1.28 s | 1.06 s | 1.88 s |
| Firefox 153 | 1440 × 900 | 2.56 s | 1.40 s | 1.18 s | 2.02 s | 2.64 s |
| Chrome 159 | 844 × 390 | 2.17 s | 0.96 s | 1.05 s | 1.03 s | 1.65 s |
| WebKit 26.5 (private) | 844 × 390 | 2.38 s | 1.78 s | 1.28 s | 1.68 s | 1.65 s |
| WebKit 26.5 (disk cache) | 844 × 390 | 1.86 s | 1.18 s | 1.30 s | 1.75 s | 1.82 s |

On the preceding release `62b1018`, the first Edge profile took 6.81 s. Two further clean profiles opened it in 2.47 s and 2.44 s. The longer delay did not recur in the Edge sample above.

By the time the title was usable, the browsers had recorded about 17 MB of completed resource transfers on desktop and 11.4 to 12.1 MB with phone emulation. More art streams in the background. Playwright WebKit requested art again in a private browsing context. With a disk cache, its return visit reported 300 bytes transferred for game assets. Chrome, Edge and Firefox reported zero on the return visit. The game waited for a user gesture before loading sound. The complete release contained 86 versioned assets and one HTML page (57,077,308 bytes before HTTP compression).
