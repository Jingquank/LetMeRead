'use strict';
/*
 * LetMeRead — site configuration (data only, no executable behaviour).
 *
 * Loaded both in the content-script isolated world AND in the service worker
 * (via importScripts), so everything is assigned onto `self`.
 *
 * Resolution order (see LMR_getConfig in classifier.js):
 *   LMR_DEFAULTS  <  LMR_GROUPS[site.group]  <  LMR_SITES[domain]
 * Array fields (removeSelectors, blockPatterns, clearStorageKeys) are MERGED,
 * scalar fields (type, ua, referer, jsoff, teaserThreshold) are OVERRIDDEN.
 *
 * Field reference:
 *   type            'soft'|'metered'|'regwall'|'crawler'|'lazy'|'hard'|null  (hint; runtime still classifies)
 *   techniques      subset of ['dom','storage','cookies','headers','jsoff','archive']
 *   removeSelectors CSS selectors for overlay/gate nodes to delete
 *   blockPatterns   declarativeNetRequest urlFilter patterns for meter/analytics scripts (e.g. '||zephr.io^')
 *   clearStorageKeys array of RegExp/strings matched against local/sessionStorage keys (null = default meter heuristic)
 *   ua              'googlebot' -> spoof User-Agent to Googlebot
 *   referer         'google'    -> spoof Referer to https://www.google.com/
 *   jsoff           true        -> disable JavaScript for the domain (SSR-truncate sites)
 *   teaserThreshold word count below which the body is considered "truncated"
 */

/* ---- Paywall-vendor signatures (platform-level, cross-site) -------------- */
self.LMR_VENDORS = {
  piano: {
    detect: ['#tp-modal', '.tp-modal', 'script[src*="tinypass"]', 'script[src*="piano.io"]'],
    removeSelectors: ['#tp-modal', '.tp-modal', '.tp-backdrop', '.tp-modal-open']
  },
  poool: {
    detect: ['#poool-widget', '.poool-widget', 'script[src*="poool"]'],
    removeSelectors: ['#poool-widget', '.poool-widget', '.poool-overlay', '.poool-access']
  },
  arc: {
    detect: ['[class*="subscriber-only"]', 'script[src*="arcpublishing"]'],
    removeSelectors: []
  },
  leaky: {
    detect: ['#leaky_paywall_message', '.leaky_paywall'],
    removeSelectors: ['#leaky_paywall_message', '.leaky_paywall_message_wrapper']
  }
};

/* ---- Publisher groups (one adapter → many sites) ------------------------- */
self.LMR_GROUPS = {
  // Vox Media / Chorus + Zephr metering: The Verge, Polygon, SB Nation, etc.
  voxmedia: {
    type: 'metered',
    techniques: ['dom', 'storage', 'archive'],
    removeSelectors: [
      '.duet--paywall', '[class*="paywall" i]', '[data-cid*="paywall" i]',
      '.zephr-backdrop', '[data-zephr-portal]', '.c-message-banner--paywall'
    ],
    blockPatterns: ['||zephr.io^', '||zephr.com^', '||cdn.zephr.com^'],
    clearStorageKeys: [/zephr/i, /meter/i, /paywall/i, /chorus/i]
  }
};

/* ---- Per-site overrides -------------------------------------------------- */
self.LMR_SITES = {
  /* Vox Media family */
  'theverge.com': { group: 'voxmedia' },
  'polygon.com':  { group: 'voxmedia' },
  'sbnation.com': { group: 'voxmedia' },
  'eater.com':    { group: 'voxmedia' },

  /* Dynamic metered / soft — content usually present, gate on top */
  'nytimes.com': {
    type: 'metered', techniques: ['dom', 'storage', 'archive'],
    removeSelectors: ['#gateway-content', '[data-testid="inline-message"]', '[id^="gateway"]', '.css-gx5sib'],
    blockPatterns: ['||meter-svc.nytimes.com^'],
    clearStorageKeys: [/nyt/i, /meter/i, /gateway/i]
  },
  'theatlantic.com': {
    type: 'metered', techniques: ['dom', 'storage', 'archive'],
    removeSelectors: ['.c-nav-fade', '[class*="Paywall" i]', '[class*="metered" i]'],
    clearStorageKeys: [/atlantic/i, /meter/i]
  },
  'medium.com': {
    type: 'metered', techniques: ['dom', 'storage', 'archive'],
    removeSelectors: ['.meteredContent', '[class*="paywall" i]'],
    clearStorageKeys: [/medium/i, /meter/i]
  },
  'washingtonpost.com': {
    type: 'metered', techniques: ['dom', 'storage', 'archive'],
    removeSelectors: ['[data-qa="paywall"]', '.paywall', '[class*="paywall" i]'],
    clearStorageKeys: [/wp_/i, /meter/i]
  },
  'businessinsider.com': {
    type: 'metered', techniques: ['dom', 'storage', 'archive'],
    removeSelectors: ['.piano-inline', '[class*="paywall" i]', '#piano-inline']
  },

  /* Metered + crawler path helps (header spoof worth trying) */
  'wired.com': {
    type: 'metered', techniques: ['dom', 'storage', 'headers', 'archive'],
    ua: 'googlebot', referer: 'google',
    removeSelectors: ['.paywall', '[class*="PaywallBarrier" i]', '.gate'],
    clearStorageKeys: [/meter/i, /cne/i]
  },

  /* Hard / bot-verified — header spoof unlikely; archive is the honest path */
  'bloomberg.com': {
    type: 'hard', techniques: ['headers', 'archive'],
    ua: 'googlebot', referer: 'google',
    removeSelectors: ['[class*="paywall" i]', '.fence-body']
  },
  'economist.com': { type: 'hard', techniques: ['headers', 'archive'], ua: 'googlebot', referer: 'google' },
  'wsj.com':       { type: 'hard', techniques: ['archive'] },
  'ft.com':        { type: 'hard', techniques: ['archive'] }
};

/* ---- Generic fallback for every unlisted site --------------------------- */
self.LMR_DEFAULTS = {
  type: null,
  techniques: ['dom', 'storage', 'archive'],
  removeSelectors: [],
  blockPatterns: [],
  clearStorageKeys: null,      // null => classifier uses its meter-key heuristic
  teaserThreshold: 250
};
