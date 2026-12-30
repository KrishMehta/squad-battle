# Squad Battle

[Play Squad Battle](https://krishvmehta.com/squad-battle) · [Controls](#controls) · [Local installation](#local-installation) · [Technical architecture](#technical-architecture)

## Overview

Squad Battle is a single-player competition between 24 squads. Race through the mountains on dragonback, fight the deciding bout as Liam and help Imogen lead Second Squad into the college after dark. The evidence you bring back shapes the final hearing. The game uses TypeScript, Three.js and WebGL 2.

This is an unofficial fan game inspired by Rebecca Yarros’s *Fourth Wing*. It has no affiliation with or endorsement from the author or publisher.

## Gameplay Screenshots

[![A rider banks between ivory flags and other dragons above the Bell Towers](docs/images/sky-race.jpg)](https://krishvmehta.com/squad-battle)

| On the mat | The general’s office |
| --- | --- |
| [![Rhiannon and her opponent grapple on the mat in front of the crowd](docs/images/grapple.jpg)](docs/images/grapple.jpg) | [![Blue light illuminates a rider’s hand as she approaches the general’s desk](docs/images/office.jpg)](docs/images/office.jpg) |

Alpine terrain adapted from swissALTI3D, ©swisstopo.

## Play Online

Open [krishvmehta.com/squad-battle](https://krishvmehta.com/squad-battle) in a browser with WebGL 2 and hardware acceleration. Choose **Begin** for Story. Follow the ivory flags in the race, take the centre of the mat and report to the planning table after the fourth bout. Play in landscape on a phone. Headphones help you hear which side of a door a patrol is on.

**Continue** opens local saves by mode. The browser stores settings, saves and the last 60 event results in `squad-battle.v1`. Saves stay with the current browser profile and site. Blocking storage or clearing site data affects persistence.

### Controls

The first two events start in third person. The heist starts in first person. Switch at any time. Each event remembers its own camera. Controller labels use the standard Gamepad API layout.

| Action | Keyboard or mouse | Standard gamepad | Touch in landscape |
| --- | --- | --- | --- |
| Move or steer | W A S D | Left stick | Drag the stick |
| Look around | Drag or move the mouse | Right stick | Drag the open view |
| Switch view, swap shoulder, centre | V, H, Z | D-pad up, D-pad right, R3 | Eye, arrow, diamond |
| Pause or go back | P, Esc | Menu, B | Pause, Back |
| Race · Surge, brake, brace | Shift, B, Space | RT, LT, A | Surge, Brake, Brace |
| Race · Follow the next gate, choose red line | Hold G, E | Hold LB, X | Hold Guide, Line |
| Mat · Strike or finish | J or left click | A | Strike |
| Mat · Guard or escape | Shift, L or right click | LT | Guard |
| Mat · Heavy strike, evade, grapple | K, Space, E | X, B, Y | Heavy, Dodge, Grab in Classic |
| Heist · Run, crouch, interact | Shift, C, E | RT, B, A | Run, Low, Use |
| Heist · Lean left or right, ease a door open | Q or R, O | LB or RB, LT | Lean L or Lean R, Peek |
| Heist · Toggle light, throw a stone | F, X | X, D-pad left | Light, Toss |
| Heist · Squad orders, plan and evidence | Tab, M | Y, D-pad down | Squad, Plan |

On touchscreens, steer with the left thumb and drag the open view with a second finger. Swipe long lists to see the remaining reports. A gold line shows your scroll position. How to Play follows the active input device.

## Features

### Game Modes

- **Story** tracks the standings of all 24 squads. A poor race or a lost bout still lets you attempt the final assignment. Pause to retry a checkpoint or restart the event.
- **Practice** starts any event with a choice of eleven riders. Their dragons stay paired. In the heist this changes your appearance and keeps the squad's abilities. Practice allows recovery after capture.
- **Challenges** includes the entire Squad Challenge with expert opponents and additional guards, and a heist-only Time Trial with personal bests. Open Personal records to compare attempts.
- **Riders & Dragons** lets you orbit the models, examine the portraits and inspect all twelve dragons. In the gallery use `Q` and `E` to change rider, `V` to cycle views and `Z` for a closer look.

### Racing and Sparring

Push forward to dive and pull back to climb. Use short bursts on straight sections. Brace before a tight turn.

**Simple** sparring is the default. Hold **Strike** to step into reach and chain attacks. Tap for one blow. When the red bar appears, hold **Guard** to block or escape a grip. Release it and use **Strike** while the green counter bar lasts. You can steer at any time.

Knock your rival down or push them outside the chalk to score a fall. In the last two bouts, keep holding **Strike** to throw and lock an off-balance rival. The first rider to four falls wins. A lock earns two falls in the third bout and wins the final bout outright.

Change **Sparring** in the pause menu or under **Settings** → **Display** to switch styles without restarting. **Classic** restores manual reach, stamina management and the full touch controls. Time a guard just before impact to parry. Hold Grab and drive diagonally to throw, then pull back to lock. Hold Guard and pull away to escape.

### The Night Assignment

1. Face a cadet and consult them before leaving the table. Choose a target, duties, both routes and a contingency. The blue counter marks the way in and the brass counter marks the way back. You can change the route during the mission.
2. Follow a lead on the plan or head straight for your target. Watch a patrol, listen from cover, compare documents and inspect the lamplighter's board. A projected decoy and a change of guard have different effects.
3. Aim at a lock, a guard or a piece of evidence before giving an order. Select a place on the plan to send a cadet there. Stage several actions and release them together. Recall the squad if a partner falls behind.
4. Choose what to bring back. The chart requires a route trace, two fastenings and a partner to roll it. Carrying the roll slows you down. Keep a helper close and use what you learned on the way in.
5. Reach the lectern in Battle Brief before the third bell and defend your choice. The winning submission earns 60 points. Evidence can give a witness grounds to support an answer.

Click the view to capture the mouse. Drag or use the arrow keys when pointer lock is unavailable. While inspecting a letter, drag to turn it, choose **Closer** to bring it in or press `Z` to face it forward. Use `T` or **Read text** to show the transcript. Showing or hiding the text stays in effect through camera changes and saves until you put the letter away. Use `P` to pause without closing it.

At a guarded door, use `O` to peek and watch the alarm thread. If a sentry pushes from the other side, step back to let the door swing. The night pass buys one challenge. A second sentry can still stop you.

In the watch mess, turning the valve cools both hot latches and whistles at the landing. Signal Ridoc while looking at the wheel to cool the line in silence. He can also cool a single latch. The further he has to walk, the longer the order takes.

When the watch closes in, you can still ask Rhiannon to fetch a document. Read it under Evidence once you reach cover.

Use **Earlier checkpoints** from pause or a loss to return to an earlier phase of the heist. The squad, patrols, evidence and clock return to that moment. You lose later checkpoints and keep the race and mat results. If device storage runs low, the game tries to save your latest progress and keeps earlier checkpoints for the session.

The three-hour clock takes 33 minutes at Standard speed, 36 on Guided and 27 on Expert. Squad orders slow the action to 21%. Reading, reconnaissance and planning still cost time. Reporting to the lectern stops the deadline before the hearing.

### Settings

Choose difficulty for a new campaign under Display. Use Guided for more help. Select **Graphics** to cycle through Light, Balanced, High and Cinema. Choose **Apply and return** or press `Esc` to prepare the selected preset. Use Light on slower devices. Adaptive resolution adjusts the pixel count and keeps your chosen lighting.

Increase **Night shadow detail** if the corridors are too dark on your display. This leaves the guards' sight unchanged. Immersive HUD hides secondary cues. Readable documents opens a typeset copy. Camera includes the three starting views, field of view, chase distance, shoulder, recentering, sensitivity for each input, inversion, reduced motion, horizon stabilisation, bob, shake and blur. Sound separates music, effects and ambience.

## Technical Architecture

| Source | Responsibility |
| --- | --- |
| [Game loop](src/main.ts), [controls](src/controls.ts) and [campaign](src/campaign.ts) | Input, event changes, squad standings and the competition result |
| [Race](src/race/race.ts) and [route](src/race/route.ts) | Flight, gate crossings, rival progress and recovery after a fall |
| [Combat](src/mats/combat.ts) and [grips](src/mats/grip.ts) | Strikes, balance, leverage, throws and escapes |
| [College plan](src/heist/plan.ts) and [watch](src/heist/watch.ts) | Rooms, doors, lines of sight, patrols and pursuit |
| [Squad](src/heist/squad.ts) and [evidence](src/heist/paper.ts) | Cadet orders, charts, letters and other documents |
| [Archive](src/archive.ts) | Preferences, checkpoints, standings and event records |
| [Acoustics](src/audio/acoustics.ts) and [sound](SOUND.md) | Spatial effects, score and watch dialogue |
| [Art packaging](scripts/art-pack.mjs) and [decoder](src/pack.ts) | Grouping assets by event and quality, compression and decoding |

## Physics and Rendering

The simulation advances in steps of 1/120 s. In flight, the [route](src/race/route.ts) measures gate crossings and progress. On the mat, the [grip solver](src/mats/grip.ts) tracks both fighters around a shared centre. In the college, the same floor plan places walls and furniture for drawing, movement and sight checks.

The [riding poses](src/race/riding.ts) and [hands holding evidence](src/heist/hands.ts) use the same rider rig. Switching to first person hides parts of the model that would obstruct the view and keeps the full shadow. See [Assets](ASSETS.md) for interior materials and animation.

## Local Installation

Install Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5173/) or use the address Vite prints if the port is busy. The repository includes the models, textures and score. You can play without an account, API key, previous save or neighbouring repository.

## Testing

Run the tests, then build and preview the game.

```sh
npm test
npm run build
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/squad-battle). See [Testing](TESTING.md) for the browser checks, complete event runs and performance measurements.

### Production Build

`npm run build` validates the packed artwork, checks TypeScript and writes `dist/squad-battle.html` and fingerprinted files to `dist/assets/squad-battle/build/`. See [Deployment](DEPLOYMENT.md) for automatic releases and domain checks.

## Asset Credits

The eleven riders and twelve dragons use AI-generated portraits and illustrations as references. [Assets](ASSETS.md) documents the models, materials and source projects. [Sound](SOUND.md) covers the score, effects and watch dialogue. See the [distributed credits](notices/Gauntlet-credits.txt) for the software and font licences. Keep the terrain credit with published images of the landscape.

The competition follows chapter 25 of *Fourth Wing*. [Design](DESIGN.md) identifies the events from the novel and explains the rules added for play.

## Licence

The [MIT licence](LICENSE) covers my original code. It excludes the characters, dialogue, artwork, models, music and other game assets. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for the scope and the terms for individual materials.

## Fourth Wing Games

[Play the collection](https://krishvmehta.com/#games) or browse the five repositories in story order. Each game runs independently and keeps its own saves.

[The Parapet](https://github.com/KrishMehta/the-parapet) · [The Challenges](https://github.com/KrishMehta/the-challenges) · [The Gauntlet](https://github.com/KrishMehta/the-gauntlet) · **Squad Battle** · [War Games](https://github.com/KrishMehta/war-games)
