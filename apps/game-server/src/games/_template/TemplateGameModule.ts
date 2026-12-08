import {
  TEMPLATE_GAME_CLIENT_EVENTS,
  TEMPLATE_GAME_MAX_PRESSES_PER_SEC,
  TEMPLATE_GAME_SLUG,
  TemplateGameEvents,
  templateGamePressSchema,
  templateGameSettingsSchema,
  type TemplateGameSettings,
  type TemplateGameState,
} from "@playroom/shared";
import { RateLimiter } from "../../lib/rate-limit.ts";
import type { GameContext, GameModule, GameModuleFactory } from "../GameModule.ts";

// @template-only Starter copied by `pnpm new-game` (see docs/ADDING_A_GAME.md); not registered anywhere.
type Entry = { userId: string; name: string; image: string | null; score: number };

/**
 * Template Game: a timed round where every accepted press is +1 point. The server
 * holds the state, counts the points and ends the game; clients only send presses.
 */
export class TemplateGameModule implements GameModule<TemplateGameSettings, TemplateGameState> {
  readonly slug = TEMPLATE_GAME_SLUG;
  readonly events = TEMPLATE_GAME_CLIENT_EVENTS;

  private readonly entries = new Map<string, Entry>();
  private readonly limiter = new RateLimiter(TEMPLATE_GAME_MAX_PRESSES_PER_SEC, 1000);
  private durationSec = 0;
  private endsAt = 0;
  private over = false;
  private roundTimer: NodeJS.Timeout | null = null;

  /** `now` is injectable so tests can control time. */
  constructor(private readonly now: () => number = Date.now) {}

  /** The host pressed Start. */
  onInit(ctx: GameContext<TemplateGameSettings>) {
    // Settings were validated when the host set them; parse again to get defaults.
    const settings = templateGameSettingsSchema.parse(ctx.settings ?? {});
    this.durationSec = settings.roundSeconds;
    for (const player of ctx.players()) this.ensureEntry(player.id, player.name, player.image);
    this.endsAt = this.now() + this.durationSec * 1000;
    this.roundTimer = setTimeout(() => this.finish(ctx), this.durationSec * 1000);
    ctx.broadcast(TemplateGameEvents.State, this.getState());
  }

  /** Late join, reconnect or a game view asking for a resync: send the full state. */
  onJoin(ctx: GameContext<TemplateGameSettings>, userId: string) {
    const player = ctx.players().find((p) => p.id === userId);
    if (player) this.ensureEntry(player.id, player.name, player.image);
    ctx.sendTo(userId, TemplateGameEvents.State, this.getState());
  }

  onEvent(ctx: GameContext<TemplateGameSettings>, userId: string, event: string, payload: unknown) {
    if (this.over || event !== TemplateGameEvents.Press) return;
    // Payloads are untrusted: validate before using them.
    if (!templateGamePressSchema.safeParse(payload).success) return;
    const entry = this.entries.get(userId);
    if (!entry || this.now() >= this.endsAt) return;
    if (!this.limiter.take(userId, this.now())) return;
    entry.score += 1;
    ctx.broadcast(TemplateGameEvents.State, this.getState());
  }

  onLeave() {
    // A leaver keeps their score; the platform still saves it at game over.
  }

  getState(): TemplateGameState {
    return {
      remainingMs: Math.max(0, Math.round(this.endsAt - this.now())),
      durationSec: Math.max(1, this.durationSec),
      scores: [...this.entries.values()].map((e) => ({ ...e })),
    };
  }

  dispose() {
    this.over = true;
    if (this.roundTimer) clearTimeout(this.roundTimer);
    this.roundTimer = null;
  }

  private finish(ctx: GameContext<TemplateGameSettings>) {
    this.dispose();
    ctx.broadcast(TemplateGameEvents.State, this.getState());
    // The platform sends game:over, shows the results screen and saves the scores.
    ctx.endGame([...this.entries.values()].map((e) => ({ userId: e.userId, score: e.score, placed: 0 })));
  }

  private ensureEntry(userId: string, name: string, image: string | null) {
    const existing = this.entries.get(userId);
    if (existing) {
      existing.name = name;
      existing.image = image;
      return;
    }
    this.entries.set(userId, { userId, name, image, score: 0 });
  }
}

export const createTemplateGame: GameModuleFactory = () => new TemplateGameModule();
