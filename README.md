# bot

To install dependencies:

```bash
bun install
```

To build and run the bot:

```bash
bun run ./build.ts
./bot.exe
```

The build produces one executable containing both the Discord bot and the interactions/OAuth server.

Twitch chat moderation uses its own message reasons, weights, thresholds, and punishment stages. Configure duplicate-message, rapid-message, and excessive-caps checks in AutoMod Settings > Twitch Chat. A zero-minute stage issues a Twitch warning; a stage with a duration times the user out. Connect or reconnect Twitch through the configurator after changing OAuth scopes.
