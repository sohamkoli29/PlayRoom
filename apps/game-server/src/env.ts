import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  GAME_SERVER_SECRET: z.string().min(32, "GAME_SERVER_SECRET must be at least 32 characters"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  // One origin, or several separated by commas (e.g. production + localhost).
  CLIENT_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  // Testing knobs; leave unset for the real 60 s / 10 min rules.
  PLAYER_GRACE_MS: z.coerce.number().int().positive().default(60_000),
  EMPTY_ROOM_CLOSE_MS: z.coerce.number().int().positive().default(10 * 60_000),
  // Cloudinary (Milestone 10): the game server checks and deletes temporary
  // gallery photos. Leave unset to turn photo uploads off.
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
  // Testing knobs for the safety-net sweep: how often it runs (default 1 hour)
  // and how old a temporary photo must be to go (default 6 hours).
  TEMP_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60 * 60_000),
  TEMP_MAX_AGE_MS: z.coerce.number().int().positive().default(6 * 60 * 60_000),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      console.error(`[game-server] env ${issue.path.join(".")}: ${issue.message}`);
    }
    console.error("[game-server] Fix apps/game-server/.env (see .env.example).");
    process.exit(1);
  }
  const { CLIENT_ORIGIN, ...rest } = parsed.data;
  return {
    ...rest,
    clientOrigins: CLIENT_ORIGIN.split(",").map((origin) => origin.trim().replace(/\/$/, "")),
  };
}

export const env = loadEnv();
