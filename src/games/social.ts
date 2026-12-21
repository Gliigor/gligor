// Table talk for the frog games: a chat box and cheers (claps), shared by every
// game. It wraps a GameDef, so chat travels the same encrypted route as moves
// and the host stays the single source of truth. Games don't need to know.
import { BaseState, GameDef } from "./net";

export const CHAT_MAX = 200;
const CHAT_KEEP = 60;
const CHEER_KEEP = 30;

export interface ChatMsg {
  id: number;
  by: string;
  name: string;
  text: string;
  at: number;
}

export type CheerKind = "clap";

export interface Cheer {
  id: number;
  by: string;
  name: string;
  kind: CheerKind;
  /** Who the cheer is for, if anyone. */
  for?: string;
  at: number;
}

export interface Social {
  chat: ChatMsg[];
  cheers: Cheer[];
  seq: number;
}

export type SocialAction = { type: "chat"; text: string } | { type: "cheer"; kind: CheerKind; for?: string };

export type WithSocial<S> = S & { social: Social };

export const emptySocial = (): Social => ({ chat: [], cheers: [], seq: 0 });

const SOCIAL_TYPES = new Set(["chat", "cheer"]);
const isSocial = (a: { type: string }): a is SocialAction => SOCIAL_TYPES.has(a.type);

/** Squash whitespace, drop control characters and cap the length. */
export function cleanChat(raw: string): string {
  return String(raw ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CHAT_MAX);
}

/** Applies a chat line or cheer. Throws a friendly Error when it isn't allowed. */
export function applySocial(social: Social, players: BaseState["players"], pid: string, a: SocialAction, now = Date.now()): Social {
  const who = players.find((p) => p.id === pid);
  if (!who) throw new Error("Only players at the table can do that.");
  if (a.type === "chat") {
    const text = cleanChat(a.text);
    if (!text) throw new Error("Type a message first.");
    const recent = social.chat.filter((m) => m.by === pid && now - m.at < 4000);
    if (recent.length >= 4) throw new Error("Easy there — give the others a chance to read.");
    const id = social.seq + 1;
    return { ...social, seq: id, chat: [...social.chat, { id, by: pid, name: who.name, text, at: now }].slice(-CHAT_KEEP) };
  }
  if (a.kind !== "clap") throw new Error("Unknown cheer.");
  const burst = social.cheers.filter((c) => c.by === pid && now - c.at < 1000);
  if (burst.length >= 6) return social; // mashing the button: keep it, but don't flood the table
  const id = social.seq + 1;
  const cheer: Cheer = { id, by: pid, name: who.name, kind: a.kind, at: now };
  if (typeof a.for === "string" && players.some((p) => p.id === a.for)) cheer.for = a.for;
  return { ...social, seq: id, cheers: [...social.cheers, cheer].slice(-CHEER_KEEP) };
}

/** Adds chat and cheers to a game. Everything else goes straight to the game. */
export function withSocial<S extends BaseState, A extends { type: string }>(
  def: GameDef<S, A>,
): GameDef<WithSocial<S>, A | SocialAction> {
  const keep = (s: WithSocial<S>, next: S): WithSocial<S> => ({ ...next, social: s.social ?? emptySocial() });
  return {
    ...def,
    create: () => ({ ...def.create(), social: emptySocial() }),
    addPlayer: (s, p) => keep(s, def.addPlayer(s, p)),
    removePlayer: (s, id) => keep(s, def.removePlayer(s, id)),
    apply: (s, pid, a) => {
      if (isSocial(a)) return { ...s, social: applySocial(s.social ?? emptySocial(), s.players, pid, a) };
      const next = def.apply(s, pid, a as A);
      if (!next) throw new Error("Unknown move.");
      return keep(s, next);
    },
    viewFor: (s, pid) => keep(s, def.viewFor(s, pid)),
    toMove: (s) => def.toMove(s),
    botMove: (s, pid) => def.botMove(s, pid),
    safeMove: (s, pid) => def.safeMove(s, pid),
    botDelay: (s) => def.botDelay(s),
    preservesTurn: (a) => isSocial(a) || !!def.preservesTurn?.(a),
    turnLimit: def.turnLimit
      ? {
          ms: def.turnLimit.ms,
          since: (s) => def.turnLimit!.since(s),
          timeout: (s, pid) => def.turnLimit!.timeout(s, pid),
        }
      : undefined,
  };
}
