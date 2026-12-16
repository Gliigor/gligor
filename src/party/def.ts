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
  { id: "peperoll", name: "Pepe Roll", path: "/peperoll", blurb: "Five dice, three rolls, thirteen boxes. Roll a PEPE!", min: 2, max: 6 },
  { id: "pepe7", name: "Pepe 7", path: "/pepe7", blurb: "Hit or stay. Seven different numbers wins.", min: 2, max: 6 },
  { id: "pepebo", name: "Pepebo", path: "/pepebo", blurb: "Empty your stock pile first. Pepes are wild.", min: 2, max: 4 },
  { id: "pepudo", name: "Pepudo", path: "/pepudo", blurb: "Liar's dice with frogs. Bluff it out.", min: 2, max: 8 },
  { id: "pepala", name: "Pepala", path: "/pepala", blurb: "Mancala in the pond. 1 v 1.", min: 2, max: 2 },
];

export const MAX_PARTY = 8;

export interface PartyState extends BaseState {
  phase: "lobby";
  players: BasePlayer[];
  /** The game the host picked last, and a counter that goes up every time they send everyone there. */
  game: string | null;
  go: number;
}

export type PartyAction = { type: "pick"; game: string };

const newParty = (): PartyState => ({ phase: "lobby", players: [], game: null, go: 0 });

const base: GameDef<PartyState, PartyAction> = {
  id: "party",
  maxPlayers: MAX_PARTY,
  create: newParty,
  addPlayer: (s, p) => {
    if (s.players.some((x) => x.id === p.id)) return s;
    if (s.players.length >= MAX_PARTY) throw new Error("The lobby is full.");
    return { ...s, players: [...s.players, { ...p, online: true }] };
  },
  removePlayer: (s, id) => ({ ...s, players: s.players.filter((p) => p.id !== id) }),
  apply: (s, _pid, a) => {
    if (a.type !== "pick") throw new Error("Unknown move.");
    if (!PARTY_GAMES.some((g) => g.id === a.game)) throw new Error("Unknown game.");
    return { ...s, game: a.game, go: s.go + 1 };
  },
  viewFor: (s) => s,
  hostOnly: ["pick"],
  toMove: () => null,
  botMove: () => ({ type: "pick", game: "pepo" }),
  safeMove: () => ({ type: "pick", game: "pepo" }),
  botName,
  botDelay: () => 1000,
};

/** The lobby, with chat. */
export const party = withSocial(base);
