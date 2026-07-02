'use strict';
/* LetMeRead — popup controller. */

var $ = function (sel) { return document.querySelector(sel); };
var tab = null;
var domain = '';

function archiveUrl(url) { return 'https://archive.today/newest/' + url; }

function render(info) {
  var map = {
    unlocked: ['Unlocked', 'ok'],
    gated:    ['Still gated', 'warn'],
    disabled: ['Disabled here', 'muted'],
    idle:     ['No paywall detected', 'muted']
  };
  var entry = map[info.status] || map.idle;
  var statusEl = $('#status');
  statusEl.textContent = entry[0];
  statusEl.className = 'status ' + entry[1];
  $('#detail').textContent = info.detail || '';
  $('#meta').textContent = [
    info.paywallType ? ('Type: ' + info.paywallType) : '',
    info.vendor ? ('Vendor: ' + info.vendor) : ''
  ].filter(Boolean).join('   ·   ');
  $('#domain').textContent = domain || '(this page)';
}

function loadStatus() {
  chrome.tabs.sendMessage(tab.id, { type: 'LMR_GET_STATUS' }, function (info) {
    if (chrome.runtime.lastError || !info) {
      render({ status: 'idle', detail: 'Not active on this page.' });
      return;
    }
    render(info);
  });
}

function getSettings() {
  return chrome.storage.local.get(['lmr_settings']).then(function (res) {
    return (res && res.lmr_settings) || { enabled: true, autoRun: true, perSite: {} };
  });
}

async function init() {
  var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  tab = tabs[0];
  try { domain = new URL(tab.url).hostname.replace(/^www\./, ''); } catch (e) { domain = ''; }

  var settings = await getSettings();
  var ps = settings.perSite && settings.perSite[domain];
  var enabled = settings.enabled !== false && !(ps && ps.enabled === false);
  $('#toggle').checked = enabled;

  loadStatus();

  $('#unlock').addEventListener('click', function () {
    chrome.tabs.sendMessage(tab.id, { type: 'LMR_RUN_ALL' }, function () {
      void chrome.runtime.lastError;
      setTimeout(loadStatus, 250);
    });
  });

  $('#reset').addEventListener('click', async function () {
    await chrome.runtime.sendMessage({ type: 'LMR_CLEAR_COOKIES', domain: domain });
    chrome.tabs.sendMessage(tab.id, { type: 'LMR_RUN_STORAGE' }, function () {
      void chrome.runtime.lastError;
      chrome.tabs.reload(tab.id);
      window.close();
    });
  });

  $('#archive').addEventListener('click', function () {
    chrome.tabs.create({ url: archiveUrl(tab.url) });
    window.close();
  });

  $('#toggle').addEventListener('change', async function (e) {
    var on = e.target.checked;
    var s = await getSettings();
    s.perSite = s.perSite || {};
    s.perSite[domain] = Object.assign({}, s.perSite[domain], { enabled: on });
    await chrome.storage.local.set({ lmr_settings: s });
    chrome.tabs.reload(tab.id);
    window.close();
  });

  $('#options').addEventListener('click', function (e) {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
}

init();
