# LetMeRead

A Chrome (Manifest V3) extension that helps you read past **soft** paywalls using
content the publisher already sent your browser. When a paywall is genuinely hard —
the article bytes never reach an unauthenticated client — it degrades **honestly** to
an archive link instead of pretending. It never touches credentials, accounts, DRM, or
subscriber-only bytes.

## How paywalls work (and what this does about each)

| Type | Mechanism | LetMeRead's move |
|------|-----------|------------------|
| **Soft overlay** | Full text is in the DOM; a CSS/JS modal covers it and locks scroll | Remove the overlay, restore scroll, un-blur/un-truncate the body |
| **Metered** | N free articles tracked in cookies / localStorage | Clear the scoped meter keys (and, on request, cookies) |
| **Registration wall** | Metered, but unlock = free account | Same as metered |
| **SEO / crawler** | Full text served to Googlebot / search referrers | Spoof `User-Agent` → Googlebot + `Referer` → Google (top sites verify crawler IPs, so this is best-effort) |
| **Lazy / truncated** | Only a teaser ships; body via a gated API | Disable JS for SSR-truncate sites, or fall through |
| **Hard server-side** | Bytes never reach an anon client | **Not bypassable.** Offer an archive.today link |

It runs a **layered engine** per page — DOM unlock → storage/cookie reset → header spoof
→ JS-off → archive fallback — stopping as soon as the article is readable. Because top
sites (esp. NYT) now serve *different* paywall types per reader, it **classifies each page
at runtime** rather than assuming a fixed type per domain.

## Install (unpacked)

This class of extension can't be listed on the Chrome Web Store, so load it manually:

1. Open `chrome://extensions`
2. Toggle **Developer mode** (top-right)
3. Click **Load unpacked** and select this folder (`LetMeRead/`)
4. Pin the LetMeRead icon to your toolbar

No build step — it's plain JS/HTML/CSS.

## Use

- **Automatic:** on known/detected paywalls it unlocks on load; the toolbar badge shows
  `✓` (unlocked) or `!` (still gated).
- **Popup:** click the icon for status and manual controls —
  **Unlock now**, **Reset meter** (clears cookies + reloads), **Open archived version**,
  and a per-site on/off toggle.
- **Settings:** global enable / auto-run, per-site overrides, and the list of tuned sites.

## Architecture

```
manifest.json                 MV3 manifest
rules/static-rules.json        static DNR blocklist (Piano/Poool meter scripts)
src/
  config/sites.js              site → technique config (VENDORS / GROUPS / SITES / DEFAULTS)
  lib/classifier.js            runtime paywall detection + config resolver
  lib/strategies.js            L1 DOM unlock + L2 storage reset (content side)
  lib/dnr.js                   builds DNR header-spoof / block rules (SW side)
  content/unlock.js|.css       document_start orchestrator + overlay-suppression CSS
  background/service-worker.js DNR rules, cookies, contentSettings, badge
  popup/                       status + manual controls
  options/                     settings + tuned-site list
tools/generate-icons.py        regenerates the toolbar icons
```

The service worker is a **classic** worker using `importScripts()`, so it shares the plain
`sites.js` / `classifier.js` / `dnr.js` files with the content scripts (each assigns to
`self.*`) — no bundler, no ES-module juggling.

### Adding a site

Add an entry to `self.LMR_SITES` in `src/config/sites.js`. Reuse a `group` (e.g. `voxmedia`)
where possible, or set `removeSelectors`, `clearStorageKeys`, `blockPatterns`, `ua`,
`referer`, or `jsoff` directly. Reload the extension; the SW rebuilds DNR rules on install.

## Permissions & why

`declarativeNetRequest` (header spoof + script block), `scripting`, `cookies` (meter reset),
`contentSettings` (per-site JS off), `storage` (settings), `tabs`/`webNavigation`, and
`host_permissions: <all_urls>` — required so the generic engine and DNR header rules can work
on any site you visit.

## Honest limitations

- **Hard paywalls (WSJ, FT, much of NYT/Bloomberg) are not bypassed** — you get an archive
  link, which may or may not have a snapshot.
- Crawler/User-Agent spoofing fails on sites that verify Googlebot by IP.
- Fingerprint-based meters survive cookie/storage clearing.
- Using this may violate a publisher's Terms of Service. Consider subscribing to outlets
  whose work you rely on — this tool exists for convenience and accessibility, not to
  replace supporting journalism.
