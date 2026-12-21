// The shared lobby for all the frog games (/#/play), and the only way into them.
// Make one room, everybody joins it once, and the host picks the game: every
// screen moves to that game with the same room code. Back here, the host picks
// the next one. Playing alone against bots also starts here.
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Bot, Copy, Share2, Users } from "lucide-react";
import { Controller, useGuestGame, useHostGame } from "@/games/net";
import { isRoomCode, roomInput } from "@/games/roomCode";
import { Felt, RoomClosed, Title, btn, loadName, saveName } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { ChatPanel, SoundControl } from "@/games/TableTalk";
import { markLive, useStageVisible } from "@/games/stageContext";
import { PARTY_GAMES, PartyAction, PartyState, party } from "@/party/def";
import { GameVote } from "@/party/GameVote";
import pepeboLogo from "@/pepebo/faces/logo.webp";

type View = WithSocial<PartyState>;
type Ctl = Controller<View, PartyAction | SocialAction>;
type Mode = { kind: "home" } | { kind: "host" } | { kind: "guest"; code: string };

const BG = "#061210";
const logo = <img src={pepeboLogo} alt="" aria-hidden width={36} height={36} className="h-9 w-9 object-contain" />;

const GameTiles = ({
  pick,
  current,
  players,
  solo,
}: {
  pick?: (id: string) => void;
  current?: string | null;
  players?: number;
  /** Called before going to a game against bots. */
  solo?: () => void;
}) => (
  <div className="grid gap-2 sm:grid-cols-2">
    {PARTY_GAMES.map((g) => {
      const tooMany = players !== undefined && players > g.max;
      const body = (
        <>
          <span className="flex items-center justify-between gap-2">
            <b className="text-base text-[#fff1c4]">{g.name}</b>
            <span className="text-[11px] text-[#a9c7a0]">{g.min === g.max ? `${g.max} players` : `${g.min}–${g.max} players`}</span>
          </span>
          <span className="mt-0.5 block text-xs text-[#cfe0c4]">{g.blurb}</span>
          {tooMany && <span className="mt-1 block text-[11px] text-[#e6a23c]">Too many players for this one</span>}
        </>
      );
      const cls = `block rounded-2xl border px-3 py-2.5 text-left transition ${
        current === g.id ? "border-[#f5d37a] bg-[#f5d37a]/15" : "border-white/15 bg-black/25"
      } ${tooMany ? "opacity-60" : pick || solo ? "hover:border-[#f5d37a]/60" : ""}`;
      return pick ? (
        <button key={g.id} type="button" className={cls} onClick={() => pick(g.id)} disabled={tooMany}>
          {body}
        </button>
      ) : solo ? (
        <Link key={g.id} to={`${g.path}?solo=1`} className={cls} onClick={solo}>
          {body}
        </Link>
      ) : (
        <div key={g.id} className={cls}>
          {body}
        </div>
      );
    })}
  </div>
);

const Room = ({ c, onLeave }: { c: Ctl; onLeave: () => void }) => {
  const v = c.view;
  const navigate = useNavigate();
  const seen = useRef<number | null>(null);

  // When the host sends everyone to a game, go there (only for picks made while we're here).
  useEffect(() => {
    if (!v || !c.code) return;
    if (seen.current === null) {
      seen.current = v.go;
      if (!c.isHost) return;
    }
    if (v.go === seen.current || !v.game) return;
    seen.current = v.go;
    const g = PARTY_GAMES.find((x) => x.id === v.game);
    if (g) navigate(`${g.path}?party=${c.code}&role=${c.isHost ? "host" : "guest"}&go=${v.go}`);
  }, [v, c.code, c.isHost, navigate]);

  const link = c.code ? `${window.location.origin}${window.location.pathname}#/play?room=${c.code}` : "";
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Frog games", text: "Come play frog games 🐸", url: link });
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

  const current = v ? PARTY_GAMES.find((g) => g.id === v.game) : undefined;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#f5d37a]/40 bg-black/25 p-4 text-center">
        <p className="text-xs uppercase tracking-widest text-[#9fc79a]">Lobby code</p>
        <p className="my-1 text-5xl font-black tracking-[0.3em] text-[#f5d37a]">{c.code ?? "····"}</p>
        {c.status === "connecting" && <p className="animate-pulse text-xs text-[#a9c7a0]">Connecting…</p>}
        {c.status === "no-host" && <p className="text-xs text-[#e6a23c]">Looking for the host…</p>}
        {c.status === "error" && (
          <p className="text-xs text-red-300">
            Couldn't connect.{" "}
            <button className="font-bold underline" onClick={c.retry}>
              Try again
            </button>
          </p>
        )}
        {c.isHost && c.code && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className={`${btn} bg-[#f5d37a] py-2 text-[#1b1604]`} onClick={share}>
              <Share2 size={16} className="mr-1 inline" /> Share link
            </button>
            <button
              className={`${btn} border border-white/20 py-2`}
              onClick={() => navigator.clipboard?.writeText(c.code!).then(() => toast.success("Code copied"))}
            >
              <Copy size={16} className="mr-1 inline" /> Copy code
            </button>
          </div>
        )}
      </div>

      {v && (
        <>
          <div>
            <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">In the lobby ({v.players.length})</p>
            <div className="flex flex-wrap gap-2">
              {v.players.map((p) => (
                <span key={p.id} className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 py-1 text-sm">
                  <span className={`h-2 w-2 rounded-full ${p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                  {p.name}
                  {p.id === c.me && <span className="text-[#9fc79a]">(you)</span>}
                </span>
              ))}
            </div>
          </div>

          {current && v.poll?.phase !== "open" && (
            <Link
              to={`${current.path}?party=${c.code}&role=${c.isHost ? "host" : "guest"}&go=${v.go}`}
              className={`${btn} block bg-[#f5d37a] text-center text-[#1b1604]`}
            >
              Go to {current.name}
            </Link>
          )}

          <GameVote room={v} me={c.me} isHost={c.isHost} act={c.act} />
          {v.poll?.phase !== "open" && (
            <div>
              <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">
                {c.isHost ? "Pick a game — everyone goes there" : "The host picks the game"}
              </p>
              <GameTiles current={v.game} players={v.players.length} pick={c.isHost ? (id) => c.act({ type: "pick", game: id }) : undefined} />
              {!c.isHost && <p className="mt-2 text-center text-xs text-[#a9c7a0]">You'll be taken there automatically.</p>}
            </div>
          )}
          <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
        </>
      )}

      <button className="w-full text-center text-sm text-[#9fc79a] underline" onClick={onLeave}>
        Leave the lobby
      </button>
    </div>
  );
};

const HostRoom = ({ name, onLeave }: { name: string; onLeave: () => void }) => <Room c={useHostGame(party, name, true)} onLeave={onLeave} />;
const GuestRoom = ({ name, code, onLeave, onDismiss }: {
  name: string;
  code: string;
  onLeave: () => void;
  onDismiss: () => void;
}) => {
  const c = useGuestGame(party, name, code);
  return c.rejection ? <RoomClosed reason={c.rejection} onBack={onDismiss} /> : <Room c={c} onLeave={onLeave} />;
};

const Play = () => {
  const visible = useStageVisible();
  const [params, setParams] = useSearchParams();
  const invite = visible ? roomInput(params.get("room") ?? "") : "";
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState(invite);
  const validCode = isRoomCode(code);
  const [mode, setMode] = useState<Mode>({ kind: "home" });
  const cleanName = name.trim().slice(0, 16);

  useEffect(() => {
    if (invite) setCode(invite);
  }, [invite]);
  useEffect(() => {
    markLive("/play", mode.kind === "home" ? null : { path: "/play", name: "the lobby" });
    return () => markLive("/play", null);
  }, [mode.kind]);
  useEffect(() => {
    if (!visible) return;
    const prev = document.title;
    document.title = "Frog games 🐸";
    return () => {
      document.title = prev;
    };
  }, [visible]);

  const start = (m: Mode) => {
    if (!cleanName) return toast.error("Pick a name first");
    saveName(cleanName);
    setMode(m);
    if (invite) setParams({}, { replace: true });
  };
  const leave = () => {
    if (!window.confirm("Leave the lobby?")) return;
    setMode({ kind: "home" });
  };

  return (
    <Felt background={BG} forest>
      <div className="flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-[#9fc79a] hover:text-white">
          <ArrowLeft size={16} /> gligor.xyz
        </Link>
        <SoundControl />
      </div>
      <Title name="Frog games" logo={logo} forest />
      <p className="mb-6 text-center text-sm text-[#a9c7a0]">One lobby for every game. Pick, play, come back, pick again.</p>

      {mode.kind === "host" ? (
        <HostRoom name={cleanName} onLeave={leave} />
      ) : mode.kind === "guest" ? (
        <GuestRoom name={cleanName} code={mode.code} onLeave={leave} onDismiss={() => setMode({ kind: "home" })} />
      ) : (
        <div className="space-y-6">
          <div>
            <label htmlFor="player-name" className="block text-xs font-semibold uppercase tracking-widest text-[#9fc79a]">Your name</label>
            <input
              id="player-name"
              form="join-lobby"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              placeholder="e.g. Gligor"
              className="mt-1 w-full rounded-xl border border-[#3c6b4b] bg-black/30 px-4 py-3 text-lg outline-none focus:border-[#f5d37a]"
            />
          </div>
          {validCode && code === invite && (
            <div className="rounded-2xl border border-[#f5d37a]/40 bg-black/20 p-4">
              <p className="text-sm text-[#cfe0c4]">
                You've been invited to lobby <b className="tracking-widest text-[#f5d37a]">{invite}</b>
              </p>
              <button className={`${btn} mt-3 w-full bg-[#f5d37a] text-[#1b1604]`} onClick={() => start({ kind: "guest", code: invite })}>
                Join the lobby
              </button>
            </div>
          )}
          <div className="grid gap-3">
            <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => start({ kind: "host" })}>
              <Users className="mr-2 inline" size={18} />
              Create a lobby
            </button>
            <form
              id="join-lobby"
              className="grid grid-cols-[7rem_1fr] gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (validCode) start({ kind: "guest", code });
              }}
            >
              <input
                value={code}
                onChange={(e) => setCode(roomInput(e.target.value))}
                aria-label="Lobby code or invite link"
                aria-describedby="lobby-code-hint"
                aria-invalid={code.length >= 4 && !validCode}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="CODE"
                className="w-28 rounded-xl border border-[#3c6b4b] bg-black/30 px-3 py-3 text-center text-lg font-bold tracking-[0.3em] outline-none focus:border-[#f5d37a]"
              />
              <button
                type="submit"
                className={`${btn} border border-[#f5d37a]/50 bg-black/20 text-[#fff1c4]`}
                disabled={!validCode}
              >
                Join a lobby
              </button>
              <p id="lobby-code-hint" className="col-span-2 text-xs text-[#a9c7a0]" aria-live="polite">
                {code.length >= 4 && !validCode ? "Use four letters, excluding I, L and O." : "Enter four letters or paste an invite link."}
              </p>
            </form>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">
              <Bot size={14} className="mr-1 inline" />
              Or play on your own against bots
            </p>
            <GameTiles solo={() => cleanName && saveName(cleanName)} />
          </div>
        </div>
      )}
    </Felt>
  );
};

export default Play;
