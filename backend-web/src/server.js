import "dotenv/config";
import express from "express";
import cors from "cors";
import { envelope } from "./lib/envelope.js";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import leaderboardRoutes from "./routes/leaderboard.js";
import publicRoutes from "./routes/public.js";
import battlePassRoutes from "./routes/battlepass.js";
import missionRoutes from "./routes/missions.js";
import rewardRoutes from "./routes/rewards.js";
import rouletteRoutes from "./routes/roulette.js";
import recommendationRoutes from "./routes/recommendations.js";
import chatRoutes from "./routes/chat.js";
import kasirRoutes from "./routes/kasir.js";
import adminRoutes from "./routes/admin.js";
import ingredientRoutes from "./routes/ingredients.js";
import recipeRoutes from "./routes/recipes.js";
import productionRoutes from "./routes/production.js";
import dsRoutes from "./routes/ds.js";

if (!(process.env.JWT_SECRET || process.env.BETTER_AUTH_SECRET)) {
  console.error("JWT_SECRET belum diatur. Isi di file .env (lihat .env.example).");
  process.exit(1);
}

const app = express();
const origins = (process.env.FRONTEND_ORIGIN || process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json());
app.use(envelope);

app.get("/", (_req, res) => res.json({ status: "ok", service: "ilmora-cafe-backend-web" }));
app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api", publicRoutes);                       // /menu, /promos, /settings
app.use("/api/battle-pass", battlePassRoutes);
app.use("/api/missions", missionRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/roulette", rouletteRoutes);
app.use("/api/recommendations", recommendationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/kasir", kasirRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ingredients", ingredientRoutes);       // stok bahan (kasir/admin)
app.use("/api/recipes", recipeRoutes);
app.use("/api/production", productionRoutes);
app.use("/api/ds", dsRoutes);                        // data untuk tim DS/AI (x-api-key)

app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan" } }));
app.use((err, _req, res, _next) => {
  if (err.status) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan server" } });
});

const port = process.env.PORT || 3000;
const server = app.listen(port, () => console.log(`backend-web berjalan di http://localhost:${port}`));
// Jaga koneksi keep-alive lebih lama dari klien/proxy agar tidak terjadi ECONNRESET (Node 20+, browser, Docker)
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
