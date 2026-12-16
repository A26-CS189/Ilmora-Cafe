import { Router } from "express";
import { memberOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { checkAchievements } from "../lib/achievements.js";
import { MISSION_COLS, progressOf, periodKey } from "../lib/missions.js";

const router = Router();

// POST /api/missions/:id/claim  (member) -> tambah Pass XP + Poin secara atomik
router.post("/:id/claim", ...memberOnly, wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const m = (await c.query(`SELECT ${MISSION_COLS} FROM missions WHERE id = $1 AND is_active`, [req.params.id])).rows[0];
    if (!m) throw new HttpError(404, "Misi tidak ditemukan", "NOT_FOUND");

    await c.query("SELECT 1 FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);
    const progress = await progressOf(c, req.user.id, m);
    if (progress < m.target_value)
      throw new HttpError(400, `Misi belum selesai (${progress}/${m.target_value}).`, "MISSION_INCOMPLETE");

    const ins = await c.query(
      `INSERT INTO mission_claims (member_id, mission_id, period_key) VALUES ($1,$2,$3)
       ON CONFLICT DO NOTHING RETURNING period_key`,
      [req.user.id, m.id, await periodKey(c, m.cadence)]);
    if (!ins.rows[0]) throw new HttpError(409, "Hadiah misi periode ini sudah diklaim.", "ALREADY_CLAIMED");

    await applyPoints(c, req.user.id, { type: "mission", points: m.reward_points, xp: m.reward_xp, note: `Misi: ${m.title}` });
    return { mission: m.title, points_awarded: m.reward_points, xp_awarded: m.reward_xp,
      achievements_unlocked: await checkAchievements(c, req.user.id) };
  });
  res.json(result);
}));

export default router;
