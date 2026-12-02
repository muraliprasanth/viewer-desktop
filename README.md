# JSON MD View (desktop)

Offline desktop version of [viewer-web](https://github.com/muraliprasanth/viewer-web), the tool behind
https://json-md-view.pages.dev. Same app, packaged with Electron as a Linux AppImage. Runs entirely on your
machine: nothing is uploaded, stored or sent anywhere.

## Run it

```bash
chmod +x viewer-desktop-1.0.0-x86_64.AppImage
./viewer-desktop-1.0.0-x86_64.AppImage
```

AppImages need `libfuse2` (Ubuntu 24.04: `sudo apt install libfuse2t64`).

## How it is built

- `web/` is a git submodule pinned to a commit of `viewer-web`, so each desktop release matches a known web version.
- `npm run dist` builds that web app (`npm ci && npm run build` inside `web/`), copies its `dist/` into `app-web/`
  (dropping the website-only `sw.js` and `_headers`), compiles `src/` and packages `release/*.AppImage`.
- `WEB_DIST=/path/to/dist npm run dist` packages an already built web app instead.

```bash
git clone --recurse-submodules https://github.com/muraliprasanth/viewer-desktop.git
cd viewer-desktop
npm ci
npm run check   # typecheck + unit tests
npm run dist    # -> release/viewer-desktop-<version>-x86_64.AppImage
```

Update the web app: `git -C web fetch && git -C web checkout <tag>`, commit the new submodule pointer, bump `VERSION`.

## Security model (`src/main.ts`, `src/app-path.ts`)

- The window loads `app://local/…`, served from the bundled files only; a path guard rejects anything that would
  leave the bundle folder (unit tested in `test/app-path.test.ts`).
- `session.webRequest` cancels every request that is not `app://local`, `blob:` or `data:`; nothing reaches the network.
- `contextIsolation`, `sandbox`, no `nodeIntegration`, no preload, no webviews, no permissions except clipboard write.
- Links: only `https:` URLs open, and only in the system browser.
- The web app's own Content-Security-Policy still applies inside the window.

## Smoke test

`SMOKE_TEST=1 ./release/*.AppImage` loads the app hidden, prints `SMOKE {...}` with the page title, console errors and
blocked requests, and exits 0 only when there are none. `SMOKE_SCRIPT=file.js` runs that script in the page instead
and prints its result (used for end-to-end checks).
