import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { wrapTracker } from './filter-tracker.mjs';

const tracker = wrapTracker(`
  window.loaded = document.currentScript;
  window.umami = { track: name => window.events.push(name) };
  window.umami.track('view');
`);

function load({
  hostname = 'palfish.vn',
  pathname = '/pf123/',
  title = 'Page Not Found - PalFish',
  navigator = { userAgent: 'Linux Chrome' },
  performance,
  umami,
} = {}) {
  const document = { title, currentScript: { getAttribute: () => 'site' } };
  const window = { document, location: { hostname, pathname }, navigator, performance, umami, events: [] };
  runInNewContext(tracker, { window, document });
  return window;
}

test('skips only matching PalFish error pages without navigation status', async () => {
  for (const options of [{}, { hostname: 'www.palfish.vn', pathname: '/pf456' }]) {
    const { umami, events } = load(options);
    await umami.track('custom');
    await umami.identify('visitor');
    await umami.captureException(new Error());
    assert.equal(umami.getSession().website, 'site');
    assert.deepEqual(events, []);
  }
});

test('keeps the original tracker, current script and custom events for ordinary visitors', () => {
  for (const options of [
    { hostname: 'other.palfish.vn' },
    { hostname: 'notpalfish.vn' },
    { pathname: '/pf123/details' },
    { title: 'English lessons' },
    { title: 'Home', performance: { getEntriesByType: () => [{ responseStatus: 200 }] } },
    { title: 'Home', performance: { getEntriesByType: () => { throw new Error(); } } },
  ]) {
    const page = load(options);
    assert.equal(page.loaded, page.document.currentScript);
    page.umami.track('custom');
    assert.deepEqual(page.events, ['view', 'custom']);
  }
});

test('skips explicit automation signals and error responses on any site', () => {
  for (const options of [
    { navigator: { webdriver: true } },
    { navigator: { userAgent: 'Mozilla/5.0 HeadlessChrome/130' } },
    ...[404, 410].map(responseStatus => ({
      performance: { getEntriesByType: type => type === 'navigation' ? [{ responseStatus }] : [] },
    })),
  ]) {
    const page = load({ ...options, hostname: 'example.com', pathname: '/', title: 'Home' });
    assert.deepEqual(page.events, []);
  }
});

test('does not override an existing tracker on a filtered page', () => {
  const umami = {};
  assert.equal(load({ umami }).umami, umami);
});
