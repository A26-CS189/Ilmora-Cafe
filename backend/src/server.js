import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import menuRoutes from "./routes/menu.js";
import memberRoutes from "./routes/members.js";
import trxRoutes from "./routes/transactions.js";
import missionRoutes from "./routes/missions.js";
import rewardRoutes from "./routes/rewards.js";
import spinRoutes from "./routes/spin.js";
import battlePassRoutes from "./routes/battlepass.js";
import voucherRoutes from "./routes/vouchers.js";
import promoRoutes from "./routes/promos.js";
import achievementRoutes from "./routes/achievements.js";
import forecastRoutes from "./routes/forecast.js";
import adminRoutes from "./routes/admin.js";
import ingredientRoutes from "./routes/ingredients.js";
import recipeRoutes from "./routes/recipes.js";
import productionRoutes from "./routes/production.js";
import dsRoutes from "./routes/ds.js";

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",") || true }));
app.use(express.json());

app.get("/", (_req, res) => res.json({ status: "ok", service: "ilmora-cafe-backend" }));
app.use("/api/auth", authRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/members", memberRoutes);
app.use("/api/transactions", trxRoutes);
app.use("/api/missions", missionRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/spin", spinRoutes);
app.use("/api/battle-pass", battlePassRoutes);
app.use("/api/vouchers", voucherRoutes);
app.use("/api/promos", promoRoutes);
app.use("/api/achievements", achievementRoutes);
app.use("/api/forecast", forecastRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ingredients", ingredientRoutes);
app.use("/api/recipes", recipeRoutes);
app.use("/api/production", productionRoutes);
app.use("/api/ds", dsRoutes);

app.use((_req, res) => res.status(404).json({ error: "Endpoint tidak ditemukan" }));
app.use((err, _req, res, _next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan server" });
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Server jalan di http://localhost:${port}`));
