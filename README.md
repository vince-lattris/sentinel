# Sentinel

A money app you run on your own computer, for one person.
It brings in your bank data through Redbark, sorts your transactions into categories, and tracks your portfolio.
Your own AI, Claude Code or Codex, works with it through a local API.
When your AI reads the API, it may send that data to its own AI provider, and that's your choice.

## Install and run

Sentinel has no screens yet. You use it through your own AI.

1. Get the code: clone `https://github.com/vince-lattris/sentinel.git`, or download the ZIP from GitHub and unzip it.
2. Install Node 26.14.0 or a later 26.x from [nodejs.org](https://nodejs.org).
3. In the code's folder, run:

   ```sh
   npm start
   ```

   Leave it running. Your AI can only use Sentinel while it runs.

4. In another terminal, open Claude Code or Codex in the same folder and ask it about your money.

The data lives in one SQLite file, `data/sentinel.sqlite`, created on first start.

Run `npm run demo` to try the made-up household in `data/demo.sqlite` without a bank connection.

## Connect Redbark

You need your own Redbark plan with API access.

- Banking needs Redbark's Developer plan.
- Brokerage holdings need Redbark's Professional plan. Without it, a sync still brings in your banking and lists each brokerage account as `plan-required`.

1. In Redbark, go to **Settings → API & MCP** and create an API key.
2. Tick only the account summary (`account:read`), listing connections, consents and institutions
   (`connections:read`), and reading accounts, balances and transactions (`data:read`).
   `data:read` also covers brokerage holdings.
   Leave every write permission off. Sentinel reads only accounts, balances, transactions and holdings.
3. Put the key in `REDBARK_API_KEY` in the repo's `settings.env`. See [file setup](docs/local-development.md#settings).

Sync and backfill count today as one of the requested days. Their results list skipped Redbark accounts by name and reason. If Redbark reports a balance as unavailable, Sentinel keeps the last balance it saved.

A sync brings in the holdings and quantities in your Redbark brokerage accounts. Mark each brokerage account Personal or Superannuation first; until then its holdings stay out. Prices still come from Yahoo.

## Ask your AI

Start Sentinel with `npm start` (or `npm run demo`), then open Claude Code or Codex in this folder. It reads [AGENTS.md](AGENTS.md), which tells it to read the [gotchas](docs/guides/gotchas.md) first.

## Threats it guards against

- **DNS rebinding:** a website that points its own name at your computer. The server answers only requests addressed to `127.0.0.1` or `localhost`.
- **Cross-site requests:** another site making your browser call the app. The server refuses foreign origins and cross-site fetches, and accepts writes only as JSON.
- **Clickjacking:** another site framing the app. The app forbids framing.
- **Other users on this computer:** the data folder and database are readable only by you, and the app refuses to start if `settings.env` is readable by anyone else.
- **Secrets in `settings.env`:** your Redbark API key sits there as plain text. It is sent only to Redbark and is never logged. Keep the file private and out of backups you share.

## Requirements

The requirements live in the project's knowledge tree:
[Public Sentinel v1: what it is, and how to read its requirements](https://lattris.com/by/a717/memories/public-sentinel-v1-what-it-is-and-how-to-read-its-requiremen-27ba).
