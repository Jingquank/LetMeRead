'use strict';
/*
 * LetMeRead — content-script strategies (L1 DOM unlock, L2 storage reset).
 * L3 headers / L4 js-off / cookie clearing live in the service worker.
 */

/* Restore scrolling on <html>/<body> that a paywall locked. */
function LMR_restoreScroll() {
  [document.documentElement, document.body].forEach(function (el) {
    if (!el) return;
    el.style.setProperty('overflow', 'auto', 'important');
    el.style.setProperty('overflow-y', 'auto', 'important');
    el.style.setProperty('position', 'static', 'important');
    el.style.setProperty('height', 'auto', 'important');
    Array.prototype.slice.call(el.classList).forEach(function (c) {
      if (/(no-?scroll|scroll-lock|overflow-hidden|modal-open|is-locked|locked|noscroll)/i.test(c)) {
        el.classList.remove(c);
      }
    });
  });
}
self.LMR_restoreScroll = LMR_restoreScroll;

/* L1 — remove overlay nodes, restore scroll, un-blur / un-truncate the body. */
function LMR_applyDomUnlock(config) {
  config = config || {};
  var changed = false;

  var vendorSelectors = [];
  var vendors = self.LMR_VENDORS || {};
  Object.keys(vendors).forEach(function (n) {
    vendorSelectors = vendorSelectors.concat(vendors[n].removeSelectors || []);
  });

  var removeSel = (config.removeSelectors || []).concat(vendorSelectors, [
    '[class*="paywall" i]', '[id*="paywall" i]', '#tp-modal', '.tp-modal', '.tp-backdrop',
    '[class*="piano" i]', '[class*="regwall" i]', '[class*="reg-wall" i]', '[class*="metering" i]',
    '[data-testid*="paywall" i]'
  ]);

  removeSel.forEach(function (sel) {
    var nodes;
    try { nodes = document.querySelectorAll(sel); } catch (e) { return; }
    nodes.forEach(function (n) {
      // Never delete a node that itself contains the article body — unlock it instead.
      var wrapsArticle = false;
      try {
        wrapsArticle = !!(n.querySelector && n.querySelector('article, [itemprop="articleBody"], .article-body, .c-entry-content'));
      } catch (e) { /* ignore */ }
      if (wrapsArticle) return;
      n.remove();
      changed = true;
    });
  });

  LMR_restoreScroll();

  var bodySel = [
    'article', '[itemprop="articleBody"]', '.article-body', '.c-entry-content',
    '.post-content', '.entry-content', '.article__body', 'main'
  ];
  bodySel.forEach(function (sel) {
    var els;
    try { els = document.querySelectorAll(sel); } catch (e) { return; }
    els.forEach(function (el) {
      el.style.setProperty('max-height', 'none', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
      el.style.setProperty('filter', 'none', 'important');
      el.style.setProperty('-webkit-mask-image', 'none', 'important');
      el.style.setProperty('mask-image', 'none', 'important');
      el.style.setProperty('user-select', 'auto', 'important');
      el.style.setProperty('height', 'auto', 'important');
    });
  });

  return changed;
}
self.LMR_applyDomUnlock = LMR_applyDomUnlock;

/* L2 — clear metered-paywall keys from local/sessionStorage.
   Scoped so we don't wipe genuine login/session state. */
function LMR_clearPageStorage(config) {
  config = config || {};
  var patterns = config.clearStorageKeys;
  var defaultPat = /(meter|paywall|piano|tp[_-]|[_-]tp|article.?count|visit|regwall|subscri|access|gateway)/i;
  var cleared = 0;

  [window.localStorage, window.sessionStorage].forEach(function (store) {
    if (!store) return;
    var keys;
    try { keys = Object.keys(store); } catch (e) { return; }
    keys.forEach(function (k) {
      var match;
      if (patterns && patterns.length) {
        match = patterns.some(function (p) {
          return (p instanceof RegExp) ? p.test(k) : (k.indexOf(p) !== -1);
        });
      } else {
        match = defaultPat.test(k);
      }
      if (match) {
        try { store.removeItem(k); cleared++; } catch (e) { /* ignore */ }
      }
    });
  });
  return cleared;
}
self.LMR_clearPageStorage = LMR_clearPageStorage;
