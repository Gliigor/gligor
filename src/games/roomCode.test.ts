import { describe, expect, it } from "vitest";
import { isRoomCode, randomCode, roomInput } from "./roomCode";

describe("frog game lobby codes", () => {
  it("recognises host codes, formatted input and partial typing", () => {
    expect(isRoomCode(randomCode())).toBe(true);
    expect(roomInput(" a-x wD ")).toBe("AXWD");
    expect(roomInput(" ax ")).toBe("AX");
  });

  it("reads the room from the hash even when the page has its own query", () => {
    expect(roomInput("https://gligor.xyz/#/play?room=AXWD")).toBe("AXWD");
    expect(roomInput("https://example.com/?src=menu#/play?x=1&room=ax%57d&go=3")).toBe("AXWD");
    expect(roomInput("#/play?room=axwd")).toBe("AXWD");
  });

  it("does not turn a broken invite or an impossible code into a different room", () => {
    for (const input of ["", "ABC", "ABCDE", "ILOO", "AB2C", "#/play?room=AB", "#/play?room=ABCDE", "https://gligor.xyz/#/play"]) {
      expect(isRoomCode(roomInput(input))).toBe(false);
    }
  });
});
