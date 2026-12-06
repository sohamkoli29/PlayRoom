import { describe, expect, it } from "vitest";
import { JigsawScoring, basePoints, multiplierFor, nextStreak, type PieceKind } from "../src/games/jigsaw/scoring.ts";

// A 3 × 3 grid: 4 corners, 4 edges and the middle piece.
const KINDS: PieceKind[] = ["corner", "edge", "corner", "edge", "inner", "edge", "corner", "edge", "corner"];
const S = 1_000;

function scoring() {
  return new JigsawScoring(KINDS);
}

describe("points per piece", () => {
  it("gives +10 for an inner piece, +15 for an edge and +25 for a corner (not +30)", () => {
    expect(basePoints("inner")).toBe(10);
    expect(basePoints("edge")).toBe(15);
    expect(basePoints("corner")).toBe(25);
    const s = scoring();
    expect(s.placement("a", [4], 0)?.total).toBe(10);
    expect(s.placement("b", [1], 0)?.total).toBe(15);
    expect(s.placement("c", [0], 0)?.total).toBe(25);
  });

  it("counts edge and corner pieces for Edge Master, but not inner ones", () => {
    const s = scoring();
    s.placement("a", [0, 1, 4], 0);
    expect(s.tally("a").edgePieces).toBe(2);
    expect(s.tally("a").placed).toBe(3);
  });
});

describe("group placement", () => {
  it("credits every newly placed piece in the group to the dropper", () => {
    const s = scoring();
    const result = s.placement("a", [3, 4, 5], 0)!;
    expect(result.pieces).toEqual([
      { pieceId: 3, points: 15 },
      { pieceId: 4, points: 10 },
      { pieceId: 5, points: 15 },
    ]);
    expect(result.total).toBe(40);
    expect(s.tally("a")).toMatchObject({ score: 40, placed: 3, streak: 1 });
    expect(s.tally("b").score).toBe(0);
  });

  it("never scores a piece twice, for the same player or another", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    expect(s.placement("a", [4], S)).toBeNull();
    expect(s.placement("b", [4], S)).toBeNull();
    const mixed = s.placement("b", [4, 7], 2 * S)!;
    expect(mixed.pieces).toEqual([{ pieceId: 7, points: 15 }]);
    expect(s.tally("a")).toMatchObject({ score: 10, placed: 1 });
    expect(s.tally("b")).toMatchObject({ score: 15, placed: 1 });
  });

  it("ignores unknown piece ids", () => {
    expect(scoring().placement("a", [99, -1], 0)).toBeNull();
  });
});

describe("joins", () => {
  it("gives +5 per join event to the dropper", () => {
    const s = scoring();
    expect(s.join("a")).toBe(5);
    expect(s.join("a")).toBe(5);
    expect(s.tally("a")).toMatchObject({ score: 10, joins: 2, streak: 0 });
  });
});

describe("streaks", () => {
  it("continues within 30 s of the player's previous placement, and applies ×1.5 from the 3rd", () => {
    const s = scoring();
    expect(s.placement("a", [4], 0)).toMatchObject({ total: 10, multiplier: 1, streak: 1 });
    expect(s.placement("a", [1], 10 * S)).toMatchObject({ total: 15, multiplier: 1, streak: 2 });
    // 3rd: a corner, 25 × 1.5 = 37.5 → 38.
    expect(s.placement("a", [0], 40 * S)).toMatchObject({ total: 38, multiplier: 1.5, streak: 3 });
    // 4th: an edge, 15 × 1.5 = 22.5 → 23 (exactly 30 s later still counts).
    expect(s.placement("a", [3], 70 * S)).toMatchObject({ total: 23, multiplier: 1.5, streak: 4 });
    expect(s.tally("a")).toMatchObject({ score: 10 + 15 + 38 + 23, streak: 4, bestStreak: 4 });
  });

  it("rounds each piece of a boosted group on its own", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.placement("a", [7], S);
    const third = s.placement("a", [0, 1], 2 * S)!;
    expect(third.pieces).toEqual([
      { pieceId: 0, points: 38 },
      { pieceId: 1, points: 23 },
    ]);
  });

  it("breaks after more than 30 s, and the next placement starts again at 1 with no bonus", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.placement("a", [1], S);
    s.placement("a", [3], 2 * S);
    expect(s.placement("a", [5], 32 * S + 1)).toMatchObject({ multiplier: 1, streak: 1, total: 15 });
    expect(s.tally("a")).toMatchObject({ streak: 1, bestStreak: 3 });
  });

  it("is per player: another player's placements don't extend or break it", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.placement("b", [1], S);
    s.placement("a", [3], 2 * S);
    s.placement("b", [5], 3 * S);
    expect(s.placement("a", [7], 4 * S)).toMatchObject({ streak: 3, multiplier: 1.5 });
    expect(s.tally("b").streak).toBe(2);
  });

  it("is not extended by joins", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.join("a");
    s.join("a");
    expect(s.placement("a", [1], S)).toMatchObject({ streak: 2, multiplier: 1 });
  });

  it("expires once the window passes, and reports whose streak ended", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.placement("b", [1], 20 * S);
    expect(s.expireStreaks(30 * S)).toEqual([]);
    expect(s.expireStreaks(30 * S + 1)).toEqual(["a"]);
    expect(s.tally("a")).toMatchObject({ streak: 0, bestStreak: 1 });
    expect(s.expireStreaks(31 * S)).toEqual([]);
    expect(s.placement("a", [3], 31 * S)).toMatchObject({ streak: 1 });
  });

  it("has the helpers agree with the rules", () => {
    expect(nextStreak({ streak: 0, lastPlacementAt: null }, 0)).toBe(1);
    expect(nextStreak({ streak: 2, lastPlacementAt: 0 }, 30 * S)).toBe(3);
    expect(nextStreak({ streak: 2, lastPlacementAt: 0 }, 30 * S + 1)).toBe(1);
    expect(nextStreak({ streak: 0, lastPlacementAt: 0 }, S)).toBe(1);
    expect([1, 2, 3, 4].map(multiplierFor)).toEqual([1, 1, 1.5, 1.5]);
  });
});

describe("puzzle finished", () => {
  it("gives +50 to every player still in the room, once", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    s.tally("left");
    expect(s.finish(["a", "b"], true)).toEqual(["a", "b"]);
    expect(s.finish(["a", "b"], true)).toEqual([]);
    expect(s.tally("a").score).toBe(60);
    expect(s.tally("b").score).toBe(50);
    expect(s.tally("left").score).toBe(0);
  });

  it("gives no completion bonus when the time limit ran out", () => {
    const s = scoring();
    s.placement("a", [4], 0);
    expect(s.finish(["a"], false)).toEqual([]);
    expect(s.tally("a").score).toBe(10);
  });
});

describe("no negative points", () => {
  it("never lowers a score over a whole game", () => {
    const s = scoring();
    const seen: number[] = [];
    const record = () => seen.push(s.tally("a").score);
    s.placement("a", [4], 0);
    record();
    s.join("a");
    record();
    s.placement("a", [4], S);
    record();
    s.expireStreaks(100 * S);
    record();
    s.placement("a", [0], 100 * S);
    record();
    s.finish(["a"], false);
    record();
    expect(seen.every((v, i) => v >= 0 && (i === 0 || v >= seen[i - 1]!))).toBe(true);
  });
});

describe("badges", () => {
  it("awards each badge to the top player, and to everyone tied", () => {
    const s = scoring();
    s.placement("a", [0], 0); // corner
    s.placement("b", [2], 0); // corner
    s.placement("a", [4], S);
    s.placement("a", [1], 2 * S); // streak 3
    s.join("c");
    s.placement("c", [8], 3 * S); // last piece
    s.finish(["a", "b", "c"], true);
    const badges = s.badges(true);
    // a placed a corner and an edge (2 edge pieces), b and c one corner each.
    expect(s.tally("a").edgePieces).toBe(2);
    expect(badges.get("a")).toEqual(["mvp", "edge-master", "speed-demon"]);
    expect(badges.get("b")).toEqual([]);
    expect(badges.get("c")).toEqual(["team-player", "finisher"]);
  });

  it("gives tied players the same badge", () => {
    const s = scoring();
    s.placement("a", [0], 0);
    s.placement("b", [2], 0);
    const badges = s.badges(false);
    expect(badges.get("a")).toEqual(["mvp", "edge-master", "speed-demon"]);
    expect(badges.get("b")).toEqual(["mvp", "edge-master", "speed-demon"]);
  });

  it("awards Edge Master for edges and corners together, separately from MVP", () => {
    const s = scoring();
    s.placement("a", [0, 1, 2], 0); // 25 + 15 + 25 = 65
    s.placement("b", [4], 0); // 10
    for (let i = 0; i < 13; i++) s.join("b"); // + 65
    const badges = s.badges(false);
    expect(badges.get("a")).toEqual(["edge-master", "speed-demon"]);
    expect(badges.get("b")).toEqual(["mvp", "speed-demon", "team-player"]);
  });

  it("awards nothing when every count is 0, and no Finisher on time-up", () => {
    const empty = scoring();
    empty.tally("a");
    empty.tally("b");
    expect(empty.badges(true)).toEqual(new Map([["a", []], ["b", []]]));

    const timeUp = scoring();
    timeUp.placement("a", [4], 0);
    expect(timeUp.badges(false).get("a")).not.toContain("finisher");
  });
});
