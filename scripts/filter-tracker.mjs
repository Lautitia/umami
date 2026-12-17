import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Script } from 'node:vm';

// Serialized into the tracker; keep this function independent of Node and module scope.
function shouldSkipTracking() {
  const { navigator, location, document } = window;
  if (navigator.webdriver === true || /HeadlessChrome/i.test(navigator.userAgent)) return true;

  if (
    /^(www\.)?palfish\.vn$/i.test(location.hostname) &&
    /^\/pf\d+\/?$/.test(location.pathname) &&
    /^Page Not Found\b/i.test(document.title)
  ) {
    return true;
  }

  try {
    const navigation = window.performance?.getEntriesByType?.('navigation')?.[0];
    return navigation?.responseStatus === 404 || navigation?.responseStatus === 410;
  } catch {
    return false;
  }
}

function installDisabledTracker() {
  if (window.umami) return;
  const website =
    document.currentScript?.getAttribute('data-website-id') || window.umamiConfig?.websiteId;
  const noop = async () => {};
  window.umami = {
    track: noop,
    identify: noop,
    captureException: noop,
    getSession: () => ({ website, cache: undefined }),
  };
}

export function wrapTracker(source) {
  // Execute synchronously so the original tracker can still read document.currentScript.
  return [
    ';(function () {',
    'if ((' + shouldSkipTracking.toString() + ')()) {',
    '(' + installDisabledTracker.toString() + ')();',
    'return;',
    '}',
    source,
    '})();',
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  const source = readFileSync(file, 'utf8');
  if (!source.trim() || source.includes('function shouldSkipTracking(')) {
    throw new Error('Expected a non-empty, unmodified Umami tracker');
  }
  const wrapped = wrapTracker(source);
  new Script(wrapped);
  writeFileSync(file, wrapped);
}
