# Papergram deployment contract

Papergram can run on an IT Crew Online VPS or any host that provides Docker Compose, a public HTTPS domain, persistent PostgreSQL storage, and a private environment file.

## Required host facts

Before deployment, the hosting account needs:

- SSH access or a deployment panel that can run Docker Compose;
- a domain/subdomain with DNS control;
- TLS/HTTPS (Caddy, Nginx Proxy Manager, or the provider’s managed certificate);
- persistent PostgreSQL volume;
- a private `.env`/secret manager entry for `TELEGRAM_BOT_TOKEN`.

If IT Crew Online is shared PHP/SFTP hosting without Docker, PostgreSQL and HTTPS reverse-proxy control, it is suitable for the static Mini App only—not the multi-user API. In that case, keep the API on a VPS and point `PAPERGRAM_API_URL` at it.

## Deployment shape

1. Build and publish `site/` as the Mini App static origin.
2. Run the backend container and PostgreSQL with `docker compose`.
3. Terminate TLS at the host and proxy `/api` to the backend.
4. Set the BotFather Main Mini App URL to the HTTPS static origin.
5. Apply migration `006_papergram.sql` and verify Telegram `initData` before enabling writes.

No deployment command is run from this repository until the actual IT Crew Online endpoint, domain and access method are known. This prevents publishing the app to the wrong account or exposing the bot token.
