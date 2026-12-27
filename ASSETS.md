# Squad Battle Assets

Squad Battle is an unofficial fan game inspired by *Fourth Wing* by Rebecca Yarros. It is unaffiliated with the author and publisher. The names, characters and setting belong to their respective rights holders. The dialogue, reports, questions and playable scenarios in this adaptation are original.

## Supplied Material

The project contains local copies of the source and art it uses from The Gauntlet and War Games. Keep the [original MIT notice](notices/Gauntlet-MIT.txt), [third-party credits](notices/Gauntlet-credits.txt) and [upstream notes](notices/Gauntlet-notices.md). The upstream notes describe The Gauntlet and refer to files in its original source tree. Its code licence excludes portraits, character designs, 3D models, textures, music and other non-code material.

- The [eleven riders](src/rider/pose.ts) use the supplied portraits, weighted meshes, shared skeletons, skin, clothing and hair. Facial and hand bases include MakeHuman Community assets and facial motion targets by Mika Suominen (CC0). MediaPipe was used in earlier portrait preparation and does not ship with the game.
- The [twelve dragons](src/drake/bonds.ts) use the supplied designs, anatomical models, materials, rigs, gait and flight motion. The gallery preserves the original pairings, including both of Violet's bonds. The supplied game artwork is separate from the source illustrations.
- Alpine terrain adapted from swissALTI3D, ©swisstopo. Keep that credit with published images of the terrain. The landscape combines and reshapes the elevation data for an imaginary academy. See [swisstopo](https://www.swisstopo.admin.ch/en/height-model-swissalti3d) and the [source terms](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices).
- Rock, stone, timber, iron, bark and vegetation use processed Poly Haven materials (CC0). The [asset credits](notices/Gauntlet-credits.txt) list individual titles, contributors and source URLs.
- [Sound](SOUND.md) records how the original orchestral tracks, effects and scripted watch dialogue were made with OpenAI Sound and identifies the supplied sound effects and their contributors. These include Kenney and VSCO 2 Community Edition sources (CC0) and public domain Yellowstone material from the National Park Service.

## Interior And Animation

The [college plan](src/heist/plan.ts) supplies the floor, openings, height, solid furniture and materials for the renderer and simulation. Timber, brass fittings, candlelight, shelves, a working patrol board and the command room are built in Three.js. The [command plan](src/heist/campus.ts), [military chart and documents](src/heist/paper.ts) use procedural canvas textures. Inspection and accessible copies read the same evidence. The office is an interpretation of the interior, inside the world established by the supplied exterior.

[Flight](src/race/riding.ts), [mat grips](src/mats/grip.ts) and [handling evidence](src/heist/hands.ts) use the same rig as third-person movement. The two views share one game state. The first-person camera omits obstructing meshes from the colour pass and retains the full shadow caster.

## Packaging

Run `npm run build`. The [packer](scripts/art-pack.mjs) groups originals from `public/` by use and quality. It rearranges and compresses the terrain, checks the [runtime decoder](src/pack.ts) against each original and fingerprints the bytes. Vite handles additional portraits, sounds, fonts, scripts and notices. The page loads event code as needed. It gets artwork and audio from its own origin.

The production Credits screen links to the original source licence and the complete software notices, including Three.js, meshoptimizer, fflate, the Vite runtime (MIT), Earcut (ISC), Cinzel and Crimson Pro (SIL Open Font License 1.1).
