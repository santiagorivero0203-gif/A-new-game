import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PwaInstaller } from '../src/core/PwaInstaller.js';

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${filePath} must be a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

test('Web App Manifest, PWA PNG icons, Service Worker, Vercel headers, and index.html meet Android WebAPK requirements', () => {
  const manifestPath = path.resolve('public/manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'public/manifest.webmanifest must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

  const has192 = manifest.icons.some((i) => i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any');
  const has512 = manifest.icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any');
  const hasMaskable = manifest.icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'maskable');
  assert.ok(has192 && has512 && hasMaskable, 'Manifest must declare 192x192, 512x512, and maskable PNG icons');

  for (const icon of manifest.icons) {
    const abs = path.resolve('public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(abs), `Missing icon file on disk: ${abs}`);
    const [expW, expH] = icon.sizes.split('x').map(Number);
    const dims = readPngDimensions(abs);
    assert.equal(dims.width, expW, `${icon.src} width mismatch`);
    assert.equal(dims.height, expH, `${icon.src} height mismatch`);
  }

  const appleIcon = path.resolve('public/assets/pwa/apple-touch-icon.png');
  assert.ok(fs.existsSync(appleIcon), 'apple-touch-icon.png must exist');
  assert.deepEqual(readPngDimensions(appleIcon), { width: 180, height: 180 });

  const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.match(sw, /addEventListener\(['"]install['"]/);
  assert.match(sw, /addEventListener\(['"]activate['"]/);
  assert.match(sw, /addEventListener\(['"]fetch['"]/);

  const vercel = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
  assert.ok(vercel.headers.some((h) => h.source === '/sw.js'));
  assert.ok(vercel.headers.some((h) => h.source === '/manifest.webmanifest'));

  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.match(html, /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(html, /<meta\s+name="theme-color"\s+content="#0D131C"/);
  assert.match(html, /<link\s+rel="apple-touch-icon"/);
});

test('PwaInstaller registers SW on HTTPS and transitions cleanly through beforeinstallprompt -> promptInstall -> appinstalled', async () => {
  const listeners = new Map();
  let swRegisteredArgs = null;
  const mockWin = {
    location: { protocol: 'https:', hostname: 'be-a-legend.vercel.app' },
    matchMedia: () => ({ matches: false }),
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev)
  };
  const mockNav = {
    serviceWorker: {
      register: async (script, opts) => {
        swRegisteredArgs = { script, opts };
        return { scope: opts.scope };
      }
    }
  };

  const installer = new PwaInstaller({ win: mockWin, nav: mockNav });
  assert.equal(installer.getSnapshot().canInstall, false);

  await installer.registerServiceWorker();
  assert.equal(installer.getSnapshot().swRegistered, true);
  assert.equal(swRegisteredArgs.script, '/sw.js');
  assert.equal(swRegisteredArgs.opts.updateViaCache, 'none');

  let prevented = false;
  let prompted = false;
  listeners.get('beforeinstallprompt')({
    preventDefault: () => { prevented = true; },
    prompt: async () => { prompted = true; },
    userChoice: Promise.resolve({ outcome: 'accepted' })
  });

  assert.equal(prevented, true);
  assert.equal(installer.getSnapshot().canInstall, true);

  const res = await installer.promptInstall();
  assert.equal(prompted, true);
  assert.equal(res.outcome, 'accepted');
  assert.equal(installer.getSnapshot().canInstall, false);
  assert.equal(installer.getSnapshot().isInstalled, true);

  installer.destroy();
  assert.equal(listeners.size, 0);
});

test('PwaInstaller detects Android, iPhone/iPad, Desktop, and in-app browsers with contextual tutorial keys', () => {
  const makeNav = (ua, extra = {}) => ({ userAgent: ua, platform: '', maxTouchPoints: 0, ...extra });
  const makeWin = (standalone = false) => ({
    location: { protocol: 'https:', hostname: 'be-a-legend.vercel.app' },
    matchMedia: () => ({ matches: standalone }),
    addEventListener: () => {},
    removeEventListener: () => {}
  });

  const ios = new PwaInstaller({
    win: makeWin(false),
    nav: makeNav('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1')
  });
  assert.equal(ios.getSnapshot().platform, 'ios');
  assert.equal(ios.getSnapshot().installGuideKey, 'ios_manual');

  const ipadDesktopMode = new PwaInstaller({
    win: makeWin(false),
    nav: makeNav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', { platform: 'MacIntel', maxTouchPoints: 5 })
  });
  assert.equal(ipadDesktopMode.getSnapshot().platform, 'ios');
  assert.equal(ipadDesktopMode.getSnapshot().installGuideKey, 'ios_manual');

  const android = new PwaInstaller({
    win: makeWin(false),
    nav: makeNav('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36')
  });
  assert.equal(android.getSnapshot().platform, 'android');
  assert.equal(android.getSnapshot().installGuideKey, 'android_manual');

  const inApp = new PwaInstaller({
    win: makeWin(false),
    nav: makeNav('Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) Instagram 340.0')
  });
  assert.equal(inApp.getSnapshot().isInAppBrowser, true);
  assert.equal(inApp.getSnapshot().installGuideKey, 'in_app');

  const installed = new PwaInstaller({
    win: makeWin(true),
    nav: makeNav('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36')
  });
  assert.equal(installed.getSnapshot().isInstalled, true);
  assert.equal(installed.getSnapshot().installGuideKey, 'installed');
});
