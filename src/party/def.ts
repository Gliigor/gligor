// The shared lobby: one room for all the frog games. Everyone joins it once,
// the host picks a game, and every screen hops to that game with the same
// room code. Afterwards everyone comes back here and the host picks again.
import { BaseState, BasePlayer, GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { botName } from "@/pepudo/bot";

export interface PartyGame {
  id: string;
  name: string;
  path: string;
  blurb: string;
  min: number;
  max: number;
}

/** The games the lobby can start, in the order they're shown. */
export const PARTY_GAMES: PartyGame[] = [
  { id: "pepo", name: "Pepo", path: "/pepo", blurb: "Match colour or number, empty your hand, shout Pepo! Extreme, No Mercy or Classic.", min: 2, max: 6 },
  { id: "punch", name: "Pepe Punch", path: "/punch", blurb: "Dodge, punch and knock rivals into the water. Last frog on the lily pad wins.", min: 2, max: 4 },
  { id: "splash", name: "Pepe Splash", path: "/splash", blurb: "Pick a lily pad in secret. Jump together, bluff your rivals and catch the most flies in seven jumps.", min: 2, max: 8 },
  { id: "peperoll", name: "Pepe Roll", path: "/peperoll", blurb: "Five dice, three rolls, thirteen boxes. Roll a PEPE!", min: 2, max: 6 },
  { id: "pepe7", name: "Pepe 7", path: "/pepe7", blurb: "Hit or stay. Seven different numbers wins.", min: 2, max: 6 },
  { id: "pepebo", name: "Pepebo", path: "/pepebo", blurb: "Empty your stock pile first. Pepes are wild.", min: 2, max: 4 },
  { id: "pepudo", name: "Pepudo", path: "/pepudo", blurb: "Liar's dice with frogs. Bluff it out.", min: 2, max: 8 },
  { id: "pepala", name: "Pepala", path: "/pepala", blurb: "Mancala in the pond. 1 v 1.", min: 2, max: 2 },
];

export const MAX_PARTY = 8;

export type Poll =
  | { phase: "open"; ballots: Record<string, string>; submitted: number }
  | { phase: "closed"; counts: Record<string, number>; drawn?: string };

export const eligibleGames = (size: number) => PARTY_GAMES.filter((g) => size >= g.min && size <= g.max);

export function leaders(counts: Record<string, number>) {
  const high = Math.max(0, ...Object.values(counts));
  return high > 0 ? PARTY_GAMES.filter((g) => counts[g.id] === high) : [];
}

export interface PartyState extends BaseState {
  phase: "lobby";
  players: BasePlayer[];
  /** The game the host picked last, and a counter that goes up every time they send everyone there. */
  game: string | null;
  go: number;
  poll: Poll | null;
  pollId: number;
}

export type PartyAction =
  | { type: "pick"; game: string }
  | { type: "openVote" }
  | { type: "vote"; pollId: number; game: string | null }
  | { type: "reveal" }
  | { type: "drawTie" };

const newParty = (): PartyState => ({ phase: "lobby", players: [], game: null, go: 0, poll: null, pollId: 0 });

const voting = (ballots: Record<string, string>): Poll => ({
  phase: "open", ballots, submitted: Object.keys(ballots).length,
});

// The group can change while voting. Keep only eligible choices from current members.
function roster(s: PartyState, players: BasePlayer[]): PartyState {
  if (s.poll?.phase !== "open") return { ...s, players };
  const games = eligibleGames(players.length);
  const valid = Object.entries(s.poll.ballots).filter(([id, game]) =>
    players.some((p) => p.id === id) && games.some((g) => g.id === game),
  );
  return { ...s, players, poll: games.length > 1 ? voting(Object.fromEntries(valid)) : null };
}

const base: GameDef<PartyState, PartyAction> = {
  id: "party",
  maxPlayers: MAX_PARTY,
  create: newParty,
  addPlayer: (s, p) => {
    if (s.players.some((x) => x.id === p.id)) return s;
    if (s.players.length >= MAX_PARTY) throw new Error("The lobby is full.");
    return roster(s, [...s.players, { ...p, online: true }]);
  },
  removePlayer: (s, id) => roster(s, s.players.filter((p) => p.id !== id)),
  apply: (s, pid, a) => {
    const games = eligibleGames(s.players.length);
    switch (a.type) {
      case "pick": {
        const game = PARTY_GAMES.find((g) => g.id === a.game);
        if (!game) throw new Error("Unknown game.");
        if (game.max < s.players.length) throw new Error("Too many players for this game.");
        return { ...s, game: a.game, go: s.go + 1, poll: null };
      }
      case "openVote":
        if (games.length < 2) throw new Error("You need at least two games to choose from.");
        if (s.poll?.phase === "open") throw new Error("Voting is already open.");
        return { ...s, pollId: s.pollId + 1, poll: voting({}) };
      case "vote": {
        if (s.poll?.phase !== "open" || a.pollId !== s.pollId) throw new Error("That vote has ended.");
        if (!s.players.some((p) => p.id === pid)) throw new Error("Join the lobby to vote.");
        const ballots = { ...s.poll.ballots };
        if (a.game === null) delete ballots[pid];
        else {
          if (!games.some((g) => g.id === a.game)) throw new Error("Choose a game that fits this group.");
          ballots[pid] = a.game;
        }
        return { ...s, poll: voting(ballots) };
      }
      case "reveal": {
        if (s.poll?.phase !== "open") throw new Error("Voting is closed.");
        const counts: Record<string, number> = {};
        for (const game of Object.values(s.poll.ballots)) counts[game] = (counts[game] ?? 0) + 1;
        return { ...s, poll: { phase: "closed", counts } };
      }
      case "drawTie": {
        if (s.poll?.phase !== "closed" || s.poll.drawn) throw new Error("No tie to break.");
        const tied = leaders(s.poll.counts).filter((g) => games.includes(g));
        if (tied.length < 2) throw new Error("No tie to break.");
        const drawn = tied[Math.floor(Math.random() * tied.length)].id;
        return { ...s, poll: { ...s.poll, drawn } };
      }
      default:
        throw new Error("Unknown move.");
    }
  },
  viewFor: (s, pid) => {
    if (s.poll?.phase !== "open") return s;
    const mine = s.poll.ballots[pid];
    return { ...s, poll: { ...s.poll, ballots: mine ? { [pid]: mine } : {} } };
  },
  hostOnly: ["pick", "openVote", "reveal", "drawTie"],
  toMove: () => null,
  botMove: () => ({ type: "pick", game: "pepo" }),
  safeMove: () => ({ type: "pick", game: "pepo" }),
  botName,
  botDelay: () => 1000,
};

/** The lobby, with chat. */
export const party = withSocial(base);
