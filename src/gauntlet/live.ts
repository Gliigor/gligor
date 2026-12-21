import { useCallback, useEffect, useRef, useState } from "react";
import type { Relay } from "@/games/relay";
import type { Pick } from "./duel";

/**
 * Live race presence over the existing games relay (relay/worker.js, a free
 * Cloudflare Worker, plus the public MQTT backups in src/games/relay.ts).
 * Everyone in a race publishes a small status on one topic; nothing here is
 * needed for the race itself, which works fully offline from the link.
 */

export type LivePhase = "lobby" | "countdown" | "running" | "done";

export interface Presence {
  pid: string;
  name: string;
  phase: LivePhase;
  /** Rounds finished so far. */
  round: number;
  total: number;
  /** Race clock (incl. penalties) at the moment this was sent. */
  clockMs: number;
  penaltyMs: number;
  /** Plan fingerprint, so different puzzle lists aren't compared. */
  plan: string;
  /** Encoded RunResult once done. */
  result?: string;
  /** Present only on a separate best-of-three invitation topic. */
  duel?: Pick;
}

export interface Peer extends Presence {
  seenAt: number;
}

export type LiveStatus = "connecting" | "on" | "off";

type Msg = ({ k: "p" } & Presence) | { k: "go"; pid: string; id: string; name: string } | { k: "bye"; pid: string };

const HEARTBEAT = 3000;
const GONE_AFTER = 12000;

export function useLiveRace(
  code: string,
  getPresence: () => Presence,
  presenceKey: string,
  onGo: (from: string) => void,
  duelId?: string,
): { peers: Peer[]; status: LiveStatus; sendGo: () => void } {
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const relay = useRef<Relay | null>(null);
  const linked = useRef(false);
  const presence = useRef(getPresence);
  presence.current = getPresence;
  const goCb = useRef(onGo);
  goCb.current = onGo;
  const topic = duelId ? `gligor-pepetle/v1/${code}/duel-${duelId}` : `gligor-gauntlet/v1/${code}/all`;

  const publish = useCallback(
    (m: Msg) => {
      if (relay.current && linked.current) relay.current.publish(topic, JSON.stringify(m));
    },
    [topic],
  );
  const announce = useCallback(() => publish({ k: "p", ...presence.current() }), [publish]);

  useEffect(() => {
    let dead = false;
    const seenGo = new Set<string>();
    const known = new Set<string>();
    setStatus("connecting");
    import("@/games/relay")
      .then(({ openRelay }) => {
        if (dead) return;
        relay.current = openRelay(
          [topic],
          (_t, payload) => {
            let m: Msg;
            try {
              m = JSON.parse(payload);
            } catch {
              return;
            }
            const me = presence.current().pid;
            if (!m || typeof m !== "object" || typeof m.pid !== "string" || m.pid === me) return;
            if (m.k === "p" && typeof m.name === "string" && typeof m.round === "number") {
              const peer: Peer = { ...m, name: m.name.slice(0, 16), seenAt: Date.now() };
              if (!known.has(m.pid)) {
                known.add(m.pid);
                setTimeout(announce, 50); // say hi back so they see us at once
              }
              setPeers((all) => ({ ...all, [m.pid]: peer }));
            } else if (m.k === "go" && typeof m.id === "string" && !seenGo.has(m.id)) {
              seenGo.add(m.id);
              goCb.current(String(m.name ?? "Your friend").slice(0, 16));
            } else if (m.k === "bye") {
              known.delete(m.pid);
              setPeers((all) => {
                const next = { ...all };
                delete next[m.pid];
                return next;
              });
            }
          },
          (links) => {
            if (dead) return;
            const was = linked.current;
            linked.current = links > 0;
            setStatus(links > 0 ? "on" : "connecting");
            if (!was && links > 0) announce();
          },
        );
      })
      .catch(() => !dead && setStatus("off"));

    const beat = setInterval(() => announce(), HEARTBEAT);
    const sweep = setInterval(() => {
      const now = Date.now();
      setPeers((all) => {
        const stale = Object.values(all).filter((p) => now - p.seenAt > GONE_AFTER && p.phase !== "done");
        if (!stale.length) return all;
        const next = { ...all };
        stale.forEach((p) => {
          delete next[p.pid];
          known.delete(p.pid);
        });
        return next;
      });
    }, 2000);
    const giveUp = setTimeout(() => !linked.current && !dead && setStatus("off"), 15000);

    return () => {
      dead = true;
      clearInterval(beat);
      clearInterval(sweep);
      clearTimeout(giveUp);
      const r = relay.current;
      if (r && linked.current) r.publish(topic, JSON.stringify({ k: "bye", pid: presence.current().pid }));
      relay.current = null;
      linked.current = false;
      setTimeout(() => r?.close(), 200);
    };
  }, [topic, announce]);

  useEffect(() => {
    announce();
  }, [presenceKey, announce]);

  const sendGo = useCallback(() => {
    const me = presence.current();
    publish({ k: "go", pid: me.pid, id: Math.random().toString(36).slice(2), name: me.name });
  }, [publish]);

  return { peers: Object.values(peers).sort((a, b) => a.name.localeCompare(b.name)), status, sendGo };
}
