# Papergram test evidence

Checked: 2026-12-10

## Local runtime

- Server: `python3 -m http.server 4174 -d site`
- URL: `http://127.0.0.1:4174/`
- Runtime bundle rebuilt from `site/js/main.js` with esbuild and synced to `dist/` / public host.
- Real scan set: `site/assets/papergram/Скан 42.jpg` through `Скан 59.jpg` (18 files).
- Logo source in runtime: none; the paper surface is intentionally the first visual element.

## Interaction checks

- Browser smoke: page loads, bundle boots, real scans render.
- Camera: pan by pointer drag on empty space.
- Camera: pinch on touch devices; Ctrl/Cmd-wheel zoom and ordinary wheel pan on trackpads.
- Browse/edit boundary: tap opens a paper in browse; `двигать` enables object movement.
- Create: file/camera picker creates an arriving paper and schedules persistence.
- Detail: modal closes by button or backdrop; share uses the Telegram adapter fallback chain.
- Browser evidence: mobile viewport screenshot after reload, browse/edit toggle, detail-sheet open, real file chooser add, and edit-mode drag were captured inline from the live `http://127.0.0.1:4174/` tab.
- Hosted evidence: `https://tg.it-crew.online/papergram/` returns the Papergram shell over HTTPS; public browser verification opened the live paper world and detail-sheet. The existing root app at `https://tg.it-crew.online/` was preserved.
- Console: no new Papergram uncaught errors after the version guards; the browser log buffer still contains Telegram mock warnings recorded before the guard patch.
- Responsive: mobile viewport uses safe-area padding and a compact paper rail.
- Production recheck: `https://tg.it-crew.online/papergram/` served the refreshed bundle with the contextual three-item menu. The live browser verified menu open/close state, `aria-expanded`, menu actions, and close-on-surface-tap. The hosted root app still returned HTTP 200.
- Build integrity: local and remote `papergram.bundle.js` SHA-256 prefix matched (`8b744aa62129a253` for the current direct-drag build).

## 2026-12-11 production pass

- `npx --yes esbuild@0.27.0 site/js/main.js --bundle --format=iife --outfile=site/js/papergram.bundle.js` completed successfully.
- `https://tg.it-crew.online/papergram/` returned HTTP 200; its bundle returned HTTP 200 and matched the local SHA-256 prefix `8b744aa62129a253`.
- Local browser smoke: direct drag of a paper moved it under the pointer without entering an edit-only lock; zoom-in changed the camera from 43% to 52% while keeping the world visible.
- Live browser smoke: after progressive image load, the paper scans and continuous paper texture appeared; direct drag moved a scan from its initial position to the drag destination.
- The independent review flagged the remaining regression matrix: drag→reload persistence, drag→zoom continuity, pinch transition, and mobile trackpad/touch cancellation. These are now explicit follow-up checks rather than hidden assumptions.

## 2026-12-11 tactile discard pass

- Added a contextual physical trash receiver: it is hidden at rest, appears on paper drag, grows on entry, and accepts a drop with a paper-crumple animation.
- Live desktop check: dragging a scan into the lower-right receiver produced the `бумага смялась` state and reduced the paper count from 19 to 18.
- Live 390×844 responsive check: the receiver sits above the bottom action rail, accepts a touch-style drag, and the rail remains reachable. The explicit viewport override was reset after the check.
- Launch asset correction: removed the redrawn mascot SVG and documented the supplied `site/assets/papergram/mascot.png` as the BotFather splash asset.

## 2026-12-11 iPhone review pass

Source: `ScreenRecording_12-11-2026 17-18-19_1.MP4` (21.67 s, 1206×2622, 60 fps).

- Observed: Telegram chrome is correctly present, but the app reads as a static textured canvas with large floating controls rather than a camera over a physical world.
- Observed: after paper selection, two-finger intent was ambiguous; a persistent selection could steal a camera pinch.
- Observed: camera release had no physical follow-through, which made the gesture feel abrupt and unlike a 2000s Apple interaction.
- Changed: empty-space camera pan now has bounded momentum; camera pinch wins unless two fingers are actually on the selected paper in explicit edit mode; the surface uses `overscroll-behavior:none` for Telegram/iOS gesture containment.
- Changed: the discard receiver now says `корзина`, not a made-up action label, and crumple timing/wrinkle overlay were lengthened so the physical action is legible.
- Verified: live bundle `6c17bc8e533f16c7` loads on the public URL after the patch; desktop screenshot after progressive image load shows the real scans and the updated controls.

## 2026-12-11 camera/material follow-up

- Moved the single paper scan from the viewport background into a large world surface. A live pan now moves texture and papers as one camera composition; there is no fixed background plate behind a moving collage.
- Added bounded release momentum to empty-space camera pan. Pinch defaults to the camera; object transform is reserved for two fingers actually on the selected paper in explicit edit mode.
- Fixed the discard lifecycle: the DOM node now waits for `animationend` (with a 900 ms safety fallback), so every image gets the full universal crumple sequence instead of being removed at 440 ms.
- Live camera smoke: after reload and progressive image load, a pan changed both paper positions and the underlying paper grain together. Current bundle: `73b47d94ba537b3e`.
- Backend contract: PHP syntax passed for `TelegramBotApiClient`; migration `007_papergram_social.sql` adds board memberships, expiring/revocable invites, asset variants, paper transfers, and activity events.
- Telegram wiring: `configure-telegram.php` successfully applied the default chat menu button and bot descriptions using the local token without printing it. The public prepared-message endpoint rejects requests without verified init data with HTTP `401`.
- Gesture regression: on the hosted page, edit mode moved a paper from `(174,232)` to `(274,292)` via pointer drag; the live screenshot showed the object in its new position. Trackpad fallback is now Shift+wheel rotate and Alt/Option+wheel scale for the selected paper; two-pointer pinch/rotate remains available on touch.
- Camera regression: local runtime verified the new paper `− / ＋` controls change the world transform, and an empty-surface drag changes the camera transform. Normal wheel pans; pinch-wheel / Ctrl/Cmd-wheel zooms; `0` fits the world.
- Default interaction regression: a paper moved directly without entering edit mode; tap-without-movement still opens the paper. Object transform now also works on a selected paper without the extra mode boundary.

## Evidence status

Inline browser screenshots were captured during the local run. A production Telegram screenshot and cross-account share test remain blocked until HTTPS, BotFather configuration, verified initData, media storage and a deployed API exist.

## 2026-12-11 persistence and live recheck

- New uploads are now stored as data URLs instead of ephemeral `blob:` URLs. Hydration filters stale blob-backed entries and falls back to the seed world when no valid objects remain.
- After a live reload, all 18 seed scans were visible again; no blank white papers remained.
- Hosted interaction smoke passed: a browser drag moved the papers and the single paper surface together; `Увеличить масштаб` changed the live indicator from 54% to 66%; live console warning/error output was empty.
- Current deployed bundle: `e947275ad1914c1a`.

## 2026-12-14 launch host pass

- Root cause of "не открывается на телефоне / нет улучшения на ПК": the bot menu button pointed at `https://it-crew.online/papergram/`, whose shared-hosting TLS and TTFB are unstable. Ten fresh samples: TLS 0.47–10.6 s, TTFB 0.64–10.8 s, one `SSL_ERROR_SYSCALL`; the same minute another domain handshook in 0.25 s. No client bug in the page was found — network layer only.
- Published the same self-contained `launch.html` to GitHub Pages (`gh-pages` branch, `index.html` + `assets/`, `.nojekyll`) via `site-v2/deploy-pages.mjs`. URL: `https://iskandario.github.io/lab-mono-templating-render-lab/`.
- `setChatMenuButton` now points the bot menu at the Pages URL; verified with `getChatMenuButton` (`web_app` → Pages URL).
- Pages samples (5): TLS 0.37–0.47 s, TTFB 0.55–0.67 s, gzip 30 728 bytes; one 2.7 s outlier on the local connection. All 37 initial assets (paper background, 18 thumbs, 18 full scans) returned HTTP 200.
- Node load probe: HTML 0.67 s, all 18 thumbs ready 1.0 s later, total 1.69 s on this network. First paint does not wait for thumbs; papers fill progressively.
- Not proven yet: a real Telegram Desktop and iPhone launch, and the BotFather "Main Mini App" URL, which is BotFather-only and may still hold the old host. Both are explicit open items.

