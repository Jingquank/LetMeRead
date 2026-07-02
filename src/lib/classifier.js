'use strict';
/*
 * LetMeRead — runtime paywall classifier + config resolver.
 * Runs in the content-script world; LMR_getConfig is also reused by the SW
 * (which never calls the document-dependent functions).
 */

/* Merge a site's config with its group and the defaults. Pure — safe in SW. */
function LMR_getConfig(hostname) {
  hostname = (hostname || '').replace(/^www\./, '');
  const sites = self.LMR_SITES || {};
  const groups = self.LMR_GROUPS || {};
  const defaults = self.LMR_DEFAULTS || {};

  let key = null;
  for (const k of Object.keys(sites)) {
    if (hostname === k || hostname.endsWith('.' + k)) { key = k; break; }
  }
  if (!key) {
    return Object.assign({}, defaults, {
      domain: hostname,
      matched: false,
      removeSelectors: (defaults.removeSelectors || []).slice(),
      blockPatterns: (defaults.blockPatterns || []).slice()
    });
  }

  const site = sites[key];
  const group = site.group ? (groups[site.group] || {}) : {};
  const merged = Object.assign({}, defaults, group, site, { domain: key, matched: true });
  // Merge array fields instead of letting the last object win.
  merged.removeSelectors = [].concat(
    defaults.removeSelectors || [], group.removeSelectors || [], site.removeSelectors || []
  );
  merged.blockPatterns = [].concat(
    defaults.blockPatterns || [], group.blockPatterns || [], site.blockPatterns || []
  );
  // clearStorageKeys: prefer the most specific non-null definition.
  merged.clearStorageKeys =
    site.clearStorageKeys || group.clearStorageKeys || defaults.clearStorageKeys || null;
  return merged;
}
self.LMR_getConfig = LMR_getConfig;

/* Detect a known paywall vendor by DOM signature. */
function LMR_detectVendor() {
  const vendors = self.LMR_VENDORS || {};
  for (const name of Object.keys(vendors)) {
    for (const sel of (vendors[name].detect || [])) {
      try { if (document.querySelector(sel)) return name; } catch (e) { /* bad selector */ }
    }
  }
  return null;
}
self.LMR_detectVendor = LMR_detectVendor;

/* Best-effort word count of the most text-heavy article container. */
function LMR_estimateArticleWords() {
  const containers = [
    'article', '[itemprop="articleBody"]', '.article-body', '.c-entry-content',
    '.post-content', '.entry-content', '.article__body', 'main'
  ];
  let best = 0;
  for (const sel of containers) {
    let el;
    try { el = document.querySelector(sel); } catch (e) { continue; }
    if (!el) continue;
    const text = (el.innerText || el.textContent || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    if (words > best) best = words;
  }
  if (best === 0 && document.body) {
    const text = (document.body.innerText || '').trim();
    best = text ? text.split(/\s+/).length : 0;
  }
  return best;
}

/* Heuristic: is a paywall overlay / scroll-lock currently present? */
function LMR_detectOverlay() {
  const sels = [
    '[class*="paywall" i]', '[id*="paywall" i]', '[class*="piano" i]', '#tp-modal',
    '.tp-modal', '[class*="regwall" i]', '[class*="metering" i]', '[data-testid*="paywall" i]'
  ];
  for (const s of sels) {
    try { if (document.querySelector(s)) return true; } catch (e) { /* ignore */ }
  }
  try {
    const bs = document.body ? getComputedStyle(document.body) : null;
    if (bs && (bs.overflow === 'hidden' || bs.position === 'fixed')) return true;
  } catch (e) { /* ignore */ }
  return false;
}

/* Classify the current page. Callable at any lifecycle point. */
function LMR_classify() {
  const config = LMR_getConfig(location.hostname);
  const vendor = LMR_detectVendor();
  const words = LMR_estimateArticleWords();
  const overlayPresent = LMR_detectOverlay();
  const teaserThreshold = config.teaserThreshold || 250;
  const fullTextPresent = words >= teaserThreshold;

  let type = config.type || null;
  if (!type) {
    if (fullTextPresent && overlayPresent) type = 'soft';
    else if (!fullTextPresent && overlayPresent) type = 'metered';
    else if (!fullTextPresent) type = 'lazy';
  }

  return {
    domain: config.domain, matched: config.matched, config,
    vendor, words, fullTextPresent, overlayPresent, type
  };
}
self.LMR_classify = LMR_classify;
