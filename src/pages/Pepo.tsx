import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight } from "lucide-react";
import { PepoBack, PepoCard, TONE } from "@/pepo/Card";
import { COLORS, COLOR_NAME, Color, GOALS, GameState, Action, canPlay, playerName, seatAfter, sortHand, top } from "@/pepo/engine";
import { pepo } from "@/pepo/def";
import { Controller } from "@/games/net";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { ChatPanel, CheerRain, Confetti, SoundControl, useCheers } from "@/games/TableTalk";
import { playSfx, useMusic } from "@/games/audio";
import { LOGO_FACE } from "@/games/faces";
import { useIsMobile } from "@/hooks/use-mobile";

type View = WithSocial<GameState>;
type Ctl = Controller<View, Action | SocialAction>;

const rules = (
  <Rules>
    <li>Everyone starts with 7 cards. Be the first to play all of yours.</li>
    <li>
      Play a card that matches the <b>colour</b> (Lily, Lotus, Sun or Dusk) or the <b>number or symbol</b> of the top card.
    </li>
    <li>
      <b>Hop ⇥</b> skips the next player. <b>Swirl ⇄</b> turns the direction around. <b>+2</b> makes the next player take 2
      and skips them.
    </li>
    <li>
      The <b>Pepe ★</b> goes on anything and you pick the colour. <b>Pepe +4</b> does the same and the next player takes 4
      and is skipped.
    </li>
    <li>Can't (or don't want to) play? Draw a card. If it fits you may play it, otherwise your turn ends.</li>
    <li>
      Down to two cards? Tap <b>PEPO!</b> before you play the second-last one. Forget, and anyone can catch you before the
      next move: you take 2.
    </li>
    <li>
      <b>Extreme mode:</b> no drawing one card — you fire the <b>Lily Cannon</b>, which shoots out anything from nothing to
      six cards. +2 means one shot at the next player, Pepe +4 means two. <b>Splash ≈</b> fires the cannon once at everyone
      else.
    </li>
    <li>The winner of a round scores the cards left in everyone's hands: numbers at face value, actions 20, Pepes 50.</li>
  </Rules>
);

const logo = <img src={LOGO_FACE} alt="" aria-hidden width={36} height={36} className="h-9 w-9 object-contain" />;

const meta: GameMeta = {
  name: "Pepo",
  path: "/pepo",
  tagline: "Match the colour or the number, shout Pepo, fire the Lily Cannon.",
  background: "#061210",
  rules,
  forest: true,
  wide: true,
  logo,
  toolbar: <SoundControl />,
};

const opt = (on: boolean) =>
  `rounded-xl border px-2 py-2 text-sm font-bold transition disabled:opacity-100 ${
    on ? "border-[#f5d37a] bg-[#f5d37a]/15 text-[#fff1c4]" : "border-white/15 bg-black/20 text-[#a9c7a0]"
  }`;

const LobbyOptions = ({ c, v }: { c: Ctl; v: View }) => (
  <div>
    <p className="mb-2 text-xs uppercase tracking-widest text-[#f5d37a]/80">Mode</p>
    <div className="grid grid-cols-2 gap-2">
      <button disabled={!c.isHost} className={opt(v.extreme)} onClick={() => c.act({ type: "config", extreme: true })}>
        💥 Extreme
        <span className="block text-xs font-normal opacity-80">Fire the Lily Cannon</span>
      </button>
      <button disabled={!c.isHost} className={opt(!v.extreme)} onClick={() => c.act({ type: "config", extreme: false })}>
        Classic
        <span className="block text-xs font-normal opacity-80">Draw one card</span>
      </button>
    </div>
    <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-[#f5d37a]/80">Play to</p>
    <div className="grid grid-cols-3 gap-2">
      {GOALS.map((g) => (
        <button key={g} disabled={!c.isHost} className={opt(v.goal === g)} onClick={() => c.act({ type: "config", goal: g })}>
          {g === 0 ? "1 round" : `${g} pts`}
        </button>
      ))}
    </div>
    {!c.isHost && <p className="mt-1.5 text-[11px] text-[#8fae95]">The host picks the settings.</p>}
    <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
  </div>
);

/** A big "💥 3 cards!" over the table whenever the cannon fires. */
function useShot(v: View) {
  const last = useRef(v.shot?.seq ?? 0);
  const [shot, setShot] = useState<View["shot"]>(null);
  useEffect(() => {
    if (!v.shot || v.shot.seq <= last.current) return;
    last.current = v.shot.seq;
    setShot(v.shot);
    playSfx(v.shot.n === 0 ? "pick" : v.shot.n >= 4 ? "blunder" : "card");
    const t = setTimeout(() => setShot(null), 1800);
    return () => clearTimeout(t);
  }, [v.shot]);
  return shot;
}

const ColorPicker = ({ onPick, onCancel }: { onPick: (c: Color) => void; onCancel: () => void }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
    <div className="frog-pop w-full max-w-xs rounded-3xl border border-[#f5d37a]/50 bg-[#0b2219] p-4" onClick={(e) => e.stopPropagation()}>
      <p className="mb-3 text-center font-bold text-[#fff1c4]">Pick the colour</p>
      <div className="grid grid-cols-2 gap-2">
        {COLORS.map((col) => (
          <button
            key={col}
            className={`${btn} border-2 text-white`}
            style={{ background: TONE[col].bg, borderColor: TONE[col].edge }}
            onClick={() => onPick(col)}
          >
            {COLOR_NAME[col]}
          </button>
        ))}
      </div>
      <button className="mt-3 w-full text-center text-sm text-[#9fc79a] underline" onClick={onCancel}>
        Cancel
      </button>
    </div>
  </div>
);

const Game = ({ c, v }: { c: Ctl; v: View }) => {
  useMusic();
  const mobile = useIsMobile();
  const cheers = useCheers(v.social);
  const shot = useShot(v);
  const me = v.players.find((p) => p.id === c.me);
  const myTurn = v.phase === "playing" && v.turn === c.me;
  const [wild, setWild] = useState<number | null>(null);
  const t = top(v);

  const pileStamp = v.discard.length;
  const firstPile = useRef(pileStamp);
  useEffect(() => {
    if (pileStamp !== firstPile.current) playSfx("card");
  }, [pileStamp]);
  useEffect(() => {
    if (myTurn) playSfx("turn");
  }, [myTurn, v.turn]);
  const over = v.phase === "over";
  useEffect(() => {
    if (over) playSfx(v.winner === c.me ? "win" : "applause");
  }, [over, v.winner, c.me]);
  const lastLog = v.log[v.log.length - 1]?.text ?? "";
  useEffect(() => {
    if (lastLog.includes("PEPO!")) playSfx("great");
    if (lastLog.includes("caught")) playSfx("mistake");
  }, [lastLog]);

  const playCard = (id: number) => {
    if (!me) return;
    if (!myTurn) return toast("Not your turn yet", { id: "pepo-hint" });
    const card = me.hand.find((x) => x.id === id)!;
    if (!canPlay(v, card)) {
      playSfx("error");
      return toast.error(`Needs ${COLOR_NAME[v.color]} or a ${t ? String(t.kind).replace("plus2", "+2") : "match"}`, { id: "pepo-hint" });
    }
    if (card.color === null) return setWild(id);
    c.act({ type: "play", id });
  };

  const others = me ? [...v.players.slice(v.players.indexOf(me) + 1), ...v.players.slice(0, v.players.indexOf(me))] : v.players;
  const nextUp = v.turn ? seatAfter(v, v.turn) : null;
  const canPepo = !!me && v.phase === "playing" && me.hand.length <= 2 && me.hand.length > 0 && !me.called;
  const playable = me && myTurn ? me.hand.filter((x) => canPlay(v, x)).length : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {/* the others */}
      <div className="flex flex-wrap justify-center gap-2">
        {others.map((p) => {
          const turn = v.turn === p.id && v.phase === "playing";
          return (
            <div
              key={p.id}
              className={`relative min-w-[120px] rounded-2xl border px-3 py-2 transition ${
                turn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#f5d37a]/[0.07]" : "border-white/10 bg-[#071815]/70"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                  <span className="truncate text-sm font-bold">{p.name}</span>
                </span>
                <span className="text-[11px] text-[#a9c7a0]">{p.score} pts</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                <span className="flex">
                  {Array.from({ length: Math.min(p.count, 10) }, (_, i) => (
                    <span key={i} className={i ? "-ml-3" : ""}>
                      <PepoBack size="xs" />
                    </span>
                  ))}
                </span>
                <b className="ml-1 text-sm">{p.count}</b>
                {p.count === 1 && p.called && <span className="ml-1 rounded bg-[#f5d37a] px-1 text-[10px] font-black text-[#1b1604]">PEPO!</span>}
              </div>
              {v.exposed === p.id && (
                <button
                  className={`${btn} frog-urgent mt-1.5 w-full bg-red-500 py-1 text-xs text-white`}
                  onClick={() => c.act({ type: "catch", who: p.id })}
                >
                  🚨 Catch! No Pepo
                </button>
              )}
              {nextUp === p.id && v.phase === "playing" && !turn && (
                <span className="absolute -top-2 right-2 rounded-full bg-black/70 px-1.5 text-[9px] text-[#cfe0c4]">next</span>
              )}
            </div>
          );
        })}
      </div>

      {/* the pond */}
      <section className="relative rounded-3xl border border-[#f5d37a]/20 bg-[radial-gradient(ellipse_at_center,rgba(26,70,58,0.75),rgba(7,24,21,0.8))] p-4 shadow-[inset_0_0_40px_rgba(0,0,0,0.45)]">
        <div className="flex items-center justify-center gap-6 sm:gap-10">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              disabled={!myTurn || v.drew}
              onClick={() => c.act({ type: "draw" })}
              className={`relative rounded-2xl transition active:scale-95 disabled:cursor-default ${myTurn && !v.drew ? "frog-turn-glow" : ""} ${
                shot && shot.n > 0 ? "frog-shake" : ""
              }`}
              aria-label={v.extreme ? "Fire the Lily Cannon" : "Draw a card"}
            >
              {v.extreme ? (
                <span className="flex h-[110px] w-[76px] flex-col items-center justify-center rounded-2xl border-2 border-[#f5d37a] bg-[radial-gradient(circle_at_50%_35%,#3b2a12,#120c04_75%)] text-[#f5d37a]">
                  <span className="text-3xl">💥</span>
                  <span className="mt-1 text-[10px] font-black uppercase leading-tight tracking-wider">Lily
                    <br />
                    Cannon</span>
                </span>
              ) : (
                <PepoBack size={mobile ? "md" : "lg"} />
              )}
            </button>
            <span className="text-[11px] text-[#a9c7a0]">
              {v.extreme ? "fire it" : "draw"} · {v.deckLeft} left
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            {t && <PepoCard card={t} as={t.color === null ? v.color : undefined} size={mobile ? "md" : "lg"} key={t.id} />}
            <span className="flex items-center gap-1.5 text-[11px] text-[#cfe0c4]">
              <span className="h-3 w-3 rounded-full border border-white/40" style={{ background: TONE[v.color].bg }} />
              {COLOR_NAME[v.color]}
              <ArrowLeftRight size={12} className={v.dir === 1 ? "" : "scale-x-[-1]"} />
              {v.dir === 1 ? "clockwise" : "back"}
            </span>
          </div>
        </div>

        {shot && (
          <div className="frog-pop pointer-events-none absolute inset-x-0 top-2 z-20 mx-auto w-fit rounded-full bg-black/80 px-4 py-1.5 text-center text-lg font-black text-[#f5d37a] shadow-xl">
            {shot.n === 0 ? `💨 ${playerName(v, shot.by)}: nothing!` : `💥 ${shot.n} card${shot.n === 1 ? "" : "s"} for ${playerName(v, shot.by)}!`}
          </div>
        )}

        {(v.phase === "roundEnd" || over) && (
          <div className="mt-4 rounded-2xl border border-[#f5d37a]/40 bg-black/40 p-4 text-center">
            <p className="text-2xl font-black text-[#f5d37a]" style={{ fontFamily: "var(--gx-font-display)" }}>
              {over ? `👑 ${playerName(v, v.winner)} wins!` : `🐸 ${playerName(v, v.roundWinner)} takes round ${v.round}`}
            </p>
            <p className="mt-1 text-sm text-[#cfe0c4]">
              {[...v.players]
                .sort((a, b) => b.score - a.score)
                .map((p) => `${p.name} ${p.score}`)
                .join(" · ")}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                className={`${btn} border border-[#f5d37a]/50 bg-black/30 text-[#fff1c4]`}
                onClick={() => c.act({ type: "cheer", kind: "clap", for: (over ? v.winner : v.roundWinner) ?? undefined })}
              >
                👏 Clap
              </button>
              <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => c.act({ type: over ? "rematch" : "next" })}>
                {over ? "Rematch" : "Next round"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* me */}
      {me && (
        <section
          className={`rounded-3xl border p-3 transition ${myTurn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#0b2420]/80" : "border-white/10 bg-[#071815]/70"}`}
          aria-label="Your hand"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className={`text-sm font-bold ${myTurn ? "text-[#f5d37a]" : "text-[#a9c7a0]"}`}>
              {v.phase !== "playing"
                ? `You: ${me.score} pts`
                : myTurn
                  ? v.drew
                    ? "Play the card you got, or pass"
                    : playable
                      ? "YOUR TURN — tap a glowing card"
                      : v.extreme
                        ? "Nothing fits — fire the cannon!"
                        : "Nothing fits — draw a card"
                  : `${playerName(v, v.turn)} is playing…`}
            </p>
            <div className="flex gap-2">
              {myTurn && v.drew && (
                <button className={`${btn} bg-white/10 py-1.5 text-sm`} onClick={() => c.act({ type: "pass" })}>
                  Pass
                </button>
              )}
              <button
                disabled={!canPepo}
                onClick={() => c.act({ type: "pepo" })}
                className={`${btn} py-1.5 text-sm ${canPepo ? "frog-urgent bg-[#f5d37a] text-[#1b1604]" : "border border-white/15 text-[#a9c7a0]"}`}
              >
                {me.called && me.hand.length <= 2 ? "Pepo! ✓" : "PEPO!"}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-center gap-1 pt-2 sm:gap-1.5">
            {sortHand(me.hand).map((card) => {
              const ok = myTurn && canPlay(v, card);
              return (
                <PepoCard
                  key={card.id}
                  card={card}
                  size={mobile ? "sm" : "md"}
                  playable={ok}
                  dim={myTurn && !ok}
                  onClick={() => playCard(card.id)}
                  label={`Play ${card.color ?? "wild"} ${card.kind}`}
                />
              );
            })}
          </div>
        </section>
      )}

      <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-[#a9c7a0]">
        {[...v.log]
          .reverse()
          .slice(0, 6)
          .map((l) => (
            <p key={l.id} className="py-0.5">
              {l.text}
            </p>
          ))}
      </div>
      {rules}

      {wild !== null && (
        <ColorPicker
          onCancel={() => setWild(null)}
          onPick={(col) => {
            c.act({ type: "play", id: wild, color: col });
            setWild(null);
          }}
        />
      )}
      <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
      <CheerRain cheers={cheers} />
      <Confetti shot={over && v.winner ? `${v.winner}|${v.round}` : null} />
    </div>
  );
};

const Pepo = () => (
  <GamePage def={pepo} meta={meta} lobbyExtra={(c, v) => <LobbyOptions c={c} v={v} />}>
    {(c, v) => <Game c={c} v={v} />}
  </GamePage>
);

export default Pepo;
