import "dotenv/config";
import express from "express";

const PORT = Number(process.env.PORT ?? 4000);

const app = express();

// Render's health check and the landing page's warm-up ping hit this.
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: Math.round(process.uptime()) });
});

app.listen(PORT, () => {
  console.log(`[game-server] listening on http://localhost:${PORT}`);
});
