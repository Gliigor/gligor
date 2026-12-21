// Shared screens for the frog games: the room's waiting room, connection
// banners and the page frame. Every game is started from the shared lobby
// (/#/play); a game page opened on its own sends you there. Each game supplies
// its rules and renders its own table once the game has started.
import { ReactNode, useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { markLive, useStageVisible } from "./stageContext";
import { toast } from "sonner";
import { ArrowLeft, Bot, Copy, Share2, X } from "lucide-react";
import { FrogHead } from "@/pepudo/Die";
import ForestBackdrop from "@/forest/ForestBackdrop";
import Fireflies from "@/forest/Fireflies";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { BaseState, Controller, GameDef, useGuestGame, useHostGame } from "./net";
import "@/styles/forest-theme.css";
import "./frog-games.css";

export interface GameMeta {
  /** Display name, e.g. "Pepudo". */
  name: string;
  /** Route without the hash, e.g. "/pepudo". */
  path: string;
  tagline: string;
  /** CSS background for the page. */
  background: string;
  rules: ReactNode;
  /** Use the gligor.xyz forest look: night forest behind, fireflies, gold type. */
  forest?: boolean;
  /** Let the table (not the home screen or lobby) use the full page width. */
  wide?: boolean;
  /** Replaces the frog head next to the title. */
  logo?: ReactNode;
  /** Extra buttons for the top bar, e.g. sound settings. */
  toolbar?: ReactNode;
}

/** `party`: the room was started from the shared lobby, which uses the same code for every game. */
type Mode =
  | { kind: "home" }
  | { kind: "host"; online: boolean; code?: string; party?: boolean }
  | { kind: "guest"; code: string; party?: boolean };
type AnyAction = { type: string };

export const loadName = () => {
  try {
    return localStorage.getItem("pepudo-name") ?? "";
  } catch {
    return "";
  }
};
export const saveName = (n: string) => {
  try {
    localStorage.setItem("pepudo-name", n);
  } catch {
    /* ignore */
  }
};

export const btn =
  "rounded-xl px-4 py-3 font-bold tracking-wide transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100";

const ForestLayer = () => {
  const still = useReducedMotion();
  return (
    <>
      <ForestBackdrop variant="calm" />
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
        <Fireflies getCamera={() => 0} depth={0} still={still} />
      </div>
    </>
  );
};

export const Felt = ({
  children,
  background,
  forest = false,
  wide = false,
}: {
  children: ReactNode;
  background: string;
  forest?: boolean;
  wide?: boolean;
}) => (
  <div
    className={`relative min-h-screen px-3 py-4 pb-24 text-[#eef3e6] sm:px-4 sm:py-5 ${forest ? "gx frog-forest" : ""}`}
    style={{ background, fontFamily: forest ? undefined : "'Exo 2', sans-serif" }}
  >
    {forest && <ForestLayer />}
    <div className={`relative z-10 mx-auto w-full ${wide ? "max-w-6xl" : "max-w-md"}`}>{children}</div>
  </div>
);

export const Title = ({
  name,
  small = false,
  logo,
  forest = false,
}: {
  name: string;
  small?: boolean;
  logo?: ReactNode;
  forest?: boolean;
}) => (
  <div className={`flex items-center justify-center gap-2 ${small ? "" : "mt-6 mb-2"}`}>
    {logo ?? <FrogHead size={small ? 30 : 56} />}
    <h1
      className={`${small ? "text-xl" : "text-4xl"} font-black uppercase tracking-widest ${forest ? "text-[#f5d37a]" : "text-[#b7f27a]"}`}
      style={
        forest
          ? { fontFamily: "var(--gx-font-display)", textShadow: "0 0 24px rgba(245,211,122,0.35)", letterSpacing: "0.12em" }
          : { fontFamily: "'Orbitron', sans-serif", textShadow: "0 2px 0 #0a2117" }
      }
    >
      {name}
    </h1>
  </div>
);

export const Rules = ({ children }: { children: ReactNode }) => (
  <details className="mt-6 rounded-xl bg-black/20 px-4 py-3 text-sm text-[#cfe0c4]">
    <summary className="cursor-pointer font-semibold text-[#eef3e6]">How to play</summary>
    <ul className="mt-2 list-disc space-y-1.5 pl-5">{children}</ul>
  </details>
);

// ---------------------------------------------------------------- lobby

export function RoomClosed({ reason, onBack }: { reason: string; onBack: () => void }) {
  return (
    <div className="mt-6 space-y-4 rounded-2xl border border-[#f5d37a]/40 bg-black/25 p-4 text-center">
      <p role="alert" className="text-base font-semibold text-[#fff1c4]">{reason}</p>
      <button type="button" className={`${btn} w-full bg-[#f5d37a] text-[#1b1604]`} onClick={onBack}>
        <ArrowLeft size={16} className="mr-1 inline" /> Back to the lobby
      </button>
    </div>
  );
}

function Lobby<S extends BaseState, A extends AnyAction>({
  c,
  v,
  meta,
  maxPlayers,
  extra,
  onLeave,
  party,
}: {
  c: Controller<S, A>;
  v: S;
  meta: GameMeta;
  maxPlayers: number;
  extra?: ReactNode;
  onLeave: () => void;
  party?: boolean;
}) {
  // Everyone comes in through the shared lobby, which uses the same code.
  const link = c.code ? `${window.location.origin}${window.location.pathname}#/play?room=${c.code}` : "";
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: meta.name, text: `Come play ${meta.name} 🐸`, url: link });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast(link);
    }
  };
  const online = c.status !== "offline";

  return (
    <div className="space-y-4">
      {online && (
        <div className="rounded-2xl border border-[#b7f27a]/40 bg-black/25 p-4 text-center">
          <p className="text-xs uppercase tracking-widest text-[#9fc79a]">Room code</p>
          <p className="my-1 text-5xl font-black tracking-[0.3em] text-[#b7f27a]">{c.code ?? "····"}</p>
          {c.isHost && (
            <>
              <p className="text-xs text-[#a9c7a0]">
                {c.code
                  ? "Someone missing? Send them the link (or the code). It opens the lobby, and from there they can join this game."
                  : "Opening room…"}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className={`${btn} bg-[#b7f27a] py-2 text-[#0d2b1b]`} disabled={!c.code} onClick={share}>
                  <Share2 size={16} className="mr-1 inline" /> Share link
                </button>
                <button
                  className={`${btn} border border-white/20 py-2`}
                  disabled={!c.code}
                  onClick={() => navigator.clipboard?.writeText(c.code!).then(() => toast.success("Code copied"))}
                >
                  <Copy size={16} className="mr-1 inline" /> Copy code
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div>
        <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">
          Players ({v.players.length}/{maxPlayers})
        </p>
        <div className="space-y-2">
          {v.players.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                <span className="truncate font-semibold">
                  {p.name}
                  {p.id === c.me && <span className="text-[#9fc79a]"> (you)</span>}
                </span>
              </div>
              {c.isHost && p.id !== c.me && c.kick && (
                <button onClick={() => c.kick!(p.id)} className="rounded-md p-1 hover:bg-white/10" aria-label="Remove">
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {extra}

      {c.isHost ? (
        <div className="grid gap-2">
          <button
            className={`${btn} border border-white/20 bg-black/20`}
            disabled={v.players.length >= maxPlayers}
            onClick={c.addBot}
          >
            <Bot size={18} className="mr-1 inline" /> Add a bot
          </button>
          <button
            className={`${btn} bg-[#b7f27a] text-lg text-[#0d2b1b]`}
            disabled={v.players.length < 2}
            onClick={() => c.act({ type: "start" } as A)}
          >
            {v.players.length < 2 ? "Waiting for players…" : "Start game"}
          </button>
        </div>
      ) : (
        <p className="animate-pulse text-center text-[#a9c7a0]">Waiting for the host to start…</p>
      )}
      {party ? (
        <Link to="/play" className="block w-full text-center text-sm text-[#9fc79a] underline">
          Back to the lobby
        </Link>
      ) : (
        <button className="w-full text-center text-sm text-[#9fc79a] underline" onClick={onLeave}>
          Leave
        </button>
      )}
      {meta.rules}
    </div>
  );
}

// ---------------------------------------------------------------- table frame

interface TableProps<S extends BaseState, A extends AnyAction> {
  def: GameDef<S, A>;
  meta: GameMeta;
  /** Extra lobby controls (e.g. game length). */
  lobbyExtra?: (c: Controller<S, A>, v: S) => ReactNode;
  /** Optional game-specific setup when playing against bots. */
  soloLobby?: (c: Controller<S, A>, v: S) => ReactNode;
  /** The game itself, once started. */
  children: (c: Controller<S, A>, v: S) => ReactNode;
}

function Table<S extends BaseState, A extends AnyAction>({
  c,
  def,
  meta,
  lobbyExtra,
  soloLobby,
  children,
  onLeave,
  party,
}: TableProps<S, A> & { c: Controller<S, A>; onLeave: () => void; party?: boolean }) {
  const v = c.view;
  const myTurn = !!v && v.phase !== "lobby" && def.toMove(v) === c.me;

  useEffect(() => {
    if (!myTurn) return;
    const prev = document.title;
    document.title = `🐸 Your turn! — ${meta.name}`;
    try {
      navigator.vibrate?.(120);
    } catch {
      /* ignore */
    }
    return () => {
      document.title = prev;
    };
  }, [myTurn, meta.name]);

  const statusBar =
    c.status === "connecting" ? (
      <p className="animate-pulse rounded-xl bg-black/30 p-3 text-center text-sm">
        {c.isHost ? (v && c.code ? "Reconnecting…" : "Opening room…") : v ? "Reconnecting…" : "Connecting…"}
      </p>
    ) : c.status === "no-host" ? (
      <p className="rounded-xl border border-[#e6a23c]/50 bg-[#e6a23c]/10 p-3 text-center text-sm">
        {v ? "Waiting for the host to come back…" : `Looking for room ${c.code}…`}
        <span className="mt-1 block text-xs text-[#cfe0c4]">
          The host needs to have the {meta.name} page open on their screen. Still trying.
        </span>
      </p>
    ) : c.status === "error" ? (
      <div className="rounded-xl border border-red-400/40 bg-red-900/30 p-3 text-center text-sm">
        {c.isHost ? "Couldn't open a room. Check your internet connection." : "Couldn't join this room."}{" "}
        <button className="font-bold underline" onClick={c.retry}>
          Try again
        </button>
      </div>
    ) : null;

  if (!v) {
    return (
      <Felt background={meta.background} forest={meta.forest}>
        <Title name={meta.name} small logo={meta.logo} forest={meta.forest} />
        <div className="mt-8 space-y-3">
          {statusBar ?? <p className="animate-pulse text-center">Joining room {c.code}…</p>}
          <button className="w-full text-center text-sm text-[#9fc79a] underline" onClick={onLeave}>
            Back
          </button>
        </div>
      </Felt>
    );
  }

  return (
    <Felt background={meta.background} forest={meta.forest} wide={meta.wide && v.phase !== "lobby"}>
      <div className={`mb-4 flex items-center justify-between ${meta.wide && v.phase !== "lobby" ? "" : ""}`}>
        {party ? (
          <Link to="/play" className="w-20 rounded-lg p-1 text-left text-xs font-bold text-[#9fc79a] hover:text-white">
            <ArrowLeft size={16} className="mr-0.5 inline" />
            Lobby
          </Link>
        ) : (
          <button onClick={onLeave} className="w-20 rounded-lg p-1 text-left text-[#9fc79a] hover:text-white" aria-label="Leave">
            <ArrowLeft size={20} />
          </button>
        )}
        <Title name={meta.name} small logo={meta.logo} forest={meta.forest} />
        <span className="flex w-20 items-center justify-end gap-2 text-xs font-bold tracking-wider text-[#9fc79a]">
          {c.code ?? ""}
          {meta.toolbar}
        </span>
      </div>
      {statusBar && <div className="mb-3">{statusBar}</div>}

      {v.phase !== "lobby" ? (
        children(c, v)
      ) : !party && c.isHost && soloLobby ? (
        soloLobby(c, v)
      ) : (
        <Lobby c={c} v={v} meta={meta} maxPlayers={def.maxPlayers} extra={lobbyExtra?.(c, v)} onLeave={onLeave} party={party} />
      )}
    </Felt>
  );
}

function HostTable<S extends BaseState, A extends AnyAction>(
  props: TableProps<S, A> & { name: string; online: boolean; code?: string; party?: boolean; onLeave: () => void },
) {
  const c = useHostGame(props.def, props.name, props.online, props.code);
  return <Table {...props} c={c} />;
}

function GuestTable<S extends BaseState, A extends AnyAction>(
  props: TableProps<S, A> & { name: string; code: string; party?: boolean; onLeave: () => void; onDismiss: () => void },
) {
  const c = useGuestGame(props.def, props.name, props.code);
  if (c.rejection) {
    const { meta } = props;
    return (
      <Felt background={meta.background} forest={meta.forest}>
        <Title name={meta.name} small logo={meta.logo} forest={meta.forest} />
        <RoomClosed reason={c.rejection} onBack={props.onDismiss} />
      </Felt>
    );
  }
  return <Table {...props} c={c} />;
}

/**
 * A whole game page: the room's waiting room, then the game's own table.
 * Games are only started from the shared lobby: `?party=CODE&role=host|guest`
 * joins the lobby's room, `?solo=1` plays against bots, and anything else goes
 * back to the lobby (an old `?room=` link included).
 */
export function GamePage<S extends BaseState, A extends AnyAction>(props: TableProps<S, A>) {
  const { meta } = props;
  const visible = useStageVisible();
  const [params, setParams] = useSearchParams();
  const clean = (v: string | null) => (v ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const room = visible ? clean(params.get("room")) : "";
  const [mode, setMode] = useState<Mode>({ kind: "home" });
  const [name, setName] = useState("");

  useEffect(() => {
    if (!visible) return;
    const prev = document.title;
    document.title = `${meta.name} 🐸`;
    return () => {
      document.title = prev;
    };
  }, [meta.name, visible]);

  // While a room is open or a game is going, the page stays alive after you leave it.
  useEffect(() => {
    markLive(meta.path, mode.kind === "home" ? null : { path: meta.path, name: meta.name });
    return () => markLive(meta.path, null);
  }, [mode.kind, meta.path, meta.name]);

  // The lobby can send the same link again after a guest backs out while connecting.
  // Consume the URL each time, keeping the table only for the same room and role.
  const party = visible ? clean(params.get("party")) : "";
  const role = params.get("role") === "host" ? "host" : "guest";
  useEffect(() => {
    if (party.length !== 4) return;
    if (mode.kind !== role || mode.code !== party) {
      setName(loadName() || "Frog");
      setMode(role === "host" ? { kind: "host", online: true, code: party, party: true } : { kind: "guest", code: party, party: true });
    }
    setParams({}, { replace: true });
  }, [party, role, mode, setParams]);

  // Sent here by the lobby to play against bots.
  const solo = visible && params.get("solo") === "1";
  useEffect(() => {
    if (!solo) return;
    setName(loadName() || "Frog");
    setMode({ kind: "host", online: false });
    setParams({}, { replace: true });
  }, [solo, setParams]);

  const leave = () => {
    if (mode.kind !== "home" && !window.confirm("Leave this game?")) return;
    setMode({ kind: "home" });
  };

  // GameStage keeps pages mounted. A different room needs a fresh controller.
  if (mode.kind === "host")
    return <HostTable key={mode.code ?? "solo"} {...props} name={name} online={mode.online} code={mode.code} party={mode.party} onLeave={leave} />;
  if (mode.kind === "guest")
    return (
      <GuestTable key={mode.code} {...props} name={name} code={mode.code} party={mode.party}
        onLeave={leave} onDismiss={() => setMode({ kind: "home" })} />
    );
  // Nothing to play here yet: games start from the lobby.
  if (!visible || party.length === 4 || solo) return null;
  return <Navigate replace to={room ? `/play?room=${room}` : "/play"} />;
}
