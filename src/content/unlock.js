'use strict';
/*
 * LetMeRead — content-script orchestrator (runs at document_start).
 * Classifies the page, applies the DOM/storage layers, keeps an eye on late
 * overlays, and reports status to the service worker (badge) and popup.
 */
(function () {
  var state = {
    status: 'idle',           // idle | unlocked | gated | disabled
    detail: '',
    domain: location.hostname.replace(/^www\./, ''),
    type: null,
    vendor: null,
    url: location.href
  };
  var settings = { enabled: true, autoRun: true, perSite: {} };
  var observer = null;
  var observerStop = null;

  function siteEnabled() {
    if (settings.enabled === false) return false;
    var ps = settings.perSite && settings.perSite[state.domain];
    if (ps && ps.enabled === false) return false;
    return true;
  }

  function report() {
    try {
      chrome.runtime.sendMessage({
        type: 'LMR_STATUS',
        status: state.status, detail: state.detail,
        domain: state.domain, url: location.href,
        paywallType: state.type, vendor: state.vendor
      });
    } catch (e) { /* SW asleep / context gone */ }
  }

  function runDom() {
    var before = LMR_classify();
    state.type = before.type;
    state.vendor = before.vendor;

    // No paywall to fight: full text is present, no overlay, no known vendor.
    // Don't claim a false victory on ordinary pages.
    if (before.fullTextPresent && !before.overlayPresent && !before.vendor) {
      state.status = 'idle';
      state.detail = '';
      report();
      return 'idle';
    }

    LMR_applyDomUnlock(before.config);

    var after = LMR_classify();
    if (after.fullTextPresent && !after.overlayPresent) {
      state.status = 'unlocked';
      state.detail = 'Overlay removed — reading restored';
    } else if (after.words > before.words + 50) {
      state.status = 'unlocked';
      state.detail = 'Content expanded';
    } else {
      state.status = 'gated';
      state.detail = after.matched
        ? 'Still gated — try meter reset or the archive'
        : 'Looks like a hard paywall — archive available';
    }
    report();
    return state.status;
  }

  function runStorage() {
    var c = LMR_classify();
    var n = LMR_clearPageStorage(c.config);
    if (n > 0) state.detail = 'Meter reset (' + n + ' storage key' + (n === 1 ? '' : 's') + ' cleared)';
    report();
    return n;
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(function () {
      if (!siteEnabled()) return;
      LMR_applyDomUnlock(LMR_getConfig(location.hostname));
    });
    try {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { /* ignore */ }
    // Stop watching after 15s to spare CPU.
    observerStop = setTimeout(function () {
      if (observer) { observer.disconnect(); observer = null; }
    }, 15000);
  }

  function autoRun() {
    if (!siteEnabled()) {
      state.status = 'disabled';
      state.detail = 'Disabled for this site';
      report();
      return;
    }
    if (settings.autoRun === false) return;
    // document_start: strip any overlays already in the DOM (prevents flash) but
    // defer the status decision until the DOM is meaningful (DOMContentLoaded).
    LMR_applyDomUnlock(LMR_getConfig(location.hostname));
    startObserver();
  }

  // ---- messages from popup ----
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case 'LMR_GET_STATUS':
        sendResponse({
          status: state.status, detail: state.detail, domain: state.domain,
          url: location.href, paywallType: state.type, vendor: state.vendor,
          matched: LMR_getConfig(location.hostname).matched
        });
        break;
      case 'LMR_RUN_DOM':
        runDom();
        sendResponse({ ok: true, status: state.status, detail: state.detail });
        break;
      case 'LMR_RUN_STORAGE':
        runStorage();
        sendResponse({ ok: true, detail: state.detail });
        break;
      case 'LMR_RUN_ALL':
        runDom();
        runStorage();
        sendResponse({ ok: true, status: state.status, detail: state.detail });
        break;
      default:
        return;
    }
    return true;
  });

  // ---- lifecycle ----
  chrome.storage.local.get(['lmr_settings'], function (res) {
    if (res && res.lmr_settings) settings = Object.assign(settings, res.lmr_settings);
    autoRun();
  });

  document.addEventListener('DOMContentLoaded', function () {
    if (siteEnabled() && settings.autoRun !== false) { runDom(); runStorage(); }
  });
  window.addEventListener('load', function () {
    if (siteEnabled() && settings.autoRun !== false) { runDom(); }
  });
})();
