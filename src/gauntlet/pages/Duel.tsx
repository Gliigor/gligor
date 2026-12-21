import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Copy, Swords } from "lucide-react";
import { toast } from "sonner";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { BASE_PATH } from "../brand";
import { adjustOf, type GameModule } from "../contract";
import { adjusted, duelPlan, duelScore, loadDuel, newDuelId, publicPick, saveDuel, validDuelId, validScores, type Duel } from "../duel";
import { useRoundFinish } from "../kit";
import { useLiveRace } from "../live";
import { roundSeed } from "../plan";
import { storage, type Split } from "../race";
import { Clock } from "../ui/Clock";
import { Frame, Spinner } from "../ui/Frame";
import { GameErrorBoundary } from "../ui/GameErrorBoundary";
import { useGames } from "../useGames";
import { Countdown } from "./Run";

type Games = Record<string, GameModule>;
const title = "Best of three";

export default function DuelPage() {
  const { id } = useParams();
  const { modules, error } = useGames();
  const navigate = useNavigate();
  if (id && !validDuelId(id)) return <Navigate to={BASE_PATH} replace />;
  if (error) return <Frame><p className="py-10 text-center">Couldn’t load the puzzles. Please reload.</p></Frame>;
  if (!modules) return <Frame><Spinner /></Frame>;
  if (id) return <Room key={id} id={id} games={modules} />;
  return (
    <Frame title={title}>
      <Picker games={modules} onLock={(name, pick) => {
        const code = newDuelId();
        const host: Duel = { host: true, name, pick, splits: [], rival: [] };
        saveDuel(code, host);
        navigate(`${BASE_PATH}/duel/${code}`, { state: { host } });
      }} />
    </Frame>
  );
}

function Picker({ games, first, onLock }: {
  games: Games;
  first?: string;
  onLock: (name: string, pick: string) => void;
}) {
  const [name, setName] = useState(storage.name);
  const [pick, setPick] = useState("");
  return (
    <section className="gx-card mt-3 p-4">
      <p className="gx-eyebrow">Two players · fresh puzzles</p>
      <h1 className="my-2 text-3xl">{title}</h1>
      <p className="text-sm text-gx-muted">Choose one puzzle each. Faster adjusted solves win. Two misses draw. If you’re tied after two, a mystery puzzle decides it. Your daily time stays separate.</p>
      <label className="mt-4 block text-sm">Your name
        <input className="gx-input mt-1" placeholder="Player" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {first && <p className="mt-3 text-sm text-gx-water">Their pick · {games[first].meta.title}</p>}
      <fieldset className="mt-4">
        <legend className="gx-eyebrow">Your pick</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {Object.values(games).filter((g) => g.meta.id !== first).map(({ meta }) => (
            <button key={meta.id} type="button" aria-pressed={pick === meta.id} onClick={() => setPick(meta.id)}
              className={`flex min-h-12 items-center gap-2 rounded-xl border px-2 py-2 text-left text-sm font-semibold ${pick === meta.id ? "border-gx-accent bg-gx-accent text-gx-bg" : "border-gx-line bg-gx-bg/40 hover:border-gx-water"}`}>
              <span aria-hidden>{meta.icon}</span>{meta.title}
            </button>
          ))}
        </div>
      </fieldset>
      <button className="gx-btn gx-btn-primary mt-4 w-full" disabled={!pick} onClick={() => onLock(name.trim() || "Player", pick)}>
        <Swords size={18} aria-hidden /> {first ? "Lock my pick" : "Create invitation"}
      </button>
    </section>
  );
}

function Room({ id, games }: { id: string; games: Games }) {
  const { state } = useLocation();
  const [pid] = useState(storage.pid);
  const [duel, setDuel] = useState<Duel | null>(() => loadDuel(id) ?? state?.host ?? null);
  const [counting, setCounting] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const snapshot = duel ? publicPick(duel) : undefined;
  const live = useLiveRace(id.slice(0, 4), () => ({
    pid, name: duel?.name ?? "Player", plan: id, round: duel?.splits.length ?? 0, total: 3,
    clockMs: 0, penaltyMs: 0, phase: duel?.startedAt ? "running" : "lobby", duel: snapshot,
  }), JSON.stringify(snapshot) ?? "", () => {}, id);
  const peers = live.peers.filter((p) => p.plan === id && p.duel && Object.prototype.hasOwnProperty.call(games, p.duel.pick));
  const host = peers.find((p) => p.duel?.host);
  const opponent = peers.find((p) => p.pid === duel?.opponent);

  useEffect(() => {
    if (duel) saveDuel(id, duel);
  }, [duel, id]);

  // The host chooses one guest. Only accept that pair's completed rounds.
  // Heartbeats can repeat or arrive out of order across the backup relays.
  useEffect(() => {
    const remote = opponent?.duel;
    if (!duel || !remote || remote.opponent !== pid || remote.host === duel.host || remote.pick === duel.pick) return;
    if (duel.opponentPick && remote.pick !== duel.opponentPick) return;
    if (duel.opponentPick && remote.splits?.length <= duel.rival.length) return;
    const plan = duelPlan(id, duel.host ? duel.pick : remote.pick, duel.host ? remote.pick : duel.pick, Object.keys(games));
    if (!validScores(remote.splits, plan)) return;
    setDuel((d) => d && ({ ...d, opponentPick: remote.pick, opponentName: opponent.name, rival: remote.splits }));
  }, [opponent, pid, id, games, duel]);

  const status = live.status === "on" ? "Live" : live.status === "off" ? "Reconnecting…" : "Connecting…";
  const frame = (children: React.ReactNode) => (
    <Frame title={title} right={<span className="text-xs text-gx-muted">{status}</span>}>{children}</Frame>
  );
  const message = (text: string) => frame(
    <section className="gx-card mt-4 p-6 text-center">
      <p role="status">{text}</p>
      <Link className="gx-btn gx-btn-ghost mt-4" to={BASE_PATH}>Back to Pepetle</Link>
    </section>,
  );
  if (host?.duel?.opponent && host.duel.opponent !== pid && !duel?.host) return message("This match already has two players.");
  if (!duel) {
    if (!host?.duel) return message("Waiting for the host. Keep this invitation open on both devices.");
    return frame(<Picker games={games} first={host.duel.pick} onLock={(name, pick) =>
      setDuel({ host: false, name, pick, splits: [], rival: [], opponent: host.pid })} />);
  }
  if (!duel.opponentPick) {
    if (!duel.host) return message(`You chose ${games[duel.pick].meta.title}. Waiting for the host to confirm.`);
    const guests = peers.filter((p) => !p.duel?.host && p.duel?.opponent === pid && p.duel.pick !== duel.pick);
    return frame(
      <section className="gx-card mt-4 p-5 text-center">
        <p className="gx-eyebrow">{title}</p>
        <h1 className="my-3 text-2xl">{games[duel.pick].meta.icon} {games[duel.pick].meta.title}</h1>
        <p className="text-sm text-gx-muted">Send your link to a friend. Keep this page open while they pick a puzzle.</p>
        <button className="gx-btn gx-btn-ghost mt-4" onClick={async () => {
          try { await navigator.clipboard.writeText(window.location.href); toast.success("Invitation copied"); }
          catch { setShowLink(true); }
        }}><Copy size={16} aria-hidden /> Copy invitation</button>
        {showLink && <input className="gx-input mt-2" readOnly aria-label="Invitation link" value={window.location.href} onFocus={(e) => e.target.select()} />}
        <div className="mt-4 border-t border-gx-line pt-4" aria-live="polite">
          {!guests.length && <p className="text-gx-muted">Waiting for their pick…</p>}
          {guests.map((guest) => (
            <button key={guest.pid} className="gx-btn gx-btn-primary mt-2 w-full" onClick={() =>
              setDuel({ ...duel, opponent: guest.pid, opponentPick: guest.duel!.pick, opponentName: guest.name })}>
              Play {guest.name} · {games[guest.duel!.pick].meta.title}
            </button>
          ))}
        </div>
      </section>,
    );
  }

  const plan = duelPlan(id, duel.host ? duel.pick : duel.opponentPick, duel.host ? duel.opponentPick : duel.pick, Object.keys(games));
  const score = duelScore(duel.splits, duel.rival);
  const index = duel.splits.length;
  const other = duel.opponentName ?? "Friend";
  if (duel.startedAt != null) return frame(
    <Round game={games[plan[index]]} seed={roundSeed(id, index, plan[index])} startedAt={duel.startedAt} index={index}
      onEnd={(split) => {
        setDuel((d) => d && ({ ...d, startedAt: undefined, splits: [...d.splits, split] }));
        window.scrollTo(0, 0);
      }} />,
  );
  if (counting) return frame(<Countdown label={games[plan[index]].meta.title} onDone={() => {
    setDuel((d) => d && ({ ...d, startedAt: Date.now() }));
    setCounting(false);
  }} />);
  const waiting = index > score.rounds.length;
  const verdict = score.you === score.friend ? "Match drawn" : score.you > score.friend ? "You win!" : `${other} wins`;
  const detail = (s: Split) => s.outcome === "solved" ? `${adjusted(s) / 1000}s` : "Miss";
  return frame(
    <section className="gx-card mt-4 p-4 text-center">
      <p className="gx-eyebrow">{title}</p>
      <h1 className="my-3 text-2xl" aria-live="polite">{score.over ? verdict : `You vs ${other}`}</h1>
      <p className="font-gx-mono text-4xl font-bold text-gx-accent">{score.you} – {score.friend}</p>
      <ol className="my-4 grid gap-2 text-left">
        {plan.map((p, i) => {
          const hidden = i === 2 && score.rounds.length < 3 && (score.rounds.length < 2 || score.over);
          const outcome = score.rounds[i];
          return (
            <li key={p} className="rounded-xl bg-gx-bg/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <b>{hidden ? "✨ Mystery puzzle" : `${games[p].meta.icon} ${games[p].meta.title}`}</b>
                <span className="text-xs text-gx-muted">{i === 2 ? "Tie-breaker" : (i === 0) === duel.host ? "Your pick" : "Their pick"}</span>
              </div>
              {outcome != null && (
                <p className="mt-1 text-sm text-gx-muted">
                  You {detail(duel.splits[i])} · {other} {detail(duel.rival[i])} ·{" "}
                  <b className={outcome === 1 ? "text-gx-good" : outcome === -1 ? "text-gx-bad" : "text-gx-water"}>
                    {outcome === 1 ? "Won" : outcome === -1 ? "Lost" : "Draw"}
                  </b>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {score.over ? (
        <Link className="gx-btn gx-btn-primary" to={`${BASE_PATH}/duel`}>New match</Link>
      ) : waiting || !opponent ? (
        <p role="status" className="text-sm text-gx-water">Waiting for {other}{!opponent ? " to reconnect" : " to finish"}…</p>
      ) : (
        <button className="gx-btn gx-btn-primary w-full" onClick={() => setCounting(true)}>
          {index === 2 ? "Play tie-breaker" : `Play round ${index + 1}`}
        </button>
      )}
      <p className="mt-3 text-xs text-gx-muted">Times include bonuses and penalties. Only solved puzzles can win a round.</p>
      <Link className="mt-4 inline-block text-sm text-gx-muted underline" to={BASE_PATH}>Back to Pepetle</Link>
    </section>,
  );
}

function Round({ game, seed, startedAt, index, onEnd }: {
  game: GameModule; seed: string; startedAt: number; index: number; onEnd: (s: Split) => void;
}) {
  const reducedMotion = useReducedMotion();
  const [confirm, setConfirm] = useState(false);
  const { complete, finishedAt } = useRoundFinish(seed, (r, at) =>
    onEnd({ id: game.meta.id, outcome: r.success ? "solved" : "failed", ms: Math.max(0, at - startedAt), adj: adjustOf(r) }));
  const concede = () => onEnd({ id: game.meta.id, outcome: "skipped", ms: Math.max(0, Date.now() - startedAt), adj: 0 });
  return (
    <section className="gx-card mt-2 p-3 text-center">
      <div className="flex justify-between text-gx-accent">
        <span>Round {index + 1}</span>
        <Clock startedAt={startedAt} stoppedAt={finishedAt} penaltyMs={0} />
      </div>
      <h2 className="text-xl">{game.meta.icon} {game.meta.title}</h2>
      <p className="mb-3 text-sm text-gx-muted">{game.meta.howTo}</p>
      <GameErrorBoundary onCrash={concede}>
        <game.Component seed={seed} onComplete={complete} reducedMotion={reducedMotion} />
      </GameErrorBoundary>
      {finishedAt === null && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {confirm && <button className="gx-btn gx-btn-ghost" onClick={concede}>Confirm miss</button>}
          <button className="gx-btn gx-btn-ghost" onClick={() => setConfirm(!confirm)}>{confirm ? "Keep playing" : "Give up round"}</button>
        </div>
      )}
    </section>
  );
}
