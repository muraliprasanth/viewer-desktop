import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAllowedExternal, isAllowedRequest, mimeFor, resolveAppPath } from '../src/app-path';

const root = path.resolve('/opt/app/app-web');

describe('resolveAppPath', () => {
  it('maps the root to index.html', () => {
    expect(resolveAppPath(root, 'app://local/')).toBe(path.join(root, 'index.html'));
  });
  it('maps nested assets', () => {
    expect(resolveAppPath(root, 'app://local/assets/index-abc.js')).toBe(path.join(root, 'assets/index-abc.js'));
  });
  it('ignores query and hash', () => {
    expect(resolveAppPath(root, 'app://local/index.html?x=1#top')).toBe(path.join(root, 'index.html'));
  });
  it('decodes spaces', () => {
    expect(resolveAppPath(root, 'app://local/a%20b.txt')).toBe(path.join(root, 'a b.txt'));
  });
  it.each([
    ['app://local/../secret', 'secret'],
    ['app://local/%2e%2e/%2e%2e/etc/passwd', 'etc/passwd'],
  ])('URL dot segments are removed before mapping, so %s stays inside the bundle', (u, inside) => {
    expect(resolveAppPath(root, u)).toBe(path.join(root, inside));
  });
  it.each([
    'app://local/assets/..%2F..%2F..%2Fetc%2Fpasswd',
    'app://local/a%5C..%5Cb',
    'app://local/a%00b',
    'app://other/index.html',
    'file:///etc/passwd',
    'not a url',
    'app://local/%E0%A4%A',
  ])('rejects %s', (u) => {
    expect(resolveAppPath(root, u)).toBeNull();
  });
});

describe('request filter', () => {
  it.each(['app://local/index.html', 'blob:app://local/1234', 'data:text/plain,hi'])('allows %s', (u) => {
    expect(isAllowedRequest(u)).toBe(true);
  });
  it.each(['https://example.com/', 'http://127.0.0.1:8080/', 'file:///etc/passwd', 'app://evil/x', 'ws://x'])(
    'blocks %s',
    (u) => {
      expect(isAllowedRequest(u)).toBe(false);
    },
  );
});

describe('external links', () => {
  it('opens only https', () => {
    expect(isAllowedExternal('https://diff-desk.pages.dev/')).toBe(true);
    expect(isAllowedExternal('http://x.test/')).toBe(false);
    expect(isAllowedExternal('file:///etc/passwd')).toBe(false);
    expect(isAllowedExternal('javascript:alert(1)')).toBe(false);
  });
});

describe('mimeFor', () => {
  it('knows the bundle types', () => {
    expect(mimeFor('/x/index.html')).toMatch('text/html');
    expect(mimeFor('/x/a.MJS')).toMatch('javascript');
    expect(mimeFor('/x/m.webmanifest')).toBe('application/manifest+json');
    expect(mimeFor('/x/unknown.bin')).toBe('application/octet-stream');
  });
});
