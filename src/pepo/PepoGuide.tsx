import { useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, Megaphone } from "lucide-react";
import { PepoCard } from "./Card";
import { CATCH_PAUSE_MS } from "./def";
import { HAND, MERCY, MODES, type Color, type Kind, type Mode } from "./engine";

type Example = [kind: Kind, color: Color | null, title: string, effect: string];

const common: Example[] = [
  ["hop", "sun", "Hop", "Skip the next player."],
  ["swirl", "dusk", "Swirl", "Reverse the direction of play. With two players, you go again."],
];
const pepe: Example = ["wild", null, "Pepe", "Play on any colour and choose the next colour."];

const guides: Record<Mode, { name: string; draw: string; cards: Example[] }> = {
  extreme: {
    name: "Extreme",
    draw: "Fire the Lily Cannon to draw 0–6 cards at random. If you get cards and have a match, play one or pass. Otherwise your turn ends.",
    cards: [
      ...common,
      pepe,
      ["plus2", "lily", "+? ×1", "Fire once at the next player. They miss their turn even if the shot misses."],
      ["wild4", null, "Pepe +? ×2", "Pick a colour and fire twice at the next player. Each shot rolls separately for 0–12 cards in total. They miss their turn either way."],
      ["splash", "lotus", "Splash", "Fire once at everyone else. The next player still gets a turn."],
    ],
  },
  nomercy: {
    name: "No Mercy",
    draw: "This deck has 168 cards. Play a match if you can. Otherwise draw one at a time until a card fits. You must play that card.",
    cards: [
      ...common,
      ["hopall", "lily", "Hop All", "Skip everyone else and take another turn."],
      ["dump", "lotus", "Dump All", "Discard every card of this colour together. Only the Dump All card takes effect. If a dump takes you from three or more cards to one, use “Dump and call PEPO!” to do both at once."],
      [0, "sun", "0 · Pass hands", "Everyone passes their hand to the next player in the direction of play."],
      [7, "dusk", "7 · Swap hands", "Choose another player and trade hands with them."],
      ["roulette", null, "Pepe Roulette", "The next player picks a colour and spins once per card until it appears. They keep all the cards, including the match."],
    ],
  },
  classic: {
    name: "Classic",
    draw: "You can draw one card instead of playing. If it fits, play it or pass. Otherwise your turn ends.",
    cards: [
      ...common,
      pepe,
      ["plus2", "lily", "+2", "The next player draws two cards and misses a turn."],
      ["wild4", null, "Pepe +4", "Pick a colour. The next player draws four cards and misses a turn."],
    ],
  },
};

const stackCards: Example[] = [
  ["plus2", "lily", "+2", "Add two cards to the stack."],
  ["plus4", "lotus", "+4", "Add four cards to the stack."],
  ["wildswirl4", null, "Pepe Swirl +4", "Pick a colour, reverse direction and send four more cards the other way."],
  ["wild6", null, "Pepe +6", "Pick a colour and add six cards."],
  ["wild10", null, "Pepe +10", "Pick a colour and add ten cards. Only another +10 can pass this on."],
];

function Examples({ mode, cards }: { mode: Mode; cards: Example[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-2">
      {cards.map(([kind, color, title, effect]) => (
        <div key={kind} className="grid grid-cols-[44px_1fr] content-center gap-x-3 rounded-xl bg-gx-surface-2/55 p-2.5">
          <dt className="contents">
            <span aria-hidden className="row-span-2 flex self-center">
              <PepoCard card={{ id: 0, color, kind }} mode={mode} size="sm" />
            </span>
            <span className="self-end font-extrabold text-gx-text">{title}</span>
          </dt>
          <dd>{effect}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PepoGuide({ initialMode = "extreme" }: { initialMode?: Mode }) {
  const [mode, setMode] = useState(initialMode);
  const guide = guides[mode];
  return (
    <details className="group mt-6 rounded-2xl border border-gx-line bg-gx-bg/90 text-sm leading-5 text-[#cfe0c4]">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 font-bold text-gx-text hover:text-gx-accent [&::-webkit-details-marker]:hidden">
        <BookOpen size={18} aria-hidden className="text-gx-accent" />
        How to play
        <ChevronDown size={18} aria-hidden className="ml-auto group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-gx-line p-3 sm:p-4">
        <section className="space-y-2">
          <h3 className="text-lg text-gx-accent">Empty your hand first</h3>
          <p>Start with {HAND} cards each. Match the top card by colour (Lily, Lotus, Sun or Dusk), number or symbol.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl bg-gx-surface-2/55 p-3">
            <div aria-hidden className="flex items-center gap-2">
              <PepoCard card={{ id: 0, kind: 5, color: "lily" }} size="sm" />
              <ArrowRight size={18} className="text-gx-accent" />
              <PepoCard card={{ id: 1, kind: 3, color: "lily" }} size="sm" />
              <span className="text-xs">or</span>
              <PepoCard card={{ id: 2, kind: 5, color: "lotus" }} size="sm" />
            </div>
            <p className="min-w-0 flex-[1_1_13rem]">On a Lily 5, play a Lily 3 for the same colour or a Lotus 5 for the same number.</p>
          </div>
        </section>

        <section className="space-y-1">
          <h3 className="flex items-center gap-2 text-lg text-gx-accent"><Megaphone size={17} aria-hidden /> Call PEPO!</h3>
          <p>
            With two cards left, tap <b>PEPO!</b> or press <kbd className="rounded border border-gx-line bg-gx-surface-2 px-1.5 text-gx-text">P</kbd> before playing one.
            If you forget, play pauses for {CATCH_PAUSE_MS / 1000} seconds. You can still call. If another player catches you first,
            draw two cards. They can catch you until the next move.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-lg text-gx-accent">Card guide</h3>
          <div role="group" aria-label="View rules by mode" className="grid grid-cols-3 gap-1 rounded-xl bg-black/30 p-1">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                aria-label={`View ${guides[m].name} rules`}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`min-h-10 rounded-lg px-1 font-bold ${mode === m ? "bg-gx-accent text-gx-bg" : "text-gx-text hover:bg-gx-surface-2"}`}
              >
                {guides[m].name}
              </button>
            ))}
          </div>
          <p>{guide.draw}</p>
          <Examples cards={guide.cards} mode={mode} />
          {mode === "nomercy" && (
            <>
              <p>A 0 or 7 as your last card wins the round before any hands move.</p>
              <h3 className="pt-2 text-lg text-gx-accent">Stack or take</h3>
              <p>
                Answer a draw card with one of equal or higher value to pass the whole stack on.
                For example, play +4 on +2 and the next player faces six cards. They need +4 or higher.
                Taking the stack ends your turn.
              </p>
              <p>
                <b>Last card?</b> Even a final +4 can be countered with +4 or higher. If the stack comes back to you,
                you must take it. Once someone draws, the first player who went out and still has no cards wins.
              </p>
              <Examples cards={stackCards} mode={mode} />
              <p className="rounded-xl border border-gx-warn/40 bg-gx-warn/10 p-3">
                <b className="text-gx-warn">Mercy rule</b> · Reach {MERCY} cards and you’re out for the round.
                You also win if you’re the last player standing.
              </p>
            </>
          )}
        </section>

        <section className="space-y-2 border-t border-gx-line pt-3">
          <h3 className="text-lg text-gx-accent">Scoring</h3>
          <p>
            The round winner scores the cards left in everyone else’s hands.
            {mode === "nomercy" && " Each knocked-out player’s hand counts at its value at knockout."}
            {" "}Play one round or race to 200 or 500 points.
          </p>
          <dl className="grid grid-cols-3 gap-1.5 text-center">
            {[["Numbers", "Face value"], ["Actions", "20 pts"], ["Pepes", "50 pts"]].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-gx-surface-2/55 py-2">
                <dt className="text-xs">{label}</dt>
                <dd className="font-bold text-gx-accent">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </details>
  );
}
