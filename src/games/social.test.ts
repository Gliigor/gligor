import { describe, expect, it } from "vitest";
import { pepo } from "@/pepo/def";
import { pepudo } from "@/pepudo/def";
import { withSocial } from "./social";

describe("shared turn deadlines", () => {
  it("preserves a pending automatic move across chat and cheers", () => {
    expect(pepo.preservesTurn({ type: "chat", text: "gg" })).toBe(true);
    expect(pepo.preservesTurn({ type: "cheer", kind: "clap" })).toBe(true);
  });

  it("reschedules after a play change even for the same player", () => {
    expect(pepo.preservesTurn({ type: "draw" })).toBe(false);
    expect(pepo.preservesTurn({ type: "resume" })).toBe(false);
  });

  it("keeps a game's own side-action policy when adding chat", () => {
    const game = withSocial({ ...pepudo, preservesTurn: () => true });
    expect(game.preservesTurn({ type: "start" })).toBe(true);
  });
});
