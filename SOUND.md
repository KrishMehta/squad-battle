# Squad Battle Audio

[Web Audio](src/audio/index.ts) starts on a player gesture. A muted start requests no audio. At normal levels, the title loads 3,243,393 bytes for music, wind and effects. The twelve local MP3s total 16,514,192 bytes. Music, effects and ambience have independent volume controls. Hiding the tab or pausing suspends playback.

## Score

The seven orchestral recordings total 11 min 12 s. [Scene changes](src/audio/score.ts) crossfade the score. The flight starts partway through the strings so the brass arrives at takeoff. On a long reconnaissance, the two quiet movements alternate. A pursuit takes priority until the patrol has settled.

| Movement | Duration | Scene |
| --- | ---: | --- |
| [Under the Standards](src/audio/standards.mp3) | 73.72 s | Flute and horns on the title and at the presentation |
| [The High Wall](src/audio/highwall.mp3) | 108.17 s | Sweeping strings and brass above the mountains |
| [Chalk and Sinew](src/audio/chalk.mp3) | 101.24 s | Frame drums and low strings on the mats |
| [The Night Ledger](src/audio/ledger.mp3) | 121.75 s | Sparse woodwind phrases, quiet plucked strings and pauses during infiltration |
| [The Watcher's Chart](src/audio/watch.mp3) | 102.79 s | Briefing, reconnaissance and the General's study |
| [Through the Postern](src/audio/postern.mp3) | 106.95 s | Pursuit and escape with a stronger pulse as pressure rises |
| [Before the Long Ascent](src/audio/departure.mp3) | 57.00 s | The opening theme returns for a single victory cadence |

## Listening in the Academy

The [mixer](src/audio/mixer.ts) projects each world sound onto the active camera's axes. A footstep stays where the boot landed as the player turns. Distance delays and softens its attack. A closed door removes high frequencies and lowers the level. The [room response](src/audio/acoustics.ts) crossfades between the open sky, courtyard, hall, corridor, stairs, gym and office. Hearing in the [guard simulation](src/heist/watch.ts) stays independent of the camera and volume settings. The steam wheel combines metal and air recordings. Venting the pipe also makes a sound beyond the closed stair door. The guard can follow that sound to its source.

While the player stands at the desk, passing guards briefly quiet the score, breath, flame and window draft. The left hand carries the flame. Running with the map adds irregular parchment movement and heavier breathing. In the gym, cheers spread from one group of spectators to another. On a dragon, the downstroke drives the wing sound, banking strains the saddle and diving accelerates the wind.

The [105 clips](src/audio/clips.ts) in a mono recording form [63 game cues](src/audio/cues.ts). Footsteps vary with each contact on stone, wood, metal, gravel, grass, carpet and the training mat. Separate stereo tracks supply wind, the night courtyard and the spectators. [The loader](src/audio/library.ts) requests only active tracks, rejects incomplete decodes and corrects the effects recording's encoder delay on WebKit.

### The Watch

The heist loads a separate 482,589-byte [voice recording](src/audio/voices.mp3) when effects are enabled. Two off-duty guards exchange a clue at the mess table. Dale and the Captain speak while on patrol, searching or challenging the player. A guard who sees the stolen map gives a different order. The subtitle clock drives the [speaker selection](src/heist/overheard.ts), mouth movement and playback offset. A restored game or pause can resume partway through the same line.

The source moves with each speaker. Closed doors muffle speech, and nearby voices lower the level of the score, running feet and clothing. A pause in the conversation can signal rising suspicion. Background remarks, orders and the council use captions with room sounds. The story remains playable with sound off.

## Sources

OpenAI Sound generated the original orchestral recordings, interior doors and latches, desk and parchment sounds, magical textures, mat impacts, crowd reactions, distant murmurs, courtyard ambience and twelve original watch lines in four voices. All edits play locally without a generation service.

The supplied War Games effects include horn, saddle, fire and glass recordings generated with OpenAI Sound. Wind, dragon calls, steps and other effects use the supplied Gauntlet library. The edits include CC0 material from Kenney's [Impact Sounds](https://kenney.nl/assets/impact-sounds) and [RPG Audio](https://kenney.nl/assets/rpg-audio), and a bell from [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/). The [Gauntlet credits](notices/Gauntlet-credits.txt) identify the public domain Yellowstone recordings by Jennifer Jerrett, Neal Herbert, the National Park Service and the MSU Acoustic Atlas.

## Verification

Run the unit tests with Node.js 24. The second command uses Playwright and an installed Chrome browser.

```sh
node --import tsx --test tests/audio*.test.ts tests/heist-voices.test.ts
node scripts/audio-check.mjs
```

Add `--phone` for an 844 × 390 touch viewport. Use `--msedge` with an installed Edge browser. Use `--chromium`, `--firefox` or `--webkit` with the corresponding Playwright browser installed. The [browser check](scripts/audio-check.mjs) interrupts the effects and voice transfers and truncates a music response. It tests recovery, muted startup, channel isolation, rotation, moving voices, obstruction, score transitions, a mid-speech pause and disposal. It writes measurements to `.work/sound/<browser>/check.json`.

The mixer passed in Chrome 159, Edge 159, Chromium 149, Firefox 153 and Playwright WebKit 26.5, including touch emulation in Chrome and WebKit. The peak decoded cache in Chrome measured 61.66 MiB at 32 kHz and 46.24 MiB at 24 kHz with touch emulation. This excludes fading sources, reverb and browser overhead.

A 106 s isolated Chrome rehearsal spanning all three events measured -16.8 LUFS integrated and -2.1 dB true peak. Mixer updates took 0.1 ms at the 95th percentile across 6,371 frames. A second 32 s recording used the study desk, the gallery and the actual door obstruction calculation. These two recordings isolate audio from game rendering. A separate review captured the game's stereo output during the approach to the mess, the service stair challenge, the crossing into Dispatch and a pursuit in the command gallery. No physical phone was tested.
