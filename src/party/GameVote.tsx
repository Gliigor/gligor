import { Check, Dices, Vote } from "lucide-react";
import { btn } from "@/games/shell";
import { PARTY_GAMES, PartyAction, PartyState, eligibleGames, leaders } from "./def";

interface Props {
  room: PartyState;
  isHost: boolean;
  me: string;
  act: (action: PartyAction) => void;
}

export function GameVote({ room, isHost, me, act }: Props) {
  const { poll, pollId } = room;
  const games = eligibleGames(room.players.length);
  const open = isHost && games.length > 1 && (
    <button type="button" className={`${btn} w-full border border-[#f5d37a]/45 text-sm text-[#fff1c4]`}
      onClick={() => act({ type: "openVote" })}>
      <Vote size={17} className="mr-1 inline" /> {poll ? "Vote again" : "Start a vote"}
    </button>
  );
  if (!poll) return open;

  const panel = "space-y-3 rounded-2xl border border-[#f5d37a]/40 bg-[#0b211d] p-3";
  const primary = `${btn} w-full bg-[#f5d37a] text-sm text-[#1b1604]`;
  const heading = "text-base font-bold text-[#fff1c4]";
  if (poll.phase === "open") {
    const mine = poll.ballots[me];
    return (
      <section className={panel} aria-label="Game vote">
        <div className="flex items-center justify-between gap-2">
          <h2 className={heading}>What’s next?</h2>
          <span className="text-xs text-[#9fc79a]" role="status">{poll.submitted}/{room.players.length} voted</span>
        </div>
        <p className="text-sm text-[#cfe0c4]">
          Voting is optional. Only you see your pick. Tap again to clear it.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {games.map((g) => {
            const chosen = mine === g.id;
            return (
              <button key={g.id} type="button" aria-pressed={chosen}
                className={`flex min-h-12 items-center justify-between rounded-xl border px-3 text-sm font-bold ${
                  chosen ? "border-[#7ee07e] bg-[#7ee07e]/15 text-[#b7f27a]" : "border-white/15 bg-black/25 text-white"
                }`}
                onClick={() => act({ type: "vote", pollId, game: chosen ? null : g.id })}>
                {g.name}
                {chosen && <Check size={16} aria-hidden />}
              </button>
            );
          })}
        </div>
        {isHost ? (
          <button type="button" className={primary} onClick={() => act({ type: "reveal" })}>Close and reveal votes</button>
        ) : (
          <p className="text-center text-xs text-[#9fc79a]">The host can reveal the totals at any time.</p>
        )}
      </section>
    );
  }

  const ranked = PARTY_GAMES.filter((g) => poll.counts[g.id]).sort((a, b) => poll.counts[b.id] - poll.counts[a.id]);
  const tied = leaders(poll.counts).filter((g) => games.includes(g));
  const chosen = poll.drawn ? games.find((g) => g.id === poll.drawn) : tied.length === 1 ? tied[0] : null;
  const total = Object.values(poll.counts).reduce((sum, n) => sum + n, 0);
  return (
    <section className={panel} aria-label="Vote results">
      <h2 className={heading} role="status">
        {chosen ? (poll.drawn ? `Draw winner · ${chosen.name}` : `Top pick · ${chosen.name}`)
          : tied.length > 1 ? "A tie!" : total ? "Vote results" : "No votes this time"}
      </h2>
      {ranked.map((g) => (
        <div key={g.id} className="relative overflow-hidden rounded-lg bg-black/30">
          <span aria-hidden className="absolute inset-y-0 left-0 bg-[#7ee07e]/15"
            style={{ width: `${100 * poll.counts[g.id] / total}%` }} />
          <div className="relative flex justify-between gap-2 px-3 py-2 text-sm font-semibold">
            <span>{g.name}</span>
            <span>{poll.counts[g.id]} {poll.counts[g.id] === 1 ? "vote" : "votes"}</span>
          </div>
        </div>
      ))}
      {isHost && !poll.drawn && tied.length > 1 && (
        <button type="button" className={primary} onClick={() => act({ type: "drawTie" })}>
          <Dices className="mr-1 inline" size={17} /> Draw a tiebreaker
        </button>
      )}
      {isHost && chosen && (
        <button type="button" className={primary} onClick={() => act({ type: "pick", game: chosen.id })}>
          Choose {chosen.name}
        </button>
      )}
      {open}
    </section>
  );
}
