// Message relay for online play. Both players connect out over secure
// WebSockets, so it works behind any NAT or mobile network (no direct
// browser-to-browser link needed).
//
// The main link is our own relay (relay/worker.js, a Cloudflare Worker on
// port 443, which office firewalls let through). Public MQTT brokers are kept
// as backups. Every message is sent through every open link; receivers drop
// the duplicates. One link in common is enough to play.
import mqtt, { MqttClient } from "mqtt";

const OWN_RELAY = "wss://gligor-games-relay.gligorjancev.workers.dev";

const BACKUP_BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
];

const list = (v: unknown) =>
  typeof v === "string"
    ? v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

/**
 * Overrides: VITE_GAMES_RELAY="wss://my-relay" (or "off"), and
 * VITE_PEPUDO_BROKERS="wss://a/mqtt,wss://b/mqtt" (or "off").
 */
const relayUrl = (): string | null => {
  const env = import.meta.env.VITE_GAMES_RELAY as string | undefined;
  if (env === "off") return null;
  return env?.trim() || OWN_RELAY;
};
const brokerUrls = (): string[] => {
  const env = import.meta.env.VITE_PEPUDO_BROKERS as string | undefined;
  if (env === "off") return [];
  return list(env)?.length ? list(env)! : BACKUP_BROKERS;
};

export interface Relay {
  total: number;
  publish: (topic: string, payload: string) => void;
  close: () => void;
}

interface Link {
  connected: () => boolean;
  publish: (topic: string, payload: string) => void;
  /** Drop the socket and open a fresh one. */
  renew: () => void;
  close: () => void;
}

/** All topics of one game room share "gligor-<game>/v1/<CODE>"; the relay keeps one room per prefix. */
const roomOf = (topics: string[]) => topics[0].split("/").slice(0, 3).join("/");

function ownRelayLink(base: string, topics: string[], onMessage: Handler, report: () => void): Link {
  const url = `${base.replace(/\/$/, "")}/r/${encodeURIComponent(roomOf(topics))}`;
  let ws: WebSocket | null = null;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;

  const open = () => {
    if (closed) return;
    clearTimeout(retry);
    const sock = new WebSocket(url);
    ws = sock;
    sock.onopen = () => {
      sock.send(JSON.stringify({ s: topics }));
      // Keep idle sockets from being dropped by mobile networks and proxies.
      clearInterval(ping);
      ping = setInterval(() => sock.readyState === WebSocket.OPEN && sock.send("{}"), 25000);
      report();
    };
    sock.onmessage = (e) => {
      if (closed || typeof e.data !== "string") return;
      try {
        const m = JSON.parse(e.data) as { t?: unknown; d?: unknown };
        if (typeof m.t === "string" && typeof m.d === "string") onMessage(m.t, m.d);
      } catch {
        /* ignore junk */
      }
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      clearInterval(ping);
      report();
      if (!closed) retry = setTimeout(open, 2500);
    };
    sock.onerror = () => undefined; // onclose follows
  };
  open();

  return {
    connected: () => ws?.readyState === WebSocket.OPEN,
    publish: (topic, payload) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ p: topic, d: payload }));
    },
    renew: () => {
      const old = ws;
      ws = null;
      old?.close();
      open();
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      ws?.close();
    },
  };
}

function brokerLink(url: string, topics: string[], onMessage: Handler, report: () => void, isClosed: () => boolean): Link {
  const c: MqttClient = mqtt.connect(url, {
    clientId: `pepudo-${Math.random().toString(36).slice(2, 12)}`,
    clean: true,
    keepalive: 20,
    reconnectPeriod: 2500,
    connectTimeout: 8000,
    queueQoSZero: false,
    resubscribe: false,
  });
  c.on("connect", () => c.subscribe(topics, { qos: 0 }, report));
  c.on("close", report);
  c.on("error", () => undefined); // reconnects on its own
  c.on("message", (topic, payload) => !isClosed() && onMessage(topic, payload.toString()));
  return {
    connected: () => c.connected,
    publish: (topic, payload) => c.connected && c.publish(topic, payload, { qos: 0 }),
    renew: () => c.end(true, () => !isClosed() && c.reconnect()),
    close: () => c.end(true),
  };
}

type Handler = (topic: string, payload: string) => void;

export function openRelay(topics: string[], onMessage: Handler, onLinks: (connected: number) => void): Relay {
  let closed = false;
  const links: Link[] = [];
  const report = () => !closed && onLinks(links.filter((l) => l.connected()).length);

  const own = relayUrl();
  if (own) links.push(ownRelayLink(own, topics, onMessage, report));
  for (const url of brokerUrls()) links.push(brokerLink(url, topics, onMessage, report, () => closed));

  // Phones freeze background tabs and their sockets. When the page comes back
  // after a while, don't trust old sockets: reconnect them all.
  let hiddenAt = 0;
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
    } else if (hiddenAt && Date.now() - hiddenAt > 4000) {
      links.forEach((l) => l.renew());
    }
  };
  const onOnline = () => links.forEach((l) => !l.connected() && !closed && l.renew());
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", onOnline);

  return {
    total: links.length,
    publish: (topic, payload) => links.forEach((l) => l.publish(topic, payload)),
    close: () => {
      closed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      links.forEach((l) => l.close());
    },
  };
}
