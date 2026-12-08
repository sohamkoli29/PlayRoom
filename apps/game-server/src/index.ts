// dotenv must load before @playroom/db reads DATABASE_URL.
import "dotenv/config";
import { createServer } from "node:http";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { prisma } from "@playroom/db";
import { socketAuth } from "./auth.ts";
import { TempImages, cloudinaryStore } from "./cleanup/tempImages.ts";
import { env } from "./env.ts";
import { registerPlatformHandlers } from "./handlers/platform.ts";
import { RoomManager } from "./rooms/RoomManager.ts";
import type { AppServer } from "./types.ts";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: env.clientOrigins }));

// Render's health check, UptimeRobot (every 5 min) and the landing page's warm-up
// ping hit this. It must never touch Prisma/Neon, or Neon could never scale to zero.
app.get("/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

const httpServer = createServer(app);

const io: AppServer = new Server(httpServer, {
  cors: { origin: env.clientOrigins },
  // Platform payloads are tiny; refuse anything big.
  maxHttpBufferSize: 32 * 1024,
});

// Temporary gallery photos: checked on room:settings, deleted at game over, image
// swap and room close, plus a sweep now and every hour for files older than 6 hours.
const tempImages = new TempImages(
  cloudinaryStore({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  }),
);
const stopSweeper = tempImages.startSweeper(env.TEMP_SWEEP_INTERVAL_MS, env.TEMP_MAX_AGE_MS);

const rooms = new RoomManager(io, {
  playerGraceMs: env.PLAYER_GRACE_MS,
  emptyRoomCloseMs: env.EMPTY_ROOM_CLOSE_MS,
  tempImages,
});

io.use(socketAuth(env.GAME_SERVER_SECRET));
io.on("connection", (socket) => registerPlatformHandlers(socket, rooms));

httpServer.listen(env.PORT, () => {
  console.log(`[game-server] listening on port ${env.PORT}`);
  console.log(`[game-server] allowing origins: ${env.clientOrigins.join(", ")}`);
});

// Render sends SIGTERM on deploys and restarts; Ctrl+C sends SIGINT.
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[game-server] ${signal}: closing sockets`);
  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();

  stopSweeper();
  rooms.shutdown();
  // Disconnects every socket (clients start reconnecting) and closes the HTTP server.
  await io.close();
  await rooms.flush();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
