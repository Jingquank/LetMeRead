'use strict';
/*
 * LetMeRead — background service worker (classic, uses importScripts).
 * Owns everything cross-cutting: DNR dynamic rules (header spoof + script block),
 * cookie clearing, per-site JS disabling, and the toolbar badge.
 *
 * MV3 lifecycle notes:
 *  - All listeners are registered SYNCHRONOUSLY at top level.
 *  - No mutable state is kept in globals; config is recomputed from sites.js.
 *  - DNR rules + contentSettings persist while this worker is asleep.
 */

importScripts('../config/sites.js', '../lib/classifier.js', '../lib/dnr.js');

var BASE_DYNAMIC_ID = 1000;   // static blocklist owns 1..99
var ID_STRIDE = 50;           // id range reserved per site

/* ---- badge ------------------------------------------------------------- */
function setBadge(tabId, status) {
  var map = {
    unlocked: { text: '✓', color: '#16a34a' },
    gated:    { text: '!', color: '#d97706' },
    disabled: { text: '',  color: '#6b7280' },
    idle:     { text: '',  color: '#6b7280' }
  };
  var b = map[status] || map.idle;
  try {
    chrome.action.setBadgeText({ tabId: tabId, text: b.text });
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: b.color });
  } catch (e) { /* tab gone */ }
}

/* ---- dynamic rules ----------------------------------------------------- */
async function rebuildDynamicRules() {
  var rules = [];
  var id = BASE_DYNAMIC_ID;
  var sites = self.LMR_SITES || {};

  Object.keys(sites).forEach(function (key) {
    var cfg = LMR_getConfig(key);
    var hasBlocks = (cfg.blockPatterns || []).length > 0;
    if (cfg.ua !== 'googlebot' && cfg.referer !== 'google' && !hasBlocks) return;
    rules = rules.concat(LMR_buildRules(key, cfg, id));
    id += ID_STRIDE;
  });

  var existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map(function (r) { return r.id; }),
    addRules: rules
  });
  return rules.length;
}

/* ---- per-site JS disabling (L4) --------------------------------------- */
function applyConfiguredJsOff() {
  if (!chrome.contentSettings || !chrome.contentSettings.javascript) return;
  var sites = self.LMR_SITES || {};
  Object.keys(sites).forEach(function (key) {
    var cfg = LMR_getConfig(key);
    if (!cfg.jsoff) return;
    try {
      chrome.contentSettings.javascript.set({
        primaryPattern: '*://*.' + key + '/*',
        setting: 'block'
      });
    } catch (e) { /* ignore */ }
  });
}

function setJsOff(domain, off) {
  return new Promise(function (resolve) {
    if (!chrome.contentSettings || !chrome.contentSettings.javascript) { resolve(false); return; }
    chrome.contentSettings.javascript.set({
      primaryPattern: '*://*.' + domain + '/*',
      setting: off ? 'block' : 'allow'
    }, function () { resolve(true); });
  });
}

/* ---- cookie clearing (explicit meter reset) --------------------------- */
async function clearCookiesForDomain(domain) {
  if (!chrome.cookies) return 0;
  var bare = (domain || '').replace(/^www\./, '');
  var count = 0;
  var cookies = await chrome.cookies.getAll({ domain: bare });
  for (var i = 0; i < cookies.length; i++) {
    var c = cookies[i];
    var host = c.domain.replace(/^\./, '');
    var url = (c.secure ? 'https://' : 'http://') + host + c.path;
    try { await chrome.cookies.remove({ url: url, name: c.name }); count++; } catch (e) { /* ignore */ }
  }
  return count;
}

/* ---- messaging --------------------------------------------------------- */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return;
  switch (msg.type) {
    case 'LMR_STATUS':
      if (sender.tab && sender.tab.id != null) setBadge(sender.tab.id, msg.status);
      break;
    case 'LMR_CLEAR_COOKIES':
      clearCookiesForDomain(msg.domain).then(function (n) { sendResponse({ ok: true, cleared: n }); });
      return true;
    case 'LMR_REBUILD':
      rebuildDynamicRules().then(function (n) { sendResponse({ ok: true, rules: n }); });
      return true;
    case 'LMR_SET_JSOFF':
      setJsOff(msg.domain, msg.off).then(function (ok) { sendResponse({ ok: ok }); });
      return true;
    default:
      break;
  }
});

/* ---- lifecycle --------------------------------------------------------- */
chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get(['lmr_settings'], function (res) {
    if (!res || !res.lmr_settings) {
      chrome.storage.local.set({ lmr_settings: { enabled: true, autoRun: true, perSite: {} } });
    }
  });
  rebuildDynamicRules();
  applyConfiguredJsOff();
});

chrome.runtime.onStartup.addListener(function () {
  rebuildDynamicRules();
});
