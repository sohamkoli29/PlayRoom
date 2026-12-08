import { afterEach, describe, expect, it, vi } from "vitest";
import { TemplateGameEvents, type TemplateGameSettings } from "@playroom/shared";
import type { FinalScore, GameContext, GamePlayer } from "../src/games/GameModule.ts";
import { TemplateGameModule } from "../src/games/_template/TemplateGameModule.ts";

// @template-only Tests for the starter game; `pnpm new-game` copies them next to the new game.
/** A fake platform: records what the game sends and how it ends. */
function fakeContext(settings: Partial<TemplateGameSettings> = {}) {
  const players: GamePlayer[] = [
    { id: "a", name: "Ada", image: null, online: true },
    { id: "b", name: "Bo", image: null, online: true },
  ];
  const sent: { event: string; payload: unknown; to?: string }[] = [];
  const ended: FinalScore[][] = [];
  const ctx: GameContext<TemplateGameSettings> = {
    roomCode: "ABCDEF",
    settings: { roundSeconds: 30, ...settings },
    players: () => players,
    broadcast: (event, payload) => sent.push({ event, payload }),
    sendTo: (to, event, payload) => sent.push({ event, payload, to }),
    endGame: (scores) => ended.push(scores),
  };
  return { ctx, sent, ended };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Template Game", () => {
  it("counts a press as one point and broadcasts the state", () => {
    const game = new TemplateGameModule(() => 1_000);
    const { ctx, sent } = fakeContext();
    game.onInit(ctx);
    game.onEvent(ctx, "a", TemplateGameEvents.Press, undefined);
    expect(game.getState().scores.find((s) => s.userId === "a")?.score).toBe(1);
    expect(sent.at(-1)?.event).toBe(TemplateGameEvents.State);
  });

  it("ignores bad payloads, unknown events and players who aren't seated", () => {
    const game = new TemplateGameModule(() => 1_000);
    const { ctx } = fakeContext();
    game.onInit(ctx);
    game.onEvent(ctx, "a", TemplateGameEvents.Press, { score: 999 });
    game.onEvent(ctx, "a", "template-game:cheat", undefined);
    game.onEvent(ctx, "stranger", TemplateGameEvents.Press, undefined);
    expect(game.getState().scores.every((s) => s.score === 0)).toBe(true);
  });

  it("rate-limits presses per player", () => {
    const game = new TemplateGameModule(() => 1_000);
    const { ctx } = fakeContext();
    game.onInit(ctx);
    for (let i = 0; i < 50; i++) game.onEvent(ctx, "a", TemplateGameEvents.Press, undefined);
    expect(game.getState().scores.find((s) => s.userId === "a")?.score).toBe(10);
  });

  it("sends the full state to a player who joins late", () => {
    const game = new TemplateGameModule(() => 1_000);
    const { ctx, sent } = fakeContext();
    game.onInit(ctx);
    game.onJoin(ctx, "b");
    expect(sent.at(-1)).toMatchObject({ event: TemplateGameEvents.State, to: "b" });
  });

  it("keeps the room's state under the 2 MB budget", () => {
    // Grow this scenario with your game: the biggest board, every player, a long game.
    const game = new TemplateGameModule(() => 1_000);
    const { ctx } = fakeContext();
    game.onInit(ctx);
    for (let i = 0; i < 1_000; i++) game.onEvent(ctx, i % 2 ? "a" : "b", TemplateGameEvents.Press, undefined);
    expect(JSON.stringify(game.getState()).length).toBeLessThan(2 * 1024 * 1024);
  });

  it("ends the game with every player's score when the round runs out", () => {
    vi.useFakeTimers();
    const game = new TemplateGameModule();
    const { ctx, ended } = fakeContext({ roundSeconds: 10 });
    game.onInit(ctx);
    game.onEvent(ctx, "b", TemplateGameEvents.Press, null);
    vi.advanceTimersByTime(10_000);
    expect(ended).toHaveLength(1);
    expect(ended[0]).toEqual([
      { userId: "a", score: 0, placed: 0 },
      { userId: "b", score: 1, placed: 0 },
    ]);
  });
});
