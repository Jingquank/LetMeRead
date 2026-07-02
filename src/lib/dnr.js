'use strict';
/*
 * LetMeRead — declarativeNetRequest rule builder (L3 header spoof + script block).
 * Runs in the service worker only.
 */

var LMR_GOOGLEBOT_UA =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
var LMR_GOOGLE_REFERER = 'https://www.google.com/';

/*
 * Build the dynamic DNR rules for a single domain.
 * `baseId` reserves an id range (callers step by 50 per site to avoid collisions).
 * Static blocklist rules use ids 1..99; dynamic rules start at 1000 (see SW).
 */
function LMR_buildRules(domain, config, baseId) {
  var rules = [];
  var id = baseId;
  var domains = [domain];

  if (config.ua === 'googlebot') {
    rules.push({
      id: id++, priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: 'user-agent', operation: 'set', value: LMR_GOOGLEBOT_UA }]
      },
      condition: { requestDomains: domains, resourceTypes: ['main_frame', 'sub_frame'] }
    });
  }

  if (config.referer === 'google') {
    rules.push({
      id: id++, priority: 2,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: 'referer', operation: 'set', value: LMR_GOOGLE_REFERER }]
      },
      condition: { requestDomains: domains, resourceTypes: ['main_frame', 'sub_frame'] }
    });
  }

  (config.blockPatterns || []).forEach(function (pattern) {
    rules.push({
      id: id++, priority: 3,
      action: { type: 'block' },
      condition: {
        urlFilter: pattern,
        initiatorDomains: domains,
        resourceTypes: ['script', 'xmlhttprequest']
      }
    });
  });

  return rules;
}

self.LMR_buildRules = LMR_buildRules;
self.LMR_GOOGLEBOT_UA = LMR_GOOGLEBOT_UA;
self.LMR_GOOGLE_REFERER = LMR_GOOGLE_REFERER;
