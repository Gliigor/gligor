import { adjOf, totalOf, type Split } from "./race";

/** The gap is positive when you lead. Use the same cumulative clock as the race,
 * including its zero floor, while comparing each pair of completed rounds. */
export function raceReplay(you: Split[], friend: Split[]) {
  let gap = 0;
  let leader = 0;
  let lastPass = -1;
  let largest = -1;
  let biggest = 0;
  const points = you.slice(0, friend.length).map((s, i) => {
    const mine = totalOf(you.slice(0, i + 1));
    const theirs = totalOf(friend.slice(0, i + 1));
    const swing = theirs - mine - gap;
    gap = theirs - mine;
    if (gap) {
      if (leader && leader !== Math.sign(gap)) lastPass = i;
      leader = Math.sign(gap);
    }
    if (Math.abs(swing) > biggest) {
      biggest = Math.abs(swing);
      largest = i;
    }
    return { id: s.id, mine, theirs, gap, swing, mySplit: s.ms + adjOf(s), theirSplit: friend[i].ms + adjOf(friend[i]) };
  });
  return { points, largest, lastPass };
}
