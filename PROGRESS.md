# Squad Battle

[Play the game](https://krishvmehta.com/squad-battle) or see [setup and controls](README.md), [verification](TESTING.md) and [deployment](DEPLOYMENT.md).

## Gameplay

- The race has nine sectors, two route choices and a midair recovery. Four mat bouts use counters, holds and throws. Liam fights the deciding match. Results carry into the final challenge on a 24-squad board.
- The night assignment connects planning, scouting, infiltration, investigation, escape and Battle Brief. Nine cadets, 26 spaces, three ascents and returns, variable patrols, five possible submissions, paired reports and a physical map exchange are playable. Both views use the same simulation.
- The measured Standard route lasted 46:55.26. Flight occupied 20.05%, the mats 19.94% and the night assignment 60.01%. The pilot read at 150 words per minute. The heist received the most stage-specific development. Through `556e459`, 62 commits touched its systems, 13 touched the race and 12 touched the mats. Commits overlap and no separate time sheets were kept.
- The latest work covers guard voices, the night pass, the steam wheel, Ridoc's ice, route changes after tracing the chart, the captain pushing a door from the opposite side, close guards in sparring and the rider's sightline in a dive.

## Verification

The 192 tests and release build passed. Chrome and touch WebKit passed 174 interaction views each. The 24 routing tests, 48 site checks, desktop and phone homepage comparisons and 22 checks of existing games passed. The independent game project deploys `main` automatically. Recheck the production build, timing and complete campaigns after the last change. Keep the original domain baselines and captures in the ignored workspace.
