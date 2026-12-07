// gligor-games-relay — the message relay for the online frog games
// (Pepudo, Pepebo, Pepe 7, Pepala). Runs on Cloudflare Workers.
//
// Each room gets its own Durable Object. Players open a WebSocket to
//   wss://<worker>/r/<room>     room = "gligor-<game>/v1/<CODE>"
// and speak a tiny JSON protocol:
//   client -> relay  {"s": ["topic", ...]}          listen to these topics
//                    {"p": "topic", "d": "payload"} send to everyone listening
//   relay -> client  {"t": "topic", "d": "payload"}
// The relay never looks inside payloads: the games encrypt them end to end.
// Sockets hibernate between messages, so an idle room costs nothing.

const ROOM = /^gligor-[a-z0-9]{1,16}\/v1\/[A-Z]{4}$/;
const MAX_PAYLOAD = 64 * 1024;
const MAX_TOPICS = 8;
const MAX_SOCKETS = 24;

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?gligor\.xyz$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("ok");

    const m = url.pathname.match(/^\/r\/(.+)$/);
    const room = m ? decodeURIComponent(m[1]) : "";
    if (!ROOM.test(room)) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const origin = request.headers.get("Origin") ?? "";
    if (!ALLOWED_ORIGINS.some((r) => r.test(origin))) return new Response("Forbidden", { status: 403 });

    const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
    return stub.fetch(request);
  },
};

export class Room {
  constructor(state) {
    this.state = state;
  }

  async fetch() {
    if (this.state.getWebSockets().length >= MAX_SOCKETS) return new Response("Room full", { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ topics: [] });
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_PAYLOAD) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (Array.isArray(msg.s)) {
      const topics = msg.s.filter((t) => typeof t === "string" && t.length < 200).slice(0, MAX_TOPICS);
      ws.serializeAttachment({ topics });
      return;
    }
    if (typeof msg.p === "string" && typeof msg.d === "string") {
      const out = JSON.stringify({ t: msg.p, d: msg.d });
      for (const peer of this.state.getWebSockets()) {
        if (peer === ws) continue;
        const { topics } = peer.deserializeAttachment() ?? { topics: [] };
        if (!topics.includes(msg.p)) continue;
        try {
          peer.send(out);
        } catch {
          /* closing */
        }
      }
    }
  }

  webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 ? 1000 : code, "bye");
    } catch {
      /* already closed */
    }
  }

  webSocketError() {}
}
