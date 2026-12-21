import { describe, expect, it } from "vitest";
import { eligibleGames, party } from "./def";

const join = (s: ReturnType<typeof party.create>, id: string) =>
  party.addPlayer(s, { id, name: id, bot: false });

function table(...ids: string[]) {
  const s = ids.reduce(join, party.create());
  return party.apply(s, ids[0], { type: "openVote" });
}

const vote = (s: ReturnType<typeof table>, pid: string, game: string | null) =>
  party.apply(s, pid, { type: "vote", game, pollId: s.pollId });

describe("optional game votes", () => {
  it("sends only the viewer's own choice and no tally, including to the host UI", () => {
    const s = vote(vote(table("a", "b", "c"), "a", "pepo"), "b", "pepe7");
    for (const [id, ballots] of [["a", { a: "pepo" }], ["b", { b: "pepe7" }], ["c", {}]] as const) {
      expect(party.viewFor(s, id).poll).toEqual({ phase: "open", submitted: 2, ballots });
    }
  });

  it("counts one current choice per player, allows withdrawing and never waits on idle members", () => {
    let s = vote(vote(table("a", "b", "c"), "b", "pepo"), "b", "pepudo");
    s = vote(vote(s, "a", "pepudo"), "a", null);
    s = party.apply(s, "a", { type: "reveal" });
    expect(s.poll).toEqual({ phase: "closed", counts: { pepudo: 1 } });
    expect(s.go).toBe(0);
    expect(() => vote(s, "b", "pepo")).toThrow();
    expect(() => party.apply(s, "a", { type: "drawTie" })).toThrow();
  });

  it("removes departed votes and games that no longer fit the room", () => {
    let s = vote(vote(table("a", "b"), "a", "pepala"), "b", "pepo");
    s = join(s, "c");
    expect(s.poll).toEqual({ phase: "open", submitted: 1, ballots: { b: "pepo" } });
    expect(() => vote(s, "a", "pepala")).toThrow();
    expect(() => vote(s, "outsider", "pepo")).toThrow();
    expect(() => vote(s, "a", "unknown")).toThrow();
    expect(() => party.apply(s, "a", { type: "pick", game: "pepala" })).toThrow();
    s = party.removePlayer(s, "b");
    expect(s.poll).toEqual({ phase: "open", submitted: 0, ballots: {} });
    expect(party.removePlayer(s, "c").poll).toBeNull();
  });

  it("draws once among tied leaders, without launching a game or exposing individual ballots", () => {
    let s = vote(vote(table("a", "b"), "a", "pepo"), "b", "pepe7");
    s = party.apply(s, "a", { type: "reveal" });
    s = party.apply(s, "a", { type: "drawTie" });
    expect(s.poll).toEqual({ phase: "closed", counts: { pepo: 1, pepe7: 1 }, drawn: expect.stringMatching(/^(pepo|pepe7)$/) });
    expect(party.viewFor(s, "b").poll).toEqual(s.poll);
    expect(() => party.apply(s, "a", { type: "drawTie" })).toThrow();
    expect(s.go).toBe(0);
    expect(party.apply(s, "a", { type: "pick", game: "pepebo" })).toMatchObject({ game: "pepebo", go: 1, poll: null });
  });

  it("allows zero votes, protects host controls and rejects stale submissions on a new poll", () => {
    const closed = party.apply(table("a", "b"), "a", { type: "reveal" });
    expect(closed.poll).toEqual({ phase: "closed", counts: {} });
    const next = party.apply(closed, "a", { type: "openVote" });
    expect(() => party.apply(next, "b", { type: "vote", game: "pepudo", pollId: closed.pollId })).toThrow();
    expect(party.hostOnly).toEqual(expect.arrayContaining(["openVote", "reveal", "drawTie", "pick"]));
    expect(party.hostOnly).not.toContain("vote");
  });

  it("preserves the original one-host launch with bots and skips polls without a choice", () => {
    const solo = join(party.create(), "host");
    expect(() => party.apply(solo, "host", { type: "openVote" })).toThrow();
    expect(party.apply(solo, "host", { type: "pick", game: "pepo" }).go).toBe(1);
  });

  it("offers Pepe Splash at every supported group size", () => {
    for (let size = 2; size <= 8; size++) {
      expect(eligibleGames(size).find((game) => game.id === "splash")).toMatchObject({
        name: "Pepe Splash", path: "/splash", min: 2, max: 8,
      });
    }
  });

  it.each([7, 8])("lets a group of %i vote for Pepe Splash and launch it", (size) => {
    const ids = Array.from({ length: size }, (_, i) => String(i));
    const s = vote(table(...ids), "1", "splash");
    const result = party.apply(s, "0", { type: "reveal" });
    expect(result.poll).toEqual({ phase: "closed", counts: { splash: 1 } });
    const picked = party.apply(result, "0", { type: "pick", game: "splash" });
    expect(party.viewFor(picked, "1")).toMatchObject({ game: "splash", go: 1, poll: null });
  });
});
