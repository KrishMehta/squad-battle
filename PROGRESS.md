# Squad Battle

[Play the game](https://krishvmehta.com/squad-battle) or see [setup and controls](README.md), [verification](TESTING.md) and [deployment](DEPLOYMENT.md).

## Gameplay

- The race has nine sectors, two route choices and a midair recovery. Four mat bouts use counters, holds and throws. Liam fights the deciding match. Results carry into the final challenge on a 24-squad board.
- The night assignment connects planning, scouting, infiltration, investigation, escape and Battle Brief. Nine cadets, 26 spaces, three ascents and returns, variable patrols, five possible submissions, paired reports and a physical map exchange are playable. Both views use the same simulation.
- The measured Standard route lasted 46:55.26. Flight occupied 20.05%, the mats 19.94% and the night assignment 60.01%. The pilot read at 150 words per minute. The heist received the most stage-specific development. Through `860fea8`, 83 commits touched `src/heist`, 17 touched `src/race` and 16 touched `src/mats`. These counts overlap, exclude shared systems and cannot measure hours spent on each stage.
- The watch can challenge a pass or push through a door. The service stair can be cooled with the steam wheel or Ridoc's ice. Players can return to earlier heist checkpoints and keep a letter open across a camera change or reload. Riders plant each boot on the stairs and shift back to study a letter in confined spaces. At Battle Brief, the cadet who can support a disputed claim steps forward.
- The heist prepares the office charts and hearing audience during loading. The floor plan retains its ink at the table, then tracks the squad in the field. The military map transfers only the area around a new mark. The lamp board reuses the same surface as the player moves each shutter. The 3D engraving and the controls share their floor names.

## Graphics

The renderer keeps the selected lighting when the browser changes its frame rate. Graphics changes apply on leaving Settings. Rebuilding an indoor scene keeps the active lens, fighters, squad, evidence and patrols. Heist windows follow the same terrain detail as the flight. The return button stays within the available space above a phone’s home indicator. The planning table uses the study’s ink and feather. Removing collapsed cylinders fixed black stripes beside the quill.

## Verification

All 223 tests passed in the working tree and a clean Git export. Both builds produced byte-identical files. The 16 campaigns in Chrome, Edge, Firefox and Playwright WebKit matched at every stage, including 271 changes of view per switching run. Eight additional campaigns covered defeat, a quiet shortcut, the valve and alternative exits. The 840 patrol and puzzle replays each recovered the map, survived six reloads and won the award. See [testing](TESTING.md) for scope and commands.

Mobile Safari on a simulated iPhone exposed clipped actions when the tab bar was open. The revised menus passed flight, mat, heist, document and map checks. Three real-time Chrome campaigns on `4737066` each lasted about 46:55 and averaged 60 FPS in all three events. The longest interval after a camera change was 16.8 ms. On `860fea8`, a full first-person run in the iPhone 17 Pro simulator averaged 59.79 to 59.99 FPS per stage. The longest interval was 285 ms during the heist. Physical phones and controllers remain unverified.

The independent game project deploys `main` automatically. The 24 routing tests, 48 site checks, desktop and phone homepage comparisons and 25 checks of existing game routes and assets passed. The original baselines and captures remain in the ignored workspace.
