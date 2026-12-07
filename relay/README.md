# gligor-games-relay

The message relay for the online frog games (Pepudo, Pepebo, Pepe 7, Pepala).
A Cloudflare Worker with one Durable Object per room, live at
`wss://gligor-games-relay.gligorjancev.workers.dev`.

Players connect to `/r/<room>` (room = `gligor-<game>/v1/<CODE>`) and the relay
passes each message on to the other players in that room listening to its topic.
Game messages are encrypted in the browser, so the relay can't read them. It
runs on port 443, so office and mobile networks let it through. Sockets
hibernate between messages, so idle rooms cost nothing on the free plan.

The games still use two public MQTT brokers (EMQX, HiveMQ) as backups; see
`src/games/relay.ts`.

Deploy a change (from this folder):

```bash
npx wrangler deploy
```

Run it locally and point a dev build at it:

```bash
npx wrangler dev --port 8787
```

```bash
VITE_GAMES_RELAY=ws://127.0.0.1:8787 npm run dev
```

`GET /health` answers `ok`.
