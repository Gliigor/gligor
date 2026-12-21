import { Clover, Crown, Droplet, Magnet, Shield, Sparkles, Swords, WandSparkles } from "lucide-react";
import { WILD_FACE } from "@/games/faces";
import { GameState, playerName } from "./engine";

const badges = {
  "The Betrayer": { icon: Swords, tone: "text-orange-300" },
  "Card Magnet": { icon: Magnet, tone: "text-sky-300" },
  "God's Favourite": { icon: Clover, tone: "text-lime-300" },
  "The Wall": { icon: Shield, tone: "text-teal-300" },
  "First Blood": { icon: Droplet, tone: "text-rose-300" },
  Houdini: { icon: WandSparkles, tone: "text-violet-300" },
};

export function MatchWinner({ game }: { game: GameState }) {
  return (
    <div className="flex items-center justify-center gap-3 text-[#f5d37a]">
      <div className="relative shrink-0" aria-hidden>
        <Crown className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 fill-amber-600" size={20} />
        <img src={WILD_FACE} alt="" width={46} height={46} className="mt-2" />
      </div>
      <div className="min-w-0 text-left">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em]">Pond King</p>
        <h2 className="font-gx-display text-2xl font-black text-[#fff1c4] [overflow-wrap:anywhere]">
          {playerName(game, game.winner)} wins!
        </h2>
      </div>
    </div>
  );
}

export function MatchAwards({ game }: { game: GameState }) {
  // The match winner is already featured above the score.
  const awards = game.awards?.filter(({ title }) => title !== "Pond King");
  if (!awards?.length) return null;
  return (
    <section aria-label="Match awards" className="mt-4">
      <h3 className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#f5d37a]">
        <Sparkles size={14} aria-hidden /> Match awards <Sparkles size={14} aria-hidden />
      </h3>
      <ul className="mt-2 grid gap-2 text-left sm:grid-cols-2">
        {awards.map(({ title, winners, detail }) => {
          const { icon: Icon, tone } = badges[title];
          return (
            <li key={title} className="flex items-center gap-3 rounded-xl border border-white/10 bg-gradient-to-r from-[#17382d] to-[#0a211c] px-3 py-2 sm:odd:last:col-span-2">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30 ring-1 ring-current ${tone}`}>
                <Icon size={19} aria-hidden />
              </span>
              <div className="min-w-0 grow text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <h4 className={`font-bold ${tone}`}>{title}</h4>
                  <p className="font-bold text-white [overflow-wrap:anywhere]">{winners.map((id) => playerName(game, id)).join(" · ")}</p>
                </div>
                <p className="text-xs text-[#cfe0c4]">{detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
