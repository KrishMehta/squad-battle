# Deploy Squad Battle

The private [Squad Battle repository](https://github.com/KrishMehta/squad-battle) feeds the dedicated Vercel project `krishvmehta-squad-battle`. The public URL is [krishvmehta.com/squad-battle](https://krishvmehta.com/squad-battle). Anyone with the address can play without signing in. The page is intentionally absent from the portfolio, navigation, other games and sitemap. The search directives do not restrict access.

## Release From Main

1. Use Node.js 24. Run `npm ci`, `npm test` and `npm run build`. Check the production files with `npm run preview` and the [browser tests](TESTING.md).
2. Commit the tested files and push `main` to the private remote. The Git integration deploys that branch automatically. The [Vercel configuration](vercel.json) runs `npm test && npm run build` and serves `dist/`. No application secrets or backend services are required.
3. Check the commit and Ready state in Vercel. Verify the dedicated origin before testing the domain.

```bash
node scripts/release-check.mjs https://krishvmehta-squad-battle.vercel.app/squad-battle
node scripts/release-check.mjs https://krishvmehta.com/squad-battle
node scripts/input-check.mjs https://krishvmehta.com/squad-battle
```

Both pages must return HTTP 200 anonymously with and without the final slash. The release check compares both pages and every versioned file with the local build, follows the deployed module references and checks response types, content encoding, caching and search directives. Vite can produce different chunk IDs on macOS and Linux. The check normalises matching module references before comparing the source hashes. Media and binary data must match byte for byte.

## Domain Routing

The independent [domain router](https://github.com/KrishMehta/krishvmehta.com) has three internal rewrites before its portfolio catch-all. Routine game updates need no routing change.

| Public path | Destination on the game project |
| --- | --- |
| `/squad-battle` | `/squad-battle` |
| `/squad-battle/` | `/squad-battle` |
| `/assets/squad-battle/:path*` | `/assets/squad-battle/:path*` |

Use `noindex, nofollow, noarchive` in the HTML and the `X-Robots-Tag` response headers. HTML revalidates. Only fingerprinted files under `/assets/squad-battle/build/` use the one-year immutable policy. The [release script](scripts/release.mjs) keeps game files in this namespace.

For a routing change, save a baseline of the live site, redirects, game pages and desktop and phone homepages in the router's ignored work folder. Run the router's `node --test scripts/validate.test.mjs` and `node scripts/build.mjs` before publishing. Compare the same URLs, response hashes, visible links and frozen-clock screenshots afterwards. Check the direct URLs, asset delivery, launch screens and indexing rules for The Gauntlet, War Games, The Parapet and The Challenges. Keep `/fourth-wing` and the portfolio redirects intact.

## Recovery

For a broken game release, restore the last tested game deployment in Vercel and follow with a corrective commit on `main`. For a routing regression, revert only the affected routing change in the router repository. Repeat the public checks after recovery. Preserve the `squad-battle.v1` save namespace when updating the game. Do not clear site storage during a release.
