# Squad Battle

[Play Squad Battle](https://krishvmehta.com/squad-battle). This unofficial, single-player fan game adapts the competition in Chapter 25 of Rebecca Yarros's *Fourth Wing*. Race above Basgiath, fight the deciding match as Liam and help Imogen lead Second Squad on a night assignment. The story ends with the award. The project has no affiliation with the author or publisher.

## Run

Install Node.js 24 with npm. Run these commands in this repository.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite in a WebGL 2 browser. Play in landscape on a phone. Use headphones to hear which side of a door a patrol is on. Audio starts with a user gesture. Everything needed to run the game is in this checkout, including the models, textures and score. No account, previous save, neighbouring repository or API key is required.

## Play

- **Begin** starts Story. Follow the ivory flags in the race, take the centre of the mat and report to the planning table after the fourth bout. Standings follow all 24 squads. A poor race or a lost bout still lets you attempt the final assignment.
- **Continue** opens local saves by mode. The pause menu offers a checkpoint retry and a full event restart. The browser stores settings, saves and the last 60 event results in `squad-battle.v1`. Saves stay with the current browser profile and site. Blocking storage or clearing site data affects persistence.
- **Practice** starts any event with a choice of eleven riders. Their dragons stay paired. In the heist this changes your appearance and keeps the squad's abilities. Practice allows recovery after capture.
- **Challenges** includes the entire Squad Challenge with expert opponents and additional guards, and a heist-only Time Trial with personal bests. Open Personal records to compare attempts.
- **Riders & Dragons** lets you orbit the models, examine the portraits and inspect all twelve dragons. In the gallery use `Q` and `E` to change rider, `V` to cycle views and `Z` for a closer look.

## Controls

The first two events start in third person. The heist starts in first person. Switch at any time. Each event remembers its own camera. Controller labels use the standard Gamepad API layout.

| Action | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move or steer, look | WASD, drag or mouse | Left stick, right stick |
| Switch view, swap shoulder, centre | V, H, Z | D-pad up, D-pad right, R3 |
| Pause, back | P, Esc | Menu, B |
| Surge, brake, brace | Shift, B, Space | RT, LT, A |
| Guide toward the next gate, choose red line | Hold G, E | Hold LB, X |
| Strike, heavy strike, guard | J, K, L | A, X, LT |
| Evade, grapple | Space, E | B, Y |
| Run, crouch, interact | Shift, C, E | RT, B, A |
| Lean left or right, ease a door open | Q or R, O | LB or RB, LT |
| Raise or put out the light, throw a stone | F, X | X, D-pad left |
| Squad, plan and evidence | Tab, M | Y, D-pad down |

Push forward to dive and pull back to climb. Use short bursts on straight sections. Brace before a tight turn. On the mat, tap guard just before impact to counter. Hold grapple when your rival is off balance, drive diagonally to throw and pull back to lock. Hold guard and pull away to escape.

In the heist click the view to capture the mouse. Drag or use the arrow keys when pointer lock is unavailable. While inspecting a letter, drag to turn it, choose **Closer** to bring it in or press `Z` to face it forward. Use `T` or **Read text** to show the transcript. Showing or hiding the text stays in effect through camera changes and saves until you put the letter away. Use `P` to pause without closing it.

On touchscreens, move with the left stick, drag the open view with a second finger and use the eye button to switch cameras. A gold line beside a long list shows your scroll position. Swipe the list to see the remaining reports. How to Play follows the active input device.

## The Night Assignment

1. Face a cadet and consult them before leaving the table. Choose a target, duties, both routes and a contingency. The blue counter marks the way in and the brass counter marks the way back. You can change the route during the mission.
2. Follow a lead on the plan or head straight for your target. Watch a patrol, listen from cover, compare documents and inspect the lamplighter's board. A projected decoy and a change of guard have different effects.
3. Aim at a lock, a guard or a piece of evidence before giving an order. Select a place on the plan to send a cadet there. Stage several actions and release them together. Recall the squad if a partner falls behind.
4. Choose what to bring back. The chart requires a route trace, two fastenings and a partner to roll it. Carrying the roll slows you down. Keep a helper close and use what you learned on the way in.
5. Reach the lectern in Battle Brief before the third bell and defend your choice. The winning submission earns 60 points. Evidence can give a witness grounds to support an answer.

At a guarded door, use `O` to peek and watch the alarm thread. If a sentry pushes from the other side, step back to let the door swing. The night pass buys one challenge. A second sentry can still stop you.

In the watch mess, turning the valve cools both hot latches and whistles at the landing. Signal Ridoc while looking at the wheel to cool the line in silence. He can also cool a single latch. The further he has to walk, the longer the order takes.

When the watch closes in, you can still ask Rhiannon to fetch a document. Read it under Evidence once you reach cover.

Use **Earlier checkpoints** from pause or a loss to return to an earlier phase of the heist. The squad, patrols, evidence and clock return to that moment. You lose later checkpoints and keep the race and mat results. If device storage runs low, the game tries to save your latest progress and keeps earlier checkpoints for the session.

The three-hour clock takes 33 minutes at Standard speed, 36 on Guided and 27 on Expert. Squad orders slow the action to 21%. Reading, reconnaissance and planning still cost time. Reporting to the lectern stops the deadline before the hearing.

## Settings

Choose difficulty for a new campaign under Display. Use Guided for more help. Select **Graphics** to cycle through Light, Balanced, High and Cinema. Choose **Apply and return** or press `Esc` to prepare the selected preset. Use Light on slower devices. Adaptive resolution adjusts the pixel count and keeps your chosen lighting.

Increase **Night shadow detail** if the corridors are too dark on your display. This leaves the guards' sight unchanged. Immersive HUD hides secondary cues. Readable documents opens a typeset copy. Camera includes the three starting views, field of view, chase distance, shoulder, recentering, sensitivity for each input, inversion, reduced motion, horizon stabilisation, bob, shake and blur. Sound separates music, effects and ambience.

## Build And Test

```bash
npm test
npm run build
npm run preview
```

Preview the production layout at [localhost](http://127.0.0.1:4173/squad-battle). The build validates the packed art, checks TypeScript and writes `dist/squad-battle.html` and fingerprinted files to `dist/assets/squad-battle/build/`.

See [testing](TESTING.md) for browser runs and measurements and [deployment](DEPLOYMENT.md) for the private repository, automatic release and domain checks. [Design](DESIGN.md) separates source details from rules added for play. [Assets](ASSETS.md) and [sound](SOUND.md) document the supplied models, constituent software, music and recordings.

Alpine terrain adapted from swissALTI3D, ©swisstopo.
