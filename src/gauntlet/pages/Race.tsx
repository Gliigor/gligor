import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Copy, Flag, Share2, Users, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { SKIP_AFTER_MS, SKIP_PENALTY_MS, adjustOf } from "../contract";
import { useRoundFinish } from "../kit";
import { buildPlan } from "../plan";
import { registeredIds } from "../registry";
import { useGames } from "../useGames";
import { Presence, useLiveRace } from "../live";
import {
  ActiveRun,
  Outcome,
  RunResult,
  Rival,
  cleanCode,
  clockOf,
  dayLabel,
  decodeResult,
  isPlayableDay,
  encodeResult,
  formatTime,
  parsePlan,
  penaltyOf,
  indexOf,
  raceLink,
  runNumber,
  dailyCode,
  storage,
  totalOf,
} from "../race";
import { Frame, Spinner } from "../ui/Frame";
import { BASE_PATH, GAME_NAME } from "../brand";
import { Countdown, RunView } from "./Run";
import { Results } from "./Results";

type Phase = "lobby" | "countdown" | "running" | "done";

export default function RacePage() {
  const { code: rawCode = "" } = useParams();
  const code = cleanCode(rawCode);
  // Only today's puzzle and earlier days can be played: no peeking ahead.
  if (code.length !== 4 || code !== rawCode || !isPlayableDay(code)) return <Navigate to={BASE_PATH} replace />;
  return <Race key={code} code={code} />;
}

function Race({ code }: { code: string }) {
  const [params, setParams] = useSearchParams();
  const linkPlan = useMemo(() => parsePlan(params.get("g")), [params]);
  const all = useGames(linkPlan ? [...new Set([...registeredIds(), ...linkPlan])] : null);
  const plan = useMemo(() => {
    if (linkPlan) return linkPlan;
    if (!all.modules) return null;
    return buildPlan(code, Object.values(all.modules).map((m) => m.meta));
  }, [linkPlan, all.modules, code]);

  // Put the plan in the URL so whatever gets shared from here pins the exact puzzle list.
  useEffect(() => {
    if (plan && !linkPlan) {
      const next = new URLSearchParams(params);
      next.set("g", plan.join("."));
      setParams(next, { replace: true });
    }
  }, [plan, linkPlan, params, setParams]);

  if (all.error) return <Frame>{<p className="py-16 text-center text-gx-bad">Couldn't load the puzzles: {all.error}</p>}</Frame>;
  if (!plan || !all.modules) return <Frame>{<Spinner label="Gathering puzzles…" />}</Frame>;
  if (plan.length === 0) return <Frame>{<p className="py-16 text-center">No puzzles are registered yet.</p>}</Frame>;
  if (all.missing.length > 0)
    return (
      <Frame>
        <div className="gx-card mt-8 px-5 py-6 text-center">
          <h2 className="text-2xl">This race needs newer puzzles</h2>
          <p className="mt-2 text-gx-muted">
            It uses {all.missing.join(", ")}, which this version of the site doesn't have yet. Reload the page to get the latest
            version.
          </p>
          <button className="gx-btn gx-btn-primary mt-4" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </Frame>
    );
  return <RaceReady code={code} plan={plan} modules={all.modules} vsParam={params.get("vs")} />;
}

function RaceReady({
  code,
  plan,
  modules,
  vsParam,
}: {
  code: string;
  plan: string[];
  modules: NonNullable<ReturnType<typeof useGames>["modules"]>;
  vsParam: string | null;
}) {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const planStr = plan.join(".");
  const [pid] = useState(storage.pid);
  const [name, setName] = useState(storage.name);
  const [result, setResult] = useState<RunResult | null>(() => storage.result(code, plan));
  const [run, setRun] = useState<ActiveRun | null>(() => (storage.result(code, plan) ? null : storage.run(code, plan)));
  const [phase, setPhase] = useState<Phase>(() => (result ? "done" : run ? "running" : "lobby"));
  const [goFrom, setGoFrom] = useState<string | undefined>();
  const [rivals, setRivals] = useState<Rival[]>(() => storage.rivals(code, plan));
  const progress = useRef(0);

  const addRival = useCallback(
    (r: RunResult | null, participantId?: string) => {
      if (!r || r.code !== code || r.plan.join(".") !== planStr) return;
      if (r.resultId && r.resultId === storage.result(code, plan)?.resultId) return;
      storage.addRival(r, participantId);
      setRivals(storage.rivals(code, plan));
    },
    [code, plan, planStr],
  );

  useEffect(() => addRival(decodeResult(vsParam)), [vsParam, addRival]);
  const challenger = useMemo(() => {
    const r = decodeResult(vsParam);
    return r && r.code === code && r.plan.join(".") === planStr ? r : null;
  }, [vsParam, code, planStr]);

  const displayName = name.trim().slice(0, 16) || "Player";
  const { finishedAt, complete } = useRoundFinish(run?.roundStartedAt ?? 0, (r, at) =>
    onRoundEnd(r.success ? "solved" : "failed", r.detail, adjustOf(r), at),
  );

  const getPresence = useCallback(
    (): Presence => ({
      pid,
      name: displayName,
      phase,
      round: run?.splits.length ?? (result ? plan.length : 0),
      total: plan.length,
      clockMs: run ? clockOf(run, finishedAt ?? undefined) : result ? totalOf(result.splits) : 0,
      penaltyMs: run ? penaltyOf(run.splits) : 0,
      plan: planStr,
      result: result ? encodeResult(result) : undefined,
    }),
    [pid, displayName, phase, run, result, plan.length, planStr, finishedAt],
  );

  const start = useCallback(() => {
    const now = Date.now();
    const fresh: ActiveRun = { startedAt: now, roundStartedAt: now, splits: [], stage: "playing" };
    storage.setCurrentIndex(indexOf(code));
    storage.setRun(fresh, code, plan);
    setRun(fresh);
    setPhase("running");
  }, [code, plan]);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onGo = useCallback((from: string) => {
    if (phaseRef.current !== "lobby") return;
    setGoFrom(from);
    setPhase("countdown");
  }, []);

  const live = useLiveRace(code, getPresence, `${displayName}|${phase}|${run?.splits.length ?? -1}|${!!result}`, onGo);
  const samePlanPeers = live.peers.filter((p) => p.plan === planStr);

  // Friends who finish while we're connected land in the standings automatically.
  useEffect(() => {
    samePlanPeers.forEach((p) => p.result && addRival(decodeResult(p.result), p.pid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samePlanPeers.map((p) => `${p.pid}:${p.result ?? ""}`).join("|")]);

  function onRoundEnd(outcome: Outcome, detail: string | undefined, adj: number, now = Date.now()) {
    if (!run) return;
    const id = plan[run.splits.length];
    const next: ActiveRun = {
      ...run,
      roundStartedAt: now,
      stage: "break",
      splits: [...run.splits, { id, ms: now - run.roundStartedAt, outcome, adj, ...(detail ? { detail } : {}) }],
    };
    progress.current = 0;
    if (next.splits.length >= plan.length) {
      const resultId = `${now.toString(36)}-${Math.random().toString(36).slice(2)}`;
      const r: RunResult = { resultId, name: displayName, code, plan, splits: next.splits, finishedAt: now };
      storage.setResult(r);
      storage.recordBest(r);
      storage.setRun(null, code, plan);
      setResult(r);
      setRun(null);
      setPhase("done");
      window.scrollTo({ top: 0 });
    } else {
      storage.setRun(next, code, plan);
      setRun(next);
    }
  }

  const onNextRound = () => {
    if (!run) return;
    const next: ActiveRun = { ...run, stage: "playing", roundStartedAt: Date.now() };
    storage.setRun(next, code, plan);
    setRun(next);
    window.scrollTo({ top: 0 });
  };

  const link = raceLink(code, plan);
  const share = async () => {
    const text = `Race me in ${GAME_NAME} #${runNumber(code)} (${dayLabel(indexOf(code), { day: "numeric", month: "short" })}): ${plan.length} quick puzzles.`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: GAME_NAME, text, url: link });
        return;
      } catch {
        /* fall back to copying */
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Race link copied");
    } catch {
      toast(link);
    }
  };

  const liveBadge =
    live.status === "on" ? (
      <span className="inline-flex items-center gap-1 text-xs text-gx-good" title="Live: friends in this race see each other">
        <Wifi size={14} aria-hidden /> live
      </span>
    ) : live.status === "off" ? (
      <span className="inline-flex items-center gap-1 text-xs text-gx-muted" title="Offline: results still compare by link">
        <WifiOff size={14} aria-hidden /> offline
      </span>
    ) : (
      <span className="text-xs text-gx-muted">…</span>
    );

  if (phase === "done" && result)
    return (
      <Frame right={liveBadge} title={`#${runNumber(code)} results`}>
        <div className="pt-1 sm:pt-4">
          <Results
            onReplay={() => {
              storage.clearResult(code, plan);
              setResult(null);
              setGoFrom(undefined);
              setPhase("lobby");
              window.scrollTo({ top: 0 });
            }}
            me={result}
            rivals={rivals}
            modules={modules}
            waiting={samePlanPeers.filter((p) => p.phase === "running")}
          />
        </div>
      </Frame>
    );

  if (phase === "countdown")
    return (
      <Frame right={liveBadge}>
        <Countdown from={goFrom} onDone={start} />
      </Frame>
    );

  if (phase === "running" && run)
    return (
      <Frame right={liveBadge}>
        <div className="pt-1 sm:pt-4">
          <RunView
            code={code}
            plan={plan}
            modules={modules}
            run={run}
            finishedAt={finishedAt}
            onComplete={complete}
            peers={samePlanPeers}
            reducedMotion={reducedMotion}
            onRoundEnd={onRoundEnd}
            onNextRound={onNextRound}
            onProgress={(f) => (progress.current = f)}
          />
          <p className="mt-4 text-center text-xs text-gx-muted">
            The clock only runs while you play and stops between games. Clean solves take time off (green); hints, slow solves
            and misses add time (red). Skipping unlocks after {SKIP_AFTER_MS / 1000}s and adds {SKIP_PENALTY_MS / 1000}s.
          </p>
        </div>
      </Frame>
    );

  const icons = plan.map((id) => modules[id]?.meta.icon ?? "•");
  const myBest = storage.best(code);
  const estimate = plan.reduce((a, id) => a + (modules[id]?.meta.targetSeconds ?? 45), 0) * 1000;
  const others = live.peers;
  const isToday = code === dailyCode();

  return (
    <Frame right={liveBadge} title={`#${runNumber(code)}`}>
      <div className="flex flex-col gap-4 pt-4">
        {challenger && (
          <div className="gx-card border-gx-accent/50 px-5 py-4 text-center">
            <p className="font-gx-display text-xl italic text-gx-accent">
              <Flag size={18} className="mr-1 inline" aria-hidden /> {challenger.name} finished in {formatTime(totalOf(challenger.splits))}
            </p>
            <p className="mt-1 text-sm text-gx-muted">Same puzzles, same order. Can you beat it?</p>
          </div>
        )}

        <section className="gx-card px-5 py-6 text-center">
          <p className="gx-eyebrow">{isToday ? "Today's puzzles" : "From the archive"}</p>
          <p className="my-1 font-gx-display text-4xl italic text-gx-accent">
            {GAME_NAME} #{runNumber(code).toLocaleString("en")}
          </p>
          <p className="text-sm text-gx-text">{dayLabel(indexOf(code))}</p>
          {myBest && <p className="mt-1 text-sm text-gx-good">✓ Played · best {formatTime(myBest.ms)}</p>}
          <p className="mt-1 text-sm text-gx-muted">
            {plan.length} games · about {Math.round(estimate / 60000)} min of puzzling
          </p>
          <p className="mt-3 text-2xl tracking-[0.25em]" aria-label="Puzzles in this race">
            {icons.join("")}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button className="gx-btn gx-btn-ghost" onClick={share}>
              <Share2 size={16} aria-hidden /> Invite a friend
            </button>
            <button
              className="gx-btn gx-btn-ghost"
              onClick={() => navigator.clipboard?.writeText(code).then(() => toast.success("Code copied"), () => toast(code))}
            >
              <Copy size={16} aria-hidden /> Copy code
            </button>
          </div>
        </section>

        <section className="gx-card px-5 py-5">
          <label htmlFor="gx-name" className="gx-eyebrow">
            Your name
          </label>
          <input
            id="gx-name"
            className="gx-input mt-2"
            value={name}
            maxLength={16}
            placeholder="e.g. Gligor"
            autoComplete="nickname"
            onChange={(e) => {
              setName(e.target.value);
              storage.setName(e.target.value.trim().slice(0, 16));
            }}
          />

          <div className="mt-4">
            <p className="flex items-center gap-2 text-sm text-gx-muted">
              <Users size={16} aria-hidden />
              {others.length === 0
                ? live.status === "on"
                  ? "Nobody else here yet. Send the link, or just start: you can race at different times."
                  : "Send the link, or just start: you can race at different times."
                : "In this race right now:"}
            </p>
            {others.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {others.map((p) => (
                  <li key={p.pid} className="rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1 text-sm">
                    <b className="text-gx-accent">{p.name}</b>{" "}
                    <span className="text-gx-muted">
                      {p.plan !== planStr
                        ? "· different puzzle list"
                        : p.phase === "running"
                          ? `· racing ${p.round + 1}/${p.total}`
                          : p.phase === "done"
                            ? "· finished"
                            : "· ready"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            className="gx-btn gx-btn-primary mt-5 w-full !py-3 text-base"
            onClick={() => {
              storage.setName(displayName);
              if (samePlanPeers.some((p) => p.phase === "lobby")) live.sendGo();
              setGoFrom(undefined);
              setPhase("countdown");
            }}
          >
            {samePlanPeers.some((p) => p.phase === "lobby") ? "Start together" : "Start"}
          </button>
          <p className="mt-2 text-center text-xs text-gx-muted">
            Each game starts after a 3, 2, 1. The clock stops between games, and you see your time and bonus or penalty
            before the next one.
          </p>
        </section>

        <button className="mx-auto text-sm text-gx-muted underline underline-offset-4" onClick={() => navigate(BASE_PATH)}>
          Today & archive
        </button>
      </div>
    </Frame>
  );
}
