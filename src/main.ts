import { app, BrowserWindow, protocol, session, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { isAllowedExternal, isAllowedRequest, mimeFor, resolveAppPath } from './app-path';

const WEB_ROOT = path.join(__dirname, '..', 'app-web');
const START_URL = 'app://local/index.html';
// SMOKE_TEST=1: load the page hidden, print what loaded and any console errors or blocked requests, then quit.
const SMOKE = process.env.SMOKE_TEST === '1';
const blocked: string[] = [];

// Large files: give the renderer's JS heap room for 100 MB+ inputs (default is about 4 GB on 64-bit).
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function serveBundle(): void {
  protocol.handle('app', async (request) => {
    const filePath = resolveAppPath(WEB_ROOT, request.url);
    let body: Buffer;
    try {
      if (filePath === null) {
        throw new Error('outside bundle');
      }
      // Read directly: net.fetch(file:) would pass through the request filter below and be blocked.
      body = await fs.promises.readFile(filePath);
    } catch {
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: { 'content-type': mimeFor(filePath), 'x-content-type-options': 'nosniff' },
    });
  });
}

function lockDownSession(): void {
  const ses = session.defaultSession;
  // Nothing leaves the machine: only the bundle, blob: and data: URLs load.
  ses.webRequest.onBeforeRequest((details, callback) => {
    const cancel = !isAllowedRequest(details.url);
    if (cancel) {
      blocked.push(details.url);
    }
    callback({ cancel });
  });
  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write');
  });
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write');
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 420,
    minHeight: 480,
    title: app.getName(),
    backgroundColor: '#1e1e1e',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  if (SMOKE) {
    runSmoke(win);
  } else {
    win.once('ready-to-show', () => win.show());
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://local/')) {
      event.preventDefault();
      if (isAllowedExternal(url)) {
        void shell.openExternal(url);
      }
    }
  });
  void win.loadURL(START_URL);
  return win;
}

function runSmoke(win: BrowserWindow): void {
  const errors: string[] = [];
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') {
      errors.push(details.message);
    }
  });
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      void win.webContents
        .executeJavaScript(
          process.env.SMOKE_SCRIPT !== undefined
            ? fs.readFileSync(process.env.SMOKE_SCRIPT, 'utf8')
            : '({ title: document.title, text: document.body.innerText.slice(0, 120), nodes: document.querySelectorAll("*").length })',
        )
        .then((page: unknown) => {
          process.stdout.write(`SMOKE ${JSON.stringify({ url: win.webContents.getURL(), page, errors, blocked })}\n`);
          app.exit(errors.length === 0 && blocked.length === 0 ? 0 : 1);
        });
    }, 2000);
  });
  win.webContents.once('did-fail-load', (_e, code, desc) => {
    process.stdout.write(`SMOKE FAIL ${code} ${desc}\n`);
    app.exit(2);
  });
}

app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) {
      win.restore();
    }
    win.focus();
  }
});

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

void app.whenReady().then(() => {
  serveBundle();
  lockDownSession();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
