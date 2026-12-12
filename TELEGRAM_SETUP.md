# Papergram → Telegram Mini App

## 1. Local secrets

Copy `.env.example` to `.env` and fill `TELEGRAM_BOT_TOKEN` locally. Do not commit `.env` or paste the token into chat.

## 2. BotFather

In BotFather:

1. `/newbot` — create the bot and copy its token into `.env`.
2. `/setmenubutton` — point the bot menu button to the deployed HTTPS Mini App URL.
3. Optional: `/setdomain` — use the same HTTPS domain if Telegram requests domain verification.

The client calls `Telegram.WebApp.ready()` and feature-detects theme, haptics, fullscreen, safe-area and storage APIs. Before production writes are enabled, send the raw `Telegram.WebApp.initData` to the backend over HTTPS and verify it with `infrastructure\\security\\TelegramInitDataVerifier`. Never authorize a user from `initDataUnsafe`.

## 3. Current deployment state

The private Sites project is registered, but publication still needs the source checkout to be attached to its Site repository. The intended URL is the private Site origin returned by Sites after the first successful deployment.

## 4. Product state

`site/index.html` contains the local vertical slice. It uses all 18 unique scans from `site/assets/papergram/`, supports browse/edit modes, paper opening, object drag, trackpad pan, pinch/ctrl-wheel zoom, a real file/camera create flow and local persistence. Migration `006_papergram.sql` defines Telegram users, worlds, papers and share references for the server slice.

The complete non-secret template is [`.env.example`](.env.example). The only value to provide privately is `TELEGRAM_BOT_TOKEN` from BotFather. The local browser demo does not require it; a real Telegram launch and server verification do.
## Papergram launch configuration

The public Mini App origin is:

`https://tg.it-crew.online/papergram/`

The Bot API menu-button configuration is automated by `deploy/papergram/configure-telegram.php`, but Telegram's BotFather Main Mini App setting is separate. In BotFather:

1. `/mybots` → `papergram_app`
2. `Bot Settings` → `Configure Mini App` → `Enable Mini App`
3. Set the Main Mini App URL to `https://tg.it-crew.online/papergram/`
4. Set short name to `papergram` if Telegram asks for one

Expected deep link after that: `https://t.me/papergram_app?startapp=papergram`.

This is a Telegram-side setting; the Bot API has no method that replaces the BotFather Main Mini App configuration.

## Launch Screen

For BotFather → `Configure Mini App` → `Launch Screen` use:

- Splash icon: [`mascot.png`](site/assets/papergram/mascot.png) — the supplied original mascot, unchanged
- Light background: `#F4EFE6`
- Light header: `#F4EFE6`
- Dark background: `#211B2A`
- Dark header: `#211B2A`

The icon is the supplied mascot asset, not a redrawn approximation. It is intentionally separate from the in-app surface: the app itself keeps the paper world clean, while the launch screen gives Telegram a recognizable loading signature.
