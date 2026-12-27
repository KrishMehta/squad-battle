# Squad Battle

[Play the game](https://krishvmehta.com/squad-battle) or see [setup and controls](README.md), [verification](TESTING.md) and [deployment](DEPLOYMENT.md).

## Gameplay

- The race has nine sectors, two route choices and a midair recovery. Four mat bouts use counters, holds and throws. Liam fights the deciding match. Results carry into the final challenge on a 24-squad board.
- The night assignment connects planning, scouting, infiltration, investigation, escape and Battle Brief. Nine cadets, 26 spaces, three ascents and returns, variable patrols, five possible submissions, paired reports and a physical map exchange are playable. Both views use the same simulation.
- The measured Standard route lasted 46:55.26. Flight occupied 20.05%, the mats 19.94% and the night assignment 60.01%. The pilot read at 150 words per minute. The heist received the most stage-specific development. Through `c149509`, 67 commits touched its systems, 13 touched the race and 13 touched the mats. Commits overlap and no separate time sheets were kept.
- The watch can challenge a pass or push through a door. The service stair can be cooled with the steam wheel or Ridoc's ice. Recent work also covers speech, hand contact on the roll, switching cameras during orders, the sightline in a dive and returning to earlier heist checkpoints.

## Verification

The clean build and 202 tests passed. The three campaign runs in Chrome, Edge, Firefox and Playwright WebKit matched at every stage, including 271 changes of view per switching run. Six additional campaigns covered defeat, a quiet shortcut, the valve and alternative exits. The 840 patrol and puzzle replays each recovered the map, survived six reloads and won the award. See [testing](TESTING.md) for scope and commands.

The independent game project deploys `main` automatically. The 24 routing tests, 48 site checks, desktop and phone homepage comparisons and 22 checks of existing games passed. The original baselines and captures remain in the ignored workspace.
