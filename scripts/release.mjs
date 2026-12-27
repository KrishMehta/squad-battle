import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';

const page = readFileSync('dist/index.html', 'utf8');
for (const tag of ['robots', 'googlebot']) {
  assert.ok(page.includes('<meta name="' + tag + '" content="noindex, nofollow, noarchive">'));
}
assert.ok(page.includes('src="/assets/squad-battle/build/'));
const files = readdirSync('dist/build');
for (const name of files) {
  assert.match(name, /^[\w.-]+-[\w-]{8,}\.(mjs|css|woff2|webp|bin|mp3|svg|txt)$/);
  if (!name.endsWith('.bin')) continue;
  const bytes = readFileSync('dist/build/' + name);
  assert.ok(name.endsWith('-' + createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '.bin'));
}
assert.deepEqual(readdirSync('dist').sort(), ['build', 'index.html']);
mkdirSync('dist/assets/squad-battle', { recursive: true });
renameSync('dist/build', 'dist/assets/squad-battle/build');
renameSync('dist/index.html', 'dist/squad-battle.html');
console.log('Prepared /squad-battle with', files.length, 'versioned assets');
