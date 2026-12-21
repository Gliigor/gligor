import { expect, it } from "vitest";
import { previewMove } from "./preview";

it("shows extra turns for both seats without moving eggs", () => {
  const pits = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
  const before = [...pits];
  expect(previewMove(pits, 0, 2)).toMatchObject({ last: 6, label: "Extra turn" });
  expect(previewMove(pits, 1, 9)).toMatchObject({ last: 13, label: "Extra turn" });
  expect(pits).toEqual(before);
});

it("marks both pits in a capture and rejects a rival or empty pit", () => {
  const pits = [1, 0, 3, 1, 0, 2, 0, 4, 4, 4, 4, 4, 4, 0];
  expect(previewMove(pits, 0, 0)).toMatchObject({ last: 1, opposite: 11, label: "Capture 5 eggs" });
  expect(previewMove(pits, 0, 1)).toBeNull();
  expect(previewMove(pits, 0, 7)).toBeNull();
});

it("skips the other frog on a lap and never promises another turn after a sweep", () => {
  const pits = [14, 1, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0];
  expect(previewMove(pits, 0, 0)?.last).toBe(1);
  expect(previewMove(pits, 1, 12)?.label).toBe("Your frog · Game ends");
});
