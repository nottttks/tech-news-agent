# Tech News Agent

Posts a daily tech news digest to Discord, run by GitHub Actions at 9:17 AM Malaysia time.

## Local use
1. `npm ci`
2. Copy `.env.example` to `.env` and fill in `DISCORD_WEBHOOK_URL` and `GROQ_API_KEY`.
3. `node src/index.js --dry-run` previews. `node src/index.js` posts.
4. `npm test` runs the tests.

## GitHub Actions
Add the repository secrets `DISCORD_WEBHOOK_URL` and `GROQ_API_KEY`.

## Settings
Sources are in `src/sources.json`. Posted stories are tracked in `data/seen.json`.
