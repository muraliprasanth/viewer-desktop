// Builds the pinned web app (git submodule in ./web) and copies its dist/ into ./app-web.
// WEB_DIST=/path/to/dist skips the build and copies that folder instead (local testing).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const here = resolve(import.meta.dirname, '..');
const target = resolve(here, 'app-web');
let dist = process.env.WEB_DIST ? resolve(process.env.WEB_DIST) : null;

if (dist === null) {
  const web = resolve(here, 'web');
  if (!existsSync(resolve(web, 'package.json'))) {
    console.error('web/ is empty. Run: git submodule update --init');
    process.exit(1);
  }
  execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: web, stdio: 'inherit' });
  execFileSync('npm', ['run', 'build'], { cwd: web, stdio: 'inherit' });
  dist = resolve(web, 'dist');
}
if (!existsSync(resolve(dist, 'index.html'))) {
  console.error(`No index.html in ${dist}`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true });
// The service worker and Cloudflare headers are for the website only.
for (const f of ['sw.js', '_headers']) {
  rmSync(resolve(target, f), { force: true });
}
console.log(`Copied ${dist} -> ${target}`);
