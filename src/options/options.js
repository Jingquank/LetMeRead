'use strict';
/* LetMeRead — options controller. */

function getSettings() {
  return chrome.storage.local.get(['lmr_settings']).then(function (res) {
    return (res && res.lmr_settings) || { enabled: true, autoRun: true, perSite: {} };
  });
}

function renderSupported() {
  var el = document.querySelector('#supported');
  var sites = self.LMR_SITES || {};
  var groups = self.LMR_GROUPS || {};
  el.innerHTML = '';
  Object.keys(sites).sort().forEach(function (k) {
    var s = sites[k];
    var type = s.type || (s.group && groups[s.group] && groups[s.group].type) || 'auto';
    var li = document.createElement('li');
    var name = document.createElement('span');
    name.textContent = k;
    var tag = document.createElement('span');
    tag.className = 'muted';
    tag.textContent = type;
    li.appendChild(name);
    li.appendChild(tag);
    el.appendChild(li);
  });
}

function renderPerSite(s) {
  var el = document.querySelector('#persite');
  var ps = s.perSite || {};
  var keys = Object.keys(ps);
  el.innerHTML = '';
  if (!keys.length) {
    el.innerHTML = '<li class="muted">No per-site overrides yet.</li>';
    return;
  }
  keys.forEach(function (k) {
    var li = document.createElement('li');
    var label = document.createElement('span');
    label.textContent = k + ' — ' + (ps[k].enabled === false ? 'disabled' : 'enabled');
    var btn = document.createElement('button');
    btn.textContent = 'Reset';
    btn.addEventListener('click', async function () {
      var cur = await getSettings();
      if (cur.perSite) delete cur.perSite[k];
      await chrome.storage.local.set({ lmr_settings: cur });
      renderPerSite(cur);
    });
    li.appendChild(label);
    li.appendChild(btn);
    el.appendChild(li);
  });
}

async function save() {
  var s = await getSettings();
  s.enabled = document.querySelector('#enabled').checked;
  s.autoRun = document.querySelector('#autoRun').checked;
  await chrome.storage.local.set({ lmr_settings: s });
  var note = document.querySelector('#saved');
  note.style.opacity = '1';
  setTimeout(function () { note.style.opacity = '0'; }, 1200);
}

async function load() {
  var s = await getSettings();
  document.querySelector('#enabled').checked = s.enabled !== false;
  document.querySelector('#autoRun').checked = s.autoRun !== false;
  renderPerSite(s);
  renderSupported();
}

document.addEventListener('DOMContentLoaded', function () {
  load();
  document.querySelector('#enabled').addEventListener('change', save);
  document.querySelector('#autoRun').addEventListener('change', save);
});
